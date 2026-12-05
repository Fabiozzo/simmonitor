import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/metabolism-core.js';

const model=globalThis.SimtactMetabolism;
const context={perfusion:5.25,weight:70,temperature:37,mechanics:{rr:14,alveolarVentilation:4.5,
  fio2:0.21,shunt:0.08,lowVq:0,alveolarDeadSpace:0.05}};
const v2=(overrides={})=>model.initializeMetabolism({...context,modelVersion:2,...overrides});
const near=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} ≈ ${expected}`);

function run(state,minutes,changes={}){
  for(let step=0;step<minutes*120;step++) state=model.stepMetabolism(state,0.5,{...context,...changes});
  return state;
}

test('upgrading a live metabolic state preserves old stores, sample values and time',()=>{
  const legacy=run(model.initializeMetabolism(context),5,{perfusion:1.75});
  const upgraded=model.upgradeMetabolism(JSON.parse(JSON.stringify(legacy)));
  assert.equal(upgraded.modelVersion,2);
  assert.equal(upgraded.elapsed,legacy.elapsed);
  for(const field of ['gas','oxygen','acidBase','lactate','settings']) assert.deepEqual(upgraded[field],legacy[field]);
  assert.deepEqual(upgraded.stores,{...legacy.stores,tissueAcid:0,arterialAcid:0});
  assert.deepEqual(model.upgradeMetabolism(upgraded),upgraded);
  assert.equal(model.cleanMetabolism({...upgraded,stores:{...upgraded.stores,arterialAcid:-1}}),null);
  assert.equal(model.cleanMetabolism({...upgraded,samplingQuality:'unknown'}),null);
});

test('nominal version 2 control preserves the legacy state after 30 minutes',()=>{
  const legacy=run(model.initializeMetabolism(context),30);
  const refined=run(v2(),30);
  assert.equal(refined.samplingQuality,'perfused');
  for(const field of ['gas','oxygen','lactate','acidBase']) assert.deepEqual(refined[field],legacy[field]);
  assert.deepEqual([refined.rates.acidProduction,refined.stores.tissueAcid,refined.stores.arterialAcid],[0,0,0]);
});

test('microcirculatory and utilisation changes leave macro DO2 intact while limiting VO2',()=>{
  const base=v2();
  for(const effects of [{tissuePerfusion:0.38},{oxygenUtilization:0.38}]){
    const observed=model.stepMetabolism(base,0,{...context,effects});
    assert.equal(observed.oxygen.do2,base.oxygen.do2);
    assert.ok(observed.oxygen.vo2<base.oxygen.vo2);
    assert.ok(observed.oxygen.extraction<base.oxygen.extraction);
    near(observed.oxygen.cvo2,observed.oxygen.cao2-observed.oxygen.vo2/(10*context.perfusion));
  }
  const v1=model.initializeMetabolism(context);
  assert.deepEqual(run(v1,1,{effects:{tissuePerfusion:0,oxygenUtilization:0,clearanceMultiplier:0,lactateStress:1}}),
    run(v1,1));
});

test('version 2 accepts the full simulated Hb range for the disease ledger',()=>{
  const settings={hemoglobin:25};
  const refined=v2({settings});
  const legacy=model.initializeMetabolism({...context,settings});
  const diluted={...context,effects:{hemoglobinDelta:-20}};
  assert.equal(model.stepMetabolism(refined,0.5,diluted).oxygen.hb,5);
  assert.equal(model.stepMetabolism(legacy,0.5,diluted).oxygen.hb,15);
});

test('adrenergic lactate is separable from buffer loss and clearance has its own effect',()=>{
  const normal=run(v2(),10);
  const adrenergic=run(v2(),10,{effects:{adrenergic:1,lactateStress:0.4}});
  const limited=run(v2(),10,{effects:{adrenergic:1,lactateStress:0.4,clearanceMultiplier:0.25}});
  assert.ok(limited.lactate.arterial>adrenergic.lactate.arterial);
  assert.ok(adrenergic.lactate.arterial>normal.lactate.arterial);
  assert.deepEqual(limited.acidBase,normal.acidBase);
  assert.deepEqual(adrenergic.acidBase,normal.acidBase);
});

test('severe hypoperfusion increases lactate and a separately balanced acid burden',()=>{
  let state=v2();
  const shock={...context,perfusion:1.56,effects:{tissuePerfusion:0.7,clearanceMultiplier:0.7}};
  const distribution=0.22*context.weight;
  for(let step=0;step<3600;step++){
    const last=state;
    state=model.stepMetabolism(state,0.5,shock);
    const {acidProduction,acidWashout,acidClearance,lactateProduction,lactateWashout,lactateClearance}=state.rates;
    const dt=0.5/60;
    near(state.stores.tissueAcid,last.stores.tissueAcid+dt*(acidProduction-acidWashout));
    near(state.stores.arterialAcid,last.stores.arterialAcid+dt*(acidWashout-acidClearance));
    near(state.stores.buffer,last.stores.buffer-dt*(acidWashout-acidClearance)/distribution);
    near(state.stores.tissueLactate,last.stores.tissueLactate+dt*(lactateProduction-lactateWashout));
    near(state.stores.arterialLactate,last.stores.arterialLactate+dt*(lactateWashout-lactateClearance));
  }
  const legacy=run(model.initializeMetabolism(context),30,{perfusion:shock.perfusion});
  assert.ok(state.acidBase.baseExcess<legacy.acidBase.baseExcess);
  assert.ok(state.lactate.arterial>legacy.lactate.arterial);
  near(state.acidBase.ph,6.1+Math.log10(state.acidBase.bicarbonate/(0.0307*state.gas.paco2)));
  assert.ok(state.oxygen.vo2<state.oxygen.demand);
});

test('stagnant arterial samples retain their gas and buffer while tissue stores build',()=>{
  const initial=v2();
  const noFlow=run(initial,5,{perfusion:0});
  assert.equal(noFlow.samplingQuality,'stagnant');
  assert.equal(noFlow.oxygen.do2,0);
  assert.equal(noFlow.oxygen.vo2,0);
  assert.equal(noFlow.gas.etco2,0);
  assert.ok(noFlow.stores.tissueAcid>20);
  assert.ok(noFlow.stores.tissueLactate>initial.stores.tissueLactate);
  assert.equal(noFlow.stores.arterialLactate,initial.stores.arterialLactate);
  assert.equal(noFlow.stores.arterialAcid,initial.stores.arterialAcid);
  assert.equal(noFlow.stores.arterialCO2,initial.stores.arterialCO2);
  assert.deepEqual(noFlow.acidBase,initial.acidBase);
  const cpr=run(noFlow,5,{perfusion:1.1});
  assert.equal(cpr.samplingQuality,'low-flow');
  assert.ok(cpr.oxygen.vo2>0&&cpr.stores.arterialAcid>noFlow.stores.arterialAcid);
  const restarted=run(cpr,0.5);
  assert.equal(restarted.samplingQuality,'perfused');
  assert.ok(restarted.rates.acidWashout>cpr.rates.acidWashout);
  assert.ok(restarted.lactate.arterial>cpr.lactate.arterial);
  assert.ok(restarted.acidBase.baseExcess<cpr.acidBase.baseExcess);
  const lateWashout=run(restarted,7.5);
  assert.ok(lateWashout.acidBase.baseExcess<restarted.acidBase.baseExcess);
  const recovered=run(lateWashout,22);
  assert.ok(recovered.acidBase.baseExcess>lateWashout.acidBase.baseExcess);
  assert.ok(recovered.lactate.arterial<lateWashout.lactate.arterial);
});

test('initial arterial lactate can fall while total lactate rises in three low-flow controls',()=>{
  const controls=[
    {perfusion:1.8,effects:{tissuePerfusion:0.7,clearanceMultiplier:0.7}},
    {perfusion:2.2,effects:{oxygenUtilization:0.48,clearanceMultiplier:1}},
    {perfusion:1.4,effects:{tissuePerfusion:0.65,clearanceMultiplier:0.7}},
  ];
  for(const control of controls){
    const inputs={...context,...control,settings:{lactate:6},modelVersion:2};
    const initial=model.initializeMetabolism(inputs);
    let state=initial;
    for(let i=0;i<120;i++){
      const before=state;
      state=model.stepMetabolism(state,0.5,inputs);
      const {lactateProduction,lactateWashout,lactateClearance}=state.rates;
      near(state.stores.tissueLactate-before.stores.tissueLactate,(lactateProduction-lactateWashout)/120);
      near(state.stores.arterialLactate-before.stores.arterialLactate,(lactateWashout-lactateClearance)/120);
    }
    assert.ok(state.lactate.arterial<initial.lactate.arterial);
    assert.ok(state.stores.tissueLactate+state.stores.arterialLactate>
      initial.stores.tissueLactate+initial.stores.arterialLactate);
    assert.ok(state.oxygen.vo2<state.oxygen.demand);
  }
});
