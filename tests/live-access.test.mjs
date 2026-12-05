import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';

const worker=new URL('../src/worker.js',import.meta.url);
const source=(await readFile(worker,'utf8'))
  .replace('import { DurableObject } from "cloudflare:workers";','class DurableObject {}')
  .replace(/((?:from|import) )"(\.{1,2}\/[^"\r\n]+)"/g,
    (_,prefix,path)=>prefix+JSON.stringify(new URL(path,worker).href));
const {Session}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

function socket(auth,role='regia'){
  return {
    role,readyState:1,messages:[],attachment:{auth,connection:role},
    deserializeAttachment(){return this.attachment;},
    serializeAttachment(value){this.attachment=value;},
    send(message){this.messages.push(JSON.parse(message));},
    close(){this.readyState=3;},
  };
}

test('recently verified access has bounded D1 outage grace and explicit denial revokes every matching socket',async()=>{
  const auth={tenant:'synthetic',sid:'same-session',verifiedAt:10000,next:40000,expires:100000};
  const instructor=socket(auth);
  const monitor=socket(auth,'monitor');
  const expired=socket({...auth,sid:'expired',expires:40000},'vent');
  const peers=[instructor,monitor,expired];
  const released=[];
  let outage=true;
  const session=Object.assign(Object.create(Session.prototype),{
    env:{DB:{
      prepare(){return {bind:(...args)=>args};},
      async batch(statements){
        assert.equal(statements.length,outage?2:1);
        if(outage)throw new Error('D1 unavailable');
        return [{results:[]}];
      },
    }},
    ctx:{getWebSockets:()=>peers.filter(peer=>peer.readyState===1),getTags:peer=>[peer.role]},
    async releaseOwnedInputs(role){released.push(role);},
  });
  await session.checkLiveAccess(40000);
  assert.equal(instructor.attachment.auth.next,42000);
  assert.equal(monitor.attachment.auth.next,42000);
  assert.equal(expired.attachment.revoked,true);
  outage=false;
  await session.checkLiveAccess(42000);
  assert.deepEqual(released,['vent','regia','monitor']);
  assert.ok(instructor.messages.some(frame=>frame.t==='access-revoked'));
  assert.ok(monitor.messages.some(frame=>frame.t==='access-revoked'));
});

test('connections cannot extend an unused demo beyond its fixed reservation window',async()=>{
  const now=Date.now();
  const data=new Map([['demoRoom',{digest:'a'.repeat(64),createdAt:now-16*60*1000}]]);
  const storage={
    async get(key){return Array.isArray(key)?new Map(key.flatMap(name=>data.has(name)?[[name,data.get(name)]]:[])):data.get(key);},
  };
  const session=Object.assign(Object.create(Session.prototype),{
    ctx:{storage,blockConcurrencyWhile:callback=>callback()},
  });
  const reply=await session.fetch(new Request('https://demo.test/ws/0001?role=monitor',{
    headers:{'x-simtact-demo-access':'1',Upgrade:'websocket'},
  }));
  assert.equal(reply.status,404);
  assert.equal((await reply.json()).error,'not_found');
});

test('IPv6 aliases and rotating interface addresses share the demo allocation prefix',async()=>{
  const {demoAddressBucket}=await import('../src/session-access.js');
  assert.equal(demoAddressBucket('2001:0db8:0:1:0000:002a:ff01:7'),'2001:db8:0:1::/64');
  assert.equal(demoAddressBucket('2001:db8:0:1::99'),'2001:db8:0:1::/64');
  assert.equal(demoAddressBucket('::ffff:192.0.2.1'),demoAddressBucket('192.0.2.1'));
  assert.equal(demoAddressBucket(null),'local');
});

test('the per-prefix demo admission limit applies before any device attaches',async()=>{
  const now=Date.now();
  const localHash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('local'))).toString('hex');
  const data=new Map([
    ['demoRoom',{digest:'a'.repeat(64),createdAt:now}],
    ['demoJoins',{until:now+60000,total:64,counts:{[localHash]:64}}],
  ]);
  const session=Object.assign(Object.create(Session.prototype),{
    env:{},
    ctx:{
      id:{toString:()=> 'synthetic'},
      storage:{async get(key){return data.get(key);}},
      getWebSockets:()=>[],
      blockConcurrencyWhile:callback=>callback(),
    },
  });
  const reply=await session.fetch(new Request('https://demo.test/ws/0001?role=monitor',{
    headers:{'x-simtact-demo-access':'1',Upgrade:'websocket'},
  }));
  assert.equal(reply.status,429);
  assert.equal((await reply.json()).error,'locked');
});
