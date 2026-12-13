import test from 'node:test';
import assert from 'node:assert/strict';
import {challenge,pressureSwing} from '../scripts/heart-lung.mjs';
import {start,advance} from '../scripts/copd-response.mjs';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';

test('matched PEEP challenges distinguish preload, RV load and intrinsic PEEP',()=>{
  const reference=challenge();
  const loss=run=>1-run.sustained.co/run.before.co;
  assert.ok(loss(reference)>0);
  for(const run of [challenge({volume:65}),challenge({rvFunction:50})]){
    assert.ok(loss(run)>loss(reference));
    assert.ok(run.early.returnFlow<run.early.co);
    assert.ok(run.sustained.pp<run.before.pp);
    assert.ok(Math.abs(run.recovery.co-run.before.co)<0.001);
  }
  const {before,sustained}=challenge({resistance:30,frequency:30,high:5});
  assert.equal(sustained.peep,before.peep);
  assert.ok(sustained.autoPeep>before.autoPeep&&sustained.rvLoad>before.rvLoad);
  assert.ok(sustained.co<before.co);
});

test('dynamic COPD responds to ventilator edits and recovers with reflexes active after a serialized handoff',()=>{
  function change(run,peep){
    const vent=validatedVentilator({mode:'(S)CMV+',peep,vt:450,f:18,on:true,fio2:40});
    return {...run,state:setIntegratedVentilator(run.state,vent)};
  }
  const before=advance(change(advance(start({variability:true}),30),5),30);
  const early=advance(change(before,14),2);
  const c=early.state.cardioPulmonary.circulation;
  assert.ok(c.rightFactor<c.strokeFactor);
  const high=advance(JSON.parse(JSON.stringify(early)),28);
  assert.deepEqual(high.state.cardioPulmonary.circulation,advance(early,28).state.cardioPulmonary.circulation);
  const recovery=advance(change(high,5),30);
  for(const run of [before,recovery]){
    assert.ok(high.state.cardioPulmonary.perfusion<run.state.cardioPulmonary.perfusion);
    assert.ok(high.state.sys-high.state.dia<run.state.sys-run.state.dia);
  }
  assert.equal(advance(start(),30).state.cardioPulmonary.circulation.rightFactor,undefined);
});

test('a weaker RV can widen respiratory swings even with unchanged volume and baseline pulse pressure',()=>{
  assert.ok(pressureSwing(50)>pressureSwing(100));
  assert.ok(challenge({rvFunction:50}).sustained.sensitivity>challenge().sustained.sensitivity);
});
