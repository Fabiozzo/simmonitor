import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';
import {applySessionEdit, startCompensation, tickCompensation} from '../src/session-physiology.js';

const load = name => readFileSync(new URL('../public/'+name, import.meta.url), 'utf8');
const app = load('index.html').split('<script>\n')[1].split('\nAppShell.init();')[0];
const patient = {hr:78, sys:125, dia:78, rhythm:'sinus', pz:'ADULTO'};

function harness(initial, {editAcks = true} = {}) {
  const sockets=[], reconnects=[];
  class Socket {
    readyState=1;
    sent=[];
    constructor(){ sockets.push(this); }
    send(data){ this.sent.push(JSON.parse(data)); }
    frame(packet){ this.onmessage({data:JSON.stringify(packet)}); }
    close(){ this.readyState=3; this.onclose(); }
  }
  class LocalChannel {
    sent=[];
    postMessage(data){ this.sent.push(data); }
  }
  const context=createContext({
    navigator:{language:'it'}, window:{addEventListener() {}}, performance:{now:()=>0},
    document:{documentElement:{},getElementById:()=>({addEventListener(){},classList:{toggle(){}}})},
    location:{protocol:'http:',host:'localhost'}, WebSocket:Socket, URLSearchParams, BroadcastChannel:LocalChannel,
    structuredClone, setInterval(){}, clearTimeout(){}, setTimeout(fn){ reconnects.push(fn); }
  });
  runInContext(load('physiology-core.js'),context);
  runInContext(app,context);
  const {Regia,Sync,Monitor,Vent}=runInContext('({Regia,Sync,Monitor,Vent})',context);
  runInContext('Store.subscribe=()=>{}',context);
  for(const name of ['build','buildTabs','buildMonitorTab','buildIntv','buildVent','renderLib','status','sync','initMedia']){
    Regia[name]=()=>{};
  }
  Regia.start('1234');
  const ws=sockets[0];
  const init=data=>sockets.at(-1).frame(editAcks?{t:'init',data,editAcks}:{t:'init',data});
  init(initial);
  return {Regia,Sync,Monitor,Vent,ws,reconnect(data){ ws.close(); reconnects.shift()(); init(data); return sockets.at(-1); }};
}

function scenario(){
  const {state,clock}=startCompensation(patient,{inputs:{}},'owner',1000,'run');
  const changed=applySessionEdit(state,{hemo:{linked:true,volumeDelta:-30}},clock,true);
  const tick=tickCompensation(changed.state,changed.clock,'owner',1500);
  return {initial:{...changed.state,rev:1001},tick:{...tick.state,rev:1002},clock:tick.clock};
}

test('an in-flight physiological tick preserves manual takeover until acknowledgement',()=>{
  const {initial,tick,clock}=scenario();
  const {Regia,Sync,ws}=harness(initial);
  ws.frame({t:'hemo-owner',data:'run'});
  Regia.set({hr:122});
  const command=ws.sent.at(-1);
  assert.equal(Regia.s.hr,122);
  ws.frame({t:'state',data:tick});
  assert.equal(Regia.s.hr,122);
  assert.equal(Regia.s.hemo.autonomic,undefined);
  assert.equal(Regia.s.rev,1002);
  assert.equal(Regia.s.sys,tick.sys);
  const result=applySessionEdit(tick,command.data,clock);
  ws.frame({t:'state',data:{...result.state,rev:1003},ack:command.editId});
  assert.equal(Regia.s.hr,122);
  assert.equal(Regia.s.hemo.autonomic,undefined);
  assert.equal(Sync.hemoOwner,null);
  assert.equal(tickCompensation(result.state,result.clock,'owner',2000),null);
});

test('older local acknowledgements preserve newer edits while unrelated server fields advance',()=>{
  const {initial,tick,clock}=scenario();
  const {Regia,ws}=harness(initial);
  Regia.set({spo2:90});
  const first=ws.sent.at(-1);
  Regia.set({spo2:88});
  const second=ws.sent.at(-1);
  Regia.set({rr:19});
  const third=ws.sent.at(-1);
  const result1=applySessionEdit(tick,first.data,clock);
  ws.frame({t:'state',data:{...result1.state,rev:1003},ack:first.editId});
  assert.equal(Regia.s.spo2,88);
  assert.equal(Regia.s.rr,19);
  assert.equal(Regia.s.sys,tick.sys);
  const result2=applySessionEdit(result1.state,second.data,clock);
  const server2={...result2.state,rev:1004};
  ws.frame({t:'state',data:server2,ack:second.editId});
  const result3=applySessionEdit(result2.state,third.data,clock);
  ws.frame({t:'state',data:{...result3.state,rev:1005},ack:third.editId});
  assert.equal(Regia.s.rr,19);
  ws.frame({t:'state',data:{...result3.state,spo2:85,rev:1006}});
  assert.equal(Regia.s.spo2,85);
  ws.frame({t:'state',data:server2});
  assert.equal(Regia.s.spo2,85);
  assert.equal(Regia.s.rev,1006);
});

test('trend deletions remain pending and do not erase unrelated per-parameter trends',()=>{
  const {initial,tick,clock}=scenario();
  const {Regia,ws}=harness({...initial,trk:{hr:0,rr:30}});
  Regia.set({rr:19});
  const command=ws.sent.at(-1);
  assert.equal(command.data.trk.rr,null);
  ws.frame({t:'state',data:{...tick,trk:{hr:0,rr:30,spo2:50}}});
  assert.deepEqual({...Regia.s.trk},{hr:0,spo2:50});
  const result=applySessionEdit({...tick,trk:{hr:0,rr:30,spo2:50}},command.data,clock);
  ws.frame({t:'state',data:{...result.state,rev:1003},ack:command.editId});
  assert.deepEqual({...Regia.s.trk},{hr:0,spo2:50});
});

test('stale states cannot revoke clock ownership and delayed owner messages cannot recover it',()=>{
  const {initial,tick}=scenario();
  const {Regia,Sync,ws}=harness(initial);
  ws.frame({t:'hemo-owner',data:'run'});
  assert.equal(Sync.hemoOwner,'run');
  ws.frame({t:'state',data:tick});
  ws.frame({t:'state',data:{...patient,rev:initial.rev}});
  assert.equal(Regia.s.rev,tick.rev);
  assert.equal(Sync.hemoOwner,'run');
  ws.frame({t:'state',data:{...patient,rev:tick.rev+1}});
  ws.frame({t:'hemo-owner',data:'run'});
  assert.equal(Sync.hemoOwner,null);
});

test('a late acknowledgement clears its overlay against the latest committed revision',()=>{
  const {initial,tick}=scenario();
  const {Regia,Sync,ws}=harness(initial);
  ws.frame({t:'hemo-owner',data:'run'});
  Regia.set({spo2:88});
  const edit=ws.sent.at(-1);
  ws.frame({t:'state',data:{...tick,rev:1004,spo2:85}});
  assert.equal(Regia.s.spo2,88);
  ws.frame({t:'state',data:{...patient,rev:1003,spo2:88},ack:edit.editId});
  assert.equal(Regia.s.spo2,85);
  assert.equal(Regia.s.rev,1004);
  assert.equal(Sync.hemoOwner,'run');
});

test('returning devices prefer the server to an offline local copy at the same revision',()=>{
  const {Monitor,Vent}=harness({...patient,rev:1000});
  const monitor=Object.assign(Object.create(Monitor),{gotFirst:false,render(){},applyTargets(){}});
  const vent=Object.assign(Object.create(Vent),{adopted:false,recalc(){}});
  for(const device of [monitor,vent]){
    device.receive({...patient,hr:89,rev:1000},'init');
    device.receive({...patient,hr:92,rev:1001},'bc');
    device.receive({...patient,hr:95,rev:1001},'init');
    assert.equal(device.s.hr,95);
    device.receive({...patient,hr:96,rev:1001},'ws');
    assert.equal(device.s.hr,95);
  }
});

test('reconnect discards pending edits and adopts the new socket snapshot without replay',()=>{
  const {initial,tick}=scenario();
  const {Regia,Sync,ws,reconnect}=harness(initial);
  ws.frame({t:'state',data:tick});
  Regia.set({spo2:88});
  const next=reconnect({...patient,rev:1000,spo2:94});
  assert.equal(Regia.s.spo2,94);
  assert.equal(Regia.s.rev,1000);
  assert.equal(Sync.hemoOwner,null);
  assert.deepEqual(next.sent,[]);
  ws.frame({t:'state',data:{...initial,rev:1003}});
  next.frame({t:'state',data:{...patient,rev:1001,spo2:93}});
  assert.equal(Regia.s.spo2,93);
});

test('legacy server and disconnected local sessions retain existing control behavior',()=>{
  const {Regia,Sync,ws}=harness({...patient,rev:1000},{editAcks:false});
  Regia.set({hr:105});
  assert.equal(ws.sent.at(-1).editId,undefined);
  ws.frame({t:'state',data:{...patient,hr:105,rev:1001}});
  assert.equal(Regia.s.hr,105);
  ws.close();
  Regia.set({hr:106});
  assert.equal(Regia.s.hr,106);
  assert.equal(Sync.bc.sent.at(-1).hr,106);
});

test('therapy acknowledgements are independent of vital edits and the local channel omits the journal',()=>{
  const {Sync,ws}=harness({...patient,rev:1000});
  const results=[];
  Sync.onTherapyAck=data=>results.push(data.id);
  Sync.onTherapyRejected=data=>results.push(data.reason);
  ws.frame({t:'therapy-ack',data:{id:'bolo-1'}});
  ws.frame({t:'therapy-rejected',data:{id:'bolo-2',reason:'invalid'}});
  assert.deepEqual(results,['bolo-1','invalid']);
  const therapy={journal:[{id:'bolo-1'}]};
  Sync.send({...patient,therapy},{spo2:99,therapy});
  assert.deepEqual(ws.sent.at(-1).data,{spo2:99});
  ws.close();
  Sync.send({...patient,therapy},{});
  assert.equal(Object.hasOwn(Sync.bc.sent.at(-1),'therapy'),false);
});

test('diagnostic actions and authoritative metabolic data stay outside generic state edits',()=>{
  const {Sync,ws}=harness({...patient,rev:1000});
  const received=[];
  Sync.onEgaResult=(data,status)=>received.push([data.id,status]);
  ws.frame({t:'ega-ack',data:{id:'sample-1',type:'sample'}});
  ws.frame({t:'ega-rejected',data:{id:'sample-2',type:'publish',reason:'unavailable'}});
  assert.deepEqual(received,[['sample-1','ega-ack'],['sample-2','ega-rejected']]);
  const authoritative={metabolism:{version:1},metabolismSettings:{hemoglobin:8},egaSamples:[{id:'sample-1'}],
    pulseOxUsable:false,show:{id:'sample-1',report:{id:'sample-1'}}};
  Sync.send({...patient,...authoritative},{...authoritative,spo2:88});
  assert.deepEqual(ws.sent.at(-1).data,{spo2:88});
  Sync.send({...patient},{show:null});
  assert.deepEqual(ws.sent.at(-1).data,{show:null});
});

test('the Worker acknowledges committed edits only to their source socket',async()=>{
  const workerURL=new URL('../src/worker.js',import.meta.url);
  const source=readFileSync(workerURL,'utf8')
    .replace('import { DurableObject } from "cloudflare:workers";','class DurableObject {}')
    .replace(/((?:from|import) )"(\.{1,2}\/[^"\r\n]+)"/g,(_,prefix,path)=>prefix+JSON.stringify(new URL(path,workerURL).href));
  const {Session}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const socket=role=>({role,received:[],send(message){this.received.push(JSON.parse(message));},
    deserializeAttachment(){return role;}});
  const editor=socket('regia'), observer=socket('regia'), monitor=socket('monitor');
  const persisted=new Map([['state',{...patient,rev:1000}],['clock',null]]);
  const ctx={
    id:{toString:()=> 'synthetic-room'},
    getTags:peer=>[peer.role],
    getWebSockets:role=>[editor,observer,monitor].filter(peer=>!role||peer.role===role),
    blockConcurrencyWhile:fn=>fn(),
    storage:{
      async get(keys){return Array.isArray(keys)
        ?new Map(keys.filter(key=>persisted.has(key)).map(key=>[key,persisted.get(key)]))
        :persisted.get(keys);},
      async put(values){for(const [key,value] of Object.entries(values))persisted.set(key,value);},
      async setAlarm(){}
    }
  };
  const session=Object.assign(Object.create(Session.prototype),{ctx});
  await session.webSocketMessage(editor,JSON.stringify({t:'edit',editId:7,data:{hr:122}}));
  const [committed]=editor.received;
  assert.equal(committed.ack,7);
  assert.equal(committed.data.hr,122);
  assert.ok(committed.data.rev>1000);
  assert.deepEqual(persisted.get('state'),committed.data);
  assert.equal('ack' in committed.data,false);
  assert.deepEqual(observer.received.filter(packet=>packet.t==='state'),[{t:'state',data:committed.data}]);
  const monitorState=monitor.received.find(packet=>packet.t==='state');
  assert.equal(monitorState.data.hr,committed.data.hr);
  assert.equal(monitorState.data.rev,committed.data.rev);
  assert.equal(Object.hasOwn(monitorState,'ack'),false);
  assert.equal(observer.received.some(packet=>packet.t==='history-recent'),true);
  assert.equal(monitor.received.some(packet=>packet.t.startsWith('history-')),false);
  await session.webSocketMessage(observer,JSON.stringify({t:'edit',data:{spo2:90}}));
  for(const peer of [editor,observer,monitor]) {
    assert.equal('ack' in peer.received.findLast(packet=>packet.t==='state'),false);
  }
});
