import test from 'node:test';
import assert from 'node:assert/strict';
import {applySessionEdit,issueDisease,issueResuscitation,issueTherapy,pausePhysiology,
  requestCompensation,tickPhysiology} from '../src/session-physiology.js';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {validCaseDisease} from '../src/session-disease.js';
import {issueMetabolicSettings} from '../src/session-metabolism.js';

const startTime=450_000;
const patient={pz:'ADULTO',caseId:'',hr:75,sys:117,dia:75,rhythm:'sinus',drive:14,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const owner='instructor';
const stateVitals=({hr,sys,dia,rr,spo2,etco2})=>[hr,sys,dia,rr,spo2,etco2];
const start=(profile,config={},existing={state:patient,clock:null})=>issueDisease(existing.state,existing.clock,
  {type:'start',config:{profile,...config},run:existing.clock?.run},owner,existing.clock?.at??startTime,'disease-run');
const command=(session,type,fields={},by=owner)=>issueDisease(session.state,session.clock,
  {type,run:session.clock?.run,...(session.state.disease ? {generation:session.state.disease.generation} : {}),...fields},
  by,session.clock?.at??startTime,'ignored-run');
const intervene=(session,type,fields={})=>command(session,'intervene',{action:{type,...fields}},'other-regia');
const sampleId=i=>'00000000-0000-4000-8000-00000000000'+i;
const draw=(session,i)=>issueBloodGas(session.state,session.clock,{type:'sample',id:sampleId(i)},session.clock.at);

function tick(session,seconds=0.5){
  for(let elapsed=0;elapsed<seconds;elapsed+=0.5){
    session=tickPhysiology(session.state,session.clock,owner,session.clock.at+500);
    assert.ok(session?.clock);
  }
  return session;
}

function dose(session,drug,amount,unit='mg'){
  const {state,clock}=session;
  const medicated=issueTherapy(state,clock,{type:'dose',id:drug,drug,dose:amount,unit,route:'iv',run:clock.run},
    'other-regia',clock.at);
  assert.ok(medicated.clock,medicated.reason);
  return medicated;
}

function resuscitate(session,type,settings={}){
  const {state,clock}=session;
  const next=issueResuscitation(state,clock,{type,run:clock.run,...settings},owner,clock.at,'unused');
  assert.ok(next.clock,next.reason);
  return next;
}

test('disease activation uses existing vitals and clock, with validated role-independent commands on the current run',()=>{
  assert.deepEqual(command({state:patient,clock:null},{toString:0}),{reason:'invalid'});
  const active=start('hemorrhage',{severity:'severe',progression:true});
  assert.equal(active.acquired,true);
  assert.deepEqual(stateVitals(active.state),stateVitals(patient));
  assert.equal(active.state.metabolism.modelVersion,2);
  const passive=tick(active,8);
  assert.equal(passive.state.disease.elapsed,8);
  assert.equal(passive.state.hemo.inputs.volume,100);
  assert.ok(passive.state.hemo.autonomic.drivers.volume<60);
  assert.equal(tickPhysiology(passive.state,passive.clock,'other-regia',passive.clock.at+500),null);
  assert.deepEqual(command(passive,'intervene',{run:'old-run',action:{type:'control'}}),{reason:'stale'});
  const stopped=intervene(passive,'control');
  assert.equal(stopped.clock,passive.clock);
  assert.equal(stopped.state.disease.source,0);
  assert.equal(stopped.state.disease.hemorrhage.bloodLoss,passive.state.disease.hemorrhage.bloodLoss);
  const cleared=command(stopped,'clear');
  const replacement=command(cleared,'start',{config:{profile:'hemorrhage',progression:true}});
  assert.equal(replacement.clock,passive.clock);
  assert.notEqual(replacement.state.disease.generation,active.state.disease.generation);
  assert.deepEqual(command(replacement,'intervene',{generation:active.state.disease.generation,action:{type:'control'}}),
    {reason:'stale'});
});

test('active integrated sessions retain metabolic state, a pending EGA and therapy when selecting a disease',()=>{
  const original=requestCompensation(patient,{metabolism:true},null,owner,startTime,'existing');
  const medicated=tick(dose(original,'atropine',0.5),12);
  const sampled=draw(medicated,1);
  assert.ok(sampled.state);
  const selected=start('sepsis',{},sampled);
  assert.equal(selected.clock,sampled.clock);
  assert.equal(selected.state.therapy,sampled.state.therapy);
  assert.equal(selected.state.egaSamples,sampled.state.egaSamples);
  assert.equal(selected.state.metabolism.elapsed,sampled.state.metabolism.elapsed);
  assert.equal(selected.state.metabolism.modelVersion,2);
  assert.deepEqual(selected.state.metabolism.gas,sampled.state.metabolism.gas);
  assert.equal(selected.state.metabolism.stores.buffer,sampled.state.metabolism.stores.buffer);
});

test('hemorrhage control preserves lost mass, and crystalloids support flow while bleeding and dilution continue',()=>{
  const bleeding=tick(start('hemorrhage',{severity:'moderate',progression:true,reserve:65}),25);
  const untreated=tick(bleeding,100);
  const supported=tick(dose(bleeding,'crystalloid',950,'mL'),100);
  assert.ok(supported.state.diseaseStatus.co>untreated.state.diseaseStatus.co);
  assert.equal(supported.state.disease.source,1);
  assert.equal(supported.state.disease.hemorrhage.bloodLoss,untreated.state.disease.hemorrhage.bloodLoss);
  assert.ok(supported.state.disease.hemorrhage.redCellMass<bleeding.state.disease.hemorrhage.redCellMass);
  assert.ok(supported.state.metabolism.oxygen.hb<untreated.state.metabolism.oxygen.hb);
  const controlled=tick(intervene(supported,'control'),50);
  assert.equal(controlled.state.disease.hemorrhage.bloodLoss,supported.state.disease.hemorrhage.bloodLoss);
  assert.equal(controlled.state.disease.hemorrhage.redCellMass,supported.state.disease.hemorrhage.redCellMass);
  const edited=tick(issueMetabolicSettings(controlled.state,controlled.clock,{settings:{hemoglobin:19}}));
  const {bloodLoss,redCellMass,retainedCrystalloid}=edited.state.disease.hemorrhage;
  assert.ok(Math.abs(edited.state.metabolism.oxygen.hb-19*redCellMass/(1-bloodLoss+retainedCrystalloid))<1e-10);
});

test('previous disease duration, compensation reserve and causal lung effects stay distinguishable',()=>{
  const compensated=tick(start('hemorrhage',{severity:'severe'}),40);
  const failed=tick(start('hemorrhage',{severity:'severe',compensation:'decompensated'}),40);
  assert.ok(compensated.state.diseaseStatus.map>failed.state.diseaseStatus.map);
  assert.ok(compensated.state.hr>failed.state.hr);
  const clot=tick(start('pulmonary-embolism',{priorMinutes:30,progression:true}),35);
  const tension=tick(start('tension-pneumothorax',{severity:'severe'}),35);
  assert.ok(clot.state.hemo.autonomic.drivers.obstruction>0);
  assert.equal(clot.state.cardioPulmonary.mechanics.lungInputs.thoracicPressure,0);
  assert.equal(tension.state.hemo.autonomic.drivers.obstruction,0);
  assert.ok(tension.state.cardioPulmonary.mechanics.pleuralPressure>0);
  const recovered=tick(intervene(tension,'relieve'),25);
  assert.ok(recovered.state.cardioPulmonary.mechanics.pleuralPressure<tension.state.cardioPulmonary.mechanics.pleuralPressure);
  assert.ok(recovered.state.diseaseStatus.co>tension.state.diseaseStatus.co);
  assert.equal(recovered.state.disease.source,0);
  const existing=tick(start('tension-pneumothorax',{}, {state:{...patient,vevt:'pnx'},clock:null}),25);
  assert.equal(existing.state.cardioPulmonary.mechanics.lungInputs,undefined);
  assert.equal(existing.state.cardioPulmonary.mechanics.compliance,25);
});

test('arrest, compressions and ROSC retain disease, drug state and sample-time perfusion quality',()=>{
  const initial=tick(dose(start('hemorrhage',{severity:'moderate',progression:true}),'atropine',0.5),30);
  const arterial=draw(initial,1);
  const arrested=resuscitate(arterial,'arrest',{rhythm:'pea',hr:55,ventilation:100});
  assert.equal(draw(arrested,3).state.egaSamples.at(-1).samplingQuality,'stagnant');
  const noFlow=tick(arrested,20);
  assert.equal(noFlow.state.metabolism.oxygen.do2,0);
  assert.equal(noFlow.state.disease.hemorrhage.bloodLoss,initial.state.disease.hemorrhage.bloodLoss);
  assert.equal(noFlow.state.metabolism.samplingQuality,'stagnant');
  assert.equal(noFlow.clock.run,initial.clock.run);
  const second=draw(noFlow,2);
  const cpr=tick(resuscitate(second,'cpr',{quality:100,ventilation:100}),45);
  assert.ok(cpr.state.resus.perfusion.compressions>0);
  assert.ok(cpr.state.disease.hemorrhage.bloodLoss>initial.state.disease.hemorrhage.bloodLoss);
  const rosc=tick(resuscitate(cpr,'rosc',{rhythm:'sinus',hr:80}),30);
  assert.ok(rosc.state.resus.perfusion.spontaneous>0);
  const handoff=requestCompensation(rosc.state,{metabolism:true},rosc.clock,owner,rosc.clock.at,'handoff');
  assert.ok(handoff.state,handoff.reason);
  assert.strictEqual(handoff.state.metabolism,rosc.state.metabolism);
  assert.strictEqual(handoff.state.therapy,rosc.state.therapy);
  assert.strictEqual(handoff.state.disease,rosc.state.disease);
  assert.deepEqual(stateVitals(handoff.state),stateVitals(rosc.state));
  assert.equal(handoff.state.egaSamples[1].samplingQuality,'stagnant');
  assert.deepEqual(handoff.state.egaSamples[1].results,second.state.egaSamples[1].results);
  assert.ok(handoff.state.egaSamples.every(sample=>sample.issuedDate!==null));
});

test('reconnect preserves pathology, manual override freezes it, and authored cases retain their authority',()=>{
  const active=tick(start('sepsis',{progression:true}),60);
  const paused=pausePhysiology(active.state);
  const resumed=requestCompensation(paused,{metabolism:true},null,owner,active.clock.at+9000,'resumed');
  assert.strictEqual(resumed.state.disease,active.state.disease);
  assert.deepEqual(stateVitals(resumed.state),stateVitals(active.state));
  const override=applySessionEdit(resumed.state,{sys:200,dia:140,disease:{config:{profile:'hemorrhage'}}},resumed.clock);
  assert.equal(override.clock,null);
  assert.equal(override.state.sys,200);
  assert.equal(override.state.disease.config.profile,'sepsis');
  const scripted=applySessionEdit(override.state,{caseId:'authored',phaseIdx:1,hr:60,sys:85,dia:50},null);
  assert.equal(scripted.state.disease,null);
  assert.equal(scripted.state.metabolism,null);
  assert.deepEqual([scripted.state.hr,scripted.state.sys,scripted.state.dia],[60,85,50]);
  assert.deepEqual(start('sepsis',{},scripted),{reason:'unavailable'});
});

test('the additive case contract accepts compatible hybrid actions while preserving legacy documents',()=>{
  assert.ok(validCaseDisease({fasi:[{stato:{hr:60},mostra:'ega'}]}));
  assert.equal(validCaseDisease({fasi:[{diseaseAction:{type:'control'}}]}),false);
  const initial={profile:'hemorrhage',progression:true};
  const hybrid={diseaseScenario:{version:1,mode:'hybrid',initial},fasi:[{diseaseAction:{type:'control'}}]};
  assert.ok(validCaseDisease(hybrid));
  assert.equal(validCaseDisease({...hybrid,diseaseScenario:{...hybrid.diseaseScenario,mode:'dynamic'}}),false);
  assert.equal(validCaseDisease({...hybrid,diseaseScenario:{...hybrid.diseaseScenario,initial:{profile:'sepsis'}}}),false);
});
