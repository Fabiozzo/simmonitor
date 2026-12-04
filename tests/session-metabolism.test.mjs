import test from 'node:test';
import assert from 'node:assert/strict';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {issueMetabolicSettings} from '../src/session-metabolism.js';
import {
  applySessionEdit, issueResuscitation, issueTherapy, pausePhysiology, requestCompensation,
  setIntegratedVentilator, tickPhysiology, validatedVentilator
} from '../src/session-physiology.js';

const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const owner='trainer', run='initial', epoch=1_800_000;
const activate=(state=adult,profile={cardiopulmonary:true,metabolism:true})=>
  requestCompensation(state,profile,null,owner,epoch,run);
const commandId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

function advance(session,count=1){
  for(let turn=0;turn<count;turn++){
    const next=tickPhysiology(session.state,session.clock,owner,session.clock.at+500);
    assert.ok(next?.clock);
    session=next;
  }
  return session;
}
function change({state,clock},settings){
  return issueMetabolicSettings(state,clock,{settings});
}
function edit({state,clock},patch){
  return applySessionEdit(state,patch,clock);
}
function resuscitate({state,clock},action,offset=0){
  return issueResuscitation(state,clock,{run:clock?.run,...action},owner,(clock?.at??epoch)+offset,'resus');
}
function draw({state,clock},index){
  return issueBloodGas(state,clock,{type:'sample',id:commandId(index)},clock.at);
}

const displayed=state=>[state.hr,state.sys,state.dia,state.rr,state.spo2,state.etco2];

test('current activation preserves all six vital values and evolves only on owner ticks',()=>{
  const seeded={...adult,hr:52,spo2:95,etco2:38};
  const initial=activate(seeded);
  assert.deepEqual(displayed(initial.state),displayed(seeded));
  assert.equal(initial.state.metabolism.elapsed,0);
  assert.equal(tickPhysiology(initial.state,initial.clock,'observer',epoch+500),null);
  const legacy=advance(activate(seeded,{cardiopulmonary:true}));
  assert.equal(Object.hasOwn(legacy.state,'metabolism'),false);
  assert.equal(legacy.state.cardioPulmonary.mechanics.source,'spontaneous');
  const next=advance(initial);
  assert.equal(next.state.metabolism.elapsed,0.5);
  assert.deepEqual(next.state.cardioPulmonary.gas,next.state.metabolism.gas);
  assert.equal(next.state.hemoRun,run);
  assert.deepEqual(change(next,{bicarbonate:32}),{reason:'initial-only'});
  assert.deepEqual(change(next,{hemodilution:0.3}),{reason:'invalid'});
  const manually=edit(next,{spo2:91});
  assert.equal(manually.clock,null);
  assert.deepEqual([manually.state.spo2,manually.state.cardioPulmonary,manually.state.pulseOxUsable],[91,null,null]);
  assert.equal(manually.state.metabolism.elapsed,0.5);
});

test('an EGA keeps sample-time results across concurrent changes and simulated pause',()=>{
  const first=draw(activate(),1);
  const original=structuredClone(first.state.egaSamples[0]);
  assert.deepEqual(draw(first,1),{duplicate:true});
  assert.equal(original.issuedDate,null);
  assert.deepEqual(issueBloodGas(first.state,first.clock,{type:'publish',id:original.id,to:'tutti'},epoch),{reason:'unavailable'});
  let working=advance(change(edit(first,{drive:0}),{hemoglobin:7,apneicFio2:0.75}),12);
  const second=draw(working,2);
  assert.equal(second.state.egaSamples[1].fio2,0.75);
  assert.equal(second.state.egaSamples[1].results.hb,7);
  const paused=pausePhysiology(second.state);
  assert.equal(paused.metabolism.elapsed,6);
  assert.equal(paused.egaSamples[0].issuedDate,null);
  assert.equal(tickPhysiology(paused,null,owner,epoch+100_000),null);
  const resumed=requestCompensation(paused,{metabolism:true},null,owner,epoch+100_000,'resume');
  assert.deepEqual(resumed.state.metabolism,paused.metabolism);
  working=advance(resumed,30);
  const [firstResult,secondResult]=working.state.egaSamples;
  assert.deepEqual(firstResult.results,original.results);
  assert.deepEqual(firstResult.snapshot,original.snapshot);
  assert.equal(firstResult.issuedDate,resumed.clock.at+9_000);
  assert.equal(secondResult.issuedDate,resumed.clock.at+15_000);
  assert.notEqual(firstResult.results.paco2,secondResult.results.paco2);

  const supplemented=issueBloodGas(working.state,working.clock,{type:'supplement',id:original.id,values:{na:138}},working.clock.at);
  assert.deepEqual(supplemented.state.egaSamples[0].manual,{na:138});
  assert.deepEqual(supplemented.state.egaSamples[0].results,original.results);
  const publish=issueBloodGas(supplemented.state,supplemented.clock,
    {type:'publish',id:original.id,to:'schermo',template:'poct',units:'si'},supplemented.clock.at);
  assert.equal(Object.hasOwn(publish.state.show.report,'snapshot'),false);
  assert.deepEqual(publish.state.show.report.results,original.results);
  assert.equal(publish.state.show.report.manual.na,138);
  const afterSupplement=issueBloodGas(publish.state,publish.clock,{type:'supplement',id:original.id,values:{na:142}},publish.clock.at);
  assert.equal(afterSupplement.state.show.report.manual.na,138);
  assert.equal(afterSupplement.state.egaSamples[0].manual.na,142);
  const hidden=edit(afterSupplement,{show:null});
  assert.equal(hidden.state.show,null);
  assert.equal(hidden.state.egaSamples.length,2);
});

test('pending EGA space is bounded without dropping unfinished requests',()=>{
  let working=activate();
  for(let index=0;index<24;index++)working=draw(working,index);
  assert.deepEqual(draw(working,24),{reason:'capacity'});
  assert.equal(working.state.egaSamples.length,24);
  working=advance(working,30);
  working=draw(working,24);
  assert.equal(working.state.egaSamples.length,24);
  assert.equal(working.state.egaSamples[0].id,commandId(1));
  assert.equal(working.state.egaSamples.at(-1).issuedDate,null);
});

test('mechanical compression, hand ventilation, ROSC and handoff share one metabolic clock',()=>{
  const integrated=advance(activate(),2);
  const initial=integrated.state.metabolism;
  const arrested=resuscitate(integrated,{type:'arrest',rhythm:'pea',hr:50,metabolism:true});
  assert.equal(arrested.clock.run,run);
  assert.deepEqual(arrested.state.metabolism.stores,initial.stores);
  assert.deepEqual([arrested.state.metabolism.oxygen.do2,arrested.state.metabolism.oxygen.vo2,arrested.state.etco2],[0,0,0]);
  assert.equal(arrested.state.pulseOxUsable,false);
  assert.equal(arrested.state.metabolism.gas.sao2,initial.gas.sao2);
  assert.equal(draw(arrested,1).state.egaSamples[0].snapshot.oxygen.do2,0);

  const compressing=resuscitate(arrested,{type:'cpr',quality:100,ventilation:100},250);
  const after=advance(compressing);
  assert.equal(after.state.metabolism.elapsed,initial.elapsed+0.5);
  assert.equal(after.state.cardioPulmonary.mechanics.source,'manual');
  assert.ok(after.state.metabolism.oxygen.do2>0);
  assert.ok(after.state.metabolism.stores.oxygenDebt>initial.stores.oxygenDebt);
  assert.equal(after.state.metabolism.gas.etco2,after.state.etco2);
  assert.equal(after.state.pulseOxUsable,false);
  const resuscitated=resuscitate(advance(after,12),{type:'rosc',rhythm:'sinus',hr:80});
  assert.equal(resuscitated.state.resus.perfusion.compressions,0);
  assert.ok(resuscitated.state.resus.perfusion.spontaneous>0);
  const recovery=advance(resuscitated,6);
  const handoff=requestCompensation(recovery.state,{cardiopulmonary:true,metabolism:true},recovery.clock,
    owner,recovery.clock.at,'handoff');
  assert.deepEqual(handoff.state.metabolism,recovery.state.metabolism);
  assert.deepEqual(displayed(handoff.state),displayed(recovery.state));
  assert.equal(advance(handoff).state.metabolism.elapsed,recovery.state.metabolism.elapsed+0.5);
});

test('standalone no-flow arrest and first compatible therapy use consistent metabolic admission',()=>{
  const ready={...adult,hemo:null};
  const immediate=issueResuscitation(ready,null,{type:'arrest',metabolism:true},owner,epoch,'new-arrest');
  assert.equal(immediate.state.metabolism.oxygen.do2,0);
  assert.equal(immediate.state.metabolism.gas.sao2,97);
  assert.equal(immediate.state.metabolism.gas.etco2,0);
  const therapy=issueTherapy(ready,null,{id:'dose-1',type:'dose',drug:'atropine',route:'iv',dose:500,unit:'mcg',metabolism:true},
    owner,epoch,'new-therapy');
  assert.ok(therapy.state.therapy.journal.length===1);
  assert.deepEqual(displayed(therapy.state),displayed(ready));
  assert.equal(advance(therapy).state.metabolism.elapsed,0.5);
});

test('mechanical ventilation replaces manual CPR ventilation and occlusion suppresses effective ventilation',()=>{
  const vent=validatedVentilator({on:true,mode:'PCV+',f:10,vt:400,fio2:60,peep:5,dpc:10});
  const conventional=advance(activate({...adult,vent}));
  const pausedDrive=edit(conventional,{drive:0});
  const arrested=resuscitate(pausedDrive,{type:'arrest',rhythm:'pea',hr:50,ventilation:200});
  const compressing=advance(resuscitate(arrested,{type:'cpr'}));
  assert.equal(compressing.state.cardioPulmonary.mechanics.source,'mechanical');
  assert.equal(compressing.state.rr,10);
  assert.ok(compressing.state.metabolism.rates.co2Elimination>0);
  assert.ok(compressing.state.metabolism.rates.co2Transport>0);
  assert.equal(draw(compressing,2).state.egaSamples[0].fio2,0.6);

  const blocked=advance(change(compressing,{airwayObstructed:true}));
  assert.equal(blocked.state.cardioPulmonary.mechanics.source,'apnea');
  assert.deepEqual([blocked.state.rr,blocked.state.etco2,blocked.state.metabolism.rates.co2Elimination],[0,0,0]);
  assert.ok(blocked.state.metabolism.oxygen.do2>0);
  assert.equal(blocked.state.vent.f,10);
  const sampled=draw(blocked,3).state.egaSamples[0];
  assert.equal(sampled.snapshot.airwayObstructed,true);
  assert.equal(sampled.fio2,0.6);

  const restored=change(blocked,{airwayObstructed:false});
  restored.state=setIntegratedVentilator(restored.state,{...vent,on:false});
  const manuallyVentilated=advance(restored);
  assert.equal(manuallyVentilated.state.cardioPulmonary.mechanics.source,'manual');
  assert.ok(manuallyVentilated.state.metabolism.rates.co2Elimination>0);
});
