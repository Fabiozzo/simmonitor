import test from 'node:test';
import assert from 'node:assert/strict';
import {cohort,support,sample,oxygen,trajectory} from '../scripts/a2-copd.mjs';
import {start,advance,mask} from '../scripts/copd-response.mjs';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {deviceState} from '../src/session-access.js';

test('A2.3: matched aggregate starting values, early unloading and two-hour response',()=>{
  const [base,early,half,end]=trajectory(support(cohort(),12),[0,1,30,120]);
  assert.equal(base.pH,7.29);
  assert.equal(base.co2,9.626);
  assert.ok(early.co2>half.co2&&half.co2>end.co2&&end.pH>half.pH);
  assert.ok(early.load>half.load&&early.reserve<half.reserve&&early.trapped>end.trapped);
  // Descriptive regression envelope, not a clinical prediction interval.
  assert.ok(Math.abs((end.co2-base.co2)/0.133322368+9.5)<8.5);
  assert.ok(Math.abs(end.rr-22)<=4&&end.spo2>=88&&end.spo2<=92&&end.vt>=6&&end.vt<=8);
  const original=sample(advance(support(cohort(25),12),7200));
  assert.ok(original.co2<end.co2-1&&original.va>end.va);
});

test('A2.3: independent starting gas, measured arterial sample and device privacy',()=>{
  const base=cohort(45,61.4,7.31);
  const {state,clock}=advance(support(base,12),3600);
  const result=issueBloodGas(state,clock,{type:'sample',id:'00000000-1111-4444-8888-000000000001'},clock.at);
  const gas=result.state.egaSamples.at(-1).results;
  assert.equal(gas.pao2,state.cardioPulmonary.gas.pao2);
  assert.equal(gas.paco2,state.cardioPulmonary.gas.paco2);
  assert.equal(gas.ph,state.metabolism.acidBase.ph);
  assert.ok(gas.paco2<61.4&&gas.ph>7.31);
  for(const role of ['vent','monitor']){
    const projection=deviceState(result.state,role);
    assert.equal(projection.egaOnlyCO2,true);
    assert.ok(!('etco2' in projection));
  }
});

test('A2.3: removing support at equal oxygen differs from leakage, even with variability',()=>{
  for(const variability of [false,true]){
    const base=advance(start({variability}),120);
    const unassisted=advance(oxygen(base,30),300);
    const assisted=advance(support(base,10,30),300);
    assert.equal(unassisted.state.cardioPulmonary.mechanics.fio2,0.3);
    assert.equal(assisted.state.cardioPulmonary.mechanics.fio2,0.3);
    assert.ok(sample(unassisted).reserve<sample(assisted).reserve);
    const stable=advance(assisted,180);
    const off=oxygen(stable,30);
    assert.deepEqual(off.state.cardioPulmonary.gas,stable.state.cardioPulmonary.gas);
    const withdrawn=advance(JSON.parse(JSON.stringify(off)),300);
    assert.equal(withdrawn.state.cardioPulmonary.mechanics.fio2,0.3);
    assert.equal(withdrawn.state.cardioPulmonary.mechanics.source,'spontaneous');
    const a=sample(withdrawn),b=sample(advance(stable,300)),c=sample(advance(mask(stable,true),300));
    assert.ok(a.co2>b.co2&&a.load>b.load&&a.reserve<b.reserve&&a.va>c.va);
    const resumed=sample(advance(support(withdrawn,10,30),300));
    assert.ok(resumed.co2<a.co2&&resumed.reserve>a.reserve);
  }
});

test('A2.3: same tidal volume, shorter expiration or higher resistance increases trapping',()=>{
  const engine=globalThis.SimtactRespiratory;
  function run(f,lR){
    const vent=engine.cleanVentilator({on:true,mode:'(S)CMV',f,vt:420,peep:5,ie:2,pHi:55});
    return engine.mechanics({rr:0,lR,lC:60,lShunt:12,lVd:25,lRecl:10,lVq:12},vent,{drive:0});
  }
  const slow=run(12,22),fast=run(24,22),normal=run(24,10);
  for(const m of [slow,fast,normal])assert.equal(m.tidalVolume,420);
  assert.ok(fast.autoPeep>slow.autoPeep&&fast.autoPeep>normal.autoPeep);
  assert.equal(fast.resistance*fast.compliance/1000,1.32);
});
