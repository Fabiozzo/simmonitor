import test from 'node:test';
import assert from 'node:assert/strict';
import {trial,drive,desaturation} from '../scripts/a2-apnea.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {issueScenario} from '../src/session-scenario.js';
import {applySessionEdit,requestCompensation} from '../src/session-physiology.js';
import {issueAirwaySettings} from '../src/session-airway.js';

const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,
  spo2:97,etco2:36,temp10:370,drive:0,vlink:true,trk:{}};
function begin(value){
  const doc=globalThis.SimtactScenarioExamples.cases().find(x=>x.id==='sim-ex-healthy');
  if(value!==undefined)doc.fasi[0].stato.drive=value;
  return issueScenario(adult,null,{type:'start',id:'start',caseId:doc.id},'owner',0,'first',doc);
}
const enable=s=>requestCompensation(s,{cardiopulmonary:true,metabolism:true},null,'owner',0,'first');

test('an authored zero survives admission and restart, absent drive inherits RR',()=>{
  assert.equal(begin().state.cardioPulmonary.drive,14);
  const run=begin(0);
  assert.equal(run.state.cardioPulmonary.drive,0);
  const stopped=advance(run,1);
  assert.equal(stopped.state.rr,0);
  assert.equal(stopped.state.metabolism.gas.etco2,0);
  const {state,clock}=advance(drive(stopped,14),1);
  assert.equal(state.cardioPulmonary.mechanics.source,'spontaneous');
  const {generation,phaseRevision}=state.scenario;
  const restarted=issueScenario(state,clock,{type:'restart',id:'again',generation,phaseRevision},'owner',clock.at,'second');
  assert.equal(advance(restarted,1).state.rr,0);
});

test('a free session distinguishes a legacy zero from an instructor zero before activation',()=>{
  const seed=applySessionEdit({},adult,null,false,true).state;
  assert.equal(enable(seed).state.cardioPulmonary.drive,14);
  const edited=applySessionEdit(seed,{drive:0},null).state;
  const restored=JSON.parse(JSON.stringify(edited));
  assert.equal(advance(enable(restored),1).state.rr,0);
  assert.equal(enable(applySessionEdit(restored,{drive:16},null).state).state.cardioPulmonary.drive,16);
  assert.equal(enable(applySessionEdit(restored,{rr:18},null).state).state.cardioPulmonary.drive,18);
  assert.equal(enable(applySessionEdit({},edited,null,false,true).state).state.cardioPulmonary.drive,14);
});

test('explicit cessation of effort takes precedence over simulated pain',()=>{
  const {state,clock}=begin();
  const painful=issueAirwaySettings(state,clock,{settings:{pain:1}});
  assert.equal(advance(drive(painful,0),1).state.cardioPulmonary.mechanics.source,'apnea');
  assert.ok(advance(drive(painful,14),1).state.rr>14);
});

test('apnea with and without oxygen separates uptake from CO2 elimination',()=>{
  const room=trial(),pre=trial({pre:true}),oxygen=trial({oxygen:true}),blocked=trial({oxygen:true,blocked:true});
  for(const result of [room,pre,oxygen,blocked]){
    assert.ok(result.residual<1e-7);
    const rows=result.rows;
    for(let i=1;i<=150;i++){
      const x=rows[i];
      assert.equal(x.elimination,0);
      assert.equal(x.rr,0);
      assert.equal(x.etco2,0);
      assert.ok(x.paco2>rows[i-1].paco2);
    }
    assert.ok(rows[150].paco2-rows[0].paco2<2);
    assert.ok(rows[150].paco2-rows[0].paco2>0.6);
  }
  assert.ok(room.rows[150].spo2>65&&room.rows[150].spo2<95);
  assert.ok(pre.rows[150].pao2>oxygen.rows[150].pao2);
  assert.ok(oxygen.rows[150].spo2>room.rows[150].spo2);
  assert.ok(room.rows[150].spo2>blocked.rows[150].spo2);
  assert.ok(oxygen.rows[150].inflow>0);
  assert.equal(blocked.rows[150].inflow,0);
  assert.equal(oxygen.rows[150].paco2,room.rows[150].paco2);
});

for(const [recovery,source] of [['spontaneous','spontaneous'],['manual','manual'],['controlled','mechanical']]){
  test('recovery with '+source+' ventilation restores gas exchange without resetting stores',()=>{
    const options={recovery,variability:true};
    const run=trial(options),r=run.rows;
    assert.deepEqual(trial({...options,restore:true}),run);
    assert.equal(r[151].source,source);
    assert.ok(r[151].elimination>0&&r[151].etco2>0);
    assert.ok(Math.abs(r[151].pao2-r[150].pao2)<0.2);
    assert.ok(r.at(-1).paco2<r[150].paco2);
    assert.ok(r.at(-1).spo2>=95);
    assert.ok(run.residual<1e-7);
  });
}

test('greater initial oxygen stores delay desaturation, obstruction removes passive uptake',()=>{
  let previous=0;
  for(const fio2 of [0.21,0.6,0.8,1]){
    const open=desaturation(fio2,false),blocked=desaturation(fio2,true);
    assert.ok(open.seconds>previous&&open.seconds>blocked.seconds);
    assert.ok(open.passive>0);
    assert.equal(blocked.passive,0);
    previous=open.seconds;
  }
});
