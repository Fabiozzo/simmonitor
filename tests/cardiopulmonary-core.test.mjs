import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/physiology-core.js';
import '../public/cardiopulmonary-core.js';
import '../public/respiratory-core.js';

const flow=globalThis.SimtactCardiopulmonary;
const hemo=globalThis.SimtactPhysiology;
const respiratory=globalThis.SimtactRespiratory;
const neutral=flow.initializeCirculation();
const baseline=hemo.deriveHemodynamics({});

function run(context,previous=neutral,steps=160){
  let state=previous;
  for(let i=0;i<steps;i++)state=flow.stepCirculation(state,0.5,context);
  return state;
}

test('neutral coupling preserves conventional outputs, response and startup sample',()=>{
  assert.equal(neutral.strokeFactor,1);
  assert.equal(neutral.venousPressure,5);
  const inputs={hr:80,volume:83,contractility:74,svr:109,obstruction:12};
  const reflex=hemo.initializeAutonomicState(inputs);
  const effects={volume:6,inotropy:9,arterialTone:13};
  assert.deepEqual(hemo.deriveHemodynamics(inputs,reflex,effects,neutral),
    hemo.deriveHemodynamics(inputs,reflex,effects));
  assert.deepEqual(hemo.stepAutonomicState(reflex,0.5,inputs,100,undefined,effects,neutral),
    hemo.stepAutonomicState(reflex,0.5,inputs,100,undefined,effects));
  assert.deepEqual(hemo.targetPatch({linked:true,inputs,autonomic:reflex},effects,neutral),
    hemo.targetPatch({linked:true,inputs,autonomic:reflex},effects));
});

test('systemic filling pressure follows stressed blood volume and redistribution conserves total volume',()=>{
  const low=run({baseline,volume:65});
  const filled=run({baseline,volume:65,fluid:15});
  const recruited=run({baseline,volume:65,venousTone:50});
  assert.equal(low.stressed+low.unstressed,65);
  assert.equal(filled.stressed+filled.unstressed,80);
  assert.equal(recruited.stressed+recruited.unstressed,65);
  assert.ok(recruited.stressed>low.stressed);
  assert.ok(recruited.unstressed<low.unstressed);
  assert.ok(filled.pmsf>low.pmsf);
  assert.ok(recruited.pmsf>low.pmsf);
  assert.ok(recruited.venousReturn>low.venousReturn);
});

test('mean pleural pressure influences return independently of mean airway pressure',()=>{
  const rest=run({baseline,mechanics:{pleuralPressure:0}});
  const positive=run({baseline,mechanics:{meanAirwayPressure:16,peep:8,pleuralPressure:6}});
  const airwayOnly=run({baseline,mechanics:{meanAirwayPressure:25,peep:16,pleuralPressure:6}});
  const spontaneous=run({baseline,mechanics:{pleuralPressure:-2}});
  assert.deepEqual(positive,airwayOnly);
  assert.ok(positive.venousPressure>rest.venousPressure);
  assert.ok(positive.gradient<rest.gradient);
  assert.ok(positive.venousReturn<rest.venousReturn);
  assert.ok(positive.lvAfterload<rest.lvAfterload);
  assert.ok(spontaneous.venousReturn>rest.venousReturn);
});

test('raised pleural pressure causes a greater relative loss of return in hypovolaemia',()=>{
  const mechanics={pleuralPressure:6,peep:10,meanAirwayPressure:16,autoPeep:2};
  const normal=run({baseline,mechanics});
  const hypovolaemic=run({baseline:hemo.deriveHemodynamics({volume:64}),mechanics,volume:64});
  assert.ok(hypovolaemic.gradient<normal.gradient);
  assert.ok(hypovolaemic.strokeFactor<normal.strokeFactor);
});

test('recruitment and overdistension can give opposite responses to PEEP',()=>{
  const low=run({baseline,mechanics:{shunt:0.38,pleuralPressure:-4.3}});
  const recruited=run({baseline,mechanics:{peep:8,shunt:0.22,pleuralPressure:-2.3,
    recruitment:0.7,overdistension:0.05}});
  const overdistended=run({baseline,mechanics:{peep:20,shunt:0.22,pleuralPressure:7,
    recruitment:0.8,overdistension:0.8,autoPeep:4}});
  assert.ok(recruited.pulmonaryResistance<low.pulmonaryResistance);
  assert.ok(recruited.strokeFactor>low.strokeFactor);
  assert.ok(overdistended.pulmonaryResistance>recruited.pulmonaryResistance);
  assert.ok(overdistended.strokeFactor<recruited.strokeFactor);
});

test('one pressure-controlled mode can increase or decrease output with the same PEEP change',()=>{
  const vent={on:true,mode:'PCV+',f:14,dpc:9,pHi:40,plim:40,fio2:40};
  function output(peep,patient,substrate){
    const mechanics=respiratory.mechanics(patient,{...vent,peep});
    const baseline=hemo.deriveHemodynamics(substrate);
    const circulation=run({baseline,mechanics,...substrate});
    return hemo.deriveHemodynamics(substrate,undefined,undefined,circulation).co;
  }
  const oedema={drive:0,lC:15,lShunt:55,lRecl:100};
  const weakness={contractility:46,svr:120};
  assert.ok(output(8,{drive:0},{})<output(2,{drive:0},{}));
  assert.ok(output(8,oedema,weakness)>output(2,oedema,weakness));
  assert.ok(output(16,oedema,weakness)<output(8,oedema,weakness));
});

test('right ventricular weakness amplifies pulmonary afterload and low left function amplifies arterial afterload',()=>{
  const partial={baseline,mechanics:{pleuralPressure:3,overdistension:0.5,autoPeep:5}};
  const strong=run(partial);
  const right=run({...partial,rvFunction:45});
  const highTone=hemo.deriveHemodynamics({svr:145});
  const left=run({baseline:highTone,contractility:45});
  const maintained=run({baseline:highTone,contractility:100});
  assert.equal(strong.rvAfterload,right.rvAfterload);
  assert.ok(right.venousPressure>strong.venousPressure);
  assert.ok(right.strokeFactor<strong.strokeFactor);
  assert.equal(left.lvAfterload,maintained.lvAfterload);
  assert.ok(left.strokeFactor<maintained.strokeFactor);
});

test('conventional projection applies loading once and feeds the same MAP back to the reflex',()=>{
  const inputs={contractility:65,svr:108,volume:78};
  const reflex=hemo.initializeAutonomicState(inputs);
  const medications={volume:5,inotropy:6,arterialTone:8};
  const uncoupled=hemo.deriveHemodynamics(inputs,reflex,medications);
  const circulation=run({baseline:uncoupled,mechanics:{pleuralPressure:6,autoPeep:8},
    contractility:inputs.contractility,volume:inputs.volume,fluid:medications.volume});
  const coupled=hemo.deriveHemodynamics(inputs,reflex,medications,circulation);
  assert.equal(coupled.svr,uncoupled.svr);
  assert.equal(coupled.sv,uncoupled.sv*circulation.strokeFactor);
  assert.equal(coupled.map,circulation.venousPressure+coupled.co*coupled.svr);
  assert.ok(Math.abs(circulation.venousReturn-coupled.co)<1e-12);
  assert.ok(Math.abs(circulation.gradient-(circulation.pmsf-circulation.venousPressure))<1e-12);
  const legacyTick=hemo.stepAutonomicState(reflex,0.5,inputs,100,undefined,medications);
  const coupledTick=hemo.stepAutonomicState(reflex,0.5,inputs,100,undefined,medications,circulation);
  assert.ok(coupledTick.responses.vasoconstrictor>legacyTick.responses.vasoconstrictor);
});

test('pressure, flow and vessel-load changes are bounded and continuous on accepted simulation ticks',()=>{
  const extreme={baseline:{svr:Infinity,co:500},volume:35,fluid:2,obstruction:95,
    rvFunction:20,lvFunction:20,venousTone:200,
    mechanics:{pleuralPressure:1e9,shunt:1,autoPeep:1e9,recruitment:-12,overdistension:5}};
  const first=flow.stepCirculation(neutral,0.5,extreme);
  const sustained=run(extreme);
  assert.equal(flow.stepCirculation(neutral,50,extreme).strokeFactor,first.strokeFactor);
  assert.ok(first.pleuralPressure>neutral.pleuralPressure&&first.pleuralPressure<10);
  assert.ok(sustained.pleuralPressure>first.pleuralPressure);
  assert.ok(sustained.strokeFactor>=0&&sustained.strokeFactor<0.001);
  assert.ok(sustained.venousReturn<0.03);
  assert.ok(Object.values(sustained).every(Number.isFinite));
  assert.deepEqual(flow.cleanCirculation(JSON.parse(JSON.stringify(sustained))),sustained);
  assert.deepEqual(flow.stepCirculation(sustained,Infinity,extreme),sustained);
  assert.equal(flow.cleanCirculation({...sustained,version:0}),null);
  const disconnected=run({baseline,volume:35},sustained);
  assert.ok(disconnected.pleuralPressure<sustained.pleuralPressure);
  assert.ok(disconnected.strokeFactor>sustained.strokeFactor);
});

test('dynamic pulmonary transit separates right and left responses and converges without double loading',()=>{
  const context={baseline,transit:true,volume:75,mechanics:{pleuralPressure:3,autoPeep:6}};
  const initial=run({...context,mechanics:{}});
  const early=run(context,initial,2);
  assert.ok(early.rightFactor<early.strokeFactor&&early.strokeFactor<initial.strokeFactor);
  assert.ok(early.venousReturn<baseline.co*early.strokeFactor);
  assert.deepEqual(flow.cleanCirculation(JSON.parse(JSON.stringify(early))),early);
  const settled=run(context,early);
  assert.ok(Math.abs(settled.strokeFactor-run({...context,transit:false}).strokeFactor)<1e-6);
  const recovery=run({...context,mechanics:{}},settled,2);
  assert.ok(recovery.rightFactor>recovery.strokeFactor);
  assert.ok(Math.abs(run({...context,mechanics:{}},recovery).strokeFactor-initial.strokeFactor)<1e-6);
  assert.equal(run({...context,transit:false},early).rightFactor,undefined);
});

test('congestion limits extra filling and weak pumps remain sensitive to elevated afterload',()=>{
  const inputs={baseline,lvFunction:35,mechanics:{pleuralPressure:-10}};
  assert.ok(run({...inputs,leftCongestion:0.9}).strokeFactor<run({...inputs,leftCongestion:0}).strokeFactor);
  const output=svr=>run({...inputs,leftCongestion:1,baseline:{...baseline,svr}}).strokeFactor;
  assert.ok(output(28)>output(28.8));
  const reflex=hemo.initializeAutonomicState({contractility:35});
  assert.equal(hemo.effectiveContractility(reflex,{inotropy:12}),47);
  assert.equal(hemo.effectiveContractility(reflex,{inotropy:-100}),20);
});
