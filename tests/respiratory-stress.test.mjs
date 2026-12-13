import test from 'node:test';
import assert from 'node:assert/strict';
import {start,advance,assist} from '../scripts/copd-response.mjs';
import {issueResuscitation,tickPhysiology} from '../src/session-physiology.js';
import {captureSessionEvents} from '../src/history-capture.js';
import {respiratoryStress,collapseRisk} from '../src/respiratory-stress.js';
import {deviceState} from '../src/session-access.js';
import {describeNeurology,respiratoryInputs} from '../src/session-airway.js';

test('COPD: respiratory distress precedes decompensation, with manual arrest by default',()=>{
  const initial=start(),distress=advance(initial,600),late=advance(distress,300);
  assert.ok(distress.state.hr>initial.state.hr);
  assert.equal(distress.state.neurology.consciousness,'obtunded');
  assert.ok(late.state.hr<55&&late.state.sys<50);
  assert.equal(late.state.neurology.consciousness,'unresponsive');
  assert.ok(!late.state.resus);
  const low=advance(late,600);
  assert.ok(low.state.metabolism.gas.sao2>late.state.metabolism.gas.sao2);
  assert.ok(low.state.cardioPulmonary.perfusion<1.2&&low.state.pulseOxUsable===false);
  assert.equal(low.state.neurology.consciousness,'unresponsive');
});

test('COPD: early recovery and untreated collapse diverge from the same saved state',()=>{
  const s=advance(start({autoPea:true}),600);
  const saved=JSON.parse(JSON.stringify(s));
  const improved=advance(assist(saved,10),600);
  assert.equal(improved.state.neurology.consciousness,'awake');
  assert.ok(!improved.state.resus);
  assert.ok(improved.state.disease.response.failure<s.state.disease.response.failure);
  assert.deepEqual(advance(saved,10).state.disease.response,advance(s,10).state.disease.response);
  const untreated=advance(s,180);
  assert.equal(untreated.state.resus.phase,'arrest');
  assert.equal(untreated.state.rhythm,'pea');
  assert.equal(untreated.state.scenario.elapsed,780);
  assert.equal(untreated.clock.run,s.clock.run);
  assert.equal(untreated.state.neurology.consciousness,'arrest');
  assert.equal(untreated.state.resus.perfusion.spontaneous,0);
  const events=(before,after)=>captureSessionEvents(before.state,after.state,{type:'hemo-tick'},{}).filter(e=>e.type==='arrest');
  const records=events(s,untreated);
  assert.equal(records.length,1);
  assert.equal(records[0].role,'system');
  assert.equal(records[0].source,'respiration');
  assert.equal(events(untreated,advance(untreated,2)).length,0);
  const run=untreated.clock.run;
  const cpr=issueResuscitation(untreated.state,untreated.clock,{run,type:'cpr'},'owner',untreated.clock.at,'next');
  const ongoing=advance(cpr,20);
  assert.equal(ongoing.state.resus.phase,'cpr');
  assert.equal(ongoing.state.resus.perfusion.spontaneous,0);
  const rosc=issueResuscitation(ongoing.state,ongoing.clock,{run,type:'rosc',rhythm:'sinus',hr:80},'owner',ongoing.clock.at,'next');
  assert.equal(advance(rosc,5).state.resus.phase,'rosc');
});

test('COPD: a good saturation can coexist with reduced alertness and no sedative',()=>{
  const weak=advance(assist(advance(start(),120),4),1680);
  assert.ok(weak.state.metabolism.gas.sao2>90);
  assert.equal(weak.state.neurology.sedation,0);
  assert.equal(weak.state.neurology.consciousness,'obtunded');
  const inputs=respiratoryInputs(weak.state,false);
  assert.equal(describeNeurology(weak.state,{...inputs,sedation:0.9},{},0).consciousness,'unresponsive');
  for(const role of ['monitor','vent','screen']){
    const displayed=deviceState(weak.state,role);
    assert.ok(!displayed.disease&&!displayed.neurology&&!displayed.response);
  }
});

test('COPD: projection, disconnected probes and a single bad sample cannot trigger collapse',()=>{
  const s=start({autoPea:true});
  const fake={...s.state,probeOff:true,spo2:0,etco2:120,scenario:{...s.state.scenario,override:{values:{spo2:0}}}};
  assert.deepEqual(respiratoryStress(fake,0.5).disease.response,respiratoryStress(s.state,0.5).disease.response);
  const gap=respiratoryStress({...fake,metabolism:{...fake.metabolism,gas:{...fake.metabolism.gas,sao2:0}}},0.5);
  assert.equal(collapseRisk(gap),false);
  assert.ok(gap.disease.response.failure<0.01);
  assert.equal(tickPhysiology(gap,s.clock,'observer',500),null);
  const inactive={...s.state,disease:null};
  assert.equal(respiratoryStress(inactive,1),inactive);
  assert.equal(globalThis.SimtactDisease.validateSettings({profile:'sepsis',autoPea:true}),null);
  assert.equal(globalThis.SimtactDisease.validateSettings({profile:'copd',autoPea:'yes'}),null);
});
