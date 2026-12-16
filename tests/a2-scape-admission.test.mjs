import test from 'node:test';
import assert from 'node:assert/strict';
import {admission,challenge} from '../scripts/a2-scape-admission.mjs';
import {initial} from '../scripts/a2-edema.mjs';
import {support,startEdema} from '../scripts/edema-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {issueScenario} from '../src/session-scenario.js';

function start(vitals={},vent=null){
  const doc=structuredClone(globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-scape'));
  Object.assign(doc.fasi[0].stato,vitals);
  return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{},vent},null,
    {type:'start',id:'test',caseId:doc.id},'owner',0,'first',doc);
}

test('SCAPE admission solves only circulation without consuming simulation time',()=>{
  const {state:s,clock}=initial('scape');
  assert.deepEqual([s.sys,s.dia,s.hr],[202,116,112]);
  assert.deepEqual([s.scenario.elapsed,clock.at,s.renal.urine,s.renal.intake],[0,0,0,0]);
  assert.deepEqual(s.therapy.journal,[]);
  const {gas,perfusion,circulation}=s.cardioPulmonary;
  assert.deepEqual([gas.paco2,gas.sao2,gas.rr],[34,86,32]);
  assert.ok(Math.abs(circulation.venousReturn-perfusion)<0.01);
});

test('SCAPE retains pressure and flow without pinning either to the admission value',()=>{
  for(const variable of [false,true]){
    const rows=admission(variable);
    for(const r of rows.filter(x=>x.seconds<=300)){
      assert.ok(Math.abs(r.sbp-202)<10&&Math.abs(r.dbp-116)<10);
      assert.ok(Math.abs(r.co/rows[0].co-1)<0.05);
    }
    assert.ok(new Set(rows.map(x=>x.sbp)).size>3);
  }
});

test('SCAPE fit follows edited vitals',()=>{
  for(const [sys,dia,hr] of [[180,110,112],[210,110,100]]){
    const run=start({sys,dia,hr});
    for(const s of [run.state,advance(run,0.5).state]){
      assert.deepEqual([s.sys,s.dia,s.hr],[sys,dia,hr]);
    }
    assert.ok(Math.abs(advance(run,60).state.sys-sys)<12);
  }
});

test('NIV and nitrate effects remain separable at admission and after a minute',()=>{
  for(const delay of [0,60]){
    const [air,oxygen,mask,cpap,niv,combined]=challenge(delay);
    assert.ok(oxygen.o2>air.o2&&niv.o2>oxygen.o2);
    assert.ok(Math.abs(mask.sbp300-oxygen.sbp300)<5);
    assert.ok(mask.lv>cpap.lv&&cpap.lv>niv.lv&&niv.lv>combined.lv);
    for(const key of ['sbp60','sbp300']){
      assert.ok(mask[key]>cpap[key]&&cpap[key]>niv[key]&&niv[key]>combined[key]);
    }
  }
});

test('a running ventilator is effective from time zero and is excluded from the fit',()=>{
  const connected=support(startEdema('scape'),8,8,40);
  const running=start({},connected.state.vent);
  assert.deepEqual(running.state.metabolism,connected.state.metabolism);
  assert.deepEqual(running.state.hemo,connected.state.hemo);
  for(const t of [0.5,60]){
    assert.deepEqual(advance(running,t).state.cardioPulmonary,advance(connected,t).state.cardioPulmonary);
  }
});

test('pause and resume do not repeat the SCAPE fit',()=>{
  const run=advance(support(startEdema('scape')),30);
  const command=({state,clock},type)=>issueScenario(state,clock,{type,id:type,generation:state.scenario.generation,phaseRevision:state.scenario.phaseRevision},
    'owner',clock?.at??90000,type);
  const resumed=command(JSON.parse(JSON.stringify(command(run,'pause'))),'resume');
  assert.deepEqual(advance(resumed,30).state.cardioPulmonary,advance(run,30).state.cardioPulmonary);
});
