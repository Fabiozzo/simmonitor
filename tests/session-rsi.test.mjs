import test from 'node:test';
import assert from 'node:assert/strict';
import {issueAirwaySettings} from '../src/session-airway.js';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {applySessionEdit, issueResuscitation, issueTherapy, pausePhysiology, requestCompensation,
  setIntegratedVentilator, tickPhysiology, validatedVentilator} from '../src/session-physiology.js';
import {conventionalTherapyEffects,sympatheticReserve} from '../src/session-therapy.js';

const patient={pz:'ADULTO',caseId:'',hr:75,sys:117,dia:75,rhythm:'sinus',drive:14,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const owner='instructor', observer='observer', epoch=1_800_000;
const integrated={cardiopulmonary:true,metabolism:true};
const ventilator=validatedVentilator({on:true,mode:'PCV+',f:14,peep:5,dpc:12,fio2:45,pHi:40,plim:40});
const adult={state:patient,clock:null};
const activate=(state=patient,profile=integrated)=>requestCompensation(state,profile,null,owner,epoch,'initial');
const airway=({state,clock},settings)=>issueAirwaySettings(state,clock,{settings});
const vitals=({hr,sys,dia,rr,spo2,etco2})=>[hr,sys,dia,rr,spo2,etco2];

function advance(session,seconds=0.5){
  for(let elapsed=0;elapsed<seconds;elapsed+=0.5){
    session=tickPhysiology(session.state,session.clock,owner,session.clock.at+500);
    assert.ok(session?.clock);
  }
  return session;
}

function bolus({state,clock},drug,dose,unit='mg',sender=owner,id=drug,run=clock?.run){
  return issueTherapy(state,clock,{type:'dose',id,drug,dose,unit,route:'iv',run},sender,clock?.at??epoch,'therapy');
}

function resuscitate({state,clock},action){
  const next=issueResuscitation(state,clock,{run:clock?.run,...action},owner,clock?.at??epoch,'arrest');
  assert.ok(next.clock,next.reason);
  return next;
}

function draw({state,clock},index){
  const id='00000000-0000-4000-8000-00000000000'+index;
  return issueBloodGas(state,clock,{type:'sample',id},clock.at);
}

test('airway inputs are adult-only, bounded and cannot be forged in generic state edits',()=>{
  assert.deepEqual(airway({...adult,state:{...patient,caseId:'scenario'}},{bagging:true}),{reason:'unavailable'});
  assert.deepEqual(airway({...adult,state:{...patient,pz:'NEONATO'}},{pain:0.2}),{reason:'unavailable'});
  for(const settings of [[],{},null,{bagging:1},{fio2:21},{fio2:0},{pain:-1},{respiratoryReserve:1.1},{rr:30},
    {airwayObstructed:'true'},{__proto__:null,constructor:0}]){
    assert.deepEqual(airway(adult,settings),{reason:'invalid'});
  }
  const staged=airway(adult,{fio2:1,airwayObstructed:true,pain:0.5});
  assert.equal(staged.clock,null);
  assert.deepEqual(staged.state.airwaySettings,{fio2:1,pain:0.5});
  assert.deepEqual(staged.state.metabolismSettings,{airwayObstructed:true});
  assert.equal(Object.hasOwn(patient,'airwaySettings'),false);
  assert.deepEqual(vitals(staged.state),vitals(patient));
  const forged=applySessionEdit(staged.state,{airwaySettings:{bagging:true},neurology:{sedation:1},
    metabolismSettings:{airwayObstructed:false}},staged.clock);
  assert.deepEqual(forged.state.airwaySettings,staged.state.airwaySettings);
  assert.deepEqual(forged.state.metabolismSettings,staged.state.metabolismSettings);
  assert.equal(Object.hasOwn(forged.state,'neurology'),false);

  const oxygen=advance(activate(airway(adult,{fio2:1}).state),60);
  const roomAir=advance(activate(),60);
  assert.equal(oxygen.state.cardioPulmonary.mechanics.fio2,1);
  assert.ok(oxygen.state.metabolism.stores.lungO2>roomAir.state.metabolism.stores.lungO2);
  const edited=airway(oxygen,{fio2:0.21});
  assert.equal(edited.clock,oxygen.clock);
  assert.equal(edited.state.metabolism,oxygen.state.metabolism);
  assert.equal(edited.state.neurology,oxygen.state.neurology);
});

test('paralysis preserves awareness and drive while assisted breathing follows the shared lung mechanics',()=>{
  const treatment=bolus(adult,'rocuronium',70);
  assert.equal(treatment.acquired,true);
  assert.equal(treatment.state.cardioPulmonary.metabolic,true);
  assert.deepEqual(vitals(treatment.state),vitals(patient));
  const blocked=advance(treatment,65);
  const {neurology}=blocked.state;
  assert.deepEqual([neurology.consciousness,neurology.sedation,neurology.analgesia,neurology.centralDrive,
    neurology.muscleStrength,neurology.spontaneousVentilation,neurology.ventilationSource],['awake',0,0,14,0,0,'apnea']);
  assert.equal(blocked.state.rr,0);
  assert.equal(blocked.state.etco2,0);
  assert.ok(blocked.state.metabolism.gas.paco2>treatment.state.metabolism.gas.paco2);

  const bagged=advance(airway(blocked,{bagging:true,fio2:0.6}),15);
  const manual=bagged.state.cardioPulmonary.mechanics;
  assert.equal(manual.source,'manual');
  assert.equal(bagged.state.neurology.centralDrive,14);
  assert.equal(bagged.state.neurology.spontaneousVentilation,0);
  assert.ok(manual.alveolarVentilation>0 && manual.meanAirwayPressure>0 && manual.pleuralPressure>-3.2);
  assert.ok(bagged.state.metabolism.rates.co2Elimination>0 && bagged.state.etco2>0);

  const machine=advance({...bagged,state:setIntegratedVentilator(bagged.state,ventilator)});
  assert.equal(machine.state.cardioPulmonary.mechanics.source,'mechanical');
  assert.equal(machine.state.cardioPulmonary.mechanics.fio2,0.45);
  assert.equal(machine.state.rr,14);
  const disconnected=applySessionEdit(machine.state,{vevt:'disconnessione'},machine.clock);
  assert.equal(advance(disconnected).state.cardioPulmonary.mechanics.source,'manual');
  const obstructed=advance(airway(disconnected,{airwayObstructed:true}));
  assert.deepEqual([obstructed.state.neurology.ventilationSource,obstructed.state.neurology.airwayPatent,
    obstructed.state.rr,obstructed.state.etco2,obstructed.state.metabolism.rates.co2Elimination],['apnea',false,0,0,0]);
});

test('weak spontaneous respiratory efforts are not classified as effective ventilation',()=>{
  const respiratory=globalThis.SimtactRespiratory;
  const observed=respiratory.mechanics(patient,null,{drive:14,respiratoryEffects:{respiratoryDepression:0.85,
    neuromuscularBlock:0.8}});
  assert.ok(observed.drive>0&&observed.rr>0);
  assert.ok(observed.alveolarVentilation<=0.05);
  assert.equal(observed.source,'apnea');
  assert.equal(respiratory.mechanics({...patient,rr:0},null,{drive:0}).source,'apnea');
});

test('pre- and post-induction EGA remain bound to sample time while supported gas exchange recovers',()=>{
  const started=advance(activate(),20);
  const first=draw(started,1);
  const firstSample=structuredClone(first.state.egaSamples[0]);
  const induced=advance(bolus(bolus(first,'fentanyl',120,'mcg'),'propofol',140),40);
  assert.equal(induced.state.neurology.consciousness,'unresponsive');
  assert.ok(induced.state.neurology.analgesia>0);
  assert.equal(induced.state.neurology.muscleStrength,1);
  assert.ok(induced.state.neurology.centralDrive<patient.drive);
  assert.ok(induced.state.metabolism.gas.paco2>started.state.metabolism.gas.paco2);
  const second=draw(induced,2);
  const secondSample=structuredClone(second.state.egaSamples[1]);
  assert.ok(secondSample.results.paco2>firstSample.results.paco2);
  const supported=advance(airway(second,{bagging:true,fio2:0.6}),30);
  const samples=supported.state.egaSamples;
  assert.ok(samples.every(sample=>Number.isSafeInteger(sample.issuedDate)));
  assert.deepEqual(samples.map(sample=>sample.results),[firstSample.results,secondSample.results]);
  assert.deepEqual(samples.map(sample=>sample.snapshot),[firstSample.snapshot,secondSample.snapshot]);
  assert.notEqual(supported.state.metabolism.gas.paco2,secondSample.results.paco2);
});

test('concurrent controllers share one clock, therapy and gas stores survive reconnect, and overrides win',()=>{
  const started=bolus(adult,'propofol',90);
  const second=bolus(started,'fentanyl',80,'mcg',observer);
  assert.strictEqual(second.clock,started.clock);
  assert.deepEqual(bolus(second,'midazolam',3,'mg',observer,'stale','wrong-run'),{reason:'stale'});
  assert.equal(tickPhysiology(second.state,second.clock,observer,epoch+500),null);
  const active=advance(second,15);
  const paused=pausePhysiology(active.state);
  assert.deepEqual(paused.therapy,active.state.therapy);
  assert.deepEqual(paused.metabolism.stores,active.state.metabolism.stores);
  const resumed=requestCompensation(paused,integrated,null,owner,epoch+90_000,'reconnected');
  assert.notEqual(resumed.clock.run,active.clock.run);
  assert.deepEqual(resumed.state.therapy,active.state.therapy);
  const ticked=advance(resumed);
  assert.equal(ticked.state.metabolism.elapsed,active.state.metabolism.elapsed+0.5);
  const override=applySessionEdit(ticked.state,{spo2:88},ticked.clock);
  assert.equal(override.clock,null);
  assert.deepEqual([override.state.spo2,override.state.neurology,override.state.cardioPulmonary],[88,null,null]);
  assert.deepEqual(override.state.therapy,ticked.state.therapy);
});

test('explicit bagging survives arrest, RCP and ROSC and never bypasses an occluded airway',()=>{
  const medicated=advance(bolus(airway(activate(),{bagging:true,fio2:0.55}),'midazolam',4),20);
  const arrested=resuscitate(medicated,{type:'arrest',rhythm:'pea',hr:55,ventilation:200});
  assert.equal(arrested.clock.run,medicated.clock.run);
  assert.deepEqual(arrested.state.metabolism.stores,medicated.state.metabolism.stores);
  assert.equal(arrested.state.pulseOxUsable,false);
  const noFlowDose=bolus(arrested,'rocuronium',70);
  const noFlow=advance(noFlowDose,5);
  assert.equal(noFlow.state.neurology.consciousness,'arrest');
  assert.equal(noFlow.state.neurology.muscleStrength,1);
  assert.equal(noFlow.state.metabolism.oxygen.do2,0);
  assert.equal(noFlow.state.etco2,0);
  const compressing=advance(resuscitate(noFlow,{type:'cpr',quality:100}),10);
  assert.equal(compressing.state.cardioPulmonary.mechanics.source,'manual');
  assert.ok(compressing.state.metabolism.oxygen.do2>0);
  assert.ok(compressing.state.etco2>0 && compressing.state.etco2<compressing.state.metabolism.gas.paco2);
  assert.equal(compressing.state.pulseOxUsable,false);
  const blocked=advance(airway(compressing,{airwayObstructed:true}));
  assert.equal(blocked.state.resus.ventilation,200);
  assert.deepEqual([blocked.state.neurology.ventilationSource,blocked.state.rr,
    blocked.state.etco2,blocked.state.metabolism.rates.co2Elimination],['apnea',0,0,0]);

  const recovered=advance(resuscitate(airway(blocked,{airwayObstructed:false}),{type:'rosc',rhythm:'sinus',hr:80}),10);
  assert.notEqual(recovered.state.neurology.consciousness,'arrest');
  assert.equal(recovered.state.pulseOxUsable,true);
  assert.ok(recovered.state.resus.perfusion.spontaneous>0);
  const handoff=requestCompensation(recovered.state,integrated,recovered.clock,owner,recovered.clock.at,'handoff');
  assert.deepEqual(handoff.state.metabolism,recovered.state.metabolism);
  assert.deepEqual(handoff.state.therapy,recovered.state.therapy);
  assert.deepEqual(vitals(handoff.state),vitals(recovered.state));
  const next=advance(handoff);
  assert.equal(next.state.metabolism.elapsed,recovered.state.metabolism.elapsed+0.5);
});

test('bagging also uses the existing solver in a session without the metabolic extension',()=>{
  const initial=activate(patient,{cardiopulmonary:true});
  const arrested=resuscitate(initial,{type:'arrest',rhythm:'pea',hr:55});
  const compressing=resuscitate(airway(arrested,{bagging:true,fio2:0.45}),{type:'cpr',quality:100});
  const bagged=advance(compressing,2);
  assert.equal(Object.hasOwn(bagged.state,'metabolism'),false);
  assert.equal(bagged.state.neurology.ventilationSource,'manual');
  assert.ok(bagged.state.cardioPulmonary.mechanics.alveolarVentilation>0);
  assert.equal(bagged.state.neurology.sympatheticReserve,sympatheticReserve(bagged.state));
  const passiveProxy=resuscitate(bagged,{type:'settings',ventilation:200});
  const obstructed=advance(airway(passiveProxy,{airwayObstructed:true,bagging:false}));
  assert.equal(obstructed.state.neurology.ventilationSource,'apnea');
  assert.equal(obstructed.state.cardioPulmonary.mechanics.alveolarVentilation,0);
});

test('ketamine uses the shared sympathetic reserve for projection and reactivation',()=>{
  const cardio=globalThis.SimtactPhysiology;
  const inputs={volume:45,contractility:55,svr:120,compliance:95};
  const profile=cardio.cleanHemodynamicState({inputs,configured:Object.keys(inputs),reserve:20});
  const linked={...profile,linked:true,autonomic:cardio.initializeAutonomicState(inputs)};
  const lowVolume={...patient,...cardio.targetPatch(linked),hemo:profile};
  const normal=advance(bolus(activate(),'ketamine',95),35);
  const shock=advance(bolus(activate(lowVolume),'ketamine',95),100);
  assert.equal(normal.state.neurology.sympatheticReserve,1);
  assert.equal(shock.state.neurology.sympatheticReserve,sympatheticReserve(shock.state));
  assert.ok(shock.state.neurology.sympatheticReserve<0.05);
  assert.ok(shock.state.sys<normal.state.sys);
  const medicated={...lowVolume,therapy:shock.state.therapy};
  const measured={...medicated,...cardio.targetPatch(linked,conventionalTherapyEffects(medicated,linked))};
  const resumed=requestCompensation(measured,integrated,null,owner,shock.clock.at,'restarted');
  assert.ok(resumed.clock);
  assert.deepEqual(vitals(resumed.state),vitals(measured));
  assert.deepEqual(resumed.state.therapy,measured.therapy);
});
