import test from 'node:test';
import assert from 'node:assert/strict';
import {startHemorrhage,action,crystalloid,hemorrhageMatrix} from '../scripts/a2-hemorrhage.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {issueDisease} from '../src/session-physiology.js';
import '../public/disease-core.js';
const d=globalThis.SimtactDisease;
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' != '+b);
const base=(options={})=>d.initialize({profile:'hemorrhage',hemorrhageModel:2,progression:true,...options},{hemoglobin:13});
test('A2.6a/c: acute whole blood loss, endogenous refill and retained fluid account for mass independently',()=>{
  const s=base(),h=s.hemorrhage;
  near(d.modifiers(s).hemoglobin,13);
  const after=d.advance(s,300,{hemorrhageFlowFraction:0});
  assert.equal(after.hemorrhage.bloodLoss,h.bloodLoss);
  assert.equal(after.hemorrhage.redCellMass,h.redCellMass);
  assert.ok(after.hemorrhage.refill>0);
  assert.ok(d.modifiers(after).hemoglobin<13);
  const active=d.advance(after,60,{retainedCrystalloidFraction:0.1});
  near(active.hemorrhage.redCellMass+active.hemorrhage.removedHbMass,1);
  near(d.modifiers(active).volume,100*(active.hemorrhage.refill-active.hemorrhage.bloodLoss));
});
test('A2.6b: sustained oxygen deficit reduces reserve and control permits recovery',()=>{
  const s=base({severity:'severe'});
  const stressed=d.advance(s,600,{oxygenSupply:0.4,hemorrhageFlowFraction:0});
  const better=d.advance(s,600,{oxygenSupply:1,hemorrhageFlowFraction:0});
  assert.ok(stressed.hemorrhage.reserveFraction<better.hemorrhage.reserveFraction);
  const controlled=d.intervene(stressed,{type:'control'});
  const restored=d.intervene(controlled,{type:'transfuse',product:'whole-blood',ml:1500,id:'a'});
  const late=d.advance(restored,3600,{oxygenSupply:1});
  assert.ok(late.hemorrhage.reserveFraction>stressed.hemorrhage.reserveFraction);
});
test('A2.6d: product volume, Hb mass and command replay are separate; plasma dilutes',()=>{
  const s=base(),r=d.intervene(s,{type:'transfuse',product:'rbc',ml:600,id:'a'});
  const p=d.intervene(s,{type:'transfuse',product:'plasma',ml:600,id:'b'});
  near(r.hemorrhage.productVolume,p.hemorrhage.productVolume);
  assert.ok(d.modifiers(r).hemoglobin>d.modifiers(s).hemoglobin);
  assert.ok(d.modifiers(p).hemoglobin<d.modifiers(s).hemoglobin);
  assert.equal(d.intervene(r,{type:'transfuse',product:'rbc',ml:600,id:'a'}),null);
  const active=d.advance(r,600);
  near(active.hemorrhage.redCellMass+active.hemorrhage.removedHbMass,1+active.hemorrhage.productHbMass);
  assert.equal(d.intervene(base(),{type:'transfuse',product:'invalid',ml:600,id:'a'}),null);
});
test('A2.6e: pressure-sensitive loss, source control, explicit rebleed and no-flow gate',()=>{
  const s=base();
  const low=d.advance(s,60,{pressureFraction:0.5}),high=d.advance(s,60,{pressureFraction:1.3});
  assert.ok(high.hemorrhage.bloodLoss>low.hemorrhage.bloodLoss);
  const closed=d.intervene(high,{type:'control'}),late=d.advance(closed,600);
  assert.equal(late.hemorrhage.bloodLoss,high.hemorrhage.bloodLoss);
  const reopened=d.intervene(late,{type:'rebleed'});
  assert.ok(d.advance(reopened,60).hemorrhage.bloodLoss>late.hemorrhage.bloodLoss);
  assert.equal(d.advance(reopened,60,{hemorrhageFlowFraction:0}).hemorrhage.bloodLoss,late.hemorrhage.bloodLoss);
  assert.equal(d.intervene(reopened,{type:'rebleed'}),null);
});
test('A2.6f: session mass ledger, causal interventions and scenario-compatible JSON replay',()=>{
  const run=advance(startHemorrhage(),60),closed=action(run,{type:'control'});
  const dosed=action(closed,{type:'transfuse',product:'rbc',ml:600,id:'rbc'});
  assert.deepEqual(dosed.state.metabolism.stores,closed.state.metabolism.stores);
  const control=advance(closed,300),treated=advance(dosed,300),fluid=advance(crystalloid(closed),300);
  assert.ok(treated.state.metabolism.oxygen.hb>fluid.state.metabolism.oxygen.hb);
  assert.ok(treated.state.metabolism.oxygen.do2>control.state.metabolism.oxygen.do2);
  assert.deepEqual(advance(JSON.parse(JSON.stringify(treated)),10).state,advance(treated,10).state);
  const {state,clock}=dosed;
  assert.equal(issueDisease(state,clock,{type:'intervene',run:clock.run,generation:state.disease.generation,
    action:{type:'transfuse',product:'rbc',ml:600,id:'rbc'}},'owner',clock.at).reason,'unavailable');
});
test('A2.6f: comparative matrix is finite, preserves Hb mass and differentiates therapy and bleeding control',()=>{
  const rows=hemorrhageMatrix();assert.equal(rows.length,165);
  for(const r of rows){
    for(const k of ['map','co','hb','do2','vo2','lactate','ph','be','ledgerVolume','volume','reserve'])assert.ok(Number.isFinite(r[k]),k+' '+JSON.stringify(r));
    if(r.branch!=='legacy')near(r.redCellMass+r.removedHbMass,1+r.productHbMass,0.00003);
    assert.ok(r.reserve>=0&&r.reserve<=1&&r.vo2<=r.do2+0.00001);
  }
  for(const severity of ['mild','moderate','severe']){
    const r=branch=>rows.find(x=>x.severity===severity&&x.branch===branch&&x.seconds===900);
    assert.ok(r('controlled').bloodLoss<r('ongoing').bloodLoss);
    assert.ok(r('rbc').hb>r('plasma').hb);
    assert.ok(r('rbc').do2>r('plasma').do2);
    assert.equal(r('controlled').source,0);assert.equal(r('rebleed').source,1);
  }
});
