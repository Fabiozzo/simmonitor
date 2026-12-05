import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {checkedMediaBody,deleteMedia,mediaOperationSchema,reconcileMedia,uploadMedia} from '../src/media-storage.js';

const png=Uint8Array.of(137,80,78,71,13,10,26,10,1,2,3,4);
const stream=bytes=>new Response(bytes).body;
const upload=(db,bucket,metadata)=>uploadMedia(db,bucket,metadata,stream(png),()=>new TransformStream());
const asset=(id='one',tenant='alpha')=>({
  id,tenant,key:tenant+'/'+id,size:png.length,mime:'image/png',kind:'rx',name:'Synthetic',now:1,by:'test',
});

function fixture(t) {
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  sql.exec(`CREATE TABLE tenants (id TEXT PRIMARY KEY,active INTEGER,quota_mb REAL);
    INSERT INTO tenants VALUES ('alpha',1,${png.length/1048576}), ('beta',1,1);
    CREATE TABLE media (id TEXT PRIMARY KEY,tenant_id TEXT,kind TEXT,name TEXT,note TEXT,
      mime TEXT,size INTEGER,r2key TEXT,data TEXT,created INTEGER,created_by TEXT);`);
  for (const statement of mediaOperationSchema) sql.exec(statement);
  const db={
    prepare(query) {
      function make(args) {
        const statement=sql.prepare(query);
        return {
          bind:(...values)=>make(values),
          run:async()=>({meta:{changes:statement.run(...args).changes}}),
          first:async()=>statement.get(...args)??null,
          all:async()=>({results:statement.all(...args)}),
        };
      }
      return make([]);
    },
    async batch(statements) {
      sql.exec('BEGIN');
      try {
        const result=[];
        for (const statement of statements) result.push(await statement.run());
        sql.exec('COMMIT');
        return result;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const objects=new Map();
  const bucket={
    async put(key,body,{httpMetadata}) {
      const bytes=await new Response(body).arrayBuffer();
      const object={key,size:bytes.byteLength,httpMetadata};
      objects.set(key,object);
      return object;
    },
    async head(key){return objects.get(key)??null;},
    async delete(key){objects.delete(key);},
    async list(){return {objects:[...objects.values()],truncated:false};},
  };
  return {db,bucket,sql};
}

test('quota reservation serializes concurrent uploads and retries never recreate deleted media',async t=>{
  const {db,bucket,sql}=fixture(t);
  const first=asset(), second=asset('two');
  assert.deepEqual(await Promise.all([upload(db,bucket,first),upload(db,bucket,second)]),['ready','quota']);
  assert.equal(await upload(db,bucket,first),'ready');
  assert.equal(await upload(db,bucket,asset('third','beta')),'ready');
  assert.equal(await deleteMedia(db,bucket,'beta',first.id,2),'missing');
  assert.equal(await deleteMedia(db,bucket,'alpha',first.id,2),'deleted');
  assert.equal(await deleteMedia(db,bucket,'alpha',first.id,3),'deleted');
  assert.equal(await upload(db,bucket,first),'conflict');
  assert.equal(await upload(db,bucket,second),'ready');
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM media').get().n,2);
});

test('failure before reservation or before R2 commit leaves no visible metadata or permanent reservation',async t=>{
  const {db,bucket,sql}=fixture(t);
  await assert.rejects(upload({...db,prepare(){throw new Error('D1 unavailable');}},bucket,asset()),/D1 unavailable/);
  assert.deepEqual(await reconcileMedia(db,bucket),[]);
  let blocked;
  const wait=new Promise(resolve=>{blocked=resolve;});
  let entered;
  const started=new Promise(resolve=>{entered=resolve;});
  const faulty={...bucket,async put(_key,body){
    const reader=body.getReader();
    await reader.read();
    entered();
    await wait;
    await reader.cancel();
    throw new Error('R2 interrupted before commit');
  }};
  const pending=upload(db,faulty,asset());
  await started;
  assert.equal(await upload(db,bucket,asset()),'pending');
  assert.equal(await upload(db,bucket,asset('two')),'quota');
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM media').get().n,0);
  blocked();
  await assert.rejects(pending,/before commit/);
  assert.deepEqual(await reconcileMedia(db,bucket),[{id:'one',action:'release'}]);
  assert.deepEqual(await reconcileMedia(db,bucket,{apply:true}),[{id:'one',action:'release'}]);
  assert.equal(await upload(db,bucket,asset()),'ready');
});

test('lost R2 response and failed D1 publish recover from the intact reservation',async t=>{
  const {db,bucket,sql}=fixture(t);
  const first=asset();
  await assert.rejects(upload(db,{...bucket,async put(...args){
    await bucket.put(...args);
    throw new Error('lost R2 response');
  }},first),/lost R2 response/);
  assert.equal(await upload(db,bucket,first),'pending');
  assert.deepEqual(await reconcileMedia(db,bucket,{apply:true}),[{id:'one',action:'publish'}]);
  assert.equal(await upload(db,bucket,first),'ready');
  await deleteMedia(db,bucket,first.tenant,first.id,2);
  const second=asset('two');
  await assert.rejects(upload({...db,batch:async statements=>db.batch([
    statements[0],{async run(){throw new Error('D1 publish transaction');}},
  ])},bucket,second),/D1 publish transaction/);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM media').get().n,0);
  assert.deepEqual(await reconcileMedia(db,bucket,{apply:true}),[{id:'two',action:'publish'}]);
  assert.deepEqual(await reconcileMedia(db,bucket,{apply:true}),[]);
});

test('interrupted deletion is retryable and reconciliation identifies orphaned and missing objects',async t=>{
  const {db,bucket,sql}=fixture(t);
  const file=asset();
  await upload(db,bucket,file);
  await assert.rejects(deleteMedia(db,{...bucket,async delete(){throw new Error('R2 delete unavailable');}},
    file.tenant,file.id,2),/R2 delete unavailable/);
  assert.ok(await bucket.head(file.key));
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM media').get().n,0);
  assert.equal(await upload(db,bucket,asset('two')),'quota');
  await assert.rejects(deleteMedia(db,{...bucket,async delete(key){
    await bucket.delete(key);
    throw new Error('lost R2 delete response');
  }},file.tenant,file.id,3),/lost R2 delete response/);
  assert.deepEqual(await reconcileMedia(db,bucket,{apply:true}),[{id:'one',action:'finish-delete'}]);
  const second=asset('two');
  await upload(db,bucket,second);
  await bucket.delete(second.key);
  await bucket.put('alpha/orphan',stream(png),{httpMetadata:{contentType:'image/png'}});
  assert.deepEqual(await reconcileMedia(db,bucket,{apply:true}),[
    {key:'alpha/orphan',action:'orphan'},{id:'two',action:'missing-object'},
  ]);
  assert.ok(await bucket.head('alpha/orphan'));
});

test('media signatures reject mismatched content and preserve the original byte stream',async()=>{
  assert.equal(await checkedMediaBody(new Response('<html>').body,'image/png'),null);
  assert.equal(await checkedMediaBody(stream(png),'application/pdf'),null);
  const accepted=await checkedMediaBody(stream(png),'image/png');
  assert.deepEqual(new Uint8Array(await new Response(accepted).arrayBuffer()),png);
});
