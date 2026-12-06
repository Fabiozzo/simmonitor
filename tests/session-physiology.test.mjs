import test from 'node:test';
import assert from 'node:assert/strict';
import {startCompensation, requestCompensation, tickCompensation, applySessionEdit, stopCompensation} from '../src/session-physiology.js';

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

test('measurement and ischemia presentation edits leave physiology and clock unchanged',()=>{
  const {state,clock}=activate();
  const display={isch:'inf',leadsOff:true,probeOff:true,tempOff:true,respOff:true,nibpOff:true,artOn:true,co2On:false};
  const result=applySessionEdit(state,display,clock);
  assert.deepEqual(result.state,{...state,...display});
  assert.equal(result.clock,clock);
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
  const hypotension = {...patient,hr:75,sys:86,dia:54};
  const {state,clock}=startCompensation(hypotension,{inputs:{volume:55},reserves:{chronotropic:0}},'owner',1000);
  assert.equal(state.hemo.autonomic.version,2);
  assert.equal(state.hemo.autonomic.referenceMap,89);
  assert.deepEqual([state.hr,state.sys,state.dia],[75,86,54]);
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
  const vitals=engine.targetPatch({linked:true,inputs,autonomic:legacy});
  const paused={...patient,...vitals,hemo:{linked:false,inputs,paused:legacy,reserve:80}};
  const resumed=startCompensation(paused,{inputs},'owner',1000);
  assert.deepEqual(resumed.state.hemo.autonomic,legacy);
  assert.equal(resumed.state.hemo.reserve,80);
  assert.equal(tickCompensation(resumed.state,resumed.clock,'owner',1500).state.hemo.autonomic.version,1);
  const manual=applySessionEdit(resumed.state,{hr:80},resumed.clock).state;
  assert.equal(startCompensation(manual,{inputs},'owner',2000).state.hemo.autonomic.version,2);
});

test('fresh activation preserves measured bradycardia, tachycardia, hypo- and hypertension',()=>{
  const examples=[[50,125,78],[140,118,76],[75,86,54],[82,166,104]];
  for (const [hr,sys,dia] of examples) {
    const sample={...patient,hr,sys,dia};
    const {state} = requestCompensation(sample,{},null,'owner',1000,'initial');
    assert.deepEqual([state.hr,state.sys,state.dia],[hr,sys,dia]);
    assert.equal(state.hemo.autonomic.referenceMap,89);
    assert.equal(Math.round(state.hemo.autonomic.drivers.hr),hr);
  }
});

test('stored advanced settings survive fitting, while an impossible request leaves the patient untouched',()=>{
  const profile={linked:false,inputs:{volume:70,obstruction:20,svr:60},
    configured:['volume','obstruction','svr'],reserve:35,reserves:{chronotropic:45}};
  const sample={...patient,hr:75,sys:49,dia:25,hemo:profile};
  const activation=requestCompensation(sample,{inputs:{volume:85},reserve:100,reserves:{chronotropic:100}},
    null,'owner',1000,'initial');
  assert.deepEqual([activation.state.hr,activation.state.sys,activation.state.dia],[75,49,25]);
  assert.equal(activation.state.hemo.reserve,35);
  assert.equal(activation.state.hemo.reserves.chronotropic,45);
  for (const key of profile.configured) assert.equal(activation.state.hemo.inputs[key],profile.inputs[key]);
  const edit=applySessionEdit(activation.state,{hemo:{linked:true,inputs:{contractility:100}}},activation.clock,true);
  assert.ok(edit.state.hemo.configured.includes('contractility'));
  const impossible={...sample,hr:220};
  assert.deepEqual(requestCompensation(impossible,{},null,'owner',1000,'other'),{reason:'unrepresentable'});
  assert.equal(impossible.hr,220);
  assert.equal(impossible.hemo.linked,false);
});
