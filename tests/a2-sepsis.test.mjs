import test from 'node:test';
import assert from 'node:assert/strict';
import {startSepsis,control,fluid,pressor,sepsisMatrix} from '../scripts/a2-sepsis.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {prepareRespiration} from '../src/session-cardiopulmonary.js';
import '../public/disease-core.js';
const d=globalThis.SimtactDisease;
const base=(phenotype='vasoplegic')=>d.initialize({profile:'sepsis',sepsisModel:2,sepsisPhenotype:phenotype,severity:'severe'});
test('A2.7a: distinguish vasoplegia and intrinsic myocardial dysfunction at matched burden',()=>{
  const hyper=d.modifiers(base('hyperdynamic')),mixed=d.modifiers(base('mixed')),vaso=d.modifiers(base());
  assert.ok(hyper.contractility>vaso.contractility&&vaso.contractility>mixed.contractility);
  assert.ok(vaso.svr<hyper.svr);
  assert.equal(vaso.microcirculation,mixed.microcirculation);
  assert.equal(d.validateSettings({profile:'copd',sepsisModel:2}),null);
});
test('A2.7b/c: capillary leak and microvascular dysfunction persist despite restored macro circulation',()=>{
  const s=base(),low=d.advance(s,900,{sepsisContext:{map:40,flow:2}}),
    normal=d.advance(s,900,{sepsisContext:{map:75,flow:6}}),
    loaded=d.advance(s,900,{sepsisContext:{map:75,flow:6,fluid:0.3}});
  assert.ok(normal.septic.micro>low.septic.micro&&normal.septic.micro<1);
  assert.ok(normal.septic.utilization<1&&normal.septic.clearance<1);
  assert.ok(normal.septic.leak>s.septic.leak);
  assert.ok(loaded.septic.lungWater>normal.septic.lungWater);
  assert.ok(d.modifiers(loaded).shunt>d.modifiers(normal).shunt);
  assert.equal(d.advance(s,0),s);
});
test('A2.7d/e: delayed causal response preserves metabolic stores; spontaneous acid response respects apnea',()=>{
  const start=advance(startSepsis(),120),closed=control(start);
  assert.equal(closed.state.disease.source,0);
  assert.deepEqual(closed.state.metabolism.stores,start.state.metabolism.stores);
  assert.equal(closed.state.disease.septic.inflammation,start.state.disease.septic.inflammation);
  const late=advance(closed,900),untreated=advance(start,900);
  assert.ok(late.state.disease.septic.inflammation<untreated.state.disease.septic.inflammation);
  assert.ok(late.state.disease.septic.inflammation>0);
  const s=start.state;
  const at=ph=>({...s,metabolism:{...s.metabolism,acidBase:{...s.metabolism.acidBase,ph}}});
  assert.ok(prepareRespiration(at(7.15),5).septicDrive.increment>prepareRespiration(at(7.45),5).septicDrive.increment);
  assert.equal(prepareRespiration({...s,cardioPulmonary:{...s.cardioPulmonary,drive:0}},5).mechanics.effectiveDrive,0);
  assert.equal(prepareRespiration(s,5,{arrest:true}).mechanics.effectiveDrive,0);
  assert.deepEqual(advance(JSON.parse(JSON.stringify(late)),10).state,advance(late,10).state);
});
test('A2.7f: fluid ledger and macro/micro comparative trajectories remain bounded',()=>{
  const rows=sepsisMatrix();assert.equal(rows.length,120);
  for(const r of rows){
    for(const k of ['map','co','do2','vo2','svo2','debt','ph','lactate','micro','clearance','renalIndex','gfr','urine','vascular','interstitial'])assert.ok(Number.isFinite(r[k]),k+' '+JSON.stringify(r));
    assert.ok(r.vo2<=r.do2+0.00002&&r.micro>=0&&r.micro<=1);
    assert.ok(Math.abs(r.intake-r.urine-r.vascular-r.interstitial)<0.00004);
  }
  for(const p of ['hyperdynamic','vasoplegic','mixed']){
    const r=branch=>rows.find(x=>x.phenotype===p&&x.branch===branch&&x.seconds===3600);
    assert.equal(r('source').source,0);assert.equal(r('pressor').source,1);
    assert.ok(r('source').inflammation<r('control').inflammation);
    assert.ok(r('pressor').micro<1);
  }
});
