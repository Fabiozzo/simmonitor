import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';

// Keep the real Session class, including the authorization boundary of its message
// handler, and provide only the transport and persistence primitives missing in Node.
const workerUrl=new URL('../src/worker.js',import.meta.url);
const source=(await readFile(workerUrl,'utf8'))
  .replace('import { DurableObject } from "cloudflare:workers";','class DurableObject {}')
  .replace(/((?:from|import) )"(\.{1,2}\/[^"\r\n]+)"/g,
    (_,prefix,path)=>prefix+JSON.stringify(new URL(path,workerUrl).href));
const {Session}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

const requested=process.argv.slice(2).map(Number);
const durations=requested.length?requested:[30,60,120];
assert.ok(durations.every(minutes=>Number.isSafeInteger(minutes)&&minutes>=2&&minutes<=120));
let virtualNow=1_790_000_000_000;
let sequence=0;
const uuid=()=>`00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12,'0')}`;
const size=value=>Buffer.byteLength(JSON.stringify(value));
function storageCategory(key) {
  if (key==='state') return 'patient';
  if (key==='clock'||key==='ventInput'||key==='ventHold') return 'clockAndInputs';
  if (key.startsWith('history:chunk:')) return key.split(':')[3];
  if (key.startsWith('history:run:')) return 'runMetadataOrLegacy';
  if (key==='history:index') return 'historyIndex';
  return 'other';
}
const histogram=(summary,key,bytes)=>{
  const entry=summary[key]??={frames:0,bytes:0,maxBytes:0};
  entry.frames++;
  entry.bytes+=bytes;
  entry.maxBytes=Math.max(entry.maxBytes,bytes);
};
const timings=values=>{
  const sorted=values.toSorted((a,b)=>a-b);
  const percentile=value=>Number((sorted[Math.floor((sorted.length-1)*value)]??0).toFixed(3));
  return {count:sorted.length,p50Ms:percentile(0.5),p95Ms:percentile(0.95),maxMs:percentile(1)};
};

class StorageDouble {
  data=new Map();
  bytesByCategory={};
  alarmAt=null;
  counts={readCalls:0,keyReads:0,readHits:0,putCalls:0,keyWrites:0,deleteCalls:0,
    keyDeletes:0,alarmReads:0,alarmWrites:0,alarmsFired:0,writeBytes:0,stateMaxBytes:0,runMaxBytes:0};
  async get(key){
    this.counts.readCalls++;
    const keys=Array.isArray(key)?key:[key];
    this.counts.keyReads+=keys.length;
    const entries=keys.flatMap(name=>this.data.has(name)?[[name,structuredClone(this.data.get(name))]]:[]);
    this.counts.readHits+=entries.length;
    return Array.isArray(key)?new Map(entries):entries[0]?.[1];
  }
  async put(key,value){
    const values=typeof key==='string'?[[key,value]]:Object.entries(key);
    this.counts.putCalls++;
    for(const [name,item] of values){
      this.counts.keyWrites++;
      const bytes=size(item);
      this.counts.writeBytes+=bytes;
      const category=storageCategory(name);
      this.bytesByCategory[category]=(this.bytesByCategory[category]??0)+bytes;
      if(name==='state')this.counts.stateMaxBytes=Math.max(this.counts.stateMaxBytes,bytes);
      if(name.startsWith('history:run:'))this.counts.runMaxBytes=Math.max(this.counts.runMaxBytes,bytes);
      this.data.set(name,structuredClone(item));
    }
  }
  async delete(keys){
    this.counts.deleteCalls++;
    for(const key of Array.isArray(keys)?keys:[keys])if(this.data.delete(key))this.counts.keyDeletes++;
  }
  async deleteAll(){await this.delete([...this.data.keys()]);}
  async transaction(work){return work(this);}
  async getAlarm(){this.counts.alarmReads++;return this.alarmAt;}
  async setAlarm(at){this.counts.alarmWrites++;this.alarmAt=at;}
}

class SocketDouble {
  readyState=1;
  latest={};
  deserializeAttachment(){return structuredClone(this.attachment);}
  serializeAttachment(value){this.attachment=structuredClone(value);}
  send(raw){
    const frame=JSON.parse(raw);
    histogram(this.stats.outbound,frame.t,Buffer.byteLength(raw));
    this.latest[frame.t]=frame;
  }
  close(){this.readyState=3;}
}
class PairDouble {
  constructor(){
    const server=new SocketDouble();
    this[0]={server};
    this[1]=server;
  }
}

const nominalPatient={hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO',temp10:370,rr:14,drive:14,
  spo2:97,etco2:35,vlink:true,co2On:true,trk:{}};
const snapshotConfig={skin:'icu',layout:null,lead:'II',co2Unit:'mmHg',traces:['ecg','pleth','resp'],
  leadsOff:false,probeOff:false,spo2Bad:false,freeze:false,artLabel:'ABP',soloMedia:false,
  rhythm:'sinus',vtPulse:false,pacerSpikes:false};
const snapshotAudio={enabled:true,silencedUntil:null,muted:false};
const cap=(value,low,high)=>Math.round(Math.max(low,Math.min(high,value)));

class Room {
  constructor(minutes,index){
    this.duration=minutes*60;
    this.name='review-room-'+index;
    this.storage=new StorageDouble();
    this.peers=[];
    this.measures={inbound:{},outbound:{},controls:[],ticks:[],telemetry:[],reconnectMs:[],upgrades:0,rehydrations:0};
    this.ctx={
      id:{toString:()=>this.name},storage:this.storage,
      blockConcurrencyWhile:work=>work(),
      getTags:peer=>[peer.role],
      getWebSockets:role=>this.peers.filter(peer=>peer.readyState===1&&(!role||peer.role===role)),
      acceptWebSocket:(peer,[role])=>{peer.role=role;peer.stats=this.measures;this.peers.push(peer);}
    };
    this.rehydrate();
    this.monitors=[];
  }
  get state(){return this.storage.data.get('state');}
  get clock(){return this.storage.data.get('clock');}
  rehydrate(){this.session=Object.assign(Object.create(Session.prototype),{ctx:this.ctx,env:{}});}

  async connect(role,deviceId){
    const query=new URLSearchParams({role,...(deviceId&&{device:deviceId})});
    const response=await this.session.fetch(new Request('https://review-room.test/ws?'+query));
    assert.equal(response.status,101);
    this.measures.upgrades++;
    return response.webSocket.server;
  }
  async close(peer){
    await this.session.webSocketClose(peer,1000);
    this.peers=this.peers.filter(candidate=>candidate!==peer);
  }
  async send(peer,type,data,extra,assertResult=true){
    const raw=JSON.stringify({t:type,data,...extra});
    histogram(this.measures.inbound,type,Buffer.byteLength(raw));
    const start=performance.now();
    await this.session.webSocketMessage(peer,raw);
    const elapsed=performance.now()-start;
    const group=type==='hemo-tick'?'ticks':type==='telemetry'?'telemetry':'controls';
    this.measures[group].push(elapsed);
    if(assertResult&&['scenario','therapy','ega'].includes(type)){
      assert.equal(peer.latest[type+'-ack']?.data.id,data.id,
        `${this.name} ${type} ${data.type} – ${JSON.stringify(peer.latest[type+'-rejected']?.data)}`);
      if(type==='ega')assert.equal(peer.latest['ega-ack'].data.type,data.type);
    }
  }
  scenario(peer,type,extra={}){
    const {generation,phaseRevision}=this.state?.scenario??{};
    return this.send(peer,'scenario',{id:uuid(),type,
      ...(type==='start'?{caseId:'sim-ex-hemorrhage'}:{generation,phaseRevision}),...extra});
  }
  async start(){
    this.owner=await this.connect('regia');
    this.assistant=await this.connect('regia');
    this.ventilator=await this.connect('vent');
    for(let i=0;i<3;i++)this.monitors.push({peer:await this.connect('monitor',uuid()),sequence:0});
    await this.send(this.owner,'seed',nominalPatient);
    await this.scenario(this.owner,'start');
    assert.ok(this.clock&&this.state.disease);
    await this.setVentilation(0);
    assert.equal(this.state.vent?.on,true);
    this.keyDose=uuid();
    await this.send(this.assistant,'therapy',{id:this.keyDose,type:'start',drug:'norepinephrine',route:'iv',
      unit:'mcg/min',dose:4,run:this.clock.run});
  }
  setVentilation(seconds){
    return this.send(this.ventilator,'evt',{k:'vent',id:uuid(),msg:'Ventilazione sintetica',
      v:{on:true,mode:'PCV+',f:18,fio2:45,dpc:12,peep:5+Math.floor(seconds/180)%2}});
  }
  async sendMonitor(measured,index){
    const {hr,sys,dia,spo2,rr,etco2,temp10,rhythm}=this.state;
    const mean=dia+(sys-dia)/3;
    const failed=measured.sequence%64===22;
    const snapshot={
      values:{hr:cap(hr+index,0,300),spo2:failed?null:cap(spo2-index,0,100),rr:cap(rr,0,80),
        etco2:cap(etco2,0,120),temp:cap(temp10,250,450)/10},
      nibp:{phase:'idle',s:null,d:null,m:null,at:null,failed:false,cuff:null},
      art:{s:cap(sys,0,300),d:cap(dia,0,300),m:cap(mean,0,300),zeroing:false,zeroAt:null},
      alarms:failed?[{code:'SpO2 bassa',priority:'hi'}]:[],audio:snapshotAudio,
      config:{...snapshotConfig,rhythm,probeOff:failed}
    };
    await this.send(measured.peer,'telemetry',{seq:++measured.sequence,snapshot});
  }
  async advance(frame){
    if(this.ended)return;
    if(this.storage.alarmAt!==null&&virtualNow>=this.storage.alarmAt){
      this.storage.counts.alarmsFired++;
      this.storage.alarmAt=null;
      await this.session.alarm();
    }
    if(frame===Math.round(this.duration*2/3)){
      // Reconstruct the Durable Object instance from persisted state and attachments.
      this.rehydrate();
      this.measures.rehydrations++;
    }
    if(frame===this.duration){
      this.pausedAt=this.state.scenario.elapsed;
      const monitor=this.monitors[1];
      this.reconnectDevice=monitor.peer.attachment.id;
      await this.close(monitor.peer);
      monitor.peer=null;
      await this.close(this.owner);
      assert.equal(this.state.scenario.status,'paused');
    }
    if(frame===this.duration+4){
      const started=performance.now();
      assert.equal(this.state.scenario.elapsed,this.pausedAt);
      this.owner=await this.connect('regia');
      this.monitors[1]={peer:await this.connect('monitor',this.reconnectDevice),sequence:0};
      assert.equal(this.monitors[1].peer.attachment.id,this.reconnectDevice);
      await this.scenario(this.owner,'resume');
      assert.equal(this.state.scenario.elapsed,this.pausedAt);
      this.measures.reconnectMs.push(performance.now()-started);
    }
    if(this.clock&&virtualNow-this.clock.at>=500)await this.send(this.owner,'hemo-tick',this.clock.run);
    if(this.clock){
      const elapsed=this.state.scenario.elapsed;
      if(elapsed===60)await this.scenario(this.assistant,'phase',{index:1});
      if(elapsed>0&&elapsed%180===0)await this.setVentilation(elapsed);
      if(elapsed%300===30){
        this.sample=uuid();
        await this.send(this.assistant,'ega',{type:'sample',id:this.sample});
      }
      if(elapsed%300===50){
        await this.send(this.assistant,'ega',{type:'publish',id:this.sample,to:'monitor'});
      }
      if(elapsed>0&&elapsed%600===0){
        await this.send(this.assistant,'therapy',{id:uuid(),type:'rate',infusionId:this.keyDose,
          dose:4+Math.floor(elapsed/600)%2,unit:'mcg/min',run:this.clock.run});
      }
      if(elapsed>0&&elapsed%900===0){
        await this.send(this.assistant,'therapy',{id:uuid(),type:'dose',drug:'crystalloid',unit:'mL',dose:50,
          route:'iv',run:this.clock.run});
        await this.send(this.assistant,'history',{type:'note',id:uuid(),category:'closed-loop',text:'Annotazione sintetica'});
      }
      for(let index=0;index<this.monitors.length;index++){
        const monitor=this.monitors[index];
        if(monitor.peer)await this.sendMonitor(monitor,index);
      }
      if(elapsed>=this.duration){
        await this.send(this.assistant,'therapy',{id:uuid(),type:'stop',infusionId:this.keyDose,run:this.clock.run});
        await this.finish();
      }
    }
  }
  async finish(){
    const {generation,elapsed}=this.state.scenario;
    this.simulatedSeconds=elapsed;
    await this.scenario(this.assistant,'end');
    await this.send(this.assistant,'history',{type:'get',id:uuid(),generation});
    const run=this.assistant.latest['history-run'].data.run;
    assert.equal(run.simulatedSeconds,this.duration);
    const relevant=run.events.filter(event=>['therapy','diagnostics','crm','disease'].includes(event.category));
    assert.ok(relevant.some(event=>event.category==='therapy'&&event.type==='start'));
    assert.ok(relevant.some(event=>event.category==='therapy'&&event.type==='stop'));
    assert.ok(relevant.some(event=>event.category==='diagnostics'&&event.type==='ready'));
    assert.equal(run.dropped.priorityEvents,0);
    assert.ok(run.trendBuckets.length>0||this.duration<300);
    assert.ok(this.measures.outbound.telemetry.frames>0);
    assert.equal(this.monitors.some(monitor=>monitor.peer.latest['history-recent']),false);
    this.retention={
      events:run.events.length,raw:run.trends.length,windows:run.trendBuckets.length,
      reportBytes:size(run),loss:run.dropped
    };
    this.ended=true;
    for(const peer of [...this.peers])await this.close(peer);
  }
  results(){
    const {controls,ticks,telemetry,reconnectMs,...wire}=this.measures;
    return {durationMinutes:this.duration/60,simulatedSeconds:this.simulatedSeconds,storage:{...this.storage.counts,bytesByCategory:this.storage.bytesByCategory},
      measuredWire:wire,retention:this.retention,
      handlerTiming:{controls:timings(controls),ticks:timings(ticks),telemetry:timings(telemetry),reconnect:timings(reconnectMs)}};
  }
}

const realDateNow=Date.now;
const RealResponse=globalThis.Response;
const realUuid=globalThis.crypto.randomUUID;
const originalPair=globalThis.WebSocketPair;
const memory={initial:process.memoryUsage(),peak:{}};
const sampleMemory=()=>{
  for(const [key,value] of Object.entries(process.memoryUsage()))memory.peak[key]=Math.max(memory.peak[key]??0,value);
};
sampleMemory();
Date.now=()=>virtualNow;
globalThis.crypto.randomUUID=uuid;
globalThis.WebSocketPair=PairDouble;
globalThis.Response=class extends RealResponse {
  constructor(body,options){
    const upgrade=options?.status===101;
    super(body,upgrade?{...options,status:200}:options);
    if(upgrade){
      Object.defineProperty(this,'status',{value:101});
      this.webSocket=options.webSocket;
    }
  }
};

const startedAt=performance.now();
const cpu=process.cpuUsage();
try {
  const rooms=durations.map((minutes,index)=>new Room(minutes,index));
  for(const room of rooms)await room.start();
  const frames=Math.max(...durations)*120;
  for(let frame=1;frame<=frames+18;frame++){
    virtualNow+=500;
    // At each virtual time, let outstanding work in different session objects interleave.
    await Promise.all(rooms.map(room=>room.advance(frame)));
    if(frame%120===0)sampleMemory();
    if(rooms.every(room=>room.ended))break;
  }
  assert.ok(rooms.every(room=>room.ended));
  sampleMemory();
  const {user,system}=process.cpuUsage(cpu);
  console.log(JSON.stringify({version:1,measurement:'node-in-memory-worker-session',
    node:process.version,platform:process.platform,arch:process.arch,
    wallMs:Math.round(performance.now()-startedAt),userCpuMs:Math.round(user/1000),
    systemCpuMs:Math.round(system/1000),memory,rooms:rooms.map(room=>room.results())},null,2));
} finally {
  Date.now=realDateNow;
  globalThis.crypto.randomUUID=realUuid;
  globalThis.Response=RealResponse;
  globalThis.WebSocketPair=originalPair;
}
