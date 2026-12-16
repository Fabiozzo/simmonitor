import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,variants,trial} from '../scripts/a2-phenotypes.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {sample,support} from '../scripts/a2-copd.mjs';
import {deviceState} from '../src/session-access.js';

test('A2.3d: common starting gas, no programmed outcome or shared patient settings',()=>{
  const starts=variants.map(v=>begin(v).state);
  for(const s of starts){
    assert.deepEqual(s.cardioPulmonary.gas,starts[0].cardioPulmonary.gas);
    assert.deepEqual(s.metabolism.acidBase,starts[0].metabolism.acidBase);
    assert.equal(s.airwaySettings.fio2,0.24);
    assert.equal(s.scenario.mode,'dynamic');
    const review=s.scenarioPlan.definition.fasi[1];
    assert.deepEqual(review.stato,{});
    assert.ok(!review.diseaseAction&&!review.physiologyAction);
  }
  assert.equal(starts[2].airwaySettings.inspiratoryStrength,0.93);
  assert.equal(starts[0].airwaySettings.inspiratoryStrength,1);
});

test('A2.3d: same support reveals trapping and impaired ventilation, different support changes both courses',()=>{
  const [preserved,trapped,weak]=variants.map(v=>trial(v,6).at(-1));
  assert.ok(trapped.peepi>preserved.peepi&&trapped.peepi>weak.peepi);
  assert.ok(weak.va<preserved.va&&weak.co2>preserved.co2);
  for(const row of [preserved,trapped,weak]){
    assert.equal(row.t,60);
    const stronger=trial(row.variant,10).at(-1);
    assert.equal(stronger.t,60);
    assert.ok(stronger.va>row.va&&stronger.co2<row.co2&&stronger.pH>row.pH);
    assert.ok(stronger.signal&&row.signal);
  }
});

test('A2.3d: spontaneous breathing before NIV, variable breathing, JSON and device synchronization',()=>{
  for(const v of variants){
    const s=advance(begin(v,true),300);
    assert.ok(sample(s).signal&&sample(s).va>1);
    const branch=support(s,10,30);
    const a=advance(branch,600),b=advance(JSON.parse(JSON.stringify(branch)),600);
    assert.deepEqual(sample(a),sample(b));
    assert.ok(sample(a).co2<sample(s).co2);
    const projected=deviceState(a.state,'vent');
    assert.equal(projected.egaOnlyCO2,true);
    assert.equal(projected.deviceVentilation.tidalTransmission,a.state.cardioPulmonary.mechanics.tidalTransmission);
    assert.equal(projected.deviceVentilation.lungInputs.lR,v==='trapping'?25:22);
    assert.ok(!('etco2' in projected));
  }
});

test('A2.3d: strength is validated and changes patient effort independently of reserve and case ID',()=>{
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd-weakness');
  for(const x of [0.29,1.1,NaN,'0.9']){
    doc.diseaseScenario.patient.respiration.inspiratoryStrength=x;
    assert.equal(globalThis.SimtactScenario.validateCase(doc).ok,false);
  }
  const run=begin('weakness');
  const strong=structuredClone(run);
  strong.state.airwaySettings.inspiratoryStrength=1;
  const a=advance(run,1),b=advance(strong,1);
  assert.ok(sample(a).vt<sample(b).vt);
  assert.ok(a.state.cardioPulmonary.muscles.relativeLoad>b.state.cardioPulmonary.muscles.relativeLoad);
});
