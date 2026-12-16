import test from 'node:test';
import assert from 'node:assert/strict';
import {challenge,paired} from '../scripts/a2-fatigue.mjs';
import {start,advance,assist} from '../scripts/copd-response.mjs';

const engine=globalThis.SimtactRespiratory;

test('A2.3c: similar final rates despite opposite gas and neurological trends',()=>{
  const recovered=paired(10).at(-1);
  for(const variability of [false,true]){
    const failed=paired(4,variability);
    const peak=failed[3],last=failed.at(-1);
    assert.ok(peak.rr>last.rr&&peak.co2<last.co2&&peak.pH>last.pH);
    assert.ok(last.demand>peak.demand&&last.impairment>0.95);
    assert.equal(last.consciousness,'unresponsive');
    assert.equal(recovered.consciousness,'awake');
    assert.ok(Math.abs(last.rr-recovered.rr)<=2&&last.va<recovered.va/2);
    assert.ok(last.signal&&recovered.signal);
  }
});

test('A2.3c: sustained effort limits frequency at fixed demand, unloading reverses it',()=>{
  const loaded=challenge(),unloaded=challenge(true);
  assert.deepEqual(loaded.slice(0,3),unloaded.slice(0,3));
  const early=loaded[0],late=loaded.at(-1),rested=unloaded.at(-1);
  assert.equal(early.demand,late.demand);
  assert.ok(late.sustainable<early.sustainable&&late.reserve<early.reserve);
  assert.ok(late.rr<early.rr&&late.vt<early.vt&&late.va<early.va);
  assert.ok(late.relativeLoad>1&&rested.relativeLoad<1);
  assert.ok(rested.reserve>early.reserve&&rested.va>early.va);
  for(const dt of [0.25,1]){
    const repeat=challenge(false,dt).at(-1);
    assert.ok(Math.abs(repeat.reserve-late.reserve)<0.002&&Math.abs(repeat.va-late.va)<0.01);
  }
});

test('A2.3c: recovery scales with oxygen consumed relative to demand, independently of display',()=>{
  const {state}=advance(assist(start(),10),60);
  const breaths=state.cardioPulmonary.mechanics;
  function step(fraction){
    const oxygen={demand:200,vo2:200*fraction};
    const m=engine.muscleResponse({...state,spo2:0,metabolism:{...state.metabolism,oxygen}},1);
    return engine.muscleBalance(m,breaths,1).reserve;
  }
  assert.equal(step(0),state.cardioPulmonary.muscles.reserve);
  assert.ok(step(0)<step(0.5)&&step(0.5)<step(1));
  assert.equal(step(1),step(2));
});

test('A2.3c: low capacity changes tolerance at fixed pressure, arrest and explicit zero take priority',()=>{
  const b={effectiveDrive:24,compliance:60,resistance:22,pbw:70,autoPeep:2,muscleAssist:4};
  const weak=engine.muscleBalance({reserve:0.15},b,1);
  const rested=engine.muscleBalance({reserve:0.6},b,1);
  assert.equal(weak.load,rested.load);
  assert.ok(weak.reserve<0.15&&rested.reserve>0.6);
  const {state}=advance(start(),60);
  const zero=engine.muscleResponse({...state,cardioPulmonary:{...state.cardioPulmonary,drive:0}},1);
  assert.equal(zero.demand,0);
  assert.equal(zero.rate,0);
  const arrest=engine.muscleResponse(state,1,true);
  assert.equal(arrest.demand,0);
  assert.equal(arrest.reserve,state.cardioPulmonary.muscles.reserve);
});
