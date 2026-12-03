import test from 'node:test';
import assert from 'node:assert/strict';
import {startCompensation, tickCompensation, applySessionEdit, stopCompensation} from '../src/session-physiology.js';

const patient = {hr:78, sys:125, dia:78, rhythm:'sinus', pz:'ADULTO', trk:{rr:35,hr:20}};
const activate = () => startCompensation(patient, {}, 'owner', 1000);

test('one owner advances at bounded cadence without monitor interpolation', () => {
  const {state,clock} = activate();
  assert.equal(startCompensation(state, {}, 'other', 1001), null);
  assert.equal(tickCompensation(state,clock,'other',1500),null);
  assert.equal(tickCompensation(state,clock,'owner',1100),null);
  const edit = applySessionEdit(state,{hemo:{...state.hemo,inputs:{volume:55}}},clock,true);
  const tick = tickCompensation(edit.state,clock,'owner',1500);
  assert.ok(tick.state.hemo.autonomic.responses.chronotropic>0);
  assert.deepEqual(tick.state.trk,{rr:35,hr:0,sys:0,dia:0});
  assert.equal(tick.clock.at,1500);
});

test('manual, phase, rhythm and ventilation edits revoke the clock', () => {
  const {state,clock} = activate();
  for (const patch of [{hr:state.hr},{sys:110},{dia:65},{caseId:'case',phaseIdx:1},{phaseIdx:2},
    {rhythm:'af'},{pz:'PEDIATRICO'},{vent:{on:true}},{vAppl:{act:true}},{hemo:{...state.hemo,linked:false}}]) {
    const next = applySessionEdit(state,patch,clock);
    assert.equal(next.clock,null);
    assert.equal(next.state.hemo.linked,false);
    assert.equal(next.state.hemo.autonomic,undefined);
    assert.equal(tickCompensation(next.state,next.clock,'owner',1500),null);
  }
  const unrelated = applySessionEdit(state,{spo2:88},clock);
  assert.equal(unrelated.state.spo2,88);
  assert.deepEqual(unrelated.state.hemo,state.hemo);
});

test('disconnect and timeout freeze targets until explicit activation by a new owner', () => {
  const {state,clock} = activate();
  const timedOut = tickCompensation(state,clock,'owner',5000);
  assert.deepEqual(timedOut.state,stopCompensation(state,'connection'));
  assert.equal(timedOut.state.sys,state.sys);
  assert.equal(timedOut.clock,null);
  assert.equal(applySessionEdit(timedOut.state,{hemo:state.hemo},null,true),null);
  const resumed = startCompensation(timedOut.state,{},'other',6000);
  assert.equal(tickCompensation(resumed.state,resumed.clock,'owner',6500),null);
  assert.equal(resumed.state.hemo.autonomic.responses.chronotropic,0);
});

test('old session state and static calculation remain usable', () => {
  const legacy = {...patient, hemo:null, rev:7};
  assert.deepEqual(applySessionEdit(legacy,{spo2:95},null).state,{...legacy,spo2:95});
  const staticLink = applySessionEdit(legacy,{hr:75,sys:110,dia:75,hemo:{linked:true}},null);
  assert.equal(staticLink.state.hemo.linked,true);
  assert.equal(staticLink.clock,null);
  assert.equal(staticLink.state.hemo.autonomic,undefined);
  assert.equal(staticLink.state.hemo.reserves,undefined);
});

test('relative edits accumulate while intrinsic drivers converge progressively', () => {
  let {state,clock} = activate();
  for(let i=0;i<2;i++) ({state}=applySessionEdit(state,{hemo:{linked:true,volumeDelta:-10}},clock,true));
  assert.equal(state.hemo.inputs.volume,80);
  assert.equal(state.hemo.autonomic.drivers.volume,100);
  const tick=tickCompensation(state,clock,'owner',1500);
  assert.ok(tick.state.hemo.autonomic.drivers.volume<100);
  assert.ok(tick.state.hemo.autonomic.drivers.volume>80);
});

test('explicit reconnect resume restores the paused trajectory without elapsed time', () => {
  const {state,clock} = activate();
  const next=applySessionEdit(state,{hemo:{linked:true,volumeDelta:-20}},clock,true);
  const sample=tickCompensation(next.state,clock,'owner',1500);
  const paused=stopCompensation(sample.state,'connection');
  const resumed=startCompensation(paused,paused.hemo,'new-owner',15000);
  assert.deepEqual(resumed.state.hemo.autonomic,sample.state.hemo.autonomic);
  assert.equal(resumed.state.sys,sample.state.sys);
  const edited=applySessionEdit(paused,{hr:90},null);
  assert.equal(edited.state.hemo.paused,undefined);
});

test('new activation uses the nominal pressure reference for an already pathological patient', () => {
  const {state,clock}=startCompensation(patient,{inputs:{volume:55},reserves:{chronotropic:0}},'owner',1000);
  assert.equal(state.hemo.autonomic.version,2);
  assert.equal(state.hemo.autonomic.referenceMap,89);
  const next=tickCompensation(state,clock,'owner',1500);
  assert.equal(next.state.hr,75);
  assert.equal(next.state.hemo.autonomic.responses.chronotropic,0);
  assert.ok(next.state.hemo.autonomic.responses.inotropic>0);
  assert.ok(next.state.hemo.autonomic.responses.vasoconstrictor>0);
});

test('independent reflex reserve edits merge for the active run and survive reconnect', () => {
  let {state,clock}=activate();
  ({state}=applySessionEdit(state,{hemo:{linked:true,reserves:{chronotropic:30}}},clock,true));
  ({state}=applySessionEdit(state,{hemo:{linked:true,reserves:{inotropic:40}}},clock,true));
  ({state}=applySessionEdit(state,{hemo:{linked:true,reserve:60,volumeDelta:-10}},clock,true));
  assert.deepEqual(state.hemo.reserves,{chronotropic:30,inotropic:40,vasoconstrictor:100});
  const sample=tickCompensation(state,clock,'owner',1500);
  const paused=stopCompensation(sample.state,'connection');
  const resumed=startCompensation(paused,{},'new-owner',15000);
  assert.deepEqual(resumed.state.hemo.inputs,state.hemo.inputs);
  assert.equal(resumed.state.hemo.reserve,60);
  assert.deepEqual(resumed.state.hemo.reserves,state.hemo.reserves);
  assert.deepEqual(resumed.state.hemo.autonomic,sample.state.hemo.autonomic);
});

test('a saved v1 trajectory resumes without migrating its reference or its clock model', () => {
  const engine=globalThis.SimtactPhysiology;
  const inputs={volume:55};
  const legacy=engine.initializeAutonomicState(inputs,1);
  assert.equal(legacy.version,1);
  const paused={...patient,hemo:{linked:false,inputs,paused:legacy,reserve:80}};
  const resumed=startCompensation(paused,{inputs},'owner',1000);
  assert.deepEqual(resumed.state.hemo.autonomic,legacy);
  assert.equal(resumed.state.hemo.reserve,80);
  assert.equal(tickCompensation(resumed.state,resumed.clock,'owner',1500).state.hemo.autonomic.version,1);
  const manual=applySessionEdit(resumed.state,{hr:80},resumed.clock).state;
  assert.equal(startCompensation(manual,{inputs},'owner',2000).state.hemo.autonomic.version,2);
});
