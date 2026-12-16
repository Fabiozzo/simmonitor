import test from 'node:test';
import assert from 'node:assert/strict';
import {arm,initial,trials,read,delayedScape} from '../scripts/a2-edema.mjs';
import {reference,comparison} from '../scripts/a2-3cpo.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {prepareRespiration} from '../src/session-cardiopulmonary.js';
import {advanceDisease,diseaseLungInputs,diseaseModifiers} from '../src/session-disease.js';
import {deviceState} from '../src/session-access.js';

test('A2.4: separate gas feedback from distress, explicit apnea and display overrides',()=>{
  const {state}=arm(initial('scape'));
  function response(paco2,drive=32){
    return prepareRespiration({...state,spo2:40,etco2:120,
      cardioPulmonary:{...state.cardioPulmonary,drive},
      metabolism:{...state.metabolism,gas:{...state.metabolism.gas,paco2}}},0.5);
  }
  const low=response(20),high=response(65);
  assert.ok(low.edemaEffort.change<0&&high.edemaEffort.change>0);
  assert.ok(high.mechanics.drive>low.mechanics.drive);
  assert.ok(high.mechanics.tidalVolume>low.mechanics.tidalVolume);
  assert.equal(response(70,0).mechanics.effectiveDrive,0);
  assert.equal(prepareRespiration(state,0.5,{arrest:true}).mechanics.effectiveDrive,0);
  assert.equal(prepareRespiration(state,0.5).edemaEffort.change,response(state.metabolism.gas.paco2).edemaEffort.change);
});

test('A2.4: no second stress offset at onset, chronotropic contribution respects reserve',()=>{
  const {state}=initial('scape');
  assert.equal(diseaseModifiers(state).distressRate,0);
  const disease={...state.disease,distress:1};
  assert.ok(diseaseModifiers({...state,disease}).distressRate>0);
  const config={...disease.config,reserve:0};
  assert.equal(diseaseModifiers({...state,disease:{...disease,config}}).distressRate,0);
});

test('A2.4: 3CPO gas reference and separate one-hour treatment arms',()=>{
  const start=read(reference());
  assert.equal(start.co2,7.6);
  assert.equal(start.ph,7.22);
  const [o,c,n]=comparison();
  assert.ok(c.o2>o.o2&&n.o2>o.o2);
  assert.ok(c.pleural>o.pleural&&n.pleural>c.pleural);
  assert.ok(c.congestion<o.congestion&&n.congestion<c.congestion);
  assert.ok(n.co2<o.co2&&n.ph>o.ph);
  // Engineering regression check on the combined direction only.
  assert.ok((c.co2+n.co2)/2<o.co2&&(c.ph+n.ph)/2>o.ph);
});

test('A2.4: nitrate and loop diuretic act through different compartments at matched NIV',()=>{
  const base=initial('scape');
  const run=key=>advance(arm(base,trials[key]),900);
  const control=read(run('niv')),nitrate=read(run('nitrate')),loop=read(run('diuretic')),both=run('both');
  assert.ok(nitrate.lv<control.lv&&nitrate.sbp<control.sbp);
  assert.ok(loop.urine>control.urine&&read(both).urine>nitrate.urine);
  const r=both.state.renal;
  assert.ok(Math.abs(r.intake-r.urine-r.vascular-r.interstitial)<1e-6);
  assert.deepEqual(read(advance(both,30)),read(advance(JSON.parse(JSON.stringify(both)),30)));
});

test('A2.4: delivered volumes remain synchronized when spontaneous effort increases',()=>{
  const run=advance(arm(initial('hf-congestion'),trials.cpap),600);
  const s=run.state,view=deviceState(s,'vent'),link=view.deviceVentilation;
  const panel=globalThis.SimtactRespiratory.legacyPhysio({...view,...link.lungInputs,
    drive:link.effectiveDrive,cardioPulmonary:{version:1}},view.vent,{tidalTransmission:link.tidalTransmission});
  assert.ok(link.tidalTransmission>1.06);
  assert.equal(panel.vte,s.cardioPulmonary.mechanics.tidalVolume);
  assert.equal(view.egaOnlyCO2,true);
  assert.ok(!('etco2' in view)&&!('edemaEffort' in view));
});

test('A2.4: delayed nitrate comparison uses matched ventilation and a common pretreatment minute',()=>{
  const {rows}=delayedScape();
  const [control,lower,higher]=rows.filter(row=>row.seconds===300);
  assert.ok(control.sbp>lower.sbp&&lower.sbp>higher.sbp);
  assert.ok(control.lv>lower.lv&&lower.lv>higher.lv);
  assert.ok(control.congestion>lower.congestion&&lower.congestion>higher.congestion);
  assert.ok(rows.every(r=>r.signal&&r.co>0));
});

test('A2.4c: hypocapnia withdraws patient effort without suppressing pressure-delivered volume',()=>{
  const respiratory=globalThis.SimtactRespiratory;
  const patient={lC:50,lR:10,drive:24};
  const evaluate=(ps,chemo)=>respiratory.mechanics(patient,
    {mode:'NIV',on:true,peep:8,dps:ps,fio2:40,h:174,sex:'m'},
    {drive:24,edemaEffort:chemo,distress:0.2});
  const normal=evaluate(0,0),low=evaluate(0,-0.8),high=evaluate(0,0.8);
  assert.equal(low.effectiveDrive,normal.effectiveDrive);
  assert.ok(normal.tidalVolume-low.tidalVolume>high.tidalVolume-normal.tidalVolume);
  const supported=evaluate(8,-0.8);
  assert.ok(supported.tidalVolume>low.tidalVolume);
  assert.ok(supported.alveolarVentilation>low.alveolarVentilation);
});

test('A2.4c: arterial pH modulates effort at matched PaCO2, without overriding apnea',()=>{
  const {state}=arm(initial('scape'));
  const make=(ph,drive=32)=>({...state,
    cardioPulmonary:{...state.cardioPulmonary,drive},
    metabolism:{...state.metabolism,acidBase:{...state.metabolism.acidBase,ph}}});
  const acid=prepareRespiration(make(7.20),20);
  const neutral=prepareRespiration(make(7.40),20);
  const alk=prepareRespiration(make(7.60),20);
  assert.equal(acid.edemaEffort.change,alk.edemaEffort.change);
  assert.ok(acid.edemaEffort.acid>0&&alk.edemaEffort.acid<0);
  assert.ok(acid.mechanics.drive>neutral.mechanics.drive&&neutral.mechanics.drive>alk.mechanics.drive);
  assert.ok(acid.mechanics.alveolarVentilation>alk.mechanics.alveolarVentilation);
  assert.equal(prepareRespiration(make(7.10,0),20).mechanics.effectiveDrive,0);
  assert.equal(prepareRespiration(make(7.10),20,{arrest:true}).mechanics.effectiveDrive,0);
  // A pre-A2.4c snapshot has no acid channel. First zero-duration
  // projection must not introduce an instantaneous change.
  const legacy=make(7.20);
  legacy.cardioPulmonary.edemaEffort={generation:state.disease.generation,change:0.1};
  const zero=prepareRespiration(legacy,0);
  assert.equal(zero.edemaEffort.acid,0);
  assert.equal(zero.edemaEffort.change,0.1);
  const saved=JSON.parse(JSON.stringify({...make(7.20),cardioPulmonary:acid}));
  assert.deepEqual(prepareRespiration(saved,0.5).edemaEffort,
    prepareRespiration({...make(7.20),cardioPulmonary:acid},0.5).edemaEffort);
});

test('A2.4d: residual pulmonary fluid persists after unloading without a second volume effect',()=>{
  const {state}=advance(initial('scape'),60);
  const old={...state,disease:{...state.disease,congestion:0.6,edemaFluid:0.6},
    cardioPulmonary:{...state.cardioPulmonary,circulation:{...state.cardioPulmonary.circulation,
      lvAfterload:1,stressed:30,pleuralPressure:4,strokeFactor:1,pulmonaryLoad:0}}};
  const unloaded=advanceDisease(old,300);
  assert.ok(unloaded.disease.congestion<0.3);
  assert.ok(unloaded.disease.edemaFluid>0.55);
  const {edemaFluid,...legacyDisease}=unloaded.disease;
  const legacy={...unloaded,disease:legacyDisease};
  const wet=diseaseLungInputs(unloaded),dry=diseaseLungInputs(legacy);
  assert.ok(wet.lC<dry.lC&&wet.lShunt>dry.lShunt);
  assert.equal(wet.lRecl,dry.lRecl);
  assert.deepEqual(diseaseModifiers(unloaded),diseaseModifiers(legacy));
  assert.deepEqual(advanceDisease(JSON.parse(JSON.stringify(unloaded)),0.5).disease,
    advanceDisease(unloaded,0.5).disease);
  const upgraded=advanceDisease(legacy,0.5);
  assert.ok(Math.abs(upgraded.disease.edemaFluid-legacyDisease.congestion)<0.01);
});

test('A2.4d.2: recruitment and derecruitment lag pressure changes and retain their state',()=>{
  const base=advance(initial('scape'),60);
  const supported=arm(base,{peep:8,ps:0});
  const first=prepareRespiration(supported.state,0.5);
  const late=prepareRespiration(supported.state,60);
  assert.ok(first.mechanics.recruitment>0);
  assert.ok(first.mechanics.recruitment<late.mechanics.recruitment);
  assert.ok(late.mechanics.recruitment<late.mechanics.recruitmentTarget);
  const established=advance(supported,60);
  const removed=arm(established,{peep:null,fio2:40});
  const early=prepareRespiration(removed.state,0.5);
  const after=prepareRespiration(removed.state,30);
  assert.ok(early.mechanics.recruitment>after.mechanics.recruitment);
  assert.ok(after.mechanics.recruitment>=after.mechanics.recruitmentTarget);
  assert.deepEqual(advance(JSON.parse(JSON.stringify(established)),10).state.cardioPulmonary,
    advance(established,10).state.cardioPulmonary);
  assert.equal(prepareRespiration(established.state,0).mechanics.recruitment,
    established.state.cardioPulmonary.mechanics.recruitment);
});

test('A2.4d.3: low V/Q and shunt are distinct bounded outputs, with no direct FiO2 correction of shunt',()=>{
  const r=globalThis.SimtactRespiratory;
  const patient={lC:30,lR:10,lShunt:35,lVq:0,lRecl:65,drive:25};
  const measure=(peep,fio2,edemaShunt)=>r.mechanics(patient,
    {mode:'NIV',on:true,peep,dps:0,fio2,h:174,sex:'m'},
    {drive:25,...(edemaShunt===undefined?{}:{edemaShunt})});
  const legacy=measure(0,21),mixed=measure(0,21,0.30),oxygenated=measure(0,80,0.30);
  assert.ok(mixed.shunt<legacy.shunt&&mixed.shunt>0);
  assert.ok(mixed.lowVq>0&&mixed.lowVq<=60);
  assert.equal(mixed.shunt,oxygenated.shunt);
  assert.equal(mixed.lowVq,oxygenated.lowVq);
  const recruited=measure(8,21,0.30);
  assert.ok(recruited.shunt<mixed.shunt&&recruited.lowVq<mixed.lowVq);
  assert.equal(measure(0,21,0).lowVq,legacy.lowVq);
  assert.equal(measure(0,21,0).shunt,legacy.shunt);
  const healthy=prepareRespiration(arm(initial('scape')).state,0.5);
  assert.ok(healthy.mechanics.lowVq>0);
});

test('A2.4e: left-heart ventilation budget closes and positive expiratory pressure reduces nominal interface dead space',()=>{
  const r=globalThis.SimtactRespiratory;
  const patient={lC:30,lR:10,lShunt:35,lVq:0,lRecl:65,drive:25};
  const measure=(peep,ps)=>r.mechanics(patient,
    {mode:'NIV',on:true,peep,dps:ps,fio2:40,h:174,sex:'m'},
    {drive:25,edemaEffort:0,distress:0.6,nivMaskMl:30});
  for(const m of [measure(0,0),measure(8,0),measure(8,8)]){
    const b=m.ventilationBudget;
    assert.ok(Math.abs(b.inspired-b.anatomical-b.instrumental-b.alveolar-b.effective)<1e-9);
    assert.equal(m.alveolarVentilation,b.effective);
    assert.ok(m.muscleLoad>=0);
  }
  assert.ok(measure(8,0).ventilationBudget.instrumental<measure(0,0).ventilationBudget.instrumental);
  assert.ok(measure(8,8).muscleLoad<measure(8,0).muscleLoad);
  const apnea=r.mechanics({...patient,drive:0},null,{drive:0,edemaEffort:0,distress:0.6});
  assert.equal(apnea.alveolarVentilation,0);
  assert.equal(apnea.muscleLoad,0);
});
test('A2.4e: recruited units recover part of compliance without changing edema or vascular load',()=>{
  const {state}=advance(arm(initial('hf-congestion'),{peep:8,ps:0}),60);
  const set=recruitment=>({...state,cardioPulmonary:{...state.cardioPulmonary,
    mechanics:{...state.cardioPulmonary.mechanics,recruitment}}});
  const closed=set(0),opened=set(0.65);
  const a=diseaseLungInputs(closed),b=diseaseLungInputs(opened);
  assert.ok(b.lC>a.lC&&b.lC<=(state.lC??50));
  assert.equal(a.lShunt,b.lShunt);
  assert.deepEqual(diseaseModifiers(closed),diseaseModifiers(opened));
  assert.deepEqual(diseaseLungInputs(JSON.parse(JSON.stringify(opened))),b);
});

test('A2.4f: elastic, resistive and threshold loads are nonnegative and support reduces patient pressure at matched mechanics',()=>{
  const r=globalThis.SimtactRespiratory;
  const patient={lC:35,lR:12,lShunt:30,lRecl:65,drive:24};
  const run=(ps=0,p=patient)=>r.mechanics(p,
    {mode:'NIV',on:true,peep:8,dps:ps,fio2:40,h:174,sex:'m'},
    {drive:p.drive,edemaEffort:0,distress:0.5});
  const base=run(),assist=run(8),obstruction=run(0,{...patient,lR:35});
  for(const m of [base,assist,obstruction]){
    const w=m.workProxy;
    for(const key of ['elastic','resistive','threshold','assistance','patientPressure','pressureTimeLoad']){
      assert.ok(Number.isFinite(w[key])&&w[key]>=0);
    }
    assert.equal(w.patientPressure,Math.max(0,w.elastic+w.resistive+w.threshold-w.assistance));
  }
  assert.ok(obstruction.workProxy.resistive>base.workProxy.resistive);
  assert.ok(assist.workProxy.assistance>base.workProxy.assistance);
  const leak=run(8,{...patient,vevt:'perdita'});
  assert.ok(leak.workProxy.assistance<assist.workProxy.assistance);
  const apnea=run(8,{...patient,drive:0});
  assert.equal(apnea.workProxy.pressureTimeLoad,0);
});
test('A2.4f: high load and impaired oxygen supply erode reserve; unloading permits recovery',()=>{
  const {state}=advance(arm(initial('scape')),60);
  const gen=state.disease.generation;
  function make(load,supply,reserve=0.7){
    const oxygen=state.metabolism.oxygen;
    return {...state,cardioPulmonary:{...state.cardioPulmonary,
      edemaNeuro:{generation:gen,reserve,pattern:0,relativeLoad:1,supply},
      mechanics:{...state.cardioPulmonary.mechanics,workProxy:{pressureTimeLoad:load}}},
      metabolism:{...state.metabolism,oxygen:{...oxygen,vo2:oxygen.demand*supply}}};
  }
  const heavy=prepareRespiration(make(12,0.4),5);
  const aerobic=prepareRespiration(make(12,1),5);
  const unloaded=prepareRespiration(make(0.5,1),5);
  assert.ok(heavy.edemaNeuro.reserve<aerobic.edemaNeuro.reserve);
  assert.ok(aerobic.edemaNeuro.reserve<0.7&&unloaded.edemaNeuro.reserve>0.7);
  assert.ok(heavy.edemaNeuro.pattern>0&&unloaded.edemaNeuro.pattern<0);
  const source=make(12,0.4);
  assert.deepEqual(prepareRespiration(JSON.parse(JSON.stringify(source)),0.5),prepareRespiration(source,0.5));
  assert.equal(prepareRespiration(source,0).edemaNeuro.reserve,0.7);
  assert.equal(prepareRespiration({...source,cardioPulmonary:{...source.cardioPulmonary,drive:0}},5).mechanics.effectiveDrive,0);
  assert.equal(prepareRespiration(source,5,{arrest:true}).mechanics.effectiveDrive,0);
});
