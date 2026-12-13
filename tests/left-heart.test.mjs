import test from 'node:test';
import assert from 'node:assert/strict';
import {courses} from '../scripts/edema-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {scenarioVitals} from '../src/session-scenario.js';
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
