import assert from 'node:assert/strict';
import {test} from 'node:test';
import '../public/physiology-core.js';
import '../public/respiratory-core.js';
import '../public/metabolism-core.js';

const core=globalThis.SimtactMetabolism;
const lung=globalThis.SimtactRespiratory.mechanics({rr:14},null,{drive:14});
const gas={sao2:97,pao2:90,paco2:40,etco2:36,rr:14};
const resting={mechanics:lung,perfusion:5.25,temperature:37,weight:70};
const apnea={...resting,mechanics:{...lung,alveolarVentilation:0,rr:0}};
const near=(actual,expected,tolerance=1e-8)=>
  assert.ok(Math.abs(actual-expected)<tolerance,`${actual} differs from ${expected}`);

function initialize(settings={},context=resting){
  return core.initializeMetabolism({gas,settings,...context});
}

function run(state,seconds,context=resting){
  for(let t=0;t<seconds;t+=0.5)state=core.stepMetabolism(state,Math.min(seconds-t,0.5),context);
  return state;
}

test('preserves initial gas and converges to dimensionally consistent Fick transport at rest',()=>{
  const first=initialize();
  assert.deepEqual(first.gas,gas);
  assert.equal(first.elapsed,0);
  const state=run(first,180);
  const {hb,cao2,cvo2,do2,vo2,demand,svo2,extraction,debt}=state.oxygen;
  const derivedContent=1.34*hb*state.gas.sao2/100+0.0031*state.gas.pao2;
  near(cao2,derivedContent,2e-7);
  near(do2,cao2*52.5);
  near(vo2,(cao2-cvo2)*52.5);
  near(extraction,vo2/do2);
  assert.equal(vo2,demand);
  assert.equal(demand,245);
  assert.equal(debt,0);
  assert.ok(state.gas.paco2>37&&state.gas.paco2<43);
  assert.ok(state.gas.sao2>94&&state.gas.sao2<=98);
  assert.ok(svo2>=65&&svo2<=80);
  near(state.lactate.arterial,1);
});

test('anemia preserves initial saturation while reducing capacity, and low flow reaches an extraction ceiling',()=>{
  const normal=initialize();
  const anemic=initialize({hemoglobin:7});
  assert.equal(anemic.gas.sao2,normal.gas.sao2);
  assert.ok(anemic.oxygen.do2<0.6*normal.oxygen.do2);
  assert.equal(anemic.oxygen.vo2,normal.oxygen.vo2);
  assert.ok(anemic.oxygen.extraction>normal.oxygen.extraction);
  const anemicShock=run(anemic,30,{...resting,perfusion:1.75,settings:{extractionLimit:0.35}});
  near(anemicShock.oxygen.extraction,0.35);
  assert.ok(anemicShock.oxygen.vo2<anemicShock.oxygen.demand);
  assert.ok(anemicShock.oxygen.debt>0);
  assert.ok(anemicShock.gas.sao2>90);
});

test('thermal demand, metabolic suppression, hemodilution and a future blood-product channel remain independent',()=>{
  const normal=initialize();
  const fever=run(normal,0.5,{...resting,temperature:40,settings:{metabolicDemand:125}});
  const suppressed=run(normal,0.5,{...resting,effects:{demandMultiplier:0.55}});
  near(fever.oxygen.demand,245*1.25*Math.pow(2,0.3));
  near(suppressed.oxygen.demand,245*0.55);
  const diluted=run(normal,0.5,{...resting,effects:{hemodilution:0.2}});
  const mixed=run(normal,0.5,{...resting,effects:{hemodilution:0.2,hemoglobinDelta:2}});
  near(diluted.oxygen.hb,10.4);
  near(mixed.oxygen.hb,12.4);
  assert.ok(diluted.oxygen.do2<normal.oxygen.do2);
  assert.ok(diluted.rates.hemoglobinOxygenChange<0);
});

test('room-air apnea consumes the lung reserve and PaCO2 rises at a first-minute physiological scale',()=>{
  const patient=run(initialize(),180);
  const afterMinute=run(patient,60,apnea);
  const after75s=run(afterMinute,15,apnea);
  assert.ok(afterMinute.gas.paco2-patient.gas.paco2>5&&afterMinute.gas.paco2-patient.gas.paco2<13);
  assert.ok(after75s.gas.paco2-patient.gas.paco2<15);
  assert.ok(after75s.gas.paco2>afterMinute.gas.paco2);
  assert.equal(afterMinute.rates.co2Elimination,0);
  assert.equal(afterMinute.gas.rr,0);
  assert.equal(afterMinute.gas.etco2,0);
  assert.ok(afterMinute.gas.sao2<patient.gas.sao2);
  assert.ok(after75s.gas.sao2<afterMinute.gas.sao2);
  assert.ok(after75s.stores.lungO2<patient.stores.lungO2);
});

test('preoxygenation and FRC preserve oxygen during apnea; oxygen inflow requires a patent airway',()=>{
  const room=run(initialize(),180);
  const enriched=run(room,200,{...resting,mechanics:{...lung,fio2:1}});
  assert.ok(enriched.stores.lungO2>4*room.stores.lungO2);
  const roomApnea=run(room,90,apnea);
  const enrichedApnea=run(enriched,90,apnea);
  const supplied=run(room,180,{...apnea,apneicFio2:1});
  const blocked=run(room,180,{...resting,airwayObstructed:true,apneicFio2:1});
  const lowFrc=run(run(initialize({frc:1.2}),180),90,apnea);
  assert.ok(enrichedApnea.gas.sao2>roomApnea.gas.sao2+20);
  assert.ok(lowFrc.gas.sao2<roomApnea.gas.sao2-20);
  assert.ok(supplied.gas.sao2>blocked.gas.sao2+30);
  assert.ok(supplied.rates.oxygenApneic>0);
  near(supplied.gas.paco2,run(room,180,apnea).gas.paco2,2);
  assert.equal(blocked.rates.oxygenApneic,0);
  assert.equal(blocked.rates.oxygenVentilation,0);
  assert.equal(blocked.rates.co2Elimination,0);
  assert.equal(blocked.gas.rr,0);
});

test('alveolar ventilation independently changes PaCO2 and supports measurable EtCO2',()=>{
  const patient=run(initialize(),180);
  const low=run(patient,120,{...resting,mechanics:{...lung,alveolarVentilation:2.5,rr:8}});
  const high=run(patient,120,{...resting,mechanics:{...lung,alveolarVentilation:8,rr:24}});
  assert.ok(low.gas.paco2>patient.gas.paco2+4);
  assert.ok(high.gas.paco2<patient.gas.paco2-6);
  for(const sample of [low,high]){
    assert.ok(sample.gas.etco2>0&&sample.gas.etco2<sample.gas.paco2);
  }
});

test('Henderson-Hasselbalch, acute noncarbonate buffering and chronic or mixed initial states agree',()=>{
  function check(state){
    const {bicarbonate,ph,baseExcess}=state.acidBase;
    near(ph,6.1+Math.log10(bicarbonate/(0.0307*state.gas.paco2)));
    near(baseExcess,0.9287*(bicarbonate-24.4+14.83*(ph-7.4)),5e-8);
  }
  const normal=initialize();
  const acute=run(normal,60,apnea);
  assert.ok(acute.acidBase.ph<normal.acidBase.ph);
  assert.ok(acute.acidBase.bicarbonate>normal.acidBase.bicarbonate);
  near(acute.acidBase.baseExcess,normal.acidBase.baseExcess);
  const chronic=initialize({paco2:60,bicarbonate:33});
  const metabolic=initialize({bicarbonate:14,paco2:40});
  const mixed=initialize({bicarbonate:14,paco2:60});
  const alkalosis=initialize({bicarbonate:30,paco2:29});
  assert.equal(chronic.gas.paco2,60);
  assert.ok(chronic.acidBase.ph>7.3&&chronic.acidBase.ph<7.4);
  assert.ok(mixed.acidBase.ph<metabolic.acidBase.ph);
  assert.ok(alkalosis.acidBase.ph>7.5);
  assert.ok(mixed.acidBase.baseExcess<-11);
  for(const sample of [normal,acute,chronic,mixed,metabolic,alkalosis])check(sample);
});

test('no-flow stops systemic transport; CPR and ROSC release tissue CO2 and lactate on the same timeline',()=>{
  const initial=run(initialize(),180);
  const immediate=core.stepMetabolism(initial,0,{...resting,perfusion:0});
  assert.equal(immediate.elapsed,initial.elapsed);
  assert.deepEqual(immediate.stores,initial.stores);
  assert.equal(immediate.oxygen.do2,0);
  assert.equal(immediate.oxygen.vo2,0);
  assert.equal(immediate.oxygen.svo2,null);
  assert.equal(immediate.gas.etco2,0);
  const noFlow=run(initial,180,{...resting,perfusion:0});
  near(noFlow.stores.oxygenDebt,245*3);
  near(noFlow.gas.sao2,initial.gas.sao2);
  near(noFlow.gas.paco2,initial.gas.paco2);
  near(noFlow.lactate.arterial,initial.lactate.arterial);
  assert.equal(noFlow.rates.co2Transport,0);
  assert.equal(noFlow.rates.co2Elimination,0);
  assert.equal(noFlow.rates.lactateClearance,0);
  assert.ok(noFlow.stores.tissueCO2>initial.stores.tissueCO2);
  assert.ok(noFlow.stores.tissueLactate>initial.stores.tissueLactate);
  const cpr=run(noFlow,60,{...resting,perfusion:1.75});
  assert.ok(cpr.oxygen.do2>0&&cpr.oxygen.do2<initial.oxygen.do2);
  assert.ok(cpr.gas.etco2>0&&cpr.gas.etco2<cpr.gas.paco2-12);
  const recovered=run(cpr,240);
  assert.ok(recovered.lactate.arterial>cpr.lactate.arterial);
  assert.ok(recovered.gas.etco2>cpr.gas.etco2);
  const later=run(recovered,1800);
  assert.ok(later.lactate.arterial<recovered.lactate.arterial);
});

test('adrenergic lactate and clearance can vary at the same delivery without a mandatory deficit',()=>{
  const initial=initialize();
  const baseline=run(initial,300);
  const adrenergic=run(initial,300,{...resting,effects:{adrenergic:1}});
  const slowClearance=run(initial,300,{...resting,settings:{clearance:0.15}});
  assert.equal(adrenergic.oxygen.debt,0);
  assert.equal(slowClearance.oxygen.debt,0);
  assert.ok(adrenergic.lactate.arterial>baseline.lactate.arterial+0.08);
  assert.ok(slowClearance.lactate.arterial>baseline.lactate.arterial+0.08);
  assert.ok(adrenergic.rates.lactateProduction>baseline.rates.lactateProduction);
  assert.ok(slowClearance.rates.lactateClearance<baseline.rates.lactateClearance);
});

test('gas and lactate stores close their per-step mass balances, including profile changes and no-flow',()=>{
  let state=initialize();
  const settings={hemoglobin:8,frc:1};
  const scenarios=[resting,{...resting,perfusion:0},{...apnea,apneicFio2:0.85},
    {...resting,perfusion:1.8,settings,effects:{hemodilution:0.1,adrenergic:0.7}},
    {...resting,mechanics:{...lung,fio2:0.7},settings}];
  for(const context of scenarios){
    for(let i=0;i<60;i++){
      const step=core.stepMetabolism(state,0.5,context);
      const {stores:after,rates}=step;
      const {stores:before}=state;
      const dt=0.5/60;
      near(after.lungO2-before.lungO2,
        rates.lungVolumeOxygenChange+dt*(rates.oxygenVentilation+rates.oxygenApneic-rates.oxygenLungTransfer));
      near(after.bloodO2-before.bloodO2,
        rates.hemoglobinOxygenChange+dt*(rates.oxygenLungTransfer-rates.oxygenConsumption));
      near(after.tissueCO2+after.arterialCO2-before.tissueCO2-before.arterialCO2,
        dt*(rates.co2Production-rates.co2Elimination));
      near(after.tissueLactate+after.arterialLactate-before.tissueLactate-before.arterialLactate,
        dt*(rates.lactateProduction-rates.lactateClearance));
      assert.ok(step.oxygen.vo2<=step.oxygen.do2*step.settings.extractionLimit+1e-8);
      state=step;
    }
  }
});

test('determinism, sanitization and extreme scenarios keep every stored quantity finite',()=>{
  const initial=initialize({lactate:5,hemoglobin:5,frc:0.7,metabolicDemand:280});
  const extreme={...apnea,airwayObstructed:true,temperature:43,perfusion:0.15};
  const before=JSON.stringify(initial);
  const progressed=run(initial,600,extreme);
  assert.deepEqual(run(JSON.parse(before),600,extreme),progressed);
  assert.equal(JSON.stringify(initial),before);
  assert.deepEqual(core.cleanMetabolism(JSON.parse(JSON.stringify(progressed))),progressed);
  assert.equal(core.cleanMetabolism({...progressed,stores:{...progressed.stores,tissueCO2:-1}}),null);
  assert.deepEqual(core.cleanSettings({hemoglobin:Infinity,clearance:-10,lactate:300}),
    {...core.defaultSettings,clearance:0,lactate:35});
  assert.equal(core.stepMetabolism(progressed,20,resting).elapsed,600.5);
  assert.ok(Object.values(progressed.stores).every(Number.isFinite));
  assert.ok(Object.values(progressed.rates).every(Number.isFinite));
});
