import test from 'node:test';
import assert from 'node:assert/strict';
import {variables,inspect,diagnose} from '../runtime/observability.mjs';
import {catalogue} from '../runtime/coefficients-node.mjs';
import {example,initialize,step,intervene} from '../runtime/experiment.mjs';
test('catalogue identifiers unique and read-only',()=>{
  assert.equal(new Set(variables.map(v=>v.id)).size,variables.length);
  assert.ok(variables.every(v=>v.source&&v.unit&&!v.writable));
  const c=catalogue();
  assert.equal(c.length,20);
  assert.equal(new Set(c.map(x=>x.id)).size,c.length);
  assert.ok(c.every(x=>!x.writable));
});
test('read-only inspection, raw gas conversion and no invented missing values',()=>{
  const run=step(initialize(example('sim-ex-healthy')));
  const before=structuredClone(run);
  const get=(unit,id)=>inspect(run,{gasUnit:unit}).find(x=>x.id===id);
  assert.equal(get('mmHg','paco2').value,run.state.metabolism.gas.paco2);
  assert.equal(get('kPa','paco2').value,run.state.metabolism.gas.paco2*0.133322368);
  assert.equal(get('kPa','sepsis.micro').status,'unavailable');
  assert.deepEqual(run,before);
  assert.deepEqual(step(run),step(before));
});
test('COPD and septic state available; NIV observation suppressed',()=>{
  let run=step(initialize(example('sim-ex-copd','A4')));
  run=intervene(run,{kind:'ventilator',action:{mode:'NIV',on:true,peep:5,dps:10,fio2:30,h:174,sex:'m'}});
  run=step(run);
  const values=Object.fromEntries(inspect(run).map(x=>[x.id,x]));
  assert.equal(values['obs.etco2'].status,'suppressed');
  assert.equal(values.paco2.status,'ok');
  assert.equal(values.reserve.status,'ok');
  const septic=step(initialize(example('sim-ex-sepsis-v2-vasoplegic')));
  assert.equal(inspect(septic).find(x=>x.id==='sepsis.micro').status,'ok');
});
test('diagnostics distinguish missing, invalid and inconsistent synthetic state',()=>{
  const run={state:{hr:NaN,pulseOxUsable:false,spo2:90,metabolism:{oxygen:{vo2:300,do2:200}}}};
  assert.equal(inspect(run).find(x=>x.id==='obs.spo2').status,'suppressed');
  assert.equal(inspect(run).find(x=>x.id==='paco2').status,'unavailable');
  assert.ok(diagnose(run).some(x=>x.id==='hr'&&x.code==='nonfinite-or-invalid'));
  assert.ok(diagnose(run).some(x=>x.code==='consumption-exceeds-delivery'));
});
