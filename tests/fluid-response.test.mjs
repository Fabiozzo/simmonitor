import test from 'node:test';
import assert from 'node:assert/strict';
import {paired,challenge,sample,prepared} from '../scripts/fluid-response.mjs';
import {apply} from '../scripts/nitrate-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {deviceState} from '../src/session-access.js';
import {loadingVolume} from '../src/session-renal.js';
import {issueTherapy} from '../src/session-physiology.js';
import {startEdema} from '../scripts/edema-response.mjs';
import {diuretic} from '../scripts/renal-response.mjs';

const checkBalance=({state:{renal:r}})=>{
  assert.ok(Math.abs(r.vascular+r.interstitial+r.urine-r.intake)<1e-6);
};

test('controlled bleeding recruits forward flow, modest response in sepsis does not create pulmonary oedema',()=>{
  const blood=paired('hemorrhage'),septic=paired('sepsis');
  for(const {control,treated} of [blood,septic]){
    checkBalance(treated);
    const a=sample(control),b=sample(treated);
    assert.equal(a.compliance,b.compliance);
    assert.ok(b.venous-a.venous<1.5);
  }
  assert.ok(sample(blood.treated).sv>1.1*sample(blood.control).sv);
  assert.ok(sample(blood.treated).co>sample(blood.control).co);
  assert.ok(sample(septic.treated).sv<1.05*sample(septic.control).sv);
});

test('right failure raises backpressure and lowers filtration despite higher MAP, left congestion reduces compliance',()=>{
  for(const profile of ['cardiogenic-right','hf-congestion']){
    const {control,treated}=paired(profile);
    const a=sample(control),b=sample(treated);
    assert.ok(b.map>a.map&&b.venous>a.venous+2&&b.gfr<a.gfr);
    assert.ok(b.sv<a.sv*1.03);
    if(profile==='cardiogenic-right')assert.equal(b.compliance,a.compliance);
    else assert.ok(b.congestion>a.congestion&&b.compliance<a.compliance&&b.sao2<a.sao2);
    const next=challenge(treated,500,'second');
    const wait=advance(treated,300);
    assert.ok(sample(next).venous>sample(wait).venous&&sample(next).gfr<sample(wait).gfr);
    assert.ok(Math.abs(next.state.renal.baseline.intake-500)<1e-6);
    assert.equal(next.state.renal.baseline.sv,b.sv);
    checkBalance(next);
  }
});

test('a weak pump can still recruit flow with a filling deficit, independent of venous tolerance',()=>{
  const engine=globalThis.SimtactCardiopulmonary;
  const probe=(volume,rvFunction,loading)=>{
    let c=engine.initializeCirculation();
    for(let i=0;i<120;i++)c=engine.stepCirculation(c,0.5,{volume,rvFunction,fluid:loading,loading});
    const {sv}=globalThis.SimtactPhysiology.hemodynamics({volume:volume+loading});
    return {sv:sv*c.strokeFactor,pressure:c.venousPressure};
  };
  const a=probe(78,40,0),b=probe(78,40,10);
  assert.ok(b.sv>1.1*a.sv&&b.pressure>a.pressure+2);
  const direct=probe(78,100,10);
  assert.ok(direct.pressure-probe(78,100,0).pressure<1);
});

test('baseline is private and survives rate change, replay, stop, and JSON restoration',()=>{
  const initial=prepared('hf-congestion');
  const action={type:'start',drug:'crystalloid',dose:100,unit:'mL/min',id:'one',route:'iv'};
  const running=advance(apply(initial,action),90);
  const {state,clock}=running;
  assert.ok(issueTherapy(state,clock,{...action,run:clock.run}).duplicate);
  const changed=apply(running,{type:'rate',infusionId:'one',dose:120,unit:'mL/min',id:'update'});
  const stopped=apply(changed,{type:'stop',infusionId:'one',id:'done'});
  assert.deepEqual(stopped.state.renal.baseline,state.renal.baseline);
  assert.equal(state.renal.baseline.sv,initial.state.diseaseStatus.sv);
  assert.deepEqual(advance(JSON.parse(JSON.stringify(stopped)),30).state.renal,advance(stopped,30).state.renal);
  for(const role of ['monitor','vent','screen']){
    const view=deviceState(state,role);
    assert.ok(!view.renal&&!view.diseaseStatus&&!view.cardioPulmonary);
  }
});

test('legacy fluids are not counted as a new challenge at first diuretic',()=>{
  const prior=challenge(startEdema('hf-congestion'));
  assert.ok(!prior.state.renal);
  assert.equal(loadingVolume(prior.state),0);
  const late=apply(prior,diuretic);
  assert.equal(loadingVolume(late.state),0);
  assert.equal(loadingVolume(advance(late,20).state),0);
  const repeat=challenge(late,250,'another');
  assert.ok(loadingVolume(repeat.state)>0);
  checkBalance(repeat);
});
