import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/cardiopulmonary-core.js';
const core=globalThis.SimtactCardiopulmonary;
const base={baseline:{co:4,hr:95,svr:16},volume:100,rvFunction:100,contractility:100,
  mechanics:{pleuralPressure:-4.3,shunt:0.05,recruitment:0,overdistension:0}};
function settle(context,initial=core.initializeCirculation(),seconds=120){
  let s=initial;for(let i=0;i<seconds*2;i++)s=core.stepCirculation(s,0.5,context);return s;
}
test('A2.5b: absolute embolic vascular load is distinct from relative resting stroke factor',()=>{
  const ref=settle({...base,embolicLoad:0}),pe=settle({...base,embolicLoad:0.84});
  assert.ok(pe.rvTotalAfterload>ref.rvTotalAfterload);
  assert.ok(Math.abs(pe.strokeFactor-ref.strokeFactor)<1e-6);
  assert.ok(pe.venousPressure>ref.venousPressure);
  assert.equal(pe.septalConstraint,0);
  const unloaded=settle({...base,embolicLoad:0},pe);
  assert.ok(unloaded.rvVascularLoad<1e-8);
  assert.ok(Math.abs(unloaded.rvTotalAfterload-ref.rvTotalAfterload)<1e-6);
});
test('A2.5b: RV vulnerability increases constraint during volume excess and pressure sensitivity',()=>{
  const ref=settle({...base,embolicLoad:0,volume:125}),pe=settle({...base,embolicLoad:0.84,volume:125});
  assert.ok(pe.septalConstraint>ref.septalConstraint);
  assert.ok(pe.strokeFactor<ref.strokeFactor);
  const normal=settle({...base,embolicLoad:0.84});
  const high=settle({...base,embolicLoad:0.84,mechanics:{...base.mechanics,pleuralPressure:8,overdistension:0.8}});
  assert.ok(high.strokeFactor<normal.strokeFactor&&high.rvTotalAfterload>normal.rvTotalAfterload);
  assert.deepEqual(settle({...base,embolicLoad:0.84,volume:125},JSON.parse(JSON.stringify(pe)),1),
    settle({...base,embolicLoad:0.84,volume:125},pe,1));
  const right=settle({...base,rightDisease:true,rvFunction:40,volume:125});
  assert.ok(right.septalConstraint>0&&right.rvVascularLoad===0);
});
