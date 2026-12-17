import test from 'node:test';
import assert from 'node:assert/strict';
import {startMixed,secondaryControl,mixedMatrix} from '../scripts/a2-mixed-shock.mjs';
import {control} from '../scripts/a2-sepsis.mjs';
import {action} from '../scripts/a2-hemorrhage.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {diseaseModifiers} from '../src/session-disease.js';
import '../public/disease-core.js';
const d=globalThis.SimtactDisease;
const base={profile:'sepsis',sepsisModel:2,sepsisPhenotype:'vasoplegic'};
test('A2.8a: explicit bounded composition, independent causes and no duplicate intrinsic pump phenotype',()=>{
  assert.equal(d.validateSettings({...base,mixedWith:'copd'}),null);
  assert.equal(d.validateSettings({...base,sepsisPhenotype:'mixed',mixedWith:'cardiogenic-left'}),null);
  assert.equal(d.validateSettings({profile:'hemorrhage',mixedWith:'pulmonary-embolism'}),null);
  const pure=d.initialize(base),mixed=d.initialize({...base,mixedWith:'cardiogenic-left'});
  const a=d.modifiers(pure),b=d.modifiers(mixed);
  assert.equal(a.microcirculation,b.microcirculation);
  assert.equal(a.oxygenUse,b.oxygenUse);
  assert.ok(b.contractility<a.contractility&&b.contractility>-100);
  assert.ok(b.shunt>a.shunt&&b.shunt<=100);
  assert.equal(d.advance(mixed,0),mixed);
});
test('A2.8b/c: shared oxygen deficit depletes reserve and mass remains conserved',()=>{
  const s=d.initialize({...base,mixedWith:'hemorrhage'});
  const context={retainedCrystalloidFraction:0.10,sepsisContext:{map:55,flow:3,supply:0.4}};
  const worse=d.advance(s,600,context);
  const better=d.advance(s,600,{...context,sepsisContext:{...context.sepsisContext,supply:1}});
  assert.ok(worse.mixedReserve<better.mixedReserve);
  const l=worse.secondary.hemorrhage;
  assert.ok(Math.abs(l.redCellMass+l.removedHbMass-1)<1e-9);
  assert.ok(d.modifiers(worse).reserve<=100*worse.mixedReserve);
  const restored=d.advance(worse,600,{...context,sepsisContext:{map:75,flow:6,supply:1}});
  assert.ok(restored.mixedReserve>worse.mixedReserve);
});
test('A2.8d: independent source commands, replay and shared stores',()=>{
  const run=advance(startMixed('hemorrhage'),60);
  const first=control(run),second=secondaryControl(run);
  assert.equal(first.state.disease.source,0);assert.equal(first.state.disease.secondary.source,1);
  assert.equal(second.state.disease.source,1);assert.equal(second.state.disease.secondary.source,0);
  assert.deepEqual(first.state.metabolism.stores,run.state.metabolism.stores);
  const both=control(second);
  const blood=action(both,{type:'transfuse',product:'rbc',ml:600,id:'rbc'});
  assert.ok(diseaseModifiers(blood.state).hemoglobin>diseaseModifiers(both.state).hemoglobin);
  const late=advance(blood,300);
  assert.deepEqual(advance(JSON.parse(JSON.stringify(late)),10).state,advance(late,10).state);
  const embolism=advance(startMixed('pulmonary-embolism'),60);
  const reperfused=secondaryControl(embolism);
  assert.equal(reperfused.state.disease.source,1);
  assert.ok(diseaseModifiers(reperfused.state).obstruction<diseaseModifiers(embolism.state).obstruction);
});
test('A2.8f: comparative multisystem trajectories, no duplicated fluid or red-cell mass',()=>{
  const rows=mixedMatrix();assert.equal(rows.length,130);
  for(const r of rows){
    for(const k of ['map','co','do2','vo2','ph','lactate','micro','gfr','mixedReserve','hb','pump','obstruction'])assert.ok(Number.isFinite(r[k]),k+' '+JSON.stringify(r));
    assert.ok(r.vo2<=r.do2+0.00002&&r.mixedReserve>=0&&r.mixedReserve<=1);
    assert.ok(Math.abs(r.intake-r.urine-r.vascular-r.interstitial)<0.00004);
    if(r.phenotype==='hemorrhage')assert.ok(Math.abs(r.redCellMass+r.removedHbMass-1-r.productHbMass)<0.00003);
  }
  const get=(p,b)=>rows.find(x=>x.phenotype===p&&x.branch===b&&x.seconds===1800);
  assert.ok(get('hemorrhage','secondaryControl').bloodLoss<get('hemorrhage','untreated').bloodLoss);
  assert.ok(get('pulmonary-embolism','secondaryControl').obstruction<get('pulmonary-embolism','untreated').obstruction);
  for(const p of ['hemorrhage','cardiogenic-left','pulmonary-embolism']){
    assert.equal(get(p,'primaryControl').source,0);assert.equal(get(p,'support').source,1);
    assert.ok(get(p,'primaryControl').inflammation<get(p,'untreated').inflammation);
  }
});

test('A2.8: no-flow halts secondary bleeding without resetting primary inflammation or Hb mass',()=>{
  const s=d.initialize({...base,mixedWith:'hemorrhage'});
  const next=d.advance(s,60,{hemorrhageFlowFraction:0,sepsisContext:{map:0,flow:0,supply:0}});
  assert.equal(next.secondary.hemorrhage.bloodLoss,s.secondary.hemorrhage.bloodLoss);
  assert.equal(next.secondary.hemorrhage.redCellMass,s.secondary.hemorrhage.redCellMass);
  assert.ok(next.mixedReserve<s.mixedReserve);
  assert.equal(d.modifiers({...s,secondary:{...s.secondary,config:{...s.secondary.config,mixedWith:'hemorrhage'}}}),null);
});
