import test from 'node:test';
import assert from 'node:assert/strict';
import {courses,startEdema,support} from '../scripts/edema-response.mjs';
import {advance,mask} from '../scripts/copd-response.mjs';
import {deviceState} from '../src/session-access.js';
import {scenarioVitals} from '../src/session-scenario.js';

const {initial,early,niv,unassisted,high,withdrawn,continued}=courses();
const cp=run=>run.state.cardioPulmonary;
const disease=run=>run.state.disease;

test('pulmonary oedema changes lung mechanics gradually, with rapid unloading and slower decongestion',()=>{
  assert.equal(disease(initial).config.progression,false);
  assert.ok(disease(early).distress<disease(initial).distress);
  assert.ok(Math.abs(disease(early).congestion-disease(initial).congestion)<0.05);
  assert.ok(disease(niv).congestion<disease(early).congestion);
  assert.ok(disease(unassisted).congestion>disease(initial).congestion);
  assert.ok(cp(unassisted).mechanics.compliance<cp(initial).mechanics.compliance);
  assert.ok(cp(niv).mechanics.compliance>cp(initial).mechanics.compliance);
  assert.ok(cp(unassisted).mechanics.pleuralPressure<cp(niv).mechanics.pleuralPressure);
  assert.ok(cp(unassisted).circulation.lvAfterload>cp(niv).circulation.lvAfterload);
  assert.equal(cp(niv).mechanics.fio2,cp(unassisted).mechanics.fio2);
  assert.ok(cp(niv).gas.pao2>cp(unassisted).gas.pao2);
  assert.ok(cp(high).perfusion<cp(niv).perfusion);
  assert.ok(high.state.sys<niv.state.sys);
});

test('withdrawal, leak and oxygen edits diverge from the same patient, preserving gas stores',()=>{
  const stopped=support(niv,null);
  assert.deepEqual(disease(stopped),disease(niv));
  assert.deepEqual(cp(stopped).gas,cp(niv).gas);
  assert.ok(cp(withdrawn).gas.pao2<cp(continued).gas.pao2);
  assert.ok(disease(withdrawn).congestion>disease(continued).congestion);
  assert.ok(withdrawn.state.rr>continued.state.rr);
  const leak=advance(mask(support(initial),true),300);
  assert.ok(disease(leak).distress>disease(niv).distress);
  assert.ok(cp(leak).gas.paco2>cp(niv).gas.paco2);
  const enriched=advance(support(initial,8,8,40),300);
  assert.ok(cp(enriched).gas.pao2>cp(niv).gas.pao2);
});

test('oedema survives serialization and device views receive mechanics without the diagnosis or NIV EtCO2',()=>{
  const restored=advance(JSON.parse(JSON.stringify(early)),280);
  assert.deepEqual(disease(restored),disease(niv));
  assert.deepEqual(cp(restored).gas,cp(niv).gas);
  const state=scenarioVitals(restored.state);
  for(const role of ['monitor','vent']){
    const device=deviceState(state,role);
    assert.equal(device.disease,undefined);
    assert.equal(device.etco2,undefined);
    assert.equal(device.egaOnlyCO2,true);
    if(role==='vent')assert.equal(device.deviceVentilation.lungInputs.lC,cp(niv).mechanics.compliance);
  }
  assert.ok(cp(restored).gas.paco2>0);
  assert.equal(deviceState(withdrawn.state,'monitor').egaOnlyCO2,undefined);
  assert.deepEqual(disease(advance(startEdema(),60)),disease(initial));
});

test('a disconnected circuit cannot provide positive pressure or relieve effort',()=>{
  const run=support(initial);
  const lost=advance({...run,state:{...run.state,vevt:'disconnessione'}},300);
  assert.equal(cp(lost).mechanics.peep,0);
  assert.equal(cp(lost).mechanics.muscleAssist,0);
  assert.equal(disease(lost).congestion,disease(unassisted).congestion);
});
