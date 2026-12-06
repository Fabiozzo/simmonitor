import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/device-telemetry.js';

const telemetry = globalThis.SimtactDeviceTelemetry;
const sample = () => ({
  values:{hr:80,spo2:96,rr:14,etco2:4.8,temp:36.9},
  nibp:{phase:'idle',s:120,d:80,m:93,at:1_780_000_000_000,failed:false,cuff:null},
  art:{s:121,d:78,m:92,zeroing:false,zeroAt:null},
  alarms:[{code:'EtCO2 bassa',priority:'med'}],
  audio:{enabled:true,silencedUntil:null,muted:false},
  config:{skin:'icu',layout:'basso',lead:'II',co2Unit:'kPa',traces:['ecg','pleth','art','resp','co2'],
    leadsOff:false,probeOff:false,spo2Bad:false,freeze:false,artLabel:'ABP',soloMedia:false,
    rhythm:'sinus',vtPulse:false,pacerSpikes:false},
});

test('accepts measured and spot values without accepting identifiers or arbitrary labels', () => {
  assert.equal(telemetry.validateSnapshot(sample()),true);
  const spot=sample();
  spot.config={...spot.config,skin:'spot',layout:null,lead:null,artLabel:null,traces:['pleth']};
  spot.values={hr:null,spo2:null,rr:null,etco2:null,temp:null};
  spot.art=null;
  spot.alarms=[];
  spot.nibp={phase:'defl',s:null,d:null,m:null,at:null,failed:false,cuff:90};
  assert.equal(telemetry.validateSnapshot(spot),true);
  const bad=[
    {...sample(),caseId:'case'},
    {...sample(),values:{...sample().values,hr:Infinity}},
    {...sample(),nibp:{...sample().nibp,cuff:230}},
    {...sample(),nibp:{...sample().nibp,at:Number.MAX_SAFE_INTEGER}},
    {...sample(),art:{...sample().art,label:'Unlisted'}},
    {...sample(),config:{...sample().config,traces:['ecg','ecg']}},
    {...sample(),config:{...sample().config,skin:'Unlisted'}},
    {...sample(),alarms:[{code:'Unlisted',priority:'lo'}]},
    {...sample(),audio:{...sample().audio,muted:1}},
  ];
  for (const snapshot of bad) assert.equal(telemetry.validateSnapshot(snapshot),false);
  assert.equal(telemetry.validMonitorPacket({seq:1,snapshot:sample(),id:crypto.randomUUID()}),false);
  assert.equal(telemetry.validMonitorPacket({seq:0,snapshot:sample()}),false);
});

test('coalesces repeated measurements, permits timely events and maintains freshness by heartbeat', () => {
  const snapshot=sample(), previous=telemetry.mark(snapshot,0);
  assert.equal(telemetry.canSend(null,previous),true);
  assert.equal(telemetry.sendInterval(previous,telemetry.mark(snapshot,1)),1000);
  assert.equal(telemetry.canSend(previous,telemetry.mark(snapshot,999)),false);
  assert.equal(telemetry.canSend(previous,telemetry.mark(snapshot,1000)),true);
  snapshot.values.hr=83;
  assert.equal(telemetry.canSend(previous,telemetry.mark(snapshot,499)),false);
  assert.equal(telemetry.canSend(previous,telemetry.mark(snapshot,500)),true);
  snapshot.nibp={...snapshot.nibp,phase:'infl',cuff:42};
  assert.equal(telemetry.canSend(previous,telemetry.mark(snapshot,199)),false);
  assert.equal(telemetry.canSend(previous,telemetry.mark(snapshot,200)),true);
});

test('measurement metadata is optional, validated and relayed on the change cadence',()=>{
  const snapshot=sample(), previous=telemetry.mark(snapshot,0);
  snapshot.values.rr=null;
  Object.assign(snapshot.config,{isch:'post',respOff:true,tempOff:false,nibpOff:false,capnographyRate:14});
  assert.ok(telemetry.validateSnapshot(snapshot));
  assert.equal(telemetry.sendInterval(previous,telemetry.mark(snapshot,200)),200);
  for(const config of [{isch:'unknown'},{respOff:1},{capnographyRate:151},
    {traces:['ecg','resp']},{traces:{includes:false}}]){
    assert.equal(telemetry.validateSnapshot({...snapshot,config:{...snapshot.config,...config}}),false);
  }
});

test('registry rejects stale sequences and epochs, preserves device identity across reconnects', () => {
  const registry=new Map();
  const id=crypto.randomUUID(), connection=crypto.randomUUID();
  const old={id,connection,startedAt:10,sentAt:20,seq:4,snapshot:sample()};
  assert.equal(telemetry.updateRegistry(registry,old,0),true);
  assert.equal(telemetry.updateRegistry(registry,{...old,seq:3},200),false);
  assert.equal(telemetry.freshDevices(registry,2999).length,1);
  assert.equal(telemetry.freshDevices(registry,3000).length,0);
  assert.equal(telemetry.removeDevice(registry,old),true);
  assert.equal(telemetry.updateRegistry(registry,{...old,seq:5},3100),false);
  const fresh={...old,connection:crypto.randomUUID(),startedAt:11,seq:1};
  assert.equal(telemetry.updateRegistry(registry,fresh,3200),true);
  assert.equal(telemetry.updateRegistry(registry,{...old,seq:6},3300),false);
  assert.equal(telemetry.removeDevice(registry,old),false);
  assert.equal(telemetry.freshDevices(registry,3300)[0].connection,fresh.connection);
  assert.equal(telemetry.updateRegistry(registry,{...fresh,connection:crypto.randomUUID()},3300),false);
});

test('delayed frames cannot refresh the device beyond the server sample lifetime', () => {
  const registry=new Map();
  const packet={id:crypto.randomUUID(),connection:crypto.randomUUID(),startedAt:5000,sentAt:6000,seq:1,snapshot:sample()};
  assert.equal(telemetry.updateRegistry(registry,packet,1000,9000),false);
  assert.equal(telemetry.updateRegistry(registry,{...packet,sentAt:Number.MAX_SAFE_INTEGER},1000,8000),false);
  assert.equal(telemetry.updateRegistry(registry,packet,1000,8000),true);
  assert.equal(telemetry.freshDevices(registry,1999).length,1);
  assert.equal(telemetry.freshDevices(registry,2000).length,0);
});

// Stub the runtime superclass while exercising the actual Worker route and Session code.
const workerURL = new URL('../src/worker.js',import.meta.url);
const workerSource = readFileSync(workerURL,'utf8')
  .replace('import { DurableObject } from "cloudflare:workers";','class DurableObject {}')
  .replace(/((?:from|import) )"(\.{1,2}\/[^"\r\n]+)"/g,(_,prefix,path)=>prefix+JSON.stringify(new URL(path,workerURL).href));
const {default:worker, Session} = await import('data:text/javascript;base64,'+Buffer.from(workerSource).toString('base64'));

const socket = role => ({
  role, readyState:1, seen:[], attachment:null,
  send(value){ this.seen.push(JSON.parse(value)); },
  deserializeAttachment(){ return this.attachment; },
  serializeAttachment(value){ this.attachment=value; }
});

test('Durable Object bounds input and relays telemetry only to its own regia connections', async () => {
  const monitor=socket('monitor'), instructor=socket('regia'), second=socket('regia');
  const outsider=socket('regia'), vent=socket('vent'), otherMonitor=socket('monitor');
  const peers=[monitor,instructor,second,vent,otherMonitor];
  const state={hr:80,rev:1000};
  const stored=new Map([['state',state],['clock',null]]), reads=[], writes=[];
  const ctx={
    id:{toString:()=> 'synthetic-room'},
    getTags:peer => [peer.role],
    getWebSockets:role => peers.filter(peer => !role || role === peer.role),
    blockConcurrencyWhile:fn=>fn(),
    storage:{
      async get(key){ reads.push(key); return stored.get(key); },
      async put(entries){
        for(const [key,value] of Object.entries(entries)){
          writes.push(key);
          stored.set(key,value);
        }
      }
    }
  };
  const session=Object.assign(Object.create(Session.prototype),{ctx});
  const id=crypto.randomUUID();
  monitor.attachment=session.monitorAttachment(id);
  const collision=session.monitorAttachment(id);
  assert.equal(monitor.attachment.id,id);
  assert.notEqual(collision.id,id);
  assert.notEqual(collision.connection,monitor.attachment.connection);
  const message=(seq,snapshot=sample())=>JSON.stringify({t:'telemetry',data:{seq,snapshot}});
  await session.webSocketMessage(vent,message(1));
  await session.webSocketMessage(instructor,message(1));
  await session.webSocketMessage(monitor,message(1,{...sample(),leak:'forbidden field'}));
  await session.webSocketMessage(monitor,message(1)+' '.repeat(telemetry.MAX_MESSAGE_BYTES));
  await session.webSocketMessage(otherMonitor,message(1)); // socket from before this version
  assert.deepEqual(instructor.seen,[]);
  assert.deepEqual(reads,[]);
  await session.webSocketMessage(monitor,message(1));
  await session.webSocketMessage(monitor,message(2));
  monitor.attachment.last.at-=1100;
  await session.webSocketMessage(monitor,message(1));
  await session.webSocketMessage(monitor,message(3));
  const relayed=instructor.seen.filter(packet=>packet.t==='telemetry');
  assert.deepEqual(relayed.map(packet=>packet.data.seq),[1,3]);
  assert.deepEqual(second.seen,instructor.seen);
  assert.deepEqual(outsider.seen,[]);
  assert.deepEqual(vent.seen,[]);
  assert.deepEqual(otherMonitor.seen,[]);
  assert.equal(relayed[0].data.id,id);
  assert.ok(telemetry.isTime(relayed[0].data.sentAt));
  assert.equal('snapshot' in monitor.attachment,false);
  await session.endConnection(monitor);
  const offline=instructor.seen.find(packet=>packet.t==='telemetry-offline');
  assert.equal(offline.data.id,id);
  assert.equal(offline.data.connection,relayed[0].data.connection);
  assert.ok(instructor.seen.some(packet=>packet.t==='history-recent'));
  assert.equal(vent.seen.some(packet=>packet.t.startsWith('history-')),false);
  assert.equal(otherMonitor.seen.some(packet=>packet.t.startsWith('history-')),false);
  assert.ok(writes.length>0&&writes.every(key=>key.startsWith('history:')));
  assert.equal(reads.includes('clock'),false);
  assert.equal(stored.get('state'),state);
  assert.equal(stored.get('clock'),null);
  monitor.readyState=3;
  const reconnect=session.monitorAttachment(id);
  assert.equal(reconnect.id,id);
  assert.ok(reconnect.startedAt>monitor.attachment.startedAt);
});

function tenantEnv(role,id) {
  const names=[];
  return {names,env:{
    DB:{
      batch:async()=>{},
      prepare(sql){
        return {
          all:async()=>({results:[{name:'email'}]}),
          bind(){ return this; },
          async first(){
            if(sql.startsWith('SELECT * FROM sessions')) return {role,user_id:'synthetic-user',expires:Date.now()+1000};
            return {id,slug:id,role,active:1,uact:1};
          },
        };
      },
    },
    SESSION:{
      idFromName(name){ names.push(name); return name; },
      get(){ return {fetch:async()=>new Response('routed')}; },
    },
  }};
}
function upgrade(code,role,opts={}){
  const origin='https://simtact.local';
  const headers={Upgrade:'websocket',Origin:opts.origin||origin};
  if(opts.auth!==false) headers.Cookie='sm_sess='+'0'.repeat(64);
  if(opts.demo&&role==='regia'&&opts.key) headers['Sec-WebSocket-Protocol']='simtact.v1, simtact.key.'+opts.key;
  return new Request(origin+'/ws/'+code+'?role='+role+(opts.demo?'&demo=1':''),{headers});
}

test('existing WebSocket route authorizes instructor roles and namespaces each tenant and code', async () => {
  const a=tenantEnv('formatore','alpha'), b=tenantEnv('admin','beta'), monitor=tenantEnv('dispositivo','alpha');
  for(const [fixture,request] of [
    [a,upgrade('1234','regia')], [a,upgrade('1235','regia')], [b,upgrade('1234','regia')],
    [monitor,upgrade('1234','monitor')], [b,upgrade('1234','regia',{auth:false,demo:true,key:'a'.repeat(64)})],
  ]) assert.equal((await worker.fetch(request,fixture.env)).status,200);
  assert.deepEqual(a.names,['t-alpha-1234','t-alpha-1235']);
  assert.deepEqual(b.names,['t-beta-1234','demo-1234']);
  assert.deepEqual(monitor.names,['t-alpha-1234']);
  assert.equal((await worker.fetch(upgrade('1234','regia'),monitor.env)).status,403);
  assert.equal((await worker.fetch(upgrade('1234','regia',{auth:false}),a.env)).status,401);
  assert.equal((await worker.fetch(upgrade('1234','regia',{auth:false,demo:true}),a.env)).status,403);
  assert.equal((await worker.fetch(upgrade('1234','regia',{origin:'https://other.invalid'}),a.env)).status,403);
  assert.deepEqual(a.names,['t-alpha-1234','t-alpha-1235']);
  assert.deepEqual(monitor.names,['t-alpha-1234']);
});
