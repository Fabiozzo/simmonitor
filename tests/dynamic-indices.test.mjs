import test from 'node:test';
import assert from 'node:assert/strict';
import {advance} from '../scripts/copd-response.mjs';
import {compareFluid,startIndices,ventilate,result} from '../scripts/indices-response.mjs';
import {indices,spread} from '../src/session-indices.js';
import {deviceState,liveEdit} from '../src/session-access.js';
import {applySessionEdit,pausePhysiology} from '../src/session-physiology.js';
import {scenarioVitals} from '../src/session-scenario.js';
import {lift} from '../scripts/plr-response.mjs';
import {advanceVariation} from '../src/session-variability.js';

const view=run=>deviceState(scenarioVitals(run.state),'monitor');

test('independent pressure and ejection extrema, three whole breaths, bounded rolling mean',()=>{
  assert.equal(spread(40,60),40);
  assert.equal(spread(0,0),null);
  assert.equal(spread(3,2),null);
  const {state}=advance(startIndices(),2);
  const s={...state,sys:120,dia:80};
  let window=indices(s,{breath:0},[],50);
  for(let cycle=1;cycle<=4;cycle++){
    const pulses=[0,1,2,3,4].map(i=>({breath:cycle,sys:i===1?10:0,dia:0,svScale:i===2?1.1:0.9}));
    window=indices(s,{breath:cycle+1,indices:window},pulses,50);
    if(cycle<3)assert.equal(window.ppv,undefined);
    else{
      assert.ok(Math.abs(window.ppv-200/9)<1e-9);
      assert.ok(Math.abs(window.svv-20)<1e-9);
      assert.equal(window.window.cycles.length,3);
    }
  }
  const sparse=indices(s,{breath:6,indices:window},[{breath:5,sys:0,dia:0,svScale:1}],50);
  assert.ok(sparse.window.sparse&&!sparse.ppv&&!sparse.svv);
});

test('every simulated systole is sampled, not just the last beat per owner tick',()=>{
  const {state}=advance(startIndices(),10);
  const cp=state.cardioPulmonary;
  const v=advanceVariation({...state,hr:180,cardioPulmonary:{...cp,variation:{...cp.variation,cardiacPhase:0.9,hr:0}}},
    cp.mechanics,{tone:1},0.5);
  assert.equal(v.pulses.length,2);
  assert.notEqual(v.pulses[0].sys,v.pulses[1].sys);
  assert.equal(v.sys,v.pulses[1].sys);
  assert.equal(v.dia,v.pulses[1].dia);
});

test('serialization is deterministic and only qualified PPV reaches the monitor',()=>{
  const early=advance(startIndices(),14);
  assert.equal(view(early).ppv,undefined);
  const run=advance(early,46);
  assert.deepEqual(result(run),result(advance(JSON.parse(JSON.stringify(early)),46)));
  const {state}=run;
  assert.equal(result(run).window.cycles.length,3);
  assert.ok(result(run).ppv>result(advance(startIndices('sepsis'),60)).ppv);
  assert.equal(view(run).ppv,result(run).ppv);
  assert.equal(view(run).svv,undefined);
  assert.equal(deviceState(state,'vent').ppv,undefined);
  assert.equal(deviceState(state,'screen').ppv,undefined);
  assert.equal(liveEdit({ppv:99}).ppv,undefined);
  assert.equal(view({state:pausePhysiology(state)}).ppv,undefined);
  assert.equal(view(lift(run)).ppv,undefined);
  assert.equal(result(advance(lift(run),1)).blocked[0],'plr');
  for(const patch of [{resus:{phase:'arrest',perfusion:{}}},{rhythm:'af'},
    {scenario:{...state.scenario,override:{values:{sys:148}}}}]){
    assert.equal(view({state:{...state,...patch}}).ppv,undefined);
  }
});

test('effort, NIV, signal loss and ART removal invalidate old measurements',()=>{
  const run=advance(startIndices(),30);
  for(const [settings,expected] of [[{mode:'NIV'},'niv'],[{mode:'NIV-ST'},'niv'],[{on:false},'signal']]){
    const changed=ventilate(run,settings);
    assert.equal(view(changed).ppv,undefined);
    const blocked=result(advance(changed,2));
    assert.equal(blocked.blocked[0],expected);
    assert.equal(blocked.ppv,undefined);
  }
  for(const [patch,reason] of [[{drive:12},'effort'],[{artOn:false},'arterial'],[{vevt:'disconnessione'},'signal']]){
    const edited=applySessionEdit(run.state,patch,run.clock);
    assert.equal(view(edited).ppv,undefined);
    assert.equal(result(advance(edited,1)).blocked[0],reason);
  }
  const rerun=ventilate(run,{peep:8});
  assert.equal(view(advance(rerun,8)).ppv,undefined);
  assert.ok(view(advance(rerun,25)).ppv>0);
});

test('low delivered volume, low compliance, fast ventilation and RV loading carry distinct warnings',()=>{
  for(const [profile,settings,inputs,flag] of [
    ['hemorrhage',{vt:420},{},'volume'],['hemorrhage',{f:32},{},'ratio'],
    ['hemorrhage',{}, {lC:25},'compliance'],['cardiogenic-right',{}, {},'right']]){
    const run=advance(startIndices(profile,settings,inputs),60);
    assert.ok(result(run).flags.includes(flag),flag);
    assert.ok(result(run).svv>0&&result(run).ppv>0);
    assert.equal(view(run).ppv,undefined);
  }
});

test('similar PPV can coexist with opposite stroke responses to identical loading',()=>{
  const loss=compareFluid('hemorrhage'),right=compareFluid('cardiogenic-right');
  assert.ok(Math.abs(loss.baseline-right.baseline)<2);
  assert.ok(loss.gain>10&&loss.loaded<loss.control);
  assert.ok(right.gain<1);
});
