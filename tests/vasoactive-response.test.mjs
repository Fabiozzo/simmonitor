import test from 'node:test';
import assert from 'node:assert/strict';
import {trial,nor,dob} from '../scripts/vasoactive-response.mjs';
import {apply,infusion} from '../scripts/nitrate-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {startEdema} from '../scripts/edema-response.mjs';
import {issueTherapy} from '../src/session-physiology.js';
import {issueScenario} from '../src/session-scenario.js';
import {cardiacDemandIncrement} from '../src/session-metabolism.js';

const pk=globalThis.SimtactPharmacology;
const flow=run=>run.state.cardioPulmonary.perfusion;
const circuit=run=>run.state.cardioPulmonary.circulation;
const total=run=>circuit(run).stressed+circuit(run).unstressed;
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8);

test('vascular channels add across nitrate and pressor, with no direct volume input',()=>{
  const drug=pk.initializeTherapy();
  drug.compartments.norepinephrine.effect=30;
  const pressor=pk.deriveTherapy(drug);
  assert.ok(pressor.venousTone>0&&pressor.arterialTone>0);
  drug.compartments.nitroglycerin.effect=160;
  const both=pk.deriveTherapy(drug);
  drug.compartments.norepinephrine.effect=0;
  const nitrate=pk.deriveTherapy(drug);
  close(both.venousTone,pressor.venousTone+nitrate.venousTone);
  assert.equal(both.volume,0);
});

test('dobutamine separates pump recruitment from chronotropy',()=>{
  const drug=pk.initializeTherapy();
  drug.compartments.dobutamine.effect=180;
  const weak=pk.deriveTherapy(drug,{pumpFunction:30});
  const normal=pk.deriveTherapy(drug);
  assert.ok(weak.inotropy>0&&weak.inotropy<normal.inotropy);
  assert.equal(weak.chronotropy,normal.chronotropy);
  assert.ok(weak.arterialTone<0&&weak.venousTone<0);
  drug.compartments.dobutamine.effect=900;
  const higher=pk.deriveTherapy(drug,{pumpFunction:30});
  assert.ok(higher.chronotropy/higher.inotropy>weak.chronotropy/weak.inotropy);
});

for(const profile of ['scape','hf-congestion','lv-shock']){
  test(profile+' compares two infusions on the same clock with preserved volume and oxygen balance',()=>{
    const t=trial(profile);
    const {initial,control,both}=t;
    assert.equal(cardiacDemandIncrement(control.state),0);
    assert.ok(circuit(t.nor).stressed>circuit(control).stressed);
    assert.ok(t.nor.state.sys>control.state.sys);
    assert.ok(flow(t.dob)>flow(control));
    assert.ok(both.state.sys>t.dob.state.sys);
    for(const run of [t.nor,t.dob,both]){
      assert.equal(run.state.scenario.elapsed,420);
      close(total(run),total(control));
      const delta=cardiacDemandIncrement(run.state);
      assert.ok(delta>0&&delta<=0.18);
      assert.equal(cardiacDemandIncrement({...run.state,resus:{phase:'arrest'}}),0);
      const {oxygen}=run.state.metabolism;
      assert.ok(oxygen.vo2<=oxygen.demand&&oxygen.vo2<=oxygen.do2);
    }
    const reversed=advance(apply(apply(initial,dob),nor),300);
    assert.deepEqual(circuit(reversed),circuit(both));
    const restored=JSON.parse(JSON.stringify(both));
    const off=apply(restored,{type:'stop',id:'off',infusionId:nor.id});
    assert.deepEqual(off.state.therapy.infusions.map(x=>x.id),[dob.id]);
    close(cardiacDemandIncrement(off.state),cardiacDemandIncrement(both.state));
    const later=advance(off,180);
    assert.ok(later.state.therapy.compartments.norepinephrine.effect<both.state.therapy.compartments.norepinephrine.effect);
    assert.ok(later.state.therapy.infusions[0].delivered>both.state.therapy.infusions[1].delivered);
    assert.equal(cardiacDemandIncrement(advance(apply(initial,infusion),30).state),0);
  });
}

test('extreme pressure freezes the last valid sample and permits stop, explicit reset and resume',()=>{
  let run=advance(startEdema('scape'),60);
  for(const a of [nor,dob])run=apply(run,{...a,dose:a.dose*3});
  for(let i=0;i<1200&&run.clock;i++)run=advance(run,0.5);
  const frozen=run.state;
  assert.equal(frozen.hemoReason,'range');
  assert.equal(frozen.scenario.status,'paused');
  assert.ok(frozen.cardioPulmonary&&frozen.hemo.paused);
  const stop=issueTherapy(frozen,null,{id:'stop',type:'stop',infusionId:nor.id});
  assert.equal(stop.state.therapy.elapsed,frozen.therapy.elapsed);
  assert.equal(stop.state.therapy.infusions.length,1);
  const clear=issueTherapy(stop.state,null,{id:'clear',type:'clear'});
  const {generation,phaseRevision}=clear.state.scenario;
  const resumed=issueScenario(clear.state,null,{type:'resume',generation,phaseRevision,id:'resume'},'owner',300000,'resume');
  assert.deepEqual(resumed.state.metabolism.stores,frozen.metabolism.stores);
  assert.deepEqual(resumed.state.hemo.inputs,frozen.hemo.inputs);
  assert.ok(advance(resumed,60).clock);
});
