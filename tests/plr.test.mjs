import test from 'node:test';
import assert from 'node:assert/strict';
import {lift,lower,reading,trial} from '../scripts/plr-response.mjs';
import {prepared} from '../scripts/fluid-response.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {apply} from '../scripts/nitrate-response.mjs';
import {issueTherapy,pausePhysiology,applySessionEdit,issueResuscitation,requestCompensation} from '../src/session-physiology.js';
import {issueScenario} from '../src/session-scenario.js';
import {captureSessionEvents} from '../src/history-capture.js';

function scenario(state,type){
  const {generation,phaseRevision}=state.scenario;
  return issueScenario(state,null,{type,id:type,generation,phaseRevision},'owner',800000,type);
}
function command({state,clock},fields){
  return issueTherapy(state,clock,{type:'plr-start',reference:null,id:'raise',run:clock?.run,...fields},'owner',clock?.at);
}
test('same PLR recruits forward flow selectively, with recovery versus time-matched controls',()=>{
  for(const profile of ['hemorrhage','cardiogenic-right','hf-congestion','sepsis','lv-shock','scape']){
    const {start,raised,finished,controlEnd}=trial(profile);
    const p=reading(finished);
    assert.equal(reading(raised).phase,'return');
    assert.equal(p.phase,'done');
    assert.equal(p.shift,0);
    assert.equal(p.changed,false);
    assert.ok(p.peak.at>0&&p.peak.at<=60);
    const gain=p.peak.co/p.baseline.co;
    assert.ok(profile==='hemorrhage'?gain>1.1:gain<1.08);
    assert.ok(Math.abs(p.current.co/controlEnd.co-1)<0.01);
    assert.equal(finished.state.renal.intake,start.state.renal.intake);
    assert.deepEqual(finished.state.therapy.journal,start.state.therapy.journal);
    const r=finished.state.renal;
    assert.ok(Math.abs(r.vascular+r.interstitial+r.urine-r.intake)<1e-7);
    const stop=captureSessionEvents(lift(start).state,raised.state,{type:'hemo-tick'},{events:[]});
    assert.equal(stop.find(e=>e.type==='plr-stop').data.plrSv,p.peak.sv);
    const history=captureSessionEvents(raised.state,finished.state,{type:'hemo-tick'},{events:[]});
    assert.equal(history.find(e=>e.type==='plr-done').data.plrPeak,p.peak.co);
  }
});

test('without renal or drug model PLR redistributes volume at constant total and can end early',()=>{
  const patient={pz:'ADULTO',caseId:'',hr:75,sys:120,dia:75,rhythm:'sinus',rr:14,spo2:97,etco2:36};
  const start=advance(requestCompensation(patient,{cardiopulmonary:true},null,'owner',0,'free'),20);
  const raised=advance(lift(start),25);
  const a=advance(start,25).state.cardioPulmonary.circulation;
  const b=raised.state.cardioPulmonary.circulation;
  assert.ok(b.stressed>a.stressed&&b.unstressed<a.unstressed);
  assert.ok(Math.abs(b.stressed+b.unstressed-a.stressed-a.unstressed)<1e-8);
  assert.ok(!raised.state.therapy&&!raised.state.renal);
  const back=lower(raised);
  assert.equal(reading(back).lowered,25);
  assert.equal(reading(back).shift,reading(raised).shift);
  assert.ok(reading(advance(back,5)).shift<reading(back).shift);
  const done=advance(back,45);
  assert.equal(reading(done).phase,'done');
  assert.equal(reading(lift(done,'again')).baseline.co,reading(done).current.co);
});

test('clock, replay and references prevent duplicate starts and stale lowering',()=>{
  const base=prepared('hemorrhage');
  assert.equal(command(base,{shift:9}).reason,'invalid');
  assert.equal(command(base,{run:'obsolete'}).reason,'stale');
  const active=lift(base);
  assert.equal(command(active,{}).duplicate,true);
  assert.equal(command(active,{id:'other',reference:'raise'}).reason,'unavailable');
  assert.equal(command(active,{type:'plr-stop',id:'other',reference:'previous'}).reason,'stale');
  const stopped=lower(active);
  assert.equal(command(stopped,{id:'lower',type:'plr-stop',reference:'raise'}).duplicate,true);
  assert.equal(command(stopped,{id:'other',reference:'raise'}).reason,'unavailable');
  assert.equal(command(advance(stopped,45),{id:'old'}).reason,'stale');
});

test('pause, serialization, reconnect and restart preserve or reset the right phase',()=>{
  const active=advance(lift(prepared('hf-congestion')),21);
  const paused=JSON.parse(JSON.stringify(pausePhysiology(active.state)));
  const resumed=scenario(paused,'resume');
  assert.deepEqual(reading(resumed),reading(active));
  assert.deepEqual(reading(advance(resumed,20)),reading(advance(active,20)));
  assert.ok(!scenario(paused,'restart').state.cardioPulmonary.plr);
  assert.ok(!scenario(paused,'end').state.cardioPulmonary);
});

test('interventions flag the reading, manual takeover and arrest interrupt PLR',()=>{
  const active=advance(lift(prepared('hemorrhage')),10);
  const {state,clock}=active;
  const treated=apply(active,{type:'dose',id:'bag',drug:'crystalloid',unit:'mL',dose:100,route:'iv'});
  assert.ok(reading(advance(treated,1)).changed);
  const manual=applySessionEdit(state,{sys:110,dia:70},clock);
  assert.ok(!manual.state.cardioPulmonary);
  const arrest=issueResuscitation(state,clock,{type:'arrest',run:clock.run,rhythm:'pea',hr:60,ventilation:0},clock.owner,clock.at,'next');
  assert.ok(arrest.state.resus&&!arrest.state.cardioPulmonary.plr);
  assert.equal(command(arrest,{}).reason,'unavailable');
});
