import test from 'node:test';
import assert from 'node:assert/strict';
import {courses,startEdema,support} from '../scripts/edema-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {scenarioVitals,issueScenario} from '../src/session-scenario.js';
import {deviceState} from '../src/session-access.js';

const [scape,congestion,shock]=['scape','hf-congestion','lv-shock'].map(profile=>courses(profile));
const cp=run=>run.state.cardioPulmonary;
const total=run=>cp(run).circulation.stressed+cp(run).circulation.unstressed;

test('SCAPE redistributes blood without net gain and responds to reduced respiratory distress',()=>{
  const {unassisted,niv,withdrawn,continued}=scape;
  assert.equal(total(unassisted),100);
  assert.equal(total(niv),100);
  assert.ok(cp(unassisted).circulation.stressed>cp(niv).circulation.stressed);
  assert.ok(cp(unassisted).circulation.lvAfterload>cp(niv).circulation.lvAfterload);
  assert.ok(unassisted.state.sys>congestion.unassisted.state.sys+40);
  assert.ok(withdrawn.state.sys>continued.state.sys);
});

test('congestive phenotype retains excess volume despite respiratory relief',()=>{
  const {initial,niv,unassisted}=congestion;
  assert.ok(total(initial)>total(scape.initial));
  assert.ok(Math.abs(total(initial)-total(niv))<1e-9);
  assert.ok(niv.state.disease.distress<unassisted.state.disease.distress);
  assert.ok(niv.state.disease.congestion>scape.niv.state.disease.congestion);
  assert.ok(cp(niv).mechanics.compliance<cp(scape.niv).mechanics.compliance);
});

test('shock has the lowest flow and oxygenation can improve despite impaired perfusion',()=>{
  for(const stage of ['unassisted','niv','high']){
    for(const other of [scape,congestion]){
      assert.ok(cp(shock[stage]).perfusion<cp(other[stage]).perfusion);
      assert.ok(shock[stage].state.sys<other[stage].state.sys);
    }
  }
  assert.ok(cp(shock.high).perfusion<cp(shock.niv).perfusion);
  assert.ok(cp(shock.high).gas.pao2>cp(shock.niv).gas.pao2);
});

for(const run of [scape,congestion,shock]){
  test(run.initial.state.caseId+' retains its course through serialization, with private inputs and NIV gas sampling',()=>{
    const replay=advance(JSON.parse(JSON.stringify(run.early)),280);
    assert.deepEqual(cp(replay),cp(run.niv));
    assert.equal(cp(replay).mechanics.fio2,cp(run.unassisted).mechanics.fio2);
    assert.ok(cp(replay).gas.pao2>cp(run.unassisted).gas.pao2);
    assert.ok(cp(run.withdrawn).gas.pao2<cp(run.continued).gas.pao2);
    const state=scenarioVitals(replay.state);
    for(const role of ['monitor','vent']){
      const view=deviceState(state,role);
      assert.equal(view.disease,undefined);
      assert.equal(view.egaOnlyCO2,true);
      assert.equal(view.etco2,undefined);
    }
    assert.ok(cp(replay).gas.paco2>0);
  });
}

test('shock admission fits the authored pressures with a weak pump and applies the loss once',()=>{
  const {state}=startEdema('lv-shock');
  const {inputs,autonomic}=state.hemo;
  assert.deepEqual([state.hr,state.sys,state.dia],[108,82,57]);
  const shifts=globalThis.SimtactDisease.modifiers(state.disease);
  assert.equal(autonomic.drivers.contractility,inputs.contractility+shifts.contractility);
  assert.equal(autonomic.drivers.svr,inputs.svr+shifts.svr);
  assert.ok(autonomic.drivers.svr>100&&autonomic.drivers.contractility<50);
  const {sys,dia}=shock.niv.state;
  assert.ok(sys-dia>10&&sys-dia<30);
});

test('moderate unloading and excessive airway pressure have distinct effects in the SCAPE fixture',()=>{
  const ratio=cp(scape.niv).perfusion/cp(scape.unassisted).perfusion;
  assert.ok(ratio>0.8&&ratio<1);
  assert.ok(scape.niv.state.disease.congestion<scape.unassisted.state.disease.congestion);
  assert.ok(cp(scape.high).perfusion<cp(scape.niv).perfusion);
  assert.ok(scape.niv.state.metabolism.oxygen.demand<scape.unassisted.state.metabolism.oxygen.demand);
  assert.equal(scape.niv.state.metabolism.oxygen.debt,0);
});

test('oxygen deficit and both lactate stores balance during shock with delayed arterial rise',()=>{
  let run=startEdema('lv-shock');
  const first=run.state.metabolism;
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
  for(let step=0;step<720;step++){
    const before=run.state.metabolism.stores;
    run=advance(run,0.5);
    const {stores,rates,oxygen}=run.state.metabolism;
    close(stores.tissueLactate-before.tissueLactate,(rates.lactateProduction-rates.lactateWashout)/120);
    close(stores.arterialLactate-before.arterialLactate,(rates.lactateWashout-rates.lactateClearance)/120);
    close(stores.oxygenDebt-before.oxygenDebt,(oxygen.demand-rates.oxygenConsumption)/120);
    if(step===119){
      assert.ok(stores.tissueLactate>first.stores.tissueLactate);
      assert.ok(stores.arterialLactate<first.stores.arterialLactate);
    }
  }
  const m=run.state.metabolism;
  assert.ok(m.oxygen.vo2<m.oxygen.demand&&m.oxygen.debt>0);
  assert.ok(m.lactate.arterial>first.lactate.arterial);
});

test('paused shock resumes without refitting the pump or resetting tissue stores',()=>{
  function command({state,clock},type,at){
    const {generation,phaseRevision}=state.scenario;
    return issueScenario(state,clock,{type,id:type,generation,phaseRevision},'owner',at,'run-'+type);
  }
  const paused=command(shock.early,'pause',shock.early.clock.at);
  const resumed=command(JSON.parse(JSON.stringify(paused)),'resume',shock.early.clock.at+90000);
  const later=advance(resumed,280);
  assert.deepEqual(later.state.metabolism.stores,shock.niv.state.metabolism.stores);
  assert.deepEqual(cp(later).circulation,cp(shock.niv).circulation);
});

test('a restored SCAPE session with the former neutral fit retains its low-flow NIV response',()=>{
  const saved=startEdema('scape');
  const s=saved.state;
  s.hemo=globalThis.SimtactPhysiology.fitHemodynamicState(s,{linked:true,inputs:{},configured:[]});
  s.cardioPulmonary.circulation=globalThis.SimtactCardiopulmonary.initializeCirculation();
  const initial=advance(JSON.parse(JSON.stringify(saved)),60);
  const unassisted=advance(initial,300);
  const niv=advance(support(initial),300);
  // The legacy neutral fit must still exhibit its characteristic admission
  // pressure fall. Updated gas exchange can alter feedback by a rounding
  // increment; this is not a bitwise historical engine replay.
  assert.ok(Math.abs(initial.state.sys-162)<=2);
  assert.ok(saved.state.sys-initial.state.sys>30);
  assert.ok(cp(niv).perfusion>cp(unassisted).perfusion);
});
