import test from 'node:test';
import assert from 'node:assert/strict';
import {patient,report} from '../scripts/a2-oxygen.mjs';
import {oxygen,support} from '../scripts/a2-copd.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {deviceState} from '../src/session-access.js';

test('A2.3e: identical oxygen exposure, susceptibility varies independently of phenotype',()=>{
  const expose=x=>advance(oxygen(patient(x),100),1200);
  const off=expose(0),low=expose(0.25),high=expose(1);
  assert.deepEqual(off.state.metabolism,expose(undefined).state.metabolism);
  const a=report(off),b=report(low),c=report(high);
  assert.ok(a.co2<b.co2&&b.co2<c.co2&&a.vd<b.vd&&b.vd<c.vd);
  assert.ok(a.shift===0&&b.shift>0&&b.shift<c.shift);
  assert.ok(c.signal&&c.alert==='obtunded'&&a.alert==='awake');
});

test('A2.3e: paired FiO2 challenge, recovery and replay without resetting gas stores',()=>{
  const base=patient(1);
  const control=report(advance(oxygen(base,30),1200));
  const high=advance(oxygen(base,100),1200);
  const c=report(high);
  assert.ok(c.spo2>control.spo2&&c.co2>control.co2&&c.pH<control.pH);
  const intervention=support(high,10,30);
  assert.deepEqual(intervention.state.metabolism.stores,high.state.metabolism.stores);
  const after=advance(intervention,600);
  assert.deepEqual(after.state.metabolism,advance(JSON.parse(JSON.stringify(intervention)),600).state.metabolism);
  const d=report(after);
  assert.ok(d.vd<c.vd&&d.co2<c.co2&&d.pH>c.pH&&d.alert==='awake');
  for(const role of ['vent','monitor']){
    const view=deviceState(after.state,role);
    assert.ok(view.egaOnlyCO2&&!('etco2' in view));
    assert.ok(!('airwaySettings' in view));
  }
});

test('A2.3e: changing CO2 capacity conserves mass and does not alter fluxes retroactively',()=>{
  const run=advance(oxygen(patient(1),100),30);
  const {metabolism:m,cardioPulmonary:cp}=run.state;
  const step=(sensitivity,perfusion=5)=>globalThis.SimtactMetabolism.stepMetabolism(m,0.5,
    {perfusion,mechanics:{...cp.mechanics,oxygenSensitivity:sensitivity}});
  const a=step(1),b=step(0);
  assert.ok(a.gas.paco2>b.gas.paco2);
  for(const key of ['arterialCO2','tissueCO2'])assert.equal(a.stores[key],b.stores[key]);
  const total=x=>x.stores.arterialCO2+x.stores.tissueCO2;
  assert.ok(Math.abs(total(a)-total(m)-(a.rates.co2Production-a.rates.co2Elimination)/120)<1e-9);
  assert.equal(step(1,0).stores.haldane,m.stores.haldane);
  assert.equal(globalThis.SimtactMetabolism.cleanMetabolism({...m,stores:{...m.stores,haldane:1}}),null);
});

test('A2.3e: physiological feedback ignores monitor overrides and rejects malformed sensitivity',()=>{
  const s=advance(oxygen(patient(1),100),60);
  const copy=structuredClone(s);
  Object.assign(copy.state,{spo2:50,probeOff:true});
  const normal=advance(s,1),altered=advance(copy,1);
  assert.deepEqual(normal.state.cardioPulmonary.muscles,altered.state.cardioPulmonary.muscles);
  assert.deepEqual(normal.state.metabolism.gas,altered.state.metabolism.gas);
  for(const x of [-1,1.1,'1',NaN])assert.throws(()=>patient(x));
});
