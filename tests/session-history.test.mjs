import test from 'node:test';
import assert from 'node:assert/strict';
import {readHistoryRun} from '../src/history-storage.js';
import {SessionHistory} from '../src/session-history.js';
import {connectionEvent,monitorValues,projectionValues} from '../src/history-capture.js';
import {appendLogbook} from '../src/observer-history.js';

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

const observer={role:'observer',id:'observer-one'};
const otherObserver={role:'observer',id:'observer-two'};
const instructor={role:'regia',id:'regia'};
const requestLog=(history,action,now,actor=observer)=>history.request(action,patient,null,now,actor);

test('an unpublished ECG is sampled from the projected exercise and survives phase change and reconnect',async()=>{
  const {history,storage,disk}=controller();
  const id='00000000-0000-4000-8000-000000000104';
  const request={type:'exam-ecg',id};
  const acquire=(instance,state,now,action=request,actor=instructor)=>instance.request(action,state,null,now,actor);
  assert.equal((await acquire(history,patient,initial)).reason,'not-found');

  const started=scenario(1,2);
  const state={...started,isch:'inf',rhythm:'paced',pacerSpikes:true,
    scenario:{...started.scenario,override:{values:{hr:63}}}};
  await save(history,undefined,state,initial,'scenario',{type:'start',id:'start'});
  assert.equal((await acquire(history,state,initial+100,request,observer)).reason,'forbidden');
  assert.equal((await acquire(history,state,initial+100,{...request,id:'invalid'})).reason,'invalid');
  assert.equal((await acquire(history,state,initial+100,{...request,generation:'run-1'})).reason,'invalid');
  const acquired=await acquire(history,state,initial+100);
  const ecg={rhythm:'paced',isch:'inf',hr:63,sampledDate:initial+100,pacerSpikes:true};
  assert.equal(acquired.type,'exam-ecg');
  assert.equal(acquired.id,id);
  assert.equal(acquired.generation,'run-1');
  assert.deepEqual(acquired.ecg,ecg);
  assert.deepEqual(disk.get('state'),state);

  const changed={...state,phaseIdx:1,isch:'',hr:95,leadsOff:true,
    scenario:{...state.scenario,phaseIdx:1,override:null}};
  await save(history,state,changed,initial+200,'scenario',{type:'phase',id:'phase-2'});
  const reopened=new SessionHistory(storage,'synthetic-room');
  const reused=await acquire(reopened,changed,initial+300);
  assert.deepEqual(reused,{id,type:'exam-ecg',generation:'run-1',ecg});
  const newId='00000000-0000-4000-8000-000000000105';
  assert.equal((await acquire(reopened,changed,initial+300,{...request,id:newId})).reason,'unavailable');
  const {run:retained}=await get(reopened,'run-1');
  const [record]=retained.events.filter(row=>row.category==='diagnostics');
  assert.deepEqual(record.data,{ecgId:id,ecg});
  assert.equal(record.kind,'accepted');
  assert.equal(record.type,'ecg12');
  assert.equal(record.role,'regia');
  assert.equal(record.simulatedAt,2);
  assert.equal(core.report(retained).diagnostics.length,1);

  await save(reopened,changed,{...changed,caseId:'',scenario:null},initial+400,'scenario',{type:'end',id:'end'});
  assert.equal((await acquire(reopened,patient,initial+500)).reason,'not-found');
  assert.deepEqual(core.report((await get(reopened,'run-1')).run).diagnostics[0],record);
});

test('learning objectives persist on active and historical runs, independently of conclusions',async()=>{
  const {history,storage}=controller();
  const started=scenario(1);
  const generation='run-1';
  await save(history,undefined,started,initial,'scenario',{type:'start',id:'start'});
  const {run:original}=await get(history,generation);
  assert.equal(original.objectives,null);
  assert.equal(core.report(original).objectives,null);
  const assessment={type:'objectives',id:'objectives',generation,text:'  Condividere il piano\nValutare la risposta\u0000  '};
  assert.equal((await requestLog(history,assessment,initial+100)).reason,'forbidden');
  assert.equal((await requestLog(history,assessment,initial+100,{role:'presentation'})).reason,'forbidden');
  assert.equal((await requestLog(history,{...assessment,text:42},initial+100,instructor)).reason,'invalid');
  assert.equal((await requestLog(history,{...assessment,text:'🧪'.repeat(core.limits.maxObjectivesLength+1)},
    initial+100,instructor)).reason,'invalid');
  assert.equal((await requestLog(history,assessment,initial+101,instructor)).type,'ack');
  await history.request({type:'conclusion',id:'conclusion',generation,text:'Piano discusso'},started,null,initial+102);
  const {run:active}=await get(history,generation);
  assert.deepEqual(active.objectives,{text:'Condividere il piano\nValutare la risposta',registeredAt:initial+101});
  assert.deepEqual(active.conclusion,{text:'Piano discusso',registeredAt:initial+102});

  await save(history,started,scenario(2),initial+200,'scenario',{type:'start',id:'next-run'});
  const closedText='🧪'.repeat(core.limits.maxObjectivesLength);
  await requestLog(history,{...assessment,id:'objectives-v2',text:closedText},initial+300,instructor);
  const reopened=new SessionHistory(storage,'synthetic-room');
  assert.equal((await requestLog(reopened,assessment,initial+400,instructor)).type,'ack');
  const {run:closed}=await get(reopened,generation);
  assert.equal(closed.endedAt,initial+200);
  assert.deepEqual(closed.objectives,{text:closedText,registeredAt:initial+300});
  assert.deepEqual(core.report(closed).objectives,closed.objectives);
  assert.deepEqual(closed.conclusion,active.conclusion);
  assert.equal((await get(reopened,'run-2')).run.objectives,null);

  await requestLog(reopened,{...assessment,id:'clear-objectives',text:'\n \t'},initial+500,instructor);
  const {run:cleared}=await get(reopened,generation);
  assert.equal(cleared.objectives,null);
  assert.deepEqual(cleared.conclusion,active.conclusion);
  assert.deepEqual(cleared.events,closed.events);
});

test('logbook restricts exercise and time, preserves original and attributes append-only revisions after reconnect',async()=>{
  const {history,storage}=controller();
  const read={type:'log-get',id:'read'};
  const start=scenario(1);
  const add={type:'log-add',id:'add',generation:'run-1',event:{category:'vascular',action:'place',route:'io'}};
  assert.deepEqual(await requestLog(history,read,initial),{id:'read',type:'logbook',run:null,serverNow:initial,events:[]});
  assert.equal((await requestLog(history,{type:'list',id:'read'},initial)).reason,'forbidden');
  assert.equal((await requestLog(history,{...read,generation:'run-1'},initial)).reason,'invalid');
  assert.equal((await history.request(read,patient,null,initial)).reason,'forbidden');

  await save(history,undefined,start,initial,'scenario',{type:'start',id:'start'});
  assert.equal((await requestLog(history,{...add,observedAt:initial-1},initial+100)).reason,'invalid-time');
  assert.equal((await requestLog(history,{...add,observedAt:initial+101},initial+100)).reason,'invalid-time');
  assert.equal((await requestLog(history,{...add,event:{...add.event,patientData:{}}},initial+100)).reason,'invalid');
  const original=await requestLog(history,{...add,observedAt:initial+50},initial+100);
  assert.equal(original.logbookChanged,true);
  assert.equal(original.events.length,1);
  const [entry]=original.events;
  assert.equal(entry.observedAt,initial+50);
  assert.equal(entry.registeredAt,initial+100);
  assert.equal(entry.correlation,'none');
  assert.equal(entry.canEdit,true);
  assert.deepEqual(entry.original,{event:add.event,observedAt:initial+50});
  assert.ok(!JSON.stringify(original.events).includes('observer-one'));

  const resumed=new SessionHistory(storage,'synthetic-room');
  const replay=await requestLog(resumed,add,initial+200);
  assert.equal(replay.logbookChanged,undefined);
  assert.deepEqual(replay.events,original.events);
  assert.equal((await requestLog(resumed,read,initial+201,otherObserver)).events[0].canEdit,false);
  const correction={type:'log-correct',id:'correct',generation:'run-1',target:entry.id,expected:entry.revision,
    event:{category:'vascular',action:'place',route:'iv'}};
  assert.equal((await requestLog(resumed,correction,initial+250,otherObserver)).reason,'forbidden');
  const revised=(await requestLog(resumed,correction,initial+300,instructor)).events[0];
  assert.equal(revised.id,entry.id);
  assert.notEqual(revised.revision,entry.revision);
  assert.equal(revised.observedAt,entry.observedAt);
  assert.deepEqual(revised.original,entry.original);
  assert.deepEqual(revised.trail,[{id:revised.revision,type:'correction',role:'regia',registeredAt:initial+300,
    observedAt:entry.observedAt,event:correction.event}]);
  assert.equal((await requestLog(resumed,{...correction,id:'stale'},initial+350)).reason,'logbook-conflict');

  await save(resumed,start,{...start,caseId:''},initial+500,'scenario',{type:'end',id:'end'});
  const afterEnd=await requestLog(resumed,{...add,id:'after-end'},initial+600);
  assert.equal(afterEnd.run.endedAt,initial+500);
  assert.equal(afterEnd.events[0].observedAt,initial+500);
  assert.equal(afterEnd.events[0].registeredAt,initial+600);
  const {run}=await get(resumed,'run-1');
  assert.deepEqual(run.events.filter(row=>row.category==='logbook').map(row=>row.type),['observation','correction','observation']);
  assert.equal(core.report(run).observations.length,3);
  assert.equal(core.summary(run).eventCount,4);
  assert.ok(core.eventsCsv(run).includes(new Date(initial+50).toISOString()));

  await save(resumed,start,scenario(2),initial+700,'scenario',{type:'restart',id:'restart'});
  assert.equal((await requestLog(resumed,read,initial+800)).run.generation,'run-2');
  assert.equal((await requestLog(resumed,correction,initial+800)).reason,'stale');
});

test('accepted commands and device events keep separate metrics while confirmed pairs count once',async()=>{
  const {history}=controller();
  const start=scenario(1);
  await save(history,undefined,start,initial,'scenario',{type:'start',id:'start'});
  await save(history,start,start,initial+1_000,'resus',{type:'shock'},'resus:accepted-command');
  await history.commit(await history.observation(start,[
    {category:'resuscitation',type:'shock',kind:'observed',source:'device',role:'monitor',
      data:{deviceId:'monitor-private',energyJ:200}},
    {category:'diagnostics',type:'publish',kind:'accepted',source:'diagnostics',role:'regia',
      data:{sampleId:'lab-private',report:{result:'result-private'}}}
  ],initial+1_100));
  const add={type:'log-add',id:'shared-operation',generation:'run-1',event:{category:'defibrillation',action:'shock'},
    observedAt:initial+1_250};
  const recorded=await requestLog(history,add,initial+1_300);
  const observation=recorded.events.find(item=>item.source==='logbook');
  const official=recorded.events.find(item=>item.kind==='accepted'&&item.event.action==='shock');
  const device=recorded.events.find(item=>item.source==='device');
  assert.equal(observation.correlation,'ambiguous');
  assert.deepEqual(observation.candidates,[device.id,official.id]);
  assert.ok(!JSON.stringify(recorded.events).includes('private'));
  const {run:beforeLink}=await get(history,'run-1');
  assert.deepEqual(core.logbookCandidates(beforeLink).get(observation.id),observation.candidates);

  const another=await requestLog(history,add,initial+1_350,otherObserver);
  const second=another.events.find(item=>item.source==='logbook'&&item.id!==observation.id);
  assert.ok(second);
  const link={type:'log-link',id:'link',generation:'run-1',target:observation.id,expected:observation.revision,related:official.id};
  const unrelated=recorded.events.find(item=>item.event.category==='diagnostics');
  assert.equal((await requestLog(history,{...link,related:unrelated.id},initial+1_400)).reason,'not-related');
  const linked=await requestLog(history,link,initial+1_500);
  const effective=linked.events.find(item=>item.id===observation.id);
  assert.equal(effective.correlation,'confirmed');
  assert.equal(effective.related,official.id);
  assert.equal(effective.trail[0].type,'link');
  assert.equal((await requestLog(history,{...link,target:second.id,expected:second.revision,id:'second-link'},
    initial+1_550,otherObserver)).reason,'logbook-conflict');
  const {run}=await get(history,'run-1');
  const {resuscitation}=core.metrics(run);
  assert.equal(resuscitation.acceptedShocks,1);
  assert.equal(resuscitation.observedShocks,1);
  assert.equal(core.summary(run).eventCount,5);
  assert.equal(core.logbookGroups(run).find(item=>item.id===observation.id).confirmed,true);
  assert.equal(await history.hasOperation('resus:accepted-command'),true);

  const corrected=await requestLog(history,{type:'log-correct',id:'revise-link',generation:'run-1',target:observation.id,
    expected:effective.revision,event:{category:'assessment',action:'rosc'}},initial+1_600);
  const revision=corrected.events.find(item=>item.id===observation.id);
  assert.deepEqual(revision.trail.map(row=>row.type),['link','correction']);
  assert.equal(revision.correlation,'none');
  assert.equal(revision.related,null);
});

test('retention drops complete observation groups and leaves active trends and command receipts untouched',()=>{
  const generation='retention';
  let run=core.createRun({session:'synthetic-room',generation,startedAt:initial});
  run=core.appendTrend(run,{at:initial,stream:'canonical',values:{hr:82}});
  run=core.appendEvent(run,{registeredAt:initial,kind:'accepted',category:'resuscitation',type:'analysis',
    source:'resuscitation',role:'regia',eventKey:'accepted-analysis'});
  const log=(request,now)=>{
    const result=appendLogbook(run,{generation,...request},now,observer);
    assert.ok(result.run,result.reason);
    run=result.run;
  };
  const event={category:'help',action:'call'};
  log({type:'log-add',id:'first',event},initial+1);
  log({type:'log-correct',id:'update',target:'retention:2',expected:'retention:2',event},initial+2);
  assert.equal(run.trends[0].anchor,undefined);
  for(let index=0;index<core.limits.maxEvents&&run.dropped.priorityEvents===0;index++){
    log({type:'log-add',id:'fill-'+index,event},initial+3+index);
  }
  assert.ok(!run.events.some(row=>row.id==='retention:2'||row.data.target==='retention:2'));
  assert.equal(run.dropped.priorityEvents,2);
  assert.deepEqual(run.receipts,['accepted-analysis']);
  assert.equal(run.events.length,core.logbookGroups(run).length);
});

test('infusion adjustment candidates respect the actual journal action, drug, dose, route and time',async()=>{
  const {history}=controller();
  const start=scenario(1);
  await save(history,undefined,start,initial,'scenario',{type:'start',id:'start'});
  const therapy={drug:'epinephrine',dose:6,unit:'mcg/min',route:'iv'};
  await history.commit(await history.observation(start,{category:'therapy',type:'rate',kind:'accepted',role:'regia',
    source:'therapy',data:{...therapy,infusionId:'infusion-internal'}},initial+500));
  const {drug,...dose}=therapy;
  const add={type:'log-add',id:'observed-rate',generation:'run-1',event:{category:'infusion',action:'adjust',
    medication:drug,...dose}};
  const matching=await requestLog(history,add,initial+550);
  assert.equal(matching.events[0].correlation,'ambiguous');
  assert.equal(matching.events[1].event.action,'adjust');
  assert.equal(matching.events[0].candidates[0],matching.events[1].id);
  assert.equal(matching.events[1].event.infusionId,undefined);
  const nonmatching=await requestLog(history,{...add,id:'different-dose',event:{...add.event,dose:7}},initial+600);
  assert.equal(nonmatching.events[0].correlation,'none');
  const late=await requestLog(history,{...add,id:'different-time'},initial+16_000);
  assert.equal(late.events[0].correlation,'none');
});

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

test('restarting a traditional case archives the previous run, navigating to phase zero does not',async()=>{
  const {history}=controller();
  const first={...patient,caseId:'b-resp',phaseIdx:0,patientRevision:1};
  await save(history,{},first,initial,'edit');
  const original=(await list(history,initial+1)).active;
  const phase={...first,phaseIdx:1};
  await save(history,first,phase,initial+2,'edit');
  await save(history,phase,first,initial+3,'edit');
  assert.equal((await list(history,initial+4)).active,original);
  await save(history,first,{...first,patientRevision:2,hr:110},initial+5,'edit',{startPatient:true,hr:110});
  const meta=await list(history,initial+6);
  assert.equal(meta.runs.length,2);
  assert.notEqual(meta.active,original);
  const restarted=await get(history,meta.active,first,initial+7);
  assert.ok(!restarted.run.events.some(e=>e.type==='manual'));
  assert.equal((await get(history,original,first,initial+7)).run.endedAt,initial+5);
});
