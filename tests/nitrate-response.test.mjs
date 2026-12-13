import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,infusion,apply} from '../scripts/nitrate-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {issueTherapy,startCompensation} from '../src/session-physiology.js';

const pk=globalThis.SimtactPharmacology;
const effects=run=>pk.deriveTherapy(run.state.therapy);
const circulation=run=>run.state.cardioPulmonary.circulation;
const total=run=>circulation(run).stressed+circulation(run).unstressed;
const init=pk.initializeTherapy();

test('nitrate catalog, editor and backend accept only the two IV infusion units',()=>{
  const action={...infusion};
  delete action.id;
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-scape');
  for(const [patch,valid] of [[{},true],[{dose:3.6,unit:'mg/h'},true],[{route:'io'},false],
    [{type:'dose',unit:'mcg'},false],[{unit:'mg/min'},false],[{dose:-1},false]]){
    doc.diseaseScenario.patient.therapies=[{...action,...patch}];
    assert.equal(globalThis.SimtactScenario.validateCase(doc).ok,valid);
    const state=pk.applyTherapy(init,{...infusion,...patch});
    if(valid)assert.equal(state.infusions[0].rate,60);
    else assert.equal(state,null);
  }
});

test('legacy sessions backfill only unreferenced nitrate pools and keep all other agents',()=>{
  const old=pk.applyTherapy(pk.initializeTherapy(),{...infusion,drug:'norepinephrine'});
  delete old.compartments.nitroglycerin;
  const restored=pk.cleanTherapy(old);
  assert.deepEqual(restored.compartments.nitroglycerin,init.compartments.nitroglycerin);
  assert.deepEqual(restored.infusions,old.infusions);
  const invalid=pk.applyTherapy(pk.initializeTherapy(),infusion);
  delete invalid.compartments.nitroglycerin;
  assert.equal(pk.cleanTherapy(invalid),null);
});

test('venous effect precedes substantial arterial unloading without a direct heart rate or pump effect',()=>{
  function response(amount){
    const s=structuredClone(init);
    s.compartments.nitroglycerin.effect=amount;
    return pk.deriveTherapy(s);
  }
  const low=response(10),high=response(500);
  assert.ok(low.venousTone<low.arterialTone&&low.arterialTone<0);
  assert.ok(high.arterialTone<low.arterialTone&&high.venousTone<low.venousTone);
  assert.ok(high.arterialTone/high.venousTone>low.arterialTone/low.venousTone);
  assert.deepEqual([high.inotropy,high.chronotropy,high.volume],[0,0,0]);
  let state=pk.applyTherapy(init,infusion);
  for(let i=0;i<120;i++)state=pk.stepTherapy(state,0.5,{perfusion:0});
  assert.equal(state.compartments.nitroglycerin.effect,0);
});

test('starting an infusion upgrades conventional physiology without replacing the clock',()=>{
  const baseline=startCompensation({pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36},{},'owner',0,'clock');
  const run=apply(baseline,infusion);
  assert.equal(run.clock,baseline.clock);
  assert.ok(run.state.cardioPulmonary&&run.state.metabolism);
  assert.equal(issueTherapy(run.state,run.clock,{...infusion,run:'clock'}).duplicate,true);
  assert.ok(effects(advance(run,30)).venousTone<0);
});

for(const profile of ['scape','hf-congestion','lv-shock']){
  test(profile+' preserves circulating volume, titrates, resumes and washes out on simulated time',()=>{
    const {control,treated,continued,withdrawn}=compare(profile);
    assert.ok(Math.abs(total(control)-total(treated))<1e-8);
    assert.ok(circulation(treated).stressed<circulation(control).stressed);
    assert.ok(circulation(treated).lvAfterload<circulation(control).lvAfterload);
    assert.ok(treated.state.disease.congestion<control.state.disease.congestion);
    assert.ok(treated.state.sys<control.state.sys);
    const stopped=apply(treated,{type:'stop',id:'off',infusionId:'ntg'});
    assert.deepEqual(effects(stopped),effects(treated));
    const replay=advance(JSON.parse(JSON.stringify(stopped)),600);
    assert.deepEqual(circulation(replay),circulation(withdrawn));
    assert.ok(effects(continued).venousTone<effects(withdrawn).venousTone);
    const changed=apply(treated,{type:'rate',id:'rate',infusionId:'ntg',dose:1.8,unit:'mg/h'});
    assert.equal(changed.state.therapy.infusions[0].rate,30);
    assert.ok(effects(advance(changed,600)).venousTone>effects(continued).venousTone);
  });
}
