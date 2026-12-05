import test from 'node:test';
import assert from 'node:assert/strict';
import {readHistoryRun} from '../src/history-storage.js';
import {SessionHistory} from '../src/session-history.js';
import {connectionEvent,monitorValues,projectionValues} from '../src/history-capture.js';

const core=globalThis.SimtactEvents;
const initial=200_000;
const patient={pz:'ADULTO',caseId:'',hr:75,sys:117,dia:75,spo2:97,rr:14,etco2:36,temp10:370};
const monitor={values:{hr:79,spo2:96,rr:15,etco2:5.2,temp:37},config:{co2Unit:'kPa'},art:null,
  nibp:{phase:'idle',failed:true,s:133,d:47,m:72}};

function controller(){
  const disk=new Map();
  const storage={
    async get(key){
      if (Array.isArray(key)) return new Map(key.filter(name=>disk.has(name)).map(name=>[name,structuredClone(disk.get(name))]));
      return structuredClone(disk.get(key));
    },
    async put(values){for(const [key,value] of Object.entries(values))disk.set(key,structuredClone(value));},
    async delete(keys){for(const key of keys)disk.delete(key);},
    async transaction(fn){return fn(this);}
  };
  return {history:new SessionHistory(storage,'synthetic-room'),storage,disk};
}

async function save(history,before,after,now,type='hemo-tick',command={},eventKey) {
  return history.commit(await history.stateChange(before,after,{type,command,eventKey},now),{state:after});
}

const get=(history,generation,state=patient,now=initial)=>history.request({type:'get',generation},state,null,now);
const list=(history,now)=>history.request({type:'list'},patient,null,now);

function scenario(index,elapsed=0) {
  return {...patient,caseId:'case-'+index,phaseIdx:0,scenario:{mode:'hybrid',generation:'run-'+index,
    caseId:'case-'+index,status:'running',elapsed},scenarioPlan:{definition:{titolo:'Esercitazione sintetica'}}};
}

test('manual runs preserve role and wall time, notes survive reload and deletions stay scoped',async()=>{
  const {history,storage,disk}=controller();
  await history.commit(await history.observation(undefined,connectionEvent('regia','connected','one'),initial));
  await save(history,{},patient,initial+10,'seed');
  await save(history,patient,{...patient,sys:101},initial+500,'edit',{sys:101});
  const meta=await list(history,initial+700);
  const {active:generation}=meta;
  assert.equal(meta.runs[0].scenario.mode,'manual');
  const record=await get(history,generation,patient,initial+700);
  assert.ok(record.run.events.every(event=>event.simulatedAt===null));
  assert.ok(record.run.events.some(event=>event.category==='vitals'));
  assert.equal(record.run.events[0].kind,'accepted');
  assert.ok(!record.run.events.some(event=>event.type==='connected'));
  assert.equal((await history.request({type:'delete',id:'early',generation},patient,null,initial+701)).reason,'active');
  await history.request({type:'finish',id:'finish',generation},patient,null,initial+800);
  const resumed=new SessionHistory(storage,'synthetic-room');
  const note={type:'note',id:'note-1',generation,category:'closed-loop',text:'Osservazione sintetica',
    observedAt:initial+360};
  assert.equal((await resumed.request(note,patient,null,initial+900)).type,'ack');
  await resumed.request(note,patient,null,initial+950);
  const closed=(await get(resumed,generation,patient,initial+1000)).run;
  const notes=closed.events.filter(event=>event.kind==='note');
  assert.equal(notes.length,1);
  assert.equal(notes[0].note.observedAt,initial+360);
  assert.equal(notes[0].registeredAt,initial+900);
  assert.equal(Object.hasOwn(closed,'receipts'),false);
  assert.equal((await resumed.request({...note,id:'bad-time',observedAt:initial-1},patient,null,initial+1000)).reason,'invalid-time');
  await resumed.request({type:'delete',id:'delete',generation},patient,null,initial+1001);
  assert.equal((await get(resumed,generation,patient,initial+1002)).reason,'not-found');
  assert.ok(!disk.has('history:run:'+generation));
});

test('a training day retains fifteen runs and requires explicitly deleting one before restarting',async()=>{
  const {history,disk}=controller();
  let before=null;
  for(let index=0;index<15;index++){
    const now=initial+index*100;
    const after=scenario(index);
    await save(history,before,after,now,'scenario',{type:index?'restart':'start',id:'command-'+index});
    before=after;
  }
  const listings=await list(history,initial+1600);
  assert.equal(listings.capacity,15);
  assert.equal(listings.runs.length,15);
  assert.equal(listings.active,'run-14');
  const older=(await get(history,'run-0',before,initial+1601)).run;
  assert.deepEqual(older.events.map(event=>event.type),['start','end']);
  await assert.rejects(save(history,before,scenario(15),initial+1602,'scenario',{type:'restart',id:'at-capacity'}),/history-capacity/);
  assert.equal(disk.get('state').scenario.generation,'run-14');
  assert.equal((await list(history,initial+1603)).runs.length,15);
  assert.equal((await history.request({type:'delete',id:'delete-first',generation:'run-0'},before,null,initial+1604)).type,'ack');
  await save(history,before,scenario(15),initial+1605,'scenario',{type:'restart',id:'restart-after-export'});
  assert.equal((await list(history,initial+1606)).runs.length,15);
  const expiry=initial+1605+core.limits.maxAgeMs;
  assert.deepEqual((await list(history,expiry)).runs.map(run=>run.generation),['run-15']);
  assert.equal([...disk.keys()].filter(key=>key.startsWith('history:run:')).length,1);
});

test('connection churn creates no exercise and cannot evict intervention receipts',async()=>{
  const {history,storage,disk}=controller();
  for(let index=0;index<350;index++){
    await history.commit(await history.observation(undefined,connectionEvent('monitor','connected','cold-'+index),initial+index));
  }
  assert.equal((await list(history,initial+400)).runs.length,0);
  const state=scenario(1);
  await save(history,null,state,initial+500,'scenario',{type:'start',id:'start'});
  await save(history,state,state,initial+501,'resus',{type:'shock'},'resus:preserved');
  for(let index=0;index<350;index++){
    await history.commit(await history.observation(state,connectionEvent('monitor','connected','warm-'+index),initial+600+index));
  }
  const cold=new SessionHistory(storage,'synthetic-room');
  assert.equal(await cold.hasOperation('resus:preserved'),true);
  const {run} = await get(cold,'run-1',state,initial+1000);
  assert.ok(run.events.filter(event=>event.source==='connection').length<=32);
  assert.ok(run.events.some(event=>event.operationId==='resus:preserved'));
  assert.ok(run.dropped.events>0);
  assert.equal(disk.get('history:index').runs.length,1);
});

test('accepted operation receipts persist and identical EGA publication or airway settings do not duplicate events',async()=>{
  const {history,storage}=controller();
  const active=scenario(1);
  await save(history,null,active,initial,'scenario',{type:'start',id:'start'});
  const after={...active,resus:{phase:'arrest',time:{noFlow:0,lowFlow:0,compressions:0},
    perfusion:{compressions:0,spontaneous:0,pulmonary:0}}};
  await save(history,active,after,initial+500,'resus',{type:'shock'},'resus:operation-1');
  const cold=new SessionHistory(storage,'synthetic-room');
  assert.equal(await cold.hasOperation('resus:operation-1'),true);
  assert.equal(await cold.hasOperation('resus:operation-2'),false);
  const published={...after,show:{id:'ega-sample',to:'monitor',n:initial+520,report:{id:'ega-sample',results:{ph:7.3}}}};
  await save(history,after,published,initial+520,'ega',{type:'publish'});
  await save(history,published,{...published,show:{...published.show,n:initial+525}},initial+525,'ega',{type:'publish'});
  const withAirway={...published,airwaySettings:{bagging:true}};
  await save(history,published,withAirway,initial+529,'airway',{settings:{bagging:true}});
  await save(history,withAirway,{...withAirway},initial+530,'airway',{settings:{bagging:true}});
  const {run}=(await get(history,'run-1',withAirway,initial+531));
  assert.equal(run.events.filter(event=>event.type==='publish').length,1);
  assert.equal(run.events.filter(event=>event.type==='airway').length,1);
});

test('30, 60 and 120 simulated minutes retain early interventions, extremes and gaps with three monitors',async()=>{
  const {history,storage}=controller();
  let before=scenario(1);
  await save(history,null,before,initial,'scenario',{type:'start',id:'start'});
  const activeSegments=[1800,3600,7200];
  for(let tick=1;tick<=14_400;tick++){
    const elapsed=tick/2, now=initial+elapsed*1000;
    const override=elapsed>=1600&&elapsed<1620?{values:{sys:72,spo2:79},expiresAt:1620}:null;
    const after={...before,spo2:elapsed===50?48:97,scenario:{...before.scenario,elapsed,override},
      cardioPulmonary:{gas:{pao2:90,paco2:42},perfusion:3.7},
      metabolism:{lactate:{arterial:4.7},acidBase:{ph:7.25}}};
    if(elapsed===60){
      after.therapy={journal:[{id:'early-dose',type:'dose',drug:'crystalloid',dose:250,unit:'mL',route:'iv'}]};
      await save(history,before,after,now,'therapy',{id:'early-dose'});
    }else await save(history,before,after,now);
    if(tick%20===0){
      for(let index=1;index<=3;index++){
        const hr=elapsed===90&&index===1?null:elapsed===80&&index===2?140:70+index;
        const snapshot={...monitor,values:{...monitor.values,hr}};
        await history.commit(await history.observation(after,null,now,{id:'monitor-'+index,snapshot}));
      }
    }
    before=after;
    if(activeSegments.includes(elapsed)){
      const {run:persisted}=await readHistoryRun(storage,'run-1');
      assert.ok(persisted.trends.length<=core.limits.maxTrends);
      assert.ok(persisted.trendBuckets.length<=core.limits.maxBuckets);
      assert.equal(persisted.dropped.trends,0);
      assert.equal(persisted.dropped.priorityEvents,0);
      assert.ok(new TextEncoder().encode(JSON.stringify(persisted)).length<=core.limits.maxBytes);
      assert.ok(persisted.events.some(event=>event.data.drug==='crystalloid'));
      assert.ok(persisted.trends.some(point=>point.stream==='canonical'&&point.anchor&&point.at===initial+60_000));
      assert.ok(persisted.trendBuckets.some(bucket=>bucket.stream==='canonical'&&bucket.ranges.spo2?.[0]===48));
      assert.ok(persisted.trendBuckets.some(bucket=>bucket.deviceId==='monitor-2'&&bucket.ranges.hr?.[2]===140));
      assert.ok(persisted.trends.some(point=>point.deviceId==='monitor-1'&&point.values.hr===null&&point.boundary));
      assert.ok(persisted.trends.some(point=>point.stream==='projection'&&point.boundary&&point.values.sys===null));
      const aggregation=core.report(persisted).retention;
      assert.deepEqual(aggregation.trendResolutionsMs,elapsed===1800?[60_000]:[60_000,300_000]);
      assert.ok(aggregation.compactedTrendPoints>0);
    }
  }
  const {run:persisted}=await readHistoryRun(storage,'run-1');
  assert.ok(persisted.trends.some(point=>point.stream==='canonical'&&point.values.sys===117&&point.simulatedAt>=1600));
  assert.ok(persisted.trends.filter(point=>point.stream==='device').every(point=>point.values.sys===null));
  assert.equal(monitorValues(monitor).etco2,5.2*7.50062);
  assert.deepEqual(monitorValues({...monitor,art:{s:null,d:null,m:83,zeroing:false}}),
    {...monitorValues(monitor),map:83});
  const disconnect=connectionEvent('monitor','disconnected','connection-1','monitor-1');
  await history.commit(await history.observation(before,disconnect,initial+7_200_100));
  await history.commit(await history.observation(before,disconnect,initial+7_200_200));
  const {run:afterDisconnect}=await readHistoryRun(storage,'run-1');
  assert.ok(Object.values(afterDisconnect.trends.at(-1).values).every(value=>value===null));
  assert.equal(afterDisconnect.trends.at(-1).at,initial+7_200_100);
  assert.equal(projectionValues(before),null);
});

test('legacy history upgrades atomically, rejects future storage, and restores the pre-upgrade checkpoint',async()=>{
  const {storage,disk}=controller();
  const generation='legacy-run';
  const base=core.createRun({session:'synthetic-room',generation,scenario:{mode:'manual'},startedAt:initial});
  const run=core.appendEvent(base,{registeredAt:initial,category:'crm',type:'observation',kind:'note',
    role:'regia',source:'regia',note:{category:'closed-loop',text:'Prima della migrazione',observedAt:initial}});
  assert.equal(run.events.length,1);
  const index={active:generation,runs:[core.summary(run)],receipts:[]};
  const checkpoint=new Map([['history:index',index],['history:run:'+generation,run],['state',patient]]);
  const restore=()=>{
    disk.clear();
    for (const [key,value] of checkpoint) disk.set(key,structuredClone(value));
    return new SessionHistory(storage,'synthetic-room');
  };
  const migrated=restore();
  const edit={...patient,sys:109};
  const change=await migrated.stateChange(patient,edit,{type:'edit',command:{sys:109}},initial+500);
  const commit=storage.put;
  storage.put=async()=>{throw new Error('injected interruption');};
  await assert.rejects(migrated.commit(change,{state:edit}),/interruption/);
  assert.deepEqual(disk,checkpoint);
  storage.put=commit;
  const restarted=new SessionHistory(storage,'synthetic-room');
  await save(restarted,patient,edit,initial+500,'edit',{sys:109});
  const cold=new SessionHistory(storage,'synthetic-room');
  const current=(await get(cold,generation,edit,initial+501)).run;
  assert.equal(disk.get('state').sys,109);
  assert.deepEqual(current.events[0],run.events[0]);
  assert.ok(current.events.length>1);
  const beforeRead=structuredClone(disk);
  disk.get('history:index').storageVersion=900;
  await assert.rejects(new SessionHistory(storage,'synthetic-room').expire(initial+1000),/unsupported_history_storage/);
  assert.equal(disk.get('history:index').storageVersion,900);
  disk.set('history:index',beforeRead.get('history:index'));
  assert.deepEqual(disk,beforeRead);
  const old=restore();
  assert.deepEqual(disk,checkpoint);
  assert.deepEqual((await get(old,generation)).run,core.viewRun(run));
});
