import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {cp,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';

const baseline=process.env.SIMTACT_BASELINE_WORKER;
const egaBaseline=process.env.SIMTACT_EGA_BASELINE_WORKER;
const observerBaseline=process.env.SIMTACT_OBSERVER_BASELINE_WORKER;
const debriefBaseline=process.env.SIMTACT_DEBRIEF_BASELINE_WORKER;
const origin='https://demo-upgrade.simtact.test';

async function bundle(entry) {
  const {outputFiles}=await build({entryPoints:[entry],bundle:true,format:'esm',external:['cloudflare:workers'],write:false});
  return outputFiles[0].text;
}

function runtime(script,persist) {
  return new Miniflare(convertV4MiniflareOptions({
    name:'synthetic-history-upgrade',compatibilityDate:'2025-11-01',
    modules:[{type:'ESModule',path:'worker.js',contents:script}],
    durableObjects:{SESSION:{className:'Session',useSQLite:true},LIBRARY:{className:'Library',useSQLite:true}},
    resourcePersistencePath:persist,
  }));
}

async function connect(mf,room,observerKey) {
  const role=observerKey?'observer':'regia';
  const protocol=observerKey?'observer.'+observerKey:'key.'+room.key;
  const response=await mf.dispatchFetch(origin+'/ws/'+room.code+'?role='+role,{headers:{
    Upgrade:'websocket',Origin:origin,'Sec-WebSocket-Protocol':'simtact.v1, simtact.'+protocol,
  }});
  assert.equal(response.status,101);
  const ws=response.webSocket;
  const frames=[];
  ws.addEventListener('message',event=>frames.push(JSON.parse(event.data)));
  ws.accept();
  async function capture(predicate) {
    for(let i=0;i<100;i++){
      const index=frames.findIndex(predicate);
      if(index!==-1) return frames.splice(index,1)[0].data;
      await delay(20);
    }
    assert.fail('Expected frame among '+frames.map(frame=>frame.t).join(', '));
  }
  async function history(type,id,extra={}) {
    ws.send(JSON.stringify({t:'history',data:{type,id,...extra}}));
    const reply=await capture(frame=>frame.t.startsWith('history-')&&frame.data?.id===id);
    assert.equal(reply.reason,undefined);
    return reply;
  }
  const init=await capture(frame=>frame.t==='init');
  return {ws,init,history,capture};
}

test('published baseline updates in place and the untouched checkpoint can boot the baseline after interruption',
  {skip:!baseline&&'Pass the worker path from an isolated archive of 2.28-dev'},async()=>{
  const [before,after]=await Promise.all([bundle(baseline),bundle('src/worker.js')]);
  const directory=await mkdtemp(join(tmpdir(),'simtact-history-upgrade-'));
  const current=join(directory,'room');
  const checkpoint=join(directory,'before');
  let mf;
  try {
    mf=runtime(before,current);
    const response=await mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',headers:{Origin:origin,'x-sm':'1'}});
    assert.equal(response.status,201);
    const room=await response.json();
    const initial=await connect(mf,room);
    initial.ws.send(JSON.stringify({t:'seed',data:{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO'}}));
    await initial.capture(frame=>frame.t==='state'&&frame.data?.hr===78);
    const generation=(await initial.history('list','old-list')).active;
    await initial.history('note','old-note',{generation,category:'closed-loop',text:'Note from baseline'});
    const {run:old}=await initial.history('get','old-export',{generation});
    initial.ws.close(1000);
    await mf.dispose();
    mf=null;
    await cp(current,checkpoint,{recursive:true});

    mf=runtime(after,current);
    const upgraded=await connect(mf,room);
    assert.equal(upgraded.init.hr,78);
    await upgraded.history('note','new-note',{generation,category:'closed-loop',text:'Note from upgraded room'});
    upgraded.ws.close(1000);
    await mf.dispose();
    mf=runtime(after,current);
    const recovered=await connect(mf,room);
    const {run:saved}=await recovered.history('get','after-interruption',{generation});
    assert.deepEqual(saved.events.find(event=>event.note?.text==='Note from baseline'),old.events.find(event=>event.note));
    assert.ok(saved.events.some(event=>event.note?.text==='Note from upgraded room'));
    recovered.ws.close(1000);
    await mf.dispose();

    mf=runtime(before,checkpoint);
    const restored=await connect(mf,room);
    assert.equal(restored.init.hr,78);
    const {run:previous}=await restored.history('get','restored-export',{generation});
    assert.ok(previous.events.some(event=>event.note?.text==='Note from baseline'));
    assert.equal(previous.events.some(event=>event.note?.text==='Note from upgraded room'),false);
    restored.ws.close(1000);
  } finally {
    await mf?.dispose();
    await rm(directory,{force:true,recursive:true});
  }
});

test('2.29.1 reopens 2.29 blood gases unchanged and persists new sample chemistry and its provenance',
  {skip:!egaBaseline&&'Pass the worker path from an isolated archive of 2.29-dev'},async()=>{
  const [before,after]=await Promise.all([bundle(egaBaseline),bundle('src/worker.js')]);
  const directory=await mkdtemp(join(tmpdir(),'simtact-ega-upgrade-'));
  const send=(peer,t,data)=>peer.ws.send(JSON.stringify({t,data}));
  const findSample=(state,id)=>state.egaSamples?.find(sample=>sample.id===id);
  const oldReadyId=randomUUID(),oldPendingId=randomUUID(),newId=randomUUID();
  let mf;
  try {
    mf=runtime(before,directory);
    const response=await mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',headers:{Origin:origin,'x-sm':'1'}});
    assert.equal(response.status,201);
    const room=await response.json();
    const initial=await connect(mf,room);
    send(initial,'seed',{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO',rr:14,spo2:97,etco2:36});
    await initial.capture(frame=>frame.t==='state'&&frame.data?.hr===78);
    send(initial,'hemo-start',{cardiopulmonary:true,metabolism:true});
    await initial.capture(frame=>frame.t==='hemo-owner');
    send(initial,'ega',{type:'sample',id:oldPendingId});
    await initial.capture(frame=>frame.t==='ega-ack'&&frame.data?.id===oldPendingId);
    send(initial,'ega',{type:'sample',id:oldReadyId,immediate:true});
    await initial.capture(frame=>frame.t==='ega-ack'&&frame.data?.id===oldReadyId);
    send(initial,'ega',{type:'publish',id:oldReadyId,to:'schermo'});
    const oldState=await initial.capture(frame=>frame.t==='state'&&frame.data?.show?.id===oldReadyId);
    assert.equal(findSample(oldState,oldPendingId).issuedDate,null);
    assert.equal(Object.hasOwn(oldState.show.report,'baseline'),false);
    initial.ws.close(1000);
    await mf.dispose();

    mf=runtime(after,directory);
    const upgraded=await connect(mf,room);
    assert.deepEqual(upgraded.init.egaSamples,oldState.egaSamples);
    assert.deepEqual(upgraded.init.show,oldState.show);
    const settings={na:132,k:3.1,cl:108,ica:1.04,glucose:6.5};
    send(upgraded,'metabolism',{settings});
    await upgraded.capture(frame=>frame.t==='metabolism-ack');
    send(upgraded,'ega',{type:'sample',id:newId,immediate:true});
    const newState=await upgraded.capture(frame=>frame.t==='state'&&findSample(frame.data,newId));
    const result=findSample(newState,newId);
    assert.deepEqual(result.baseline,settings);
    assert.equal(result.issuedDate,result.sampledDate);
    assert.equal(result.sampledAt,result.availableAt);
    assert.equal(result.results.anionGap,132-(108+result.results.hco3));
    assert.equal(result.results.hct,3*result.results.hb);
    assert.deepEqual(newState.show,oldState.show);
    const generation=(await upgraded.history('list','ega-upgrade-history')).active;
    await upgraded.capture(frame=>frame.t==='ega-ack'&&frame.data?.id===newId);
    send(upgraded,'ega',{type:'supplement',id:newId,values:{cl:100}});
    await upgraded.capture(frame=>frame.t==='ega-ack'&&frame.data?.type==='supplement');
    upgraded.ws.close(1000);
    await mf.dispose();

    mf=runtime(after,directory);
    const recovered=await connect(mf,room);
    assert.deepEqual(recovered.init.metabolismSettings,settings);
    const saved=findSample(recovered.init,newId);
    assert.deepEqual(saved.baseline,settings);
    assert.deepEqual(saved.manual,{cl:100});
    assert.equal(saved.results.anionGap,132-(100+result.results.hco3));
    assert.deepEqual(recovered.init.show,oldState.show);
    const {run}=await recovered.history('get','ega-upgrade-export',{generation});
    const ready=run.events.find(event=>event.type==='ready'&&event.data?.sampleId===newId);
    const supplement=run.events.find(event=>event.type==='supplement'&&event.data?.sampleId===newId);
    assert.deepEqual(ready.data.baseline,settings);
    assert.equal(ready.data.results.anionGap,result.results.anionGap);
    assert.equal(supplement.data.results.anionGap,saved.results.anionGap);
    recovered.ws.close(1000);
  } finally {
    await mf?.dispose();
    await rm(directory,{force:true,recursive:true});
  }
});

test('2.30 reopens a 2.29.1 SQLite room with published EGA, then persists Observer correction and original',
  {skip:!observerBaseline&&'Pass the worker path from an isolated archive of 2.29.1-dev (a1ab3b7)'},async()=>{
  const [before,after]=await Promise.all([bundle(observerBaseline),bundle('src/worker.js')]);
  const directory=await mkdtemp(join(tmpdir(),'simtact-observer-upgrade-'));
  const send=(peer,t,data)=>peer.ws.send(JSON.stringify({t,data}));
  const sampleId=randomUUID();
  let mf;
  try {
    mf=runtime(before,directory);
    const response=await mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',headers:{Origin:origin,'x-sm':'1'}});
    assert.equal(response.status,201);
    const room=await response.json();
    const initial=await connect(mf,room);
    send(initial,'seed',{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO',rr:14,spo2:97,etco2:36});
    await initial.capture(frame=>frame.t==='state'&&frame.data?.hr===78);
    send(initial,'hemo-start',{cardiopulmonary:true,metabolism:true});
    await initial.capture(frame=>frame.t==='hemo-owner');
    const chemistry={na:132,k:3.1,cl:108,ica:1.04,glucose:6.5};
    send(initial,'metabolism',{settings:chemistry});
    await initial.capture(frame=>frame.t==='metabolism-ack');
    send(initial,'ega',{type:'sample',id:sampleId,immediate:true});
    await initial.capture(frame=>frame.t==='ega-ack'&&frame.data?.id===sampleId);
    send(initial,'ega',{type:'publish',id:sampleId,to:'schermo'});
    const published=await initial.capture(frame=>frame.t==='state'&&frame.data?.show?.id===sampleId);
    assert.deepEqual(published.show.report.baseline,chemistry);
    const generation=(await initial.history('list','baseline-generation')).active;
    await initial.history('note','baseline-note',{generation,category:'safety',text:'Annotazione 2.29.1'});
    const {run:old}=await initial.history('get','baseline-history',{generation});
    initial.ws.close(1000);
    await mf.dispose();

    mf=runtime(after,directory);
    const instructor=await connect(mf,room);
    assert.deepEqual(instructor.init.egaSamples,published.egaSamples);
    assert.deepEqual(instructor.init.show,published.show);
    send(instructor,'observer-invite',{type:'create',id:'observer-invite'});
    const {key}=await instructor.capture(frame=>frame.t==='observer-invite-ack'&&frame.data?.id==='observer-invite');
    const observer=await connect(mf,room,key);
    assert.equal(observer.init,null);
    const logbook=await observer.history('log-get','upgraded-logbook');
    assert.equal(logbook.run.generation,generation);
    assert.ok(logbook.events.some(row=>row.kind==='accepted'&&row.event.category==='diagnostics'&&row.event.action==='result'));
    assert.ok(!JSON.stringify(logbook.events).includes(sampleId));
    const event={category:'assessment',action:'check',text:'Valutazione iniziale'};
    const added=await observer.history('log-add','add-observation',{generation,event,observedAt:logbook.run.startedAt});
    const original=added.events.find(row=>row.source==='logbook');
    const correction={...event,text:'Valutazione iniziale ABCDE'};
    await observer.history('log-correct','correct-observation',{generation,target:original.id,expected:original.revision,
      event:correction});
    observer.ws.close(1000);
    instructor.ws.close(1000);
    await mf.dispose();

    mf=runtime(after,directory);
    const recovered=await connect(mf,room,key);
    const current=(await recovered.history('log-get','recovered-logbook')).events.find(row=>row.id===original.id);
    assert.deepEqual(current.event,correction);
    assert.deepEqual(current.original.event,event);
    assert.equal(current.original.observedAt,logbook.run.startedAt);
    assert.equal(current.canEdit,true);
    assert.deepEqual(current.trail.map(revision=>[revision.type,revision.role]),[['correction','observer']]);
    const owner=await connect(mf,room);
    assert.deepEqual(owner.init.show,published.show);
    const {run:saved}=await owner.history('get','recovered-history',{generation});
    assert.deepEqual(saved.events.filter(row=>row.kind==='note'||row.category==='diagnostics'),
      old.events.filter(row=>row.kind==='note'||row.category==='diagnostics'));
    assert.deepEqual(saved.events.filter(row=>row.category==='logbook').map(row=>row.type),['observation','correction']);
    recovered.ws.close(1000);
    owner.ws.close(1000);
  } finally {
    await mf?.dispose();
    await rm(directory,{force:true,recursive:true});
  }
});

test('2.31 reopens the 2.30 SQLite exercise and retains earlier notes and Observer revisions with new objectives',
  {skip:!debriefBaseline&&'Pass the worker path from an isolated archive of 2.30-dev (7b027ef)'},async()=>{
  const [before,after]=await Promise.all([bundle(debriefBaseline),bundle('src/worker.js')]);
  const directory=await mkdtemp(join(tmpdir(),'simtact-debrief-upgrade-'));
  const send=(peer,t,data)=>peer.ws.send(JSON.stringify({t,data}));
  let mf;
  try {
    mf=runtime(before,directory);
    const response=await mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',headers:{Origin:origin,'x-sm':'1'}});
    assert.equal(response.status,201);
    const room=await response.json();
    const instructor=await connect(mf,room);
    send(instructor,'seed',{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO'});
    await instructor.capture(frame=>frame.t==='state'&&frame.data?.hr===78);
    const {active:generation}=await instructor.history('list','active-history');
    await instructor.history('note','historical-note',{generation,category:'safety',text:'Annotazione 2.30'});
    await instructor.history('conclusion','historical-conclusion',{generation,text:'Conclusione 2.30'});
    send(instructor,'observer-invite',{type:'create',id:'baseline-invite'});
    const {key}=await instructor.capture(frame=>frame.t==='observer-invite-ack'&&frame.data?.id==='baseline-invite');
    const observer=await connect(mf,room,key);
    const beforeLog=await observer.history('log-get','original-logbook');
    const event={category:'help',action:'call',text:'Contatto iniziale'};
    const added=await observer.history('log-add','historical-observation',{generation,event,observedAt:beforeLog.run.startedAt});
    const original=added.events.find(row=>row.source==='logbook');
    const correction={...event,text:'Contatto e richiesta di aiuto'};
    await observer.history('log-correct','historical-correction',{generation,target:original.id,expected:original.revision,
      event:correction});
    await instructor.history('finish','finish-baseline',{generation});
    const {run:old}=await instructor.history('get','baseline-history',{generation});
    assert.ok(old.endedAt);
    assert.equal(Object.hasOwn(old,'objectives'),false);
    observer.ws.close(1000);
    instructor.ws.close(1000);
    await mf.dispose();

    mf=runtime(after,directory);
    const upgraded=await connect(mf,room);
    const {run:incoming}=await upgraded.history('get','upgraded-history',{generation});
    assert.equal(incoming.objectives,null);
    assert.deepEqual(incoming.events,old.events);
    const text='Condividere il piano\nValutare la risposta '+'🧪'.repeat(1100);
    assert.ok(Buffer.byteLength(text)>4096);
    await upgraded.history('objectives','new-objectives',{generation,text});
    const {run:written}=await upgraded.history('get','written-history',{generation});
    assert.equal(written.objectives.text,text);
    upgraded.ws.close(1000);
    await mf.dispose();

    mf=runtime(after,directory);
    const recovered=await connect(mf,room);
    const {run:saved}=await recovered.history('get','reopened-history',{generation});
    assert.deepEqual(saved.objectives,written.objectives);
    assert.deepEqual(saved.conclusion,old.conclusion);
    assert.deepEqual(saved.events,old.events);
    const recoveredObserver=await connect(mf,room,key);
    const {run,events}=await recoveredObserver.history('log-get','reopened-logbook');
    assert.equal(Object.hasOwn(run,'objectives'),false);
    const retained=events.find(row=>row.id===original.id);
    assert.deepEqual(retained.original.event,event);
    assert.deepEqual(retained.event,correction);
    assert.deepEqual(retained.trail.map(revision=>[revision.type,revision.role]),[['correction','observer']]);
    recoveredObserver.ws.close(1000);
    recovered.ws.close(1000);
  } finally {
    await mf?.dispose();
    await rm(directory,{force:true,recursive:true});
  }
});

const rollbackWorker=process.env.SIMTACT_ROLLBACK_WORKER;

test('guarded 2.15.1 refuses newer rooms and preserves a live exercise through its pending alarm',
  {skip:!rollbackWorker&&'Pass the worker prepared by scripts/rollback/prepare-2.15.1.mjs'},async()=>{
  const [current,rollback]=await Promise.all([bundle('src/worker.js'),bundle(rollbackWorker)]);
  const directory=await mkdtemp(join(tmpdir(),'simtact-guarded-rollback-'));
  let mf;
  try {
    mf=runtime(current,directory);
    const reserved=await mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',headers:{Origin:origin,'x-sm':'1'}});
    assert.equal(reserved.status,201);
    const room=await reserved.json();
    const instructor=await connect(mf,room);
    instructor.ws.send(JSON.stringify({t:'seed',data:{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO'}}));
    await instructor.capture(frame=>frame.t==='state'&&frame.data?.hr===78);
    instructor.ws.send(JSON.stringify({t:'scenario',data:{type:'start',id:'start-live',caseId:'sim-ex-hemorrhage'}}));
    await instructor.capture(frame=>frame.t==='scenario-ack'&&frame.data?.id==='start-live');
    const before=await instructor.capture(frame=>frame.t==='state'&&frame.data?.scenario?.status==='running');
    const generation=before.scenario.generation;
    await instructor.history('note','persisted-note',{generation,category:'safety',text:'Exercise before rollback'});
    await mf.dispose();

    mf=runtime(rollback,directory);
    const refused=await mf.dispatchFetch(origin+'/ws/'+room.code+'?role=regia',{headers:{Origin:origin,Upgrade:'websocket'}});
    assert.equal(refused.status,409);
    assert.deepEqual(await refused.json(),{error:'requires_newer_worker'});
    await delay(4300);
    const stillRefused=await mf.dispatchFetch(origin+'/ws/'+room.code+'?role=monitor',{headers:{Origin:origin,Upgrade:'websocket'}});
    assert.equal(stillRefused.status,409);
    await mf.dispose();

    mf=runtime(current,directory);
    const restored=await connect(mf,room);
    assert.equal(restored.init.scenario.status,'paused');
    assert.equal(restored.init.scenario.generation,generation);
    const {run}=await restored.history('get','retained',{generation});
    assert.ok(run.events.some(event=>event.note?.text==='Exercise before rollback'));
    const {phaseRevision}=restored.init.scenario;
    restored.ws.send(JSON.stringify({t:'scenario',data:{type:'resume',id:'resume-live',generation,phaseRevision}}));
    await restored.capture(frame=>frame.t==='scenario-ack'&&frame.data?.id==='resume-live');
    assert.equal((await restored.capture(frame=>frame.t==='state'&&frame.data?.scenario?.status==='running')).scenario.elapsed,
      before.scenario.elapsed);
    restored.ws.close(1000);
  } finally {
    await mf?.dispose();
    await rm(directory,{force:true,recursive:true});
  }
});

test('history capacity rejects an extra exercise over WebSocket without losing the live room',async()=>{
  const mf=runtime(await bundle('src/worker.js'));
  try {
    const reserved=await mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',headers:{Origin:origin,'x-sm':'1'}});
    assert.equal(reserved.status,201);
    const room=await reserved.json();
    const instructor=await connect(mf,room);
    const send=(t,data)=>instructor.ws.send(JSON.stringify({t,data}));
    send('seed',{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO'});
    await instructor.capture(frame=>frame.t==='state'&&frame.data?.hr===78);
    const {active:oldest}=await instructor.history('list','initial-run');
    const start=id=>send('scenario',{type:'start',id,caseId:'sim-ex-hemorrhage'});
    for(let index=0;index<14;index++){
      start('start-'+index);
      const {scenario}=await instructor.capture(frame=>frame.t==='state'&&frame.data?.scenario?.status==='running');
      send('scenario',{type:'end',id:'end-'+index,generation:scenario.generation,phaseRevision:scenario.phaseRevision});
      await instructor.capture(frame=>frame.t==='scenario-ack'&&frame.data?.id==='end-'+index);
    }
    const full=await instructor.history('list','at-capacity');
    assert.equal(full.runs.length,15);
    assert.ok(full.runs.some(run=>run.generation===oldest));
    start('over-capacity');
    assert.equal((await instructor.capture(frame=>frame.t==='scenario-rejected'&&frame.data?.id==='over-capacity')).reason,'history-capacity');
    const snapshot=await instructor.history('get','export-oldest',{generation:oldest});
    assert.equal(snapshot.run.generation,oldest);
    await instructor.history('delete','remove-oldest',{generation:oldest});
    start('after-removal');
    await instructor.capture(frame=>frame.t==='scenario-ack'&&frame.data?.id==='after-removal');
    instructor.ws.close(1000);
  } finally { await mf.dispose(); }
});
