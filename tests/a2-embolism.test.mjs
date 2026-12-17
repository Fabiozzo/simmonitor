import test from 'node:test';
import assert from 'node:assert/strict';
import {startEmbolism,relieve,pressure} from '../scripts/a2-embolism.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {oxygen} from '../scripts/a2-copd.mjs';
import {prepareRespiration} from '../src/session-cardiopulmonary.js';
import {diseaseModifiers,diseaseLungInputs} from '../src/session-disease.js';

test('A2.5a: embolic dead space and low V/Q are distinct, without synthetic shunt or intrinsic RV loss',()=>{
  const base=startEmbolism('severe');
  const mods=diseaseModifiers(base.state);
  assert.ok(mods.obstruction>0&&mods.alveolarDeadSpace>0&&mods.lowVq>0);
  assert.equal(mods.shunt,0);
  assert.equal(mods.rvFunction,100);
  const partial=relieve(base,0.25),reduced=diseaseModifiers(partial.state);
  assert.equal(reduced.obstruction,mods.obstruction/4);
  assert.equal(reduced.alveolarDeadSpace,mods.alveolarDeadSpace/4);
  assert.equal(reduced.lowVq,mods.lowVq/4);
  const full=relieve(partial,0);
  assert.equal(diseaseLungInputs(full.state),null);
  assert.deepEqual(full.state.metabolism.stores,base.state.metabolism.stores);
});
test('A2.5a: embolic drive responds to arterial gases and source with no instantaneous gas or apnea override',()=>{
  const {state}=advance(startEmbolism(),60);
  function make(paco2,sao2,drive=20){
    return {...state,cardioPulmonary:{...state.cardioPulmonary,drive},
      metabolism:{...state.metabolism,gas:{...state.metabolism.gas,paco2,sao2}}};
  }
  const high=prepareRespiration(make(55,85),5);
  const low=prepareRespiration(make(30,99),5);
  assert.ok(high.embolicDrive.increment>low.embolicDrive.increment);
  assert.ok(high.mechanics.drive>low.mechanics.drive);
  assert.equal(prepareRespiration(make(55,85,0),5).mechanics.effectiveDrive,0);
  assert.equal(prepareRespiration(make(55,85),5,{arrest:true}).mechanics.effectiveDrive,0);
  assert.equal(prepareRespiration(state,0).embolicDrive.increment,state.cardioPulmonary.embolicDrive.increment);
  const run={state,clock:advance(startEmbolism(),60).clock};
  assert.deepEqual(advance(JSON.parse(JSON.stringify(run)),10).state.cardioPulmonary,
    advance(run,10).state.cardioPulmonary);
});
test('A2.5a: reperfusion reduces wasted ventilation and obstruction; oxygen does not remove the cause',()=>{
  const base=advance(startEmbolism('severe'),60);
  const air=advance(base,300),o2=advance(oxygen(base,40),300);
  const treated=advance(relieve(base,0.25),300);
  assert.equal(o2.state.disease.source,air.state.disease.source);
  assert.ok(o2.state.cardioPulmonary.gas.pao2>air.state.cardioPulmonary.gas.pao2);
  assert.ok(treated.state.cardioPulmonary.mechanics.alveolarDeadSpace<air.state.cardioPulmonary.mechanics.alveolarDeadSpace);
  assert.ok(treated.state.cardioPulmonary.mechanics.lowVq<air.state.cardioPulmonary.mechanics.lowVq);
  assert.ok(treated.state.hemo.autonomic.drivers.obstruction<air.state.hemo.autonomic.drivers.obstruction);
  assert.ok(treated.state.cardioPulmonary.perfusion>air.state.cardioPulmonary.perfusion);
});
