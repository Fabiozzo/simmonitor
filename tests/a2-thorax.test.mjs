import test from 'node:test';
import assert from 'node:assert/strict';
import {startEmbolism,relieve,pressure} from '../scripts/a2-embolism.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {advanceDisease,diseaseLungInputs} from '../src/session-disease.js';
test('A2.5c: positive airway pressure increases an open tension proxy and decompression unloads before lung reopening',()=>{
  const base=advance(startEmbolism('severe','tension-pneumothorax'),60);
  const air=advance(base,60),supported=advance(pressure(base,16,8),60);
  assert.ok(supported.state.disease.thorax.pressure>air.state.disease.thorax.pressure);
  assert.ok(supported.state.cardioPulmonary.perfusion<air.state.cardioPulmonary.perfusion);
  const released=relieve(supported,0);
  assert.deepEqual(released.state.metabolism.stores,supported.state.metabolism.stores);
  const early=advance(released,5),late=advance(released,120);
  assert.ok(early.state.disease.thorax.pressure<supported.state.disease.thorax.pressure/4);
  assert.ok(early.state.disease.thorax.collapse>supported.state.disease.thorax.collapse*0.8);
  assert.ok(late.state.disease.thorax.collapse<early.state.disease.thorax.collapse);
  assert.ok(late.state.cardioPulmonary.perfusion>supported.state.cardioPulmonary.perfusion);
  assert.ok(diseaseLungInputs(early.state).lC<diseaseLungInputs(late.state).lC);
  assert.deepEqual(advance(JSON.parse(JSON.stringify(early)),10).state.disease,advance(early,10).state.disease);
  assert.equal(diseaseLungInputs({...supported.state,vevt:'pnx'}),null);
});
test('A2.5c: partial decompression retains a residual source; no time advance at zero',()=>{
  const {state}=advance(startEmbolism('moderate','tension-pneumothorax'),60);
  assert.equal(advanceDisease(state,0),state);
  const base=advance(startEmbolism('moderate','tension-pneumothorax'),60);
  const partial=advance(relieve(base,0.25),120);
  assert.equal(partial.state.disease.source,0.25);
  assert.ok(partial.state.disease.thorax.pressure>0&&partial.state.disease.thorax.pressure<base.state.disease.thorax.pressure);
});
