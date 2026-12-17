import test from 'node:test';
import assert from 'node:assert/strict';
import {admission,ventilate,references,settings} from '../scripts/a4-copd-protocol.mjs';
import {sample} from '../scripts/a2-copd.mjs';
import {advance} from '../scripts/copd-response.mjs';
test('A4.1a: protocol fixtures apply admission and ventilator inputs independently of outcome labels',()=>{
  const input=references[1];
  const a=admission(input,{vd:45,reserve:0.35,strength:0.45});
  const b=admission({...input,id:'arbitrary-label',endCO2:40},{vd:45,reserve:0.35,strength:0.45});
  assert.deepEqual(a,b);
  assert.equal(a.state.cardioPulmonary.drive,45);
  assert.equal(a.state.airwaySettings.inspiratoryStrength,0.45);
  const supported=ventilate(a,settings[1]);
  assert.equal(supported.state.vent.peep,6.8);
  assert.ok(Math.abs(supported.state.vent.dps-7.4)<1e-9);
  const end=sample(advance(supported,60));
  assert.ok(Number.isFinite(end.co2)&&Number.isFinite(end.pH));
  assert.ok(end.reserve>=0&&end.reserve<=1);
});
