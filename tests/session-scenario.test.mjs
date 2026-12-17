import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/scenario-examples.js';
import {applySessionEdit,issueDisease,issueResuscitation,issueTherapy,pausePhysiology,tickPhysiology}
  from '../src/session-physiology.js';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {issueScenario,scenarioVitals} from '../src/session-scenario.js';

const owner='instructor';
const epoch=400_000;
const starter={pz:'ADULTO',caseId:'',hr:75,sys:117,dia:75,rhythm:'sinus',drive:14,rr:14,spo2:97,etco2:36,vlink:true,trk:{}};
const media='m000000000000000000000001';
const defined={
  titolo:'Sessione sintetica',monitor:'icu',media:[media],
  diseaseScenario:{version:1,mode:'hybrid',initial:{profile:'hemorrhage',progression:true},patient:{
    metabolism:{lactate:6,bicarbonate:16,paco2:36,hemoglobin:10},
    respiration:{fio2:0.35},weight:70,
    therapies:[{type:'dose',drug:'crystalloid',dose:250,unit:'mL',route:'iv'}]
  }},
  fasi:[{nome:'Ingresso',stato:{hr:75,sys:117,dia:75}},
    {nome:'Controllo',mostra:media,nibp:true,stato:{hr:190,sys:220,dia:150,temp10:381},diseaseAction:{type:'control'}},
    {nome:'Pausa',stato:{},physiologyAction:{type:'pause'}},
    {nome:'Override',stato:{},physiologyAction:{type:'override',values:{spo2:71},seconds:2}},
    {nome:'Rimozione',stato:{},physiologyAction:{type:'clear-disease'}},
    {nome:'Nuovo substrato',stato:{},physiologyAction:{type:'replace-disease',config:{profile:'pulmonary-embolism'}}}]
};

function command(session,type,extra={},options={}){
  const {state,clock}=session;
  const {id=type,generation=state.scenario?.generation,phaseRevision=state.scenario?.phaseRevision,
    sender=owner,now=clock?.at??epoch,nonce='next-'+id,doc}=options;
  const address=type==='start'?{}:{generation,phaseRevision};
  return issueScenario(state,clock,{type,id,...address,...extra},sender,now,nonce,doc);
}

function begin(doc=defined,caseId='case-1'){
  const next=command({state:starter,clock:null},'start',{caseId},{doc});
  assert.ok(next.clock,next.reason);
  return next;
}

function advance(session,seconds=0.5,sender=session.clock.owner){
  for(let elapsed=0;elapsed<seconds;elapsed+=0.5){
    session=tickPhysiology(session.state,session.clock,sender,session.clock.at+500);
    assert.ok(session?.clock);
  }
  return session;
}

function resuscitate(session,type,settings={}){
  const {state,clock}=session;
  const next=issueResuscitation(state,clock,{type,run:clock.run,...settings},clock.owner,clock.at,'unused');
  assert.ok(next.clock,next.reason);
  return next;
}

test('all twenty-two built-in cases run with a stable single authority and preserve their modes',()=>{
  const cases=globalThis.SimtactScenarioExamples.cases('it');
  assert.equal(cases.length,22);
  for(const definition of cases){
    const active=advance(begin(definition,definition.id),30);
    if(definition.diseaseScenario.initial.profile==='healthy')assert.equal(active.state.disease,null);
    else assert.equal(active.state.disease.config.profile,definition.diseaseScenario.initial.profile);
    assert.equal(active.state.scenario.elapsed,30);
    assert.equal(active.state.metabolism.elapsed,30);
    assert.equal(active.state.scenario.status,'running');
    const second=command(active,'phase',{index:1},{id:'second'});
    assert.ok(second.state,second.reason);
    assert.equal(second.state.scenario.phaseIdx,1);
    assert.equal(second.clock,active.clock);
    assert.equal(second.state.metabolism,active.state.metabolism);
  }
});

test('a case seeds oxygen, acid-base, Hb and therapy without retroactively aging the metabolic pools',()=>{
  const active=begin();
  const {state,clock}=active;
  assert.deepEqual([state.hr,state.sys,state.dia],[75,117,75]);
  assert.deepEqual([state.metabolism.gas.paco2,state.metabolism.lactate.arterial,state.metabolism.oxygen.hb],[36,6,10]);
  assert.equal(state.scenario.elapsed,0);
  assert.equal(state.metabolism.elapsed,0);
  assert.equal(state.therapy.journal.length,1);
  assert.equal(state.therapy.fluidDelivered,250);
  assert.equal(state.airwaySettings.fio2,0.35);
  assert.equal(state.caseId,'case-1');
  assert.equal(tickPhysiology(state,clock,'observer',epoch+500),null);
  const bad={...defined,fasi:[{stato:{hr:75,sys:50,dia:90}}]};
  assert.deepEqual(command({state:starter,clock:null},'start',{caseId:'bad'},{doc:bad}),{reason:'unrepresentable'});
});

test('authored blood chemistry persists across scenario phases, pause and JSON restoration',()=>{
  const doc=structuredClone(defined);
  const baseline={na:130,k:5.4,cl:108,ica:1.02,glucose:2.8};
  Object.assign(doc.diseaseScenario.patient.metabolism,baseline);
  const phase=command(advance(begin(doc),4),'phase',{index:1},{id:'chemistry-phase'});
  const paused=command(phase,'pause',{}, {id:'chemistry-pause'});
  const restored=JSON.parse(JSON.stringify(paused.state));
  assert.deepEqual(Object.fromEntries(Object.keys(baseline).map(key=>[key,restored.metabolismSettings[key]])),baseline);
  const draw=issueBloodGas(restored,null,{
    type:'sample',immediate:true,id:'00000000-0000-4000-8000-000000000221'
  },phase.clock.at);
  assert.ok(draw.state,draw.reason);
  assert.deepEqual(draw.state.egaSamples[0].baseline,baseline);
  assert.equal(draw.state.egaSamples[0].issuedDate,phase.clock.at);
  assert.equal(draw.state.metabolism,restored.metabolism);
});

test('phase CAS and persistent receipts protect prior inputs; repeat publishes presentation without applying actions again',()=>{
  const active=advance(begin(),10);
  const competingVersion=active.state.scenario.phaseRevision;
  const second=command(active,'phase',{index:1,audience:'schermo'},{id:'phase-1',sender:'observer'});
  const {state,clock}=second;
  assert.equal(state.scenario.lastAction.type,'control');
  assert.equal(state.disease.source,0);
  assert.equal(clock,active.clock);
  assert.equal(state.therapy,active.state.therapy);
  assert.equal(state.metabolism,active.state.metabolism);
  assert.equal(state.hr,active.state.hr);
  assert.equal(state.sys,active.state.sys);
  assert.equal(state.temp10,381);
  assert.deepEqual(state.show,{id:media,to:'schermo',n:clock.at,source:'scenario'});
  assert.deepEqual(command(second,'phase',{index:3},{id:'competing',phaseRevision:competingVersion}),{reason:'stale'});
  assert.deepEqual(command(second,'phase',{index:1},{id:'phase-1',phaseRevision:competingVersion}),{duplicate:true});
  assert.equal(applySessionEdit(state,{caseId:'other',phaseIdx:4,hr:200},clock),null);
  const repeated=command(second,'repeat',{audience:'monitor'},{id:'replay-presentation'});
  assert.equal(repeated.state.disease,state.disease);
  assert.equal(repeated.state.scenario.lastAction,null);
  assert.equal(repeated.state.nibpReq,state.nibpReq+1);
  assert.equal(repeated.state.show.to,'monitor');
  assert.ok(repeated.state.show.n>state.show.n);
});

test('pause, temporary projected vitals, manual changes, reconnect and restart have independent effects',()=>{
  const active=advance(begin(),15);
  const paused=command(active,'phase',{index:2},{id:'pause-phase'});
  assert.equal(paused.clock,null);
  assert.equal(paused.state.scenario.status,'paused');
  assert.equal(paused.state.scenario.elapsed,active.state.scenario.elapsed);
  const resumed=command(paused,'resume',{}, {id:'resume',sender:'other',now:epoch+60_000});
  assert.equal(resumed.clock.owner,'other');
  const override=command(resumed,'phase',{index:3},{id:'override'});
  assert.equal(scenarioVitals(override.state).spo2,71);
  assert.notEqual(override.state.spo2,71);
  assert.equal(advance(override,2).state.scenario.override,null);
  const manual=applySessionEdit(override.state,{sys:115,dia:75},override.clock);
  assert.equal(manual.clock,null);
  assert.equal(manual.state.scenario.status,'manual');
  assert.equal(manual.state.scenario.override,null);
  const restored=command(manual,'resume',{}, {id:'manual-resume',now:epoch+120_000});
  assert.deepEqual(restored.state.metabolism,manual.state.metabolism);
  assert.deepEqual([restored.state.sys,restored.state.dia],[115,75]);
  const disconnected={state:pausePhysiology(restored.state),clock:null};
  assert.equal(disconnected.state.scenario.status,'paused');
  const reset=command(disconnected,'restart',{}, {id:'restart',sender:'other',now:epoch+180_000});
  assert.equal(reset.state.scenario.phaseIdx,0);
  assert.equal(reset.state.scenario.elapsed,0);
  assert.equal(reset.state.metabolism.elapsed,0);
  assert.equal(reset.state.therapy.journal.length,1);
  assert.equal(reset.state.disease.source,1);
  assert.notEqual(reset.state.scenario.generation,restored.state.scenario.generation);
  assert.deepEqual(command(reset,'restart',{}, {id:'restart',generation:restored.state.scenario.generation}),{duplicate:true});
  const ended=command(reset,'end');
  assert.equal(ended.state.caseId,'');
  assert.equal(ended.state.scenario,null);
  assert.equal(ended.state.metabolism,null);
  assert.equal(ended.state.therapy,null);
  assert.equal(ended.clock,null);
});

test('live temporary changes preserve the model and reject stale edits; they can end early or expire',()=>{
  const active=advance(begin(),2);
  const invalid=command(active,'override',{seconds:30,values:{sys:55,dia:95}});
  assert.deepEqual(invalid,{reason:'invalid'});
  const changed=command(active,'override',{seconds:2,values:{hr:140,spo2:50}});
  assert.equal(changed.clock,active.clock);
  assert.equal(changed.state.metabolism,active.state.metabolism);
  assert.equal(changed.state.hr,active.state.hr);
  assert.equal(scenarioVitals(changed.state).hr,140);
  assert.equal(scenarioVitals(changed.state).spo2,50);
  assert.equal(changed.state.scenario.override.expiresAt,4);
  assert.deepEqual(command(changed,'clear-override',{}, {phaseRevision:active.state.scenario.phaseRevision}),{reason:'stale'});
  const cleared=command(changed,'clear-override');
  assert.equal(cleared.state.scenario.override,null);
  assert.equal(scenarioVitals(cleared.state).hr,active.state.hr);
  assert.equal(cleared.clock,active.clock);
  assert.equal(advance(changed,2).state.scenario.override,null);
});

test('resuscitation, interventions and EGA remain valid while a scenario is authoritative',()=>{
  const active=advance(begin(),10);
  const {state,clock}=active;
  const sample={type:'sample',id:'00000000-0000-4000-8000-000000000001'};
  const drawn=issueBloodGas(state,clock,sample,clock.at);
  assert.ok(drawn.state);
  const dose=issueTherapy(drawn.state,clock,{type:'dose',id:'sim-dose',run:clock.run,drug:'atropine',dose:0.5,unit:'mg',route:'iv'},
    'observer',clock.at);
  assert.ok(dose.state,dose.reason);
  const arrested=advance(resuscitate(dose,'arrest',{rhythm:'pea',hr:55}),4);
  const withClot=command(arrested,'phase',{index:5},{id:'clot'});
  assert.equal(withClot.state.disease.config.profile,'pulmonary-embolism');
  const compressing=advance(resuscitate(withClot,'cpr',{quality:100,ventilation:100}),10);
  assert.equal(compressing.state.scenario.generation,state.scenario.generation);
  assert.ok(compressing.state.resus.substrate.obstruction>0);
  const relieved=issueDisease(compressing.state,compressing.clock,{type:'intervene',run:clock.run,
    generation:compressing.state.disease.generation,action:{type:'relieve'}},'observer',compressing.clock.at);
  assert.ok(relieved.state,relieved.reason);
  const rosc=advance(resuscitate(relieved,'rosc',{rhythm:'sinus',hr:80}),20);
  assert.equal(rosc.state.scenario.status,'running');
  assert.equal(rosc.state.disease.source,0);
  assert.equal(rosc.state.therapy.journal.length,2);
  assert.equal(rosc.state.egaSamples[0].results.lactate,drawn.state.egaSamples[0].results.lactate);
  assert.notEqual(rosc.state.egaSamples[0].issuedDate,null);
});

test('recoverable jitter advances both the scenario and metabolic and therapy clocks by server elapsed time',()=>{
  let session=begin();
  const first=session.state;
  const start=session.clock.at;
  for(const delta of [470,760,1750,520]){
    session=tickPhysiology(session.state,session.clock,owner,session.clock.at+delta);
    assert.ok(session.clock);
  }
  const {state,clock}=session;
  const seconds=(clock.at-start)/1000;
  assert.equal(seconds,3.5);
  for(const [a,b] of [[state.scenario.elapsed,first.scenario.elapsed],
    [state.metabolism.elapsed,first.metabolism.elapsed],[state.therapy.elapsed,first.therapy.elapsed]]){
    assert.ok(Math.abs(a-b-seconds)<1e-8);
  }
  const interrupted=tickPhysiology(state,clock,owner,clock.at+4000);
  assert.equal(interrupted.clock,null);
  assert.equal(interrupted.state.scenario.elapsed,state.scenario.elapsed);
  assert.equal(interrupted.state.metabolism.elapsed,state.metabolism.elapsed);
  assert.equal(interrupted.state.scenario.status,'paused');
});

test('delayed CPR tick accounts for phase boundaries and does not age during interruption',()=>{
  let session=begin();
  session=resuscitate(session,'arrest');
  const started=session.clock.at;
  session=issueResuscitation(session.state,session.clock,{type:'cpr',run:session.clock.run},owner,started+730,'unused');
  assert.ok(session.clock,session.reason);
  const tick=tickPhysiology(session.state,session.clock,owner,started+1600);
  assert.ok(tick.clock);
  const time=tick.state.resus.time;
  assert.ok(Math.abs(time.noFlow+time.lowFlow-1.6)<1e-8);
  assert.ok(Math.abs(time.compressions-0.87)<1e-8);
  assert.ok(Math.abs(tick.state.metabolism.elapsed-session.state.metabolism.elapsed-1.6)<1e-8);
  assert.ok(Math.abs(tick.state.therapy.elapsed-session.state.therapy.elapsed-1.6)<1e-8);
});

const healthyExample=()=>globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-healthy');

test('healthy adult B starts without disease and preserves the trajectory across phases and JSON reload',()=>{
  const initial=begin(healthyExample(),'copy');
  const s=initial.state;
  assert.equal(s.disease,null);
  assert.equal(s.metabolism.modelVersion,2);
  assert.equal(s.renal.urine,0);
  assert.equal(s.therapy.elapsed,0);
  assert.equal(s.spo2,97);
  assert.equal(s.airwaySettings.variability,true);
  assert.ok(Math.abs(s.metabolism.gas.pao2*0.133322368-11.81)<0.01);
  assert.ok(Math.abs(s.metabolism.gas.paco2*0.133322368-5.21)<0.01);
  const mid=advance(initial,1200);
  const review=command(JSON.parse(JSON.stringify(mid)),'phase',{index:1});
  assert.deepEqual(review.state.metabolism,mid.state.metabolism);
  const end=advance(review,2400);
  assert.equal(end.state.spo2,97);
  assert.equal(end.state.metabolism.elapsed,3600);
  assert.equal(end.state.metabolism.oxygen.debt,0);
  assert.ok(Math.abs(end.state.metabolism.gas.pao2-s.metabolism.gas.pao2)<1);
  assert.ok(end.state.renal.urine>60);
  const restart=command(end,'restart');
  assert.deepEqual(restart.state.metabolism,s.metabolism);
  assert.deepEqual(restart.state.renal,s.renal);
});

test('healthy adult copies respect manual gases and prescribed disease onset',()=>{
  const copy=healthyExample();
  Object.assign(copy.fasi[0].stato,{spo2:90,etco2:42});
  copy.diseaseScenario.patient.metabolism.paco2=53;
  copy.fasi[1].physiologyAction={type:'replace-disease',config:{profile:'hemorrhage',severity:'mild'}};
  const start=begin(copy);
  const g=start.state.metabolism.gas;
  assert.deepEqual([g.sao2,g.etco2,g.paco2],[90,42,53]);
  const next=command(advance(start,3),'phase',{index:1});
  assert.equal(next.state.disease.config.profile,'hemorrhage');
  assert.equal(next.state.metabolism.elapsed,3);
  const altered=healthyExample();
  altered.diseaseScenario.initial.progression=true;
  assert.equal(globalThis.SimtactScenario.validateCase(altered).ok,false);
});

test('a linked ventilator acts on the resting reference from the first step',()=>{
  const doc=healthyExample();
  const vent={on:true,mode:'NIV',h:174,sex:'m',fio2:40,peep:5,dps:8};
  const linked=command({state:{...starter,vent},clock:null},'start',{caseId:doc.id},{doc});
  const control=begin(doc);
  assert.deepEqual(linked.state.metabolism.gas,control.state.metabolism.gas);
  const treated=advance(linked,60).state;
  assert.equal(treated.cardioPulmonary.mechanics.fio2,0.4);
  assert.ok(treated.metabolism.gas.pao2>advance(control,60).state.metabolism.gas.pao2+10);
});

test('A2.6: advanced hemorrhage hybrid phases apply blood products once and reopen a controlled source',()=>{
  const doc=structuredClone(defined);
  doc.diseaseScenario.initial.hemorrhageModel=2;
  doc.fasi=[{nome:'Entry',stato:{hr:75,sys:117,dia:75}},
    {nome:'Control',stato:{},diseaseAction:{type:'control'}},
    {nome:'Product',stato:{},diseaseAction:{type:'transfuse',product:'rbc',ml:300,id:'phase-rbc'}},
    {nome:'Rebleed',stato:{},diseaseAction:{type:'rebleed'}}];
  let run=advance(begin(doc),10);
  run=command(run,'phase',{index:1},{id:'control'});
  assert.equal(run.state.disease.source,0);
  run=command(run,'phase',{index:2},{id:'product'});
  assert.equal(run.state.disease.hemorrhage.productJournal.length,1);
  run=command(run,'phase',{index:3},{id:'rebleed'});
  assert.equal(run.state.disease.source,1);
  run=command(run,'phase',{index:2},{id:'product-again'});
  assert.equal(run.state.disease.hemorrhage.productJournal.length,1);
});

test('A2.8: mixed hybrid scenario controls two sources separately and applies product phase once',()=>{
  const doc=structuredClone(defined);
  doc.diseaseScenario.initial={profile:'sepsis',sepsisModel:2,sepsisPhenotype:'vasoplegic',
    mixedWith:'hemorrhage',mixedSeverity:'moderate',progression:true};
  doc.fasi=[{nome:'Entry',stato:{hr:95,sys:117,dia:75}},
    {nome:'Infection',stato:{},diseaseAction:{type:'control-infection'}},
    {nome:'Bleeding',stato:{},diseaseAction:{type:'control'}},
    {nome:'Product',stato:{},diseaseAction:{type:'transfuse',product:'rbc',ml:300,id:'mixed-phase-rbc'}}];
  let run=advance(begin(doc),10);
  run=command(run,'phase',{index:1},{id:'infection'});
  assert.equal(run.state.disease.source,0);
  assert.equal(run.state.disease.secondary.source,1);
  run=command(run,'phase',{index:2},{id:'bleeding'});
  assert.equal(run.state.disease.secondary.source,0);
  run=command(run,'phase',{index:3},{id:'blood'});
  assert.equal(run.state.disease.secondary.hemorrhage.productJournal.length,1);
  run=command(run,'phase',{index:2},{id:'back'});
  run=command(run,'phase',{index:3},{id:'again'});
  assert.equal(run.state.disease.secondary.hemorrhage.productJournal.length,1);
});
