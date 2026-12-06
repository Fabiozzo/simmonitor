import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, pbkdf2Sync, randomBytes, randomUUID} from 'node:crypto';
import {cp, mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions, Miniflare} from 'miniflare';
import WebSocket from 'ws';

const config = JSON.parse(await readFile(new URL('../wrangler.staging-multi.jsonc', import.meta.url), 'utf8'));
const host = tenant => 'https://' + tenant + '.' + config.vars.BASE_DOMAIN;
const alias = 'https://formation.simtact.test';
const room = '7291';
const caseId = 'synthetic-same-id';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=', 'base64');
const legacyUsers = `CREATE TABLE users (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, username TEXT NOT NULL, name TEXT, role TEXT NOT NULL,
  pw TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, last_login INTEGER,
  UNIQUE(tenant_id, username)
)`;

function assertLocalConfig() {
  assert.equal(config.account_id, '0'.repeat(32));
  assert.deepEqual(config.routes, []);
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.dev.ip, '127.0.0.1');
  assert.equal(config.d1_databases[0].database_id, '00000000-0000-0000-0000-000000000000');
  assert.deepEqual(config.migrations[0].new_sqlite_classes, ['Session', 'Library']);
  assert.ok([...config.d1_databases, ...config.r2_buckets].every(binding => binding.remote === false));
  assert.ok(Object.keys(config.vars).every(key => key === 'BASE_DOMAIN'));
}

function runtime(script, persist, localBindings={}) {
  const d1 = config.d1_databases[0];
  const r2 = config.r2_buckets[0];
  return new Miniflare(convertV4MiniflareOptions({
    name:config.name,
    modules:[{type:'ESModule', path:'worker.js', contents:script}],
    compatibilityDate:config.compatibility_date,
    bindings:{...config.vars,...localBindings},
    durableObjects:Object.fromEntries(config.durable_objects.bindings.map(({name,class_name}) =>
      [name,{className:class_name,useSQLite:true}])),
    d1Databases:{[d1.binding]:d1.database_id},
    r2Buckets:{[r2.binding]:r2.bucket_name},
    resourcePersistencePath:persist
  }));
}

async function seedTenant(db, tenant, password, roles) {
  await db.prepare('INSERT INTO tenants (id,slug,name,created) VALUES (?,?,?,?)')
    .bind(tenant,tenant,'Synthetic '+tenant,1).run();
  for (const role of roles) {
    const salt = randomBytes(16);
    const digest = pbkdf2Sync(password,salt,100000,32,'sha256');
    const pw = ['pbkdf2','100000',salt.toString('base64'),digest.toString('base64')].join('$');
    await db.prepare('INSERT INTO users (id,tenant_id,username,name,role,pw,created,email) VALUES (?,?,?,?,?,?,?,?)')
      .bind(tenant+'-'+role,tenant,role,'Test '+role,role,pw,1,role+'@'+tenant+'.test').run();
  }
}

function api(mf, hostname, path, {cookie, method='GET', json, bytes, uploadKey}={}) {
  const headers = {origin:hostname,'x-sm':'1'};
  if (cookie) headers.cookie = cookie;
  if (uploadKey) headers['idempotency-key'] = uploadKey;
  if (json) headers['content-type'] = 'application/json';
  if (bytes) Object.assign(headers,{'content-type':'image/png','content-length':String(bytes.length),
    'x-kind':'rx','x-name':'Synthetic pixel'});
  return mf.dispatchFetch(hostname+path,{method,headers,body:json?JSON.stringify(json):bytes});
}

async function login(mf, hostname, tenant, role, password) {
  const response = await api(mf,hostname,'/api/login',{method:'POST',json:{tenant,username:role,password}});
  assert.equal(response.status,200,'synthetic login for '+role);
  const line = response.headers.get('set-cookie');
  assert.match(line,/; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  assert.doesNotMatch(line,/;\s*Domain=/i);
  return line.split(';',1)[0];
}

async function received(peer, predicate) {
  for (let attempt=0;attempt<120;attempt++) {
    const index = peer.frames.findIndex(predicate);
    if (index!==-1) return peer.frames.splice(index,1)[0];
    await delay(25);
  }
  assert.fail('Expected WebSocket frame among '+peer.frames.map(frame=>frame.t).join(', '));
}

async function open(mf, hostname, cookie, role, {status=101,origin=hostname,code=room,slug,key,generation}={}) {
  const search=new URLSearchParams({role,...(slug&&{c:slug}),...(generation&&{run:generation})});
  const response=await mf.dispatchFetch(hostname+'/ws/'+code+'?'+search,
    {headers:{origin,Upgrade:'websocket',...(cookie&&{cookie}),
      ...(key&&{'Sec-WebSocket-Protocol':'simtact.v1, simtact.'+role+'.'+key})}});
  assert.equal(response.status,status,'upgrade for '+role);
  if (status!==101) return;
  if (key) assert.equal(response.headers.get('Sec-WebSocket-Protocol'),'simtact.v1');
  const socket=response.webSocket, frames=[];
  socket.addEventListener('message',event=>frames.push(JSON.parse(event.data)));
  socket.accept();
  const peer={socket,frames,send:(t,data,editId)=>socket.send(JSON.stringify({t,data,editId}))};
  peer.init=(await received(peer,frame=>frame.t===(role==='presentation'?'presentation':'init'))).data;
  return peer;
}

async function checkSchema(db) {
  const tables = await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  for (const table of ['tenants','users','sessions','cases','media','login_fails','pw_resets']) {
    assert.ok(tables.results.some(row=>row.name===table),table);
  }
  const {results}=await db.prepare('PRAGMA table_info(users)').all();
  assert.equal(results.filter(row=>row.name==='email').length,1);
}

test('local multi-tenant staging migrates, isolates and restores synthetic D1/R2 and session state',async () => {
  assertLocalConfig();
  const {outputFiles} = await build({entryPoints:[config.main],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const script=outputFiles[0].text;
  const fresh=runtime(script);
  try {
    assert.equal((await api(fresh,host('alpha'),'/api/me')).status,200);
    await checkSchema(await fresh.getD1Database('DB'));
  } finally { await fresh.dispose(); }

  const temp=await mkdtemp(join(tmpdir(),'simtact-staging-test-'));
  const live=join(temp,'local'), restored=join(temp,'restored');
  let mf;
  const devices=[];
  try {
    mf=runtime(script,live);
    const db=await mf.getD1Database('DB');
    await db.prepare(legacyUsers).run();
    const password=randomUUID();
    await db.prepare('INSERT INTO users (id,tenant_id,username,role,pw,created) VALUES (?,?,?,?,?,?)')
      .bind('legacy-id','legacy-tenant','migration-check','dispositivo','',1).run();
    const boot=await Promise.all(Array.from({length:6},()=>api(mf,host('alpha'),'/api/me')));
    assert.deepEqual(boot.map(response=>response.status),Array(6).fill(200),'concurrent cold migration');
    await checkSchema(db);
    const legacyUser=await db.prepare('SELECT username,email FROM users WHERE id=?').bind('legacy-id').first();
    assert.deepEqual(legacyUser,{username:'migration-check',email:null});
    await seedTenant(db,'alpha',password,['admin','formatore','dispositivo']);
    await seedTenant(db,'beta',password,['formatore','dispositivo']);

    const admin=await login(mf,host('alpha'),'alpha','admin',password);
    const a=await login(mf,host('alpha'),'beta','formatore',password);
    const external=await login(mf,alias,'alpha','formatore',password);
    const aDevice=await login(mf,host('alpha'),'alpha','dispositivo',password);
    const b=await login(mf,host('beta'),'beta','formatore',password);
    const bDevice=await login(mf,host('beta'),'beta','dispositivo',password);
    const me=await api(mf,host('alpha'),'/api/me',{cookie:a}).then(response=>response.json());
    assert.deepEqual([me.multi,me.auth,me.hostTenant,me.tenant.slug,me.media],[true,true,true,'alpha',true]);
    const onAlias=await api(mf,alias,'/api/me',{cookie:external}).then(response=>response.json());
    assert.deepEqual([onAlias.hostTenant,onAlias.tenant.slug],[false,'alpha']);
    const listUsers=await api(mf,host('alpha'),'/api/admin/users',{cookie:admin});
    assert.equal(listUsers.status,200);
    assert.equal((await api(mf,host('alpha'),'/api/admin/users',{cookie:a})).status,403);
    assert.equal((await api(mf,host('alpha'),'/api/admin/users',{cookie:aDevice})).status,403);

    for (const [tenant,cookie] of [['alpha',a],['beta',b]]) {
      const request=await api(mf,host(tenant),'/api/casi/'+caseId,{method:'PUT',cookie,json:{titolo:'Caso '+tenant}});
      assert.equal(request.status,200);
      const {casi}=await api(mf,host(tenant),'/api/casi',{cookie}).then(response=>response.json());
      assert.deepEqual(casi.map(doc=>[doc.id,doc.titolo]),[[caseId,'Caso '+tenant]]);
    }
    assert.deepEqual(await api(mf,host('alpha'),'/api/casi',{cookie:aDevice}).then(r=>r.json()),{casi:[]});
    const mediaIds={};
    for (const [tenant,cookie] of [['alpha',a],['beta',b]]) {
      const upload=await api(mf,host(tenant),'/api/media',{method:'POST',cookie,bytes:png});
      assert.equal(upload.status,200);
      mediaIds[tenant]=(await upload.json()).id;
      const {media}=await api(mf,host(tenant),'/api/media',{cookie}).then(r=>r.json());
      assert.deepEqual(media.map(item=>item.id),[mediaIds[tenant]]);
    }
    const path='/api/media/'+mediaIds.alpha;
    for (const item of [path,path+'/file']) {
      assert.equal((await api(mf,host('beta'),item,{cookie:b})).status,404);
      assert.equal((await api(mf,host('alpha'),item,{cookie:b})).status,401);
    }
    assert.equal((await api(mf,host('alpha'),'/api/media',{cookie:aDevice})).status,403);
    const bitmap=await api(mf,host('alpha'),path+'/file',{cookie:a});
    assert.equal(bitmap.headers.get('content-type'),'image/png');
    assert.deepEqual(Buffer.from(await bitmap.arrayBuffer()),png);

    await open(mf,host('alpha'),aDevice,'regia',{status:403});
    await open(mf,host('alpha'),b,'regia',{status:401});
    await open(mf,host('alpha'),a,'regia',{origin:host('beta'),status:403});
    const ra=await open(mf,host('alpha'),a,'regia');
    const other=await open(mf,host('beta'),b,'regia');
    const monitor=await open(mf,host('alpha'),aDevice,'monitor');
    const screen=await open(mf,host('alpha'),aDevice,'screen');
    devices.push(ra,other,monitor,screen);
    assert.equal(other.init,null);
    ra.send('seed',{hr:83,sys:109,dia:74,rhythm:'sinus',pz:'ADULTO'});
    await received(ra,frame=>frame.t==='state'&&frame.data.hr===83);
    await received(monitor,frame=>frame.t==='state'&&frame.data.hr===83);
    const inviteId=randomUUID();
    ra.send('observer-invite',{id:inviteId,type:'create'});
    const {key:observerKey}=(await received(ra,frame=>frame.t==='observer-invite-ack'&&frame.data.id===inviteId)).data;
    await open(mf,host('beta'),null,'observer',{key:observerKey,slug:'alpha',status:403});
    await open(mf,alias,null,'observer',{key:observerKey,slug:'beta',status:403});
    const guest=await open(mf,alias,null,'observer',{key:observerKey,slug:'alpha'});
    devices.push(guest);
    assert.equal(guest.init,null);
    guest.send('history',{type:'log-get',id:'guest-logbook'});
    assert.ok((await received(guest,frame=>frame.t==='history-logbook'&&frame.data.id==='guest-logbook')).data.run);
    const address=(suffix,role='monitor',code=room)=>path+suffix+'?room='+code+'&role='+role;
    const denied=async (hostname,item,cookie) => {
      const {status}=await api(mf,hostname,item,{cookie});
      assert.equal(status,404,item);
    };
    await denied(host('alpha'),address(''),aDevice);
    await denied(host('alpha'),address('/file'),aDevice);
    ra.send('edit',{show:{id:mediaIds.alpha,n:1,to:'monitor'}},11);
    const announced=await received(ra,frame=>frame.t==='state'&&frame.ack===11);
    await received(monitor,frame=>frame.t==='state'&&frame.data.show?.id===mediaIds.alpha);
    assert.deepEqual((await received(screen,frame=>frame.t==='state'&&frame.data.rev===announced.data.rev)).data,
      {rev:announced.data.rev,show:null});
    const participantFile=await api(mf,host('alpha'),address('/file'),{cookie:aDevice});
    assert.equal(participantFile.status,200);
    assert.match(participantFile.headers.get('cache-control'),/no-store/);
    assert.deepEqual(Buffer.from(await participantFile.arrayBuffer()),png);
    const participantMeta=await api(mf,host('alpha'),address(''),{cookie:aDevice});
    const visible=await participantMeta.json();
    assert.equal(visible.id,mediaIds.alpha);
    assert.equal(Object.hasOwn(visible,'note'),false);
    assert.equal(Object.hasOwn(visible,'by'),false);
    const participantHead=await api(mf,host('alpha'),address('/file'),{cookie:aDevice,method:'HEAD'});
    assert.equal(participantHead.status,200);
    assert.equal(await participantHead.text(),'');
    await denied(host('alpha'),address('/file','screen'),aDevice);
    await denied(host('alpha'),address('/file','monitor','7292'),aDevice);
    await denied(host('beta'),address('/file'),bDevice);
    await denied(host('alpha'),path+'/file',aDevice);
    assert.equal(other.frames.some(frame=>frame.t==='state'),false);
    ra.send('edit',{show:null},12);
    await received(ra,frame=>frame.t==='state'&&frame.ack===12);
    await denied(host('alpha'),address('/file'),aDevice);
    const noteId=randomUUID();
    ra.send('history',{type:'note',id:noteId,category:'safety',text:'Osservazione sintetica'});
    const noted=await received(ra,frame=>frame.t==='history-ack'&&frame.data.id===noteId);
    const generation=noted.data.generation;
    const finishId=randomUUID();
    ra.send('history',{type:'finish',id:finishId,generation});
    await received(ra,frame=>frame.t==='history-ack'&&frame.data.id===finishId);
    const presentationId=randomUUID();
    ra.send('presentation-invite',{type:'create',id:presentationId,generation});
    const {key:presentationKey}=(await received(ra,frame=>frame.t==='presentation-invite-ack'&&frame.data.id===presentationId)).data;
    const invitation={key:presentationKey,generation};
    await open(mf,host('beta'),null,'presentation',{...invitation,slug:'alpha',status:403});
    await open(mf,alias,null,'presentation',{...invitation,slug:'beta',status:403});
    const audience=await open(mf,alias,null,'presentation',{...invitation,slug:'alpha'});
    devices.push(audience);
    assert.equal(audience.init.generation,generation);

    for (const peer of devices.splice(0)) peer.socket.close();
    await mf.dispose();
    mf=null;
    await cp(live,restored,{recursive:true});
    mf=runtime(script,restored);
    const revived=await login(mf,host('alpha'),'alpha','formatore',password);
    const after=await api(mf,host('alpha'),path+'/file',{cookie:revived});
    assert.equal(after.status,200);
    assert.deepEqual(Buffer.from(await after.arrayBuffer()),png);
    assert.equal((await api(mf,host('beta'),path+'/file',{cookie:b})).status,404);
    const {casi}=await api(mf,host('alpha'),'/api/casi',{cookie:revived}).then(r=>r.json());
    assert.deepEqual(casi.map(doc=>doc.titolo),['Caso alpha']);
    const reopened=await open(mf,host('alpha'),revived,'regia');
    devices.push(reopened);
    const revivedGuest=await open(mf,host('alpha'),null,'observer',{key:observerKey});
    devices.push(revivedGuest);
    assert.equal(revivedGuest.init,null);
    const revivedAudience=await open(mf,host('alpha'),null,'presentation',invitation);
    devices.push(revivedAudience);
    assert.equal(revivedAudience.init.generation,generation);
    assert.equal(reopened.init.hr,83);
    assert.equal(reopened.init.show,null);
    reopened.send('history',{type:'get',id:randomUUID(),generation:noted.data.generation});
    const run=(await received(reopened,frame=>frame.t==='history-run')).data.run;
    assert.ok(run.events.some(event=>event.note?.text==='Osservazione sintetica'));
    const restoredDb=await mf.getD1Database('DB');
    const restoredMedia=await mf.getR2Bucket('MEDIA');
    await restoredDb.prepare('UPDATE tenants SET quota_mb=? WHERE id=?').bind(2*png.length/1048576,'alpha').run();
    const post=uploadKey=>api(mf,host('alpha'),'/api/media',{method:'POST',cookie:revived,bytes:png,uploadKey});
    const keys=[randomUUID(),randomUUID()];
    const concurrent=await Promise.all(keys.map(post));
    assert.deepEqual(concurrent.map(response=>response.status).sort(),[200,413]);
    const added=concurrent.findIndex(response=>response.ok);
    const {id}=await concurrent[added].json();
    assert.deepEqual(await post(keys[added]).then(response=>response.json()),{ok:true,id});
    const fake=await api(mf,host('alpha'),'/api/media',{method:'POST',cookie:revived,bytes:Buffer.from('<html>')});
    assert.equal(fake.status,415);
    const remove=()=>api(mf,host('alpha'),'/api/media/'+id,{method:'DELETE',cookie:revived});
    assert.deepEqual((await Promise.all([remove(),remove()])).map(response=>response.status),[200,200]);
    assert.equal(await restoredMedia.head('alpha/'+id),null);
    assert.equal((await post(keys[added])).status,409);
    assert.equal((await post(keys[1-added])).status,200);
  } finally {
    for (const peer of devices) peer.socket.close();
    await mf?.dispose();
    await rm(temp,{recursive:true,force:true});
  }
});

test('a revoked device session loses WebSocket access without an additional client frame', {timeout:45000}, async () => {
  const {outputFiles} = await build({entryPoints:[config.main],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const mf=runtime(outputFiles[0].text);
  const abort=new AbortController();
  let socket;
  let instructor;
  try {
    assert.equal((await api(mf,host('alpha'),'/api/me')).status,200);
    const password=randomUUID();
    await seedTenant(await mf.getD1Database('DB'),'alpha',password,['dispositivo','formatore']);
    const cookie=await login(mf,host('alpha'),'alpha','dispositivo',password);
    const trainer=await login(mf,host('alpha'),'alpha','formatore',password);
    instructor=await open(mf,host('alpha'),trainer,'regia');
    const listening=await mf.ready;
    const address=new URL('/ws/'+room+'?role=monitor',listening);
    address.protocol='ws:';
    socket=new WebSocket(address,{headers:{cookie,origin:listening.origin},handshakeTimeout:5000});
    const revoked=new Promise(resolve=>{
      socket.once('close',code=>resolve(code===1008?'policy-close':null));
      socket.on('message',message=>{
        if (JSON.parse(message.toString()).t==='access-revoked') resolve('revoked');
      });
    });
    await new Promise((resolve,reject)=>{
      socket.once('open',resolve);
      socket.once('error',reject);
    });
    const logout=await api(mf,host('alpha'),'/api/logout',{method:'POST',cookie});
    assert.equal(logout.status,200);
    await open(mf,host('alpha'),cookie,'monitor',{status:401});
    const signal=await Promise.race([revoked,delay(35000,null,{signal:abort.signal})]);
    assert.ok(signal,'open socket notified or closed within 35 seconds');
    await open(mf,host('alpha'),cookie,'monitor',{status:401});
    const postRevocation=[];
    socket.on('message',message=>postRevocation.push(JSON.parse(message.toString()).t));
    const id=randomUUID();
    if (socket.readyState===WebSocket.OPEN) socket.send(JSON.stringify({t:'evt',data:{k:'spot',id}}));
    instructor.send('seed',{hr:79,rhythm:'sinus',pz:'ADULTO'});
    await received(instructor,frame=>frame.t==='state'&&frame.data.hr===79);
    await delay(120);
    assert.ok(!postRevocation.includes('state'));
    assert.ok(!instructor.frames.some(frame=>frame.t==='evt'&&frame.data.id===id));
  } finally {
    abort.abort();
    socket?.terminate();
    instructor?.socket.close();
    await mf.dispose();
  }
});

test('one of two concurrent resets consumes a synthetic token and revokes the previous login',async () => {
  const {outputFiles} = await build({entryPoints:[config.main],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const mf=runtime(outputFiles[0].text);
  try {
    const origin=host('alpha');
    assert.equal((await api(mf,origin,'/api/me')).status,200);
    const oldPassword=randomUUID();
    const db=await mf.getD1Database('DB');
    await seedTenant(db,'alpha',oldPassword,['formatore']);
    const old=await login(mf,origin,'alpha','formatore',oldPassword);
    const token=randomBytes(32).toString('hex');
    const hash=createHash('sha256').update(token).digest('hex');
    await db.prepare('INSERT INTO pw_resets (id,user_id,expires) VALUES (?,?,?)')
      .bind(hash,'alpha-formatore',Date.now()+60000).run();
    const candidates=[randomUUID(),randomUUID()];
    const replies=await Promise.all(candidates.map(password=>
      api(mf,origin,'/api/reset',{method:'POST',json:{token,password}})));
    assert.deepEqual(replies.map(response=>response.status).sort(),[200,400]);
    const winner=replies.findIndex(response=>response.status===200);
    await login(mf,origin,'alpha','formatore',candidates[winner]);
    const failed=await api(mf,origin,'/api/login',{method:'POST',json:{
      username:'formatore',password:candidates[1-winner],tenant:'alpha'
    }});
    assert.equal(failed.status,401);
    const previous=await api(mf,origin,'/api/me',{cookie:old}).then(response=>response.json());
    assert.equal(previous.auth,false);
  } finally { await mf.dispose(); }
});

test('rotating a synthetic superadmin secret invalidates prior sessions and tenant deletion purges tracked rooms',async()=>{
  const {outputFiles}=await build({entryPoints:[config.main],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const script=outputFiles[0].text;
  const temp=await mkdtemp(join(tmpdir(),'simtact-tenant-purge-'));
  const password=randomBytes(24).toString('base64url');
  const nextPassword=randomBytes(24).toString('base64url');
  const trainerPassword=randomBytes(24).toString('base64url');
  const account=async (mf,secret)=>{
    const response=await api(mf,alias,'/api/login',{method:'POST',json:{super:true,username:'admin',password:secret}});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';',1)[0];
  };
  let mf;
  try {
    mf=runtime(script,temp,{SUPERADMIN_PASSWORD:password});
    const old=await account(mf,password);
    assert.equal((await api(mf,alias,'/api/super/tenants',{cookie:old})).status,200);
    await mf.dispose();
    mf=runtime(script,temp,{SUPERADMIN_PASSWORD:nextPassword,SUPERADMIN_SESSION_EPOCH:'rotation-2'});
    assert.equal((await api(mf,alias,'/api/super/tenants',{cookie:old})).status,401);
    const admin=await account(mf,nextPassword);
    const created=await api(mf,alias,'/api/super/tenants',{method:'POST',cookie:admin,json:{
      name:'Synthetic purge',slug:'purge',adminUser:'admin',adminPassword:trainerPassword,
    }});
    assert.equal(created.status,200);
    const {id}=await created.json();
    const trainer=await login(mf,host('purge'),'purge','admin',trainerPassword);
    const instructor=await open(mf,host('purge'),trainer,'regia');
    instructor.send('seed',{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO'});
    await received(instructor,frame=>frame.t==='state'&&frame.data?.hr===78);
    const media='m000000000000000000000001';
    instructor.send('edit',{show:{id:media,to:'monitor',n:1}},19);
    await received(instructor,frame=>frame.t==='state'&&frame.ack===19);
    const ns=await mf.getDurableObjectNamespace('SESSION');
    const stub=ns.get(ns.idFromName('t-'+id+'-'+room));
    const publication='https://session.internal/published?role=monitor&id='+media;
    assert.equal((await stub.fetch(publication)).status,204);
    const purged=await api(mf,alias,'/api/super/tenants/'+id,{method:'DELETE',cookie:admin,json:{confirm:'purge'}});
    assert.equal(purged.status,200);
    assert.equal((await stub.fetch(publication)).status,404);
    assert.equal((await api(mf,host('purge'),'/api/casi',{cookie:trainer})).status,401);
    instructor.socket.close();
  } finally {
    await mf?.dispose();
    await rm(temp,{recursive:true,force:true});
  }
});
