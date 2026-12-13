import test from 'node:test';
import assert from 'node:assert/strict';
import {startRenal,diuretic} from '../scripts/renal-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {startEdema,support} from '../scripts/edema-response.mjs';
import {apply} from '../scripts/nitrate-response.mjs';
import {deviceState} from '../src/session-access.js';
import {issueScenario} from '../src/session-scenario.js';
import {pausePhysiology,applySessionEdit} from '../src/session-physiology.js';
import {advanceTherapy,conventionalTherapyEffects} from '../src/session-therapy.js';

const pk=globalThis.SimtactPharmacology;
const fluid={type:'dose',id:'bag',drug:'crystalloid',route:'iv',dose:300,unit:'mL'};
const check=r=>assert.ok(Math.abs(r.vascular+r.interstitial-r.intake+r.urine)<1e-8);
function control(state,type){
  const {generation,phaseRevision}=state.scenario;
  return issueScenario(state,null,{type,id:type,generation,phaseRevision},'owner',800000,type);
}

test('renal activation is optional and old snapshots and drug commands remain unambiguous',()=>{
  const run=startEdema('hf-congestion');
  assert.equal(run.state.renal,null);
  assert.equal(startRenal(101).reason,'invalid-patient');
  const old=pk.initializeTherapy();
  delete old.compartments.furosemide;
  assert.ok(pk.cleanTherapy(old));
  for(const override of [{route:'io'},{unit:'mcg'},{type:'start'}]){
    assert.equal(pk.applyTherapy(old,{...diuretic,...override}),null);
  }
  const treated=pk.applyTherapy(old,diuretic);
  delete treated.compartments.furosemide;
  assert.equal(pk.cleanTherapy(treated),null);
  const prior=advance(apply(run,fluid),100).state;
  const after=apply(advance(apply(run,fluid),100),diuretic).state;
  assert.equal(after.renal.reserve,100);
  check(after.renal);
  assert.ok(Math.abs(conventionalTherapyEffects(prior,prior.hemo).volume-
    conventionalTherapyEffects(after,after.hemo).volume)<1e-9);
});

test('IV fluid enters once, redistributes and balances output through infusion and clear',()=>{
  const bag=apply(startRenal(100),fluid);
  assert.equal(bag.state.renal.vascular,300);
  const drip=apply(bag,{...fluid,type:'start',id:'drip',dose:600,unit:'mL/h'});
  const {state:s}=advance(drip,60);
  const r=s.renal;
  assert.ok(Math.abs(r.intake-310)<1e-6);
  assert.ok(r.interstitial>0&&r.urine>0);
  check(r);
  assert.equal(conventionalTherapyEffects(s,s.hemo).volume,100*r.vascular/(70*s.therapy.weight));
  const cleared=apply(advance(drip,60),{id:'clear',type:'clear'});
  assert.deepEqual(cleared.state.renal,r);
  check(advance(cleared,30).state.renal);
});

test('matched NIV trajectories show delayed response limited by shock and renal reserve',()=>{
  const base=support(startRenal(100));
  const drug=apply(base,diuretic);
  const early=advance(drug,10).state;
  const control=advance(base,600).state;
  const treated=advance(drug,600).state;
  const reduced=advance(apply(support(startRenal(25)),diuretic),600).state;
  const shock=advance(apply(support(startRenal(100,'lv-shock')),diuretic),600).state;
  assert.ok(early.renal.urine<1&&early.renal.rate<treated.renal.rate);
  assert.ok(treated.renal.urine>control.renal.urine*3);
  assert.ok(reduced.renal.urine<treated.renal.urine/2&&shock.renal.urine<treated.renal.urine/2);
  assert.ok(treated.renal.vascular<control.renal.vascular&&treated.disease.congestion<control.disease.congestion);
  for(const s of [control,treated,reduced,shock])check(s.renal);
});

test('venous backpressure impairs filtration, no flow and absent reserve suppress output',()=>{
  const s=apply(startRenal(100),{...diuretic,type:'start',unit:'mg/h'}).state;
  const step=pressure=>advanceTherapy({...s,sys:120,dia:75,cardioPulmonary:{circulation:{venousPressure:pressure}}},180,5);
  const a=step(5),b=step(20);
  assert.ok(a.renal.gfr>b.renal.gfr&&a.renal.urine>b.renal.urine);
  for(const stopped of [advanceTherapy(a,60,0),advanceTherapy({...a,resus:{phase:'arrest'}},60,2)]){
    assert.equal(stopped.renal.rate,0);
    assert.equal(stopped.renal.urine,a.renal.urine);
    check(stopped.renal);
  }
  assert.equal(advance(apply(startRenal(0),diuretic),60).state.renal.urine,0);
});

test('only measured urine crosses the monitor boundary, reconnect preserves totals and restart clears them',()=>{
  const run=advance(apply(startRenal(80),diuretic),180);
  const {state:s}=run;
  const view=deviceState(s,'monitor');
  assert.equal(view.urineMl,Math.floor(s.renal.urine));
  assert.ok(view.urineMl>0);
  assert.equal(view.renal,undefined);
  assert.equal(deviceState(s,'vent').urineMl,undefined);
  assert.deepEqual(applySessionEdit(s,{renal:null,urineMl:999},run.clock).state.renal,s.renal);
  const paused=JSON.parse(JSON.stringify(pausePhysiology(s)));
  const resumed=control(paused,'resume');
  assert.deepEqual(resumed.state.renal,s.renal);
  assert.deepEqual(advance(resumed,2).state.renal,advance(run,2).state.renal);
  const fresh=control(paused,'restart').state;
  assert.equal(fresh.renal.urine,0);
  assert.equal(fresh.renal.reserve,80);
  assert.equal(control(paused,'end').state.renal,null);
});
