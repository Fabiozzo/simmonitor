import test from 'node:test';
import assert from 'node:assert/strict';
import {activeVentilator, setIntegratedVentilator, validatedVentilator} from '../src/session-cardiopulmonary.js';
import {applySessionEdit, issueResuscitation, issueTherapy, pausePhysiology,
  requestCompensation, tickPhysiology} from '../src/session-physiology.js';

const owner = 'trainer';
const patient = {pz:'ADULTO',caseId:'',hr:50,sys:125,dia:78,rhythm:'sinus',
  rr:14,spo2:97,etco2:36,vlink:true,drive:0,lC:50,lR:10};
const ventilator = validatedVentilator({on:true,mode:'(S)CMV+',f:18,fio2:45,peep:5,vt:500});
const activate = (state=patient,profile={}) =>
  requestCompensation(state,{cardiopulmonary:true,...profile},null,owner,1000,'initial');
const sample = ({hr,sys,dia,rr,spo2,etco2}) => ({hr,sys,dia,rr,spo2,etco2});

function tick(working, count=1) {
  for (let i=0;i<count;i++) {
    working = tickPhysiology(working.state,working.clock,owner,working.clock.at+500);
  }
  return working;
}

function intervene({state,clock}, type, fields={}) {
  return issueResuscitation(state,clock,{type,run:clock?.run,...fields},owner,
    (clock?.at??1000)+100,'resus-run');
}

test('integrated admission preserves the live sample, nominal baroreflex and legacy eligibility', () => {
  const ventilated = {...patient,vent:ventilator};
  assert.deepEqual(requestCompensation(ventilated,{},null,owner,1000),{reason:'unavailable'});
  const initial = activate(ventilated);
  assert.deepEqual(sample(initial.state),sample(patient));
  assert.equal(initial.state.hemo.autonomic.referenceMap,89);
  assert.equal(initial.state.cardioPulmonary.drive,0);
  assert.equal(initial.state.cardioPulmonary.mechanics,null);
  assert.equal(tickPhysiology(initial.state,initial.clock,'observer',1500),null);

  const next = tick(initial);
  assert.equal(next.state.rr,18);
  assert.equal(next.state.cardioPulmonary.mechanics.source,'mechanical');
  assert.equal(next.state.cardioPulmonary.gas.rr,18);
  assert.ok(next.state.cardioPulmonary.perfusion>0);
  assert.equal(next.state.trk.etco2,0);
  assert.deepEqual(activate({...patient,caseId:'existing-scenario'}),{reason:'unavailable'});
  assert.deepEqual(activate({...patient,pz:'PEDIATRICO'}),{reason:'unavailable'});
});

test('ventilator and drive inputs affect the next owner step without a second writer', () => {
  const initial = tick(activate());
  assert.equal(initial.state.cardioPulmonary.drive,14);
  assert.equal(initial.state.cardioPulmonary.mechanics.source,'spontaneous');
  const vent = setIntegratedVentilator(initial.state,ventilator);
  assert.deepEqual(sample(vent),sample(initial.state));
  const ventilated = tick({...initial,state:vent});
  assert.equal(ventilated.state.rr,18);

  const ignored = applySessionEdit(ventilated.state,{vent:{on:false},cardioPulmonary:{}},ventilated.clock);
  assert.equal(ignored.state.vent,ventilator);
  assert.equal(ignored.state.cardioPulmonary,ventilated.state.cardioPulmonary);
  const apnea = applySessionEdit(ventilated.state,{drive:0,vlink:false},ventilated.clock);
  assert.deepEqual(sample(apnea.state),sample(ventilated.state));
  const after = tick(apnea);
  assert.equal(activeVentilator(after.state),null);
  assert.deepEqual([after.state.cardioPulmonary.mechanics.source,after.state.rr,after.state.etco2],['apnea',0,0]);
  assert.ok(after.state.cardioPulmonary.gas.paco2>apnea.state.cardioPulmonary.gas.paco2);

  const manual = applySessionEdit(after.state,{etco2:22,sys:95},after.clock);
  assert.equal(manual.state.etco2,22);
  assert.equal(manual.state.sys,95);
  assert.equal(manual.state.cardioPulmonary,null);
  assert.equal(manual.clock,null);
});

test('therapy-triggered admission, oxygen boost and reconnect share one simulated clock', () => {
  const initial = issueTherapy({...patient,vent:ventilator},null,
    {type:'dose',id:'atropine-once',drug:'atropine',route:'iv',dose:500,unit:'mcg',cardiopulmonary:true},
    owner,1000,'initial');
  assert.deepEqual(sample(initial.state),sample(patient));
  assert.equal(initial.state.therapy.journal.length,1);
  assert.equal(initial.state.therapy.elapsed,0);
  const boosted = setIntegratedVentilator(initial.state,{...ventilator,o2:100});
  assert.equal(boosted.cardioPulmonary.oxygenBoostRemaining,120);
  const within = tick({...initial,state:boosted},4);
  assert.equal(within.state.therapy.elapsed,2);
  assert.equal(within.state.cardioPulmonary.oxygenBoostRemaining,118);
  assert.equal(within.state.cardioPulmonary.mechanics.fio2,1);
  assert.equal(setIntegratedVentilator(within.state,{...ventilator,o2:100})
    .cardioPulmonary.oxygenBoostRemaining,118);
  assert.equal(setIntegratedVentilator(within.state,{...ventilator,on:false,o2:0})
    .cardioPulmonary.oxygenBoostRemaining,0);
  const paused = pausePhysiology(within.state);
  assert.equal(paused.cardioPulmonary,within.state.cardioPulmonary);
  const resumed = requestCompensation(paused,{},null,owner,10_000,'reconnect');
  assert.deepEqual(sample(resumed.state),sample(paused));
  assert.deepEqual(resumed.state.therapy,paused.therapy);
  assert.equal(tick(resumed).state.therapy.elapsed,2.5);
});

test('actual ventilator controls gas during CPR and fallback survives standby and ROSC', () => {
  const initial = tick(activate({...patient,vent:ventilator}));
  const arrest = intervene(initial,'arrest',{rhythm:'sinus',hr:70});
  assert.deepEqual([arrest.state.sys,arrest.state.dia,arrest.state.etco2],[0,0,0]);
  assert.equal(arrest.state.cardioPulmonary.gas.etco2,0);
  const resuscitating = tick(intervene(arrest,'cpr',{ventilation:0}),14);
  assert.equal(resuscitating.state.rr,18);
  assert.equal(resuscitating.state.cardioPulmonary.mechanics.source,'mechanical');
  assert.ok(resuscitating.state.resus.perfusion.compressions>0);
  assert.ok(resuscitating.state.etco2>0);
  assert.equal(resuscitating.state.etco2,resuscitating.state.resus.perfusion.etco2);
  const paused = pausePhysiology(resuscitating.state);
  assert.equal(paused.etco2,0);
  assert.equal(paused.cardioPulmonary.gas.etco2,0);

  const disconnected = {...resuscitating,state:{...resuscitating.state,vevt:'disconnessione'}};
  const withoutSignal = tick(intervene(disconnected,'settings',{ventilation:100}));
  assert.equal(withoutSignal.state.cardioPulmonary.mechanics.source,'apnea');
  assert.equal(withoutSignal.state.etco2,0);

  const standby = setIntegratedVentilator(resuscitating.state,{...ventilator,on:false});
  const fallback = tick(intervene({...resuscitating,state:standby},'settings',{ventilation:100}));
  assert.equal(fallback.state.cardioPulmonary.mechanics,null);
  assert.ok(fallback.state.rr>0);
  const highFlow = setIntegratedVentilator(resuscitating.state,{...ventilator,mode:'HiFlowO2'});
  const highFlowFallback = tick(intervene({...resuscitating,state:highFlow},'settings',{ventilation:100}));
  assert.equal(highFlowFallback.state.cardioPulmonary.mechanics,null);
  assert.equal(highFlowFallback.state.rr,fallback.state.rr);
  const rosc = tick(intervene(fallback,'rosc',{roscFunction:70}),6);
  const handoff = requestCompensation(rosc.state,{cardiopulmonary:true},rosc.clock,owner,rosc.clock.at+100,'handoff');
  assert.deepEqual(sample(handoff.state),sample(rosc.state));
  assert.ok(handoff.state.hemoHandoff);
  assert.equal(handoff.state.cardioPulmonary.perfusion,rosc.state.resus.perfusion.spontaneous);
  assert.equal(handoff.state.resus,null);
  assert.equal(tick(handoff).state.cardioPulmonary.mechanics.source,'apnea');
});
