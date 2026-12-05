import test from 'node:test';
import assert from 'node:assert/strict';
import {applySessionEdit, issueResuscitation, issueTherapy, pausePhysiology, startCompensation, tickPhysiology} from '../src/session-physiology.js';

const adult = {rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,etco2:35,pz:'ADULTO',caseId:''};
const baseline = () => startCompensation(adult,{},'owner',1000,'hemo');
const dose = (drug,amount,unit,id=drug) => ({id,type:'dose',drug,dose:amount,unit,route:'iv'});
const submit = (previous,action) =>
  issueTherapy(previous.state,previous.clock,{run:previous.clock?.run,...action});
const act = (previous,type,fields={}) =>
  issueResuscitation(previous.state,previous.clock,{type,run:previous.clock?.run,...fields},
    previous.clock?.owner ?? 'owner',(previous.clock?.at??1000)+100,'next');
function ticks(previous,count) {
  let next = previous;
  for(let i=0;i<count;i++) next = tickPhysiology(next.state,next.clock,next.clock.owner,next.clock.at+500);
  return next;
}

test('therapy commands are scoped, validated, deduplicated and never accepted as generic edits',()=>{
  assert.deepEqual(issueTherapy(adult,null,dose('epinephrine',300,'mcg')),{reason:'unavailable'});
  const hemo = baseline();
  assert.deepEqual(submit(hemo,{...dose('epinephrine',300,'mcg'),run:'stale'}),{reason:'stale'});
  assert.deepEqual(submit(hemo,dose('crystalloid',120,'mcg')),{reason:'invalid'});
  assert.deepEqual(submit(hemo,{...dose('atropine',300,'mcg'),exposure:1e6}),{reason:'invalid'});
  assert.deepEqual(submit(hemo,{id:'bad-type',type:{toString:0,valueOf:0}}),{reason:'invalid'});
  const treated = submit(hemo,dose('epinephrine',300,'mcg'));
  assert.deepEqual(treated.clock,hemo.clock);
  assert.equal(treated.state.therapy.journal.length,1);
  assert.deepEqual(submit(treated,dose('epinephrine',300,'mcg')),{duplicate:true});
  const generic = applySessionEdit(treated.state,{therapy:null,therapyElectrical:{hr:3}},treated.clock);
  assert.equal(generic.state.therapy,treated.state.therapy);
  assert.equal(generic.state.therapyElectrical,undefined);
  assert.deepEqual(issueTherapy({...adult,caseId:'f-pnx'},null,{id:'case',type:'weight',weight:80}),{reason:'unavailable'});
});

test('circulation gates drug arrival, and one clock carries active drug through CPR and ROSC handoff',()=>{
  const hemo = baseline();
  const arrest = act(hemo,'arrest',{rhythm:'pea',hr:60});
  const delivered = submit(arrest,dose('epinephrine',450,'mcg'));
  const noFlow = ticks(delivered,16);
  assert.equal(noFlow.state.therapy.elapsed,8);
  assert.equal(noFlow.state.therapy.compartments.epinephrine.iv,450);
  assert.equal(noFlow.state.therapy.compartments.epinephrine.effect,0);
  assert.equal(noFlow.state.resus.perfusion.spontaneous,0);

  const cpr = ticks(act(noFlow,'cpr',{quality:100,ventilation:100}),45);
  assert.ok(cpr.state.therapy.compartments.epinephrine.effect>0);
  assert.ok(cpr.state.therapy.compartments.epinephrine.iv<450);
  assert.ok(cpr.state.resus.perfusion.cpp>0);
  assert.equal(cpr.state.resus.perfusion.spontaneous,0);
  const comparison = ticks(act(arrest,'cpr',{quality:100,ventilation:100}),45);
  assert.ok(cpr.state.resus.perfusion.dia>comparison.state.resus.perfusion.dia);
  assert.ok(cpr.state.resus.perfusion.compressions<comparison.state.resus.perfusion.compressions);

  const rosc = act(cpr,'rosc',{rhythm:'sinus',hr:74});
  assert.equal(rosc.state.therapy,cpr.state.therapy);
  const resumed = startCompensation(rosc.state,{},'owner',rosc.clock.at+200,'restored');
  assert.equal(resumed.state.therapy,rosc.state.therapy);
  assert.equal(resumed.state.hr,rosc.state.hr);
  assert.equal(resumed.state.sys,rosc.state.sys);
  assert.equal(resumed.state.hemoHandoff.co,rosc.state.resus.perfusion.spontaneous);
  assert.ok(ticks(resumed,3).state.therapy.elapsed>rosc.state.therapy.elapsed);
});

test('manual priority freezes therapy, allows stopping infusion and does not replay paused time',()=>{
  const hemo = baseline();
  const started = submit(hemo,{id:'infusion',type:'start',drug:'norepinephrine',dose:30,unit:'mcg/min',route:'io'});
  const active = ticks(started,4);
  assert.ok(active.state.therapy.infusions[0].delivered>0);
  const paused = pausePhysiology(active.state);
  assert.equal(paused.therapy,active.state.therapy);
  const stopped = issueTherapy(paused,null,{id:'off',type:'stop',infusionId:'infusion'});
  assert.deepEqual(stopped.state.therapy.infusions,[]);
  assert.equal(stopped.state.therapy.elapsed,active.state.therapy.elapsed);
  const resumed = startCompensation(stopped.state,{},'new-owner',150000,'new-run');
  assert.equal(resumed.state.therapy.elapsed,active.state.therapy.elapsed);
  assert.equal(tickPhysiology(resumed.state,resumed.clock,'owner',150500),null);
  assert.equal(ticks(resumed,1).state.therapy.elapsed,active.state.therapy.elapsed+0.5);
  const manual = applySessionEdit(resumed.state,{sys:90},resumed.clock);
  assert.equal(manual.state.sys,90);
  assert.equal(manual.clock,null);
  assert.equal(manual.state.therapy,resumed.state.therapy);
});

test('a late phase command preserves elapsed therapy time within the same owner tick',()=>{
  const arrest = act(baseline(),'arrest',{rhythm:'pea',hr:60});
  const treated = submit(arrest,dose('epinephrine',300,'mcg'));
  const compressing = issueResuscitation(treated.state,treated.clock,{type:'cpr',run:treated.clock.run},
    treated.clock.owner,treated.clock.at+480,'ignored');
  const sample = ticks(compressing,1);
  assert.equal(sample.state.therapy.elapsed,0.5);
  assert.ok(Math.abs(sample.state.resus.elapsed-0.02)<1e-8);
  assert.ok(Math.abs(sample.state.resus.time.noFlow-0.48)<1e-8);
  assert.equal(sample.state.therapy.compartments.epinephrine.effect,0);
});

test('adenosine modifies ventricular rate reversibly without changing the selected rhythm',()=>{
  const arrest = act(baseline(),'arrest',{rhythm:'sinus',hr:78});
  const cpr = ticks(act(arrest,'cpr',{quality:100}),10);
  const treated = submit(cpr,dose('adenosine',10000,'mcg'));
  const effect = ticks(treated,12);
  assert.equal(effect.state.rhythm,'sinus');
  assert.ok(effect.state.hr<78);
  assert.equal(effect.state.therapyElectrical.hr,78);
  assert.equal(effect.state.resus.phase,'cpr');
  assert.equal(effect.state.resus.perfusion.spontaneous,0);
  const switchRhythm = act(effect,'rhythm',{rhythm:'vt',hr:180});
  assert.equal(ticks(switchRhythm,4).state.hr,180);
  const cleared = ticks(submit(effect,{id:'clear',type:'clear'}),1);
  assert.equal(cleared.state.hr,78);
  assert.equal(cleared.state.resus.phase,'cpr');
});

test('recording a weight with no drug is neutral to conventional physiology',()=>{
  const hemo = baseline();
  const configured = submit(hemo,{id:'weight',type:'weight',weight:60});
  const control = ticks(hemo,40).state;
  const {therapy,...withNeutralTherapy} = ticks(configured,40).state;
  assert.deepEqual(withNeutralTherapy,control);
  assert.equal(therapy.elapsed,20);
});

test('a first therapy automatically starts eligible physiology atomically from the committed vitals',()=>{
  const sample={...adult,hr:50,sys:125,dia:78};
  const medication=dose('atropine',500,'mcg','first');
  const ready=issueTherapy(sample,null,medication,'owner',1000,'auto');
  assert.equal(ready.acquired,true);
  assert.deepEqual(ready.clock,{owner:'owner',at:1000,run:'auto'});
  assert.deepEqual([ready.state.hr,ready.state.sys,ready.state.dia],[50,125,78]);
  assert.equal(ready.state.hemo.autonomic.referenceMap,89);
  assert.deepEqual(ready.state.therapy.journal.map(entry=>entry.id),['first']);
  assert.deepEqual(issueTherapy(ready.state,ready.clock,medication,'other',1001,'ignored'),{duplicate:true});
  assert.deepEqual(issueTherapy(ready.state,ready.clock,{...medication,id:'conflicting'},'other',1001,'ignored'),{reason:'stale'});
  assert.deepEqual(issueTherapy({...sample,hr:210},null,medication,'owner',1000,'never'),{reason:'unrepresentable'});
  assert.deepEqual(issueTherapy({...sample,vent:{on:true}},null,medication,'owner',1000,'never'),{reason:'unavailable'});
  assert.deepEqual(issueTherapy(sample,null,{...medication,unit:'mL'},'owner',1000,'never'),{reason:'invalid'});
  const arrest = act(ready,'arrest',{rhythm:'sinus',hr:50});
  const pausedArrest = pausePhysiology(arrest.state);
  assert.deepEqual(issueTherapy(pausedArrest,null,{...medication,id:'paused-arrest'},'owner',1000,'never'),
    {reason:'unavailable'});
  assert.equal(sample.therapy,undefined);
  assert.equal(sample.hemo,undefined);
  const evolved=ticks(ready,35);
  assert.ok(evolved.state.therapy.compartments.atropine.effect>0);
  assert.ok(evolved.state.hr>50);
});

test('concomitant exposure survives a manual override and the next automatic admission',()=>{
  const initial=issueTherapy({...adult,hr:50},null,dose('atropine',450,'mcg'),'owner',1000,'first');
  const infusion=submit(initial,{id:'support',type:'start',drug:'norepinephrine',route:'iv',dose:18,unit:'mcg/min'});
  const treated=ticks(infusion,40);
  assert.ok(treated.state.therapy.compartments.norepinephrine.effect>0);
  const paused=applySessionEdit(treated.state,{hr:68,sys:103,dia:62},treated.clock);
  assert.equal(paused.clock,null);
  assert.equal(paused.state.therapy,treated.state.therapy);
  const next=issueTherapy(paused.state,null,dose('atropine',250,'mcg','next'),'new-owner',150000,'resume');
  assert.deepEqual([next.state.hr,next.state.sys,next.state.dia],[68,103,62]);
  assert.equal(next.state.therapy.elapsed,treated.state.therapy.elapsed);
  assert.equal(next.state.therapy.compartments.atropine.effect,treated.state.therapy.compartments.atropine.effect);
  assert.equal(next.state.therapy.infusions[0].delivered,treated.state.therapy.infusions[0].delivered);
  assert.deepEqual(next.state.therapy.journal.map(entry=>entry.id),['atropine','support','next']);
  assert.equal(tickPhysiology(next.state,next.clock,'owner',150500),null);
  assert.ok(ticks(next,1).state.therapy.infusions[0].delivered>treated.state.therapy.infusions[0].delivered);
});

test('full therapy journal reports capacity and preserves the reserved infusion stop',()=>{
  let session=baseline();
  session=submit(session,{id:'infusion',type:'start',drug:'norepinephrine',unit:'mcg/min',dose:4,route:'iv'});
  assert.ok(session.state);
  for(let index=0;index<189;index++){
    session=submit(session,{id:'control-'+index,type:'controls',automaticConduction:index%2===0});
    assert.ok(session.state,session.reason);
  }
  assert.equal(submit(session,dose('epinephrine',300,'mcg','new-dose')).reason,'capacity');
  assert.equal(submit(session,{id:'control-0',type:'controls',automaticConduction:true}).duplicate,true);
  const stopped=submit(session,{id:'stop-at-capacity',type:'stop',infusionId:'infusion'});
  assert.equal(stopped.state.therapy.infusions.length,0);
  assert.equal(stopped.state.therapy.journal.at(-1).type,'stop');
});
