import test from 'node:test';
import assert from 'node:assert/strict';
import {healthy,trace} from '../scripts/a2-baseline.mjs';
import {resting,sensitivity,renal,cardiovascular} from '../scripts/a2-equilibrium.mjs';
import {prepareRespiration} from '../src/session-cardiopulmonary.js';
import {advance} from '../scripts/copd-response.mjs';

const engine=globalThis.SimtactMetabolism;
test('A2.1b gas solution balances gross fluxes without running time or changing the buffer',()=>{
  const s=resting().state,original=healthy().state;
  assert.equal(original.spo2,97);
  assert.equal(s.spo2,96);
  assert.equal(s.metabolism.stores.buffer,original.metabolism.stores.buffer);
  for(const key of ['therapy','renal','scenario','hemo','metabolismSettings'])
    assert.deepEqual(s[key],original[key]);
  assert.equal(s.metabolism.elapsed,0);
  assert.deepEqual(s.cardioPulmonary.gas,s.metabolism.gas);
  const mechanics=prepareRespiration(s,0).mechanics;
  const m=engine.stepMetabolism(s.metabolism,0.5,{mechanics,perfusion:s.cardioPulmonary.perfusion});
  for(const key of ['lungO2','bloodO2','arterialCO2','tissueCO2'])
    assert.ok(Math.abs(m.stores[key]-s.metabolism.stores[key])<1e-8,key);
  const r=m.rates;
  assert.ok(Math.abs(r.oxygenVentilation-r.oxygenConsumption)<1e-8);
  assert.ok(Math.abs(r.co2Production-r.co2Elimination)<1e-8);
  assert.ok(Math.abs(m.gas.etco2-s.metabolism.gas.etco2)<1e-8);
});

test('A2.1b rejects low flow, apnea, obstruction, insufficient delivery and ongoing sessions',()=>{
  const run=healthy(),s=run.state,mechanics=prepareRespiration(s,0).mechanics;
  const context={mechanics,perfusion:5.25};
  for(const patch of [{perfusion:0},{perfusion:3},{airwayObstructed:true},
    {mechanics:{...mechanics,source:'apnea'}},{mechanics:{...mechanics,alveolarVentilation:0}},
    {mechanics:{...mechanics,shunt:0.8}}])
    assert.equal(engine.restingGasBalance(s.metabolism,{...context,...patch}),null);
  assert.equal(engine.restingGasBalance(advance(run,1).state.metabolism,context),null);
});

test('A2.1b measured gas sensitivity to ventilation and shunt',()=>{
  const low=sensitivity({shunt:2}),mid=sensitivity({}),high=sensitivity({shunt:8});
  assert.ok(low.pao2>mid.pao2&&mid.pao2>high.pao2);
  assert.equal(low.paco2,high.paco2);
  assert.ok(sensitivity({drive:12}).paco2>mid.paco2&&mid.paco2>sensitivity({drive:16}).paco2);
});

for(const variability of [false,true]){
  test('A2.1b one hour, variability '+variability+', including JSON restore',()=>{
    for(const shunt of [2,5]){
      const options={start:v=>resting(v,{shunt}),variability};
      const r=trace(options);
      assert.equal(r.digest,trace({...options,restore:true}).digest);
      assert.ok(r.max.pao2-r.min.pao2<0.2);
      assert.ok(r.max.paco2-r.min.paco2<0.1);
      assert.equal(r.max.debt,0);
      for(const error of Object.values(r.errors))assert.ok(error<1e-7);
    }
  });
}

test('A2.1b responses remain dynamic after initialization',()=>{
  const o=trace({start:resting,trial:'oxygen'});
  assert.ok(o.rows[10].pao2>o.rows[5].pao2+5);
  assert.ok(Math.abs(o.rows[20].pao2-o.rows[5].pao2)<0.1);
  const on=cardiovascular(true),off=cardiovascular(false);
  const span=([a,b])=>b-a;
  for(const key of ['observedHr','observedSys','va','flow','reflex'])
    assert.ok(span(on[key])>span(off[key]),key);
});

test('A2.1b load redistributes at preserved and absent renal reserve',()=>{
  for(const reserve of [0,100]){
    const before=renal(0,reserve),after=renal(500,reserve);
    assert.ok(after.vascular>before.vascular&&after.interstitial>before.interstitial);
    assert.ok(Math.abs(after.vascular+after.interstitial+after.urine-500)<1e-7);
    if(!reserve)assert.equal(after.urine,0);
    else assert.ok(after.urine>0);
  }
});
