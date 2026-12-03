import test from 'node:test';
import assert from 'node:assert/strict';
import {applySessionEdit, issueResuscitation, pausePhysiology, startCompensation, tickPhysiology} from '../src/session-physiology.js';

const adult = {rhythm:'sinus',hr:75,sys:124,dia:78,rr:14,etco2:35,pz:'ADULTO',caseId:'',
  trk:{sys:20,etco2:5,spo2:60}};
const begin = (patient=adult,fields={}) =>
  issueResuscitation(patient,null,{type:'arrest',rhythm:'sinus',hr:75,...fields},'owner',1000,'initial');
const act = (previous,type,fields={},by='owner') =>
  issueResuscitation(previous.state,previous.clock,{type,run:previous.clock?.run,...fields},by,
    (previous.clock?.at??1000)+100,'next');
function advance(previous, count) {
  let next = previous;
  for(let i=0;i<count;i++) next = tickPhysiology(next.state,next.clock,next.clock.owner,next.clock.at+500);
  return next;
}

test('organized electrical activity is independent of no-flow, compression flow and ROSC', () => {
  const arrest = begin();
  assert.equal(arrest.state.rhythm,'sinus');
  assert.equal(arrest.state.hr,75);
  assert.deepEqual([arrest.state.sys,arrest.state.dia,arrest.state.etco2,arrest.state.rr],[0,0,0,0]);
  assert.equal(arrest.state.resus.perfusion.spontaneous,0);
  assert.equal(arrest.state.resus.perfusion.compressions,0);

  const asystole = act(arrest,'rhythm',{rhythm:'asys'});
  assert.equal(asystole.state.hr,0);
  const cpr = advance(act(asystole,'cpr',{ventilating:true}),16);
  assert.equal(cpr.state.rhythm,'asys');
  assert.equal(cpr.state.resus.myocardial,0);
  assert.equal(cpr.state.resus.perfusion.spontaneous,0);
  assert.ok(cpr.state.resus.perfusion.compressions>0);
  assert.ok(cpr.state.sys>0 && cpr.state.sys<adult.sys);
  assert.ok(cpr.state.etco2>0);
  assert.equal(cpr.state.rr,adult.rr);
  assert.deepEqual(act(cpr,'rosc'),{reason:'rhythm'});

  const organizedAgain = act(cpr,'rhythm',{rhythm:'sinus',hr:84});
  assert.equal(organizedAgain.state.resus.phase,'cpr');
  assert.equal(organizedAgain.state.resus.perfusion.spontaneous,0);
  const rosc = act(organizedAgain,'rosc');
  assert.ok(rosc.state.resus.perfusion.spontaneous>0);
  assert.ok(rosc.state.resus.myocardial>0);
  assert.equal(rosc.state.resus.perfusion.compressions,0);
  assert.ok(rosc.state.sys>0 && rosc.state.sys<adult.sys);
  assert.deepEqual(act(rosc,'rhythm',{rhythm:'vf'}),{reason:'rhythm'});
  const circulation = advance(rosc,160);
  assert.equal(circulation.state.sys,adult.sys);
  assert.equal(circulation.state.dia,adult.dia);
  assert.equal(circulation.state.hr,84);
  const repeat = act(circulation,'arrest',{rhythm:'vf'});
  assert.equal(repeat.state.sys,0);
  assert.equal(repeat.state.resus.perfusion.spontaneous,0);
  assert.deepEqual(repeat.state.resus.baseline,arrest.state.resus.baseline);
  assert.equal(repeat.clock.run,arrest.clock.run);
});

test('one lease transfers from haemodynamics through arrest, compressions and explicit ROSC handoff', () => {
  const inputs = {volume:43,svr:49,contractility:58,obstruction:33};
  const beating = startCompensation(adult,{inputs},'owner',1000,'hemo');
  const before = advance(beating,4);
  const command = {type:'arrest',run:'hemo',rhythm:'pea',hr:65};
  assert.deepEqual(issueResuscitation(before.state,before.clock,command,'other',4000,'other'),{reason:'active'});
  const arrest = issueResuscitation(before.state,before.clock,command,'owner',4000,'ignored');
  assert.equal(arrest.clock.run,'hemo');
  assert.equal(arrest.clock.owner,'owner');
  assert.equal(arrest.clock.at,4000);
  assert.equal(arrest.state.hemo.linked,false);
  assert.equal(arrest.state.hemo.autonomic,undefined);
  assert.deepEqual(arrest.state.hemo.paused,before.state.hemo.autonomic);
  for(const [key,value] of Object.entries(inputs)) assert.equal(arrest.state.hemo.inputs[key],value);
  assert.equal(startCompensation(arrest.state,{},'owner',4100,'hemo2'),null);
  assert.equal(applySessionEdit(arrest.state,{hemo:{linked:true,volumeDelta:10}},arrest.clock,true),null);
  assert.deepEqual(act(arrest,'cpr',{run:'wrong'}),{reason:'stale'});

  const cpr = act(arrest,'cpr',{quality:100},'other');
  assert.equal(tickPhysiology(cpr.state,cpr.clock,'other',4500),null);
  const pulseless = advance(cpr,3);
  assert.deepEqual(pulseless.state.hemo.paused,before.state.hemo.autonomic);
  const rosc = act(pulseless,'rosc',{rhythm:'sinus',hr:75});
  const handoff = startCompensation(rosc.state,{},'owner',7000,'hemo2');
  assert.equal(handoff.state.resus,null);
  assert.deepEqual(handoff.state.hemo.inputs,before.state.hemo.inputs);
  assert.deepEqual(handoff.state.hemo.autonomic,before.state.hemo.autonomic);
  assert.equal(handoff.clock.run,'hemo2');
});

test('authority loss stops compression perfusion and resumes with a new lease and no catch-up', () => {
  const cpr = advance(act(begin(),'cpr',{ventilating:true,rate:100,quality:65}),8);
  const before = cpr.state.resus;
  const paused = pausePhysiology(cpr.state);
  assert.equal(paused.resus.paused,true);
  assert.equal(paused.resus.phase,'cpr');
  assert.equal(paused.hemoRun,'');
  assert.deepEqual(paused.resus.perfusion,{spontaneous:0,compressions:0,sys:0,dia:0,etco2:0});
  assert.deepEqual(tickPhysiology(cpr.state,cpr.clock,'owner',cpr.clock.at+4000),{state:paused,clock:null});
  assert.equal(tickPhysiology(paused,null,'owner',15000),null);
  assert.deepEqual(issueResuscitation(paused,null,{type:'cpr'},'owner',15000,'resumed'),{reason:'unavailable'});
  const resume = issueResuscitation(paused,null,{type:'resume'},'new-owner',15000,'resumed');
  assert.equal(resume.acquired,true);
  assert.equal(resume.clock.run,'resumed');
  assert.equal(resume.clock.owner,'new-owner');
  assert.equal(resume.state.resus.elapsed,before.elapsed);
  assert.equal(resume.state.resus.quality,65);
  assert.equal(tickPhysiology(resume.state,resume.clock,'owner',15500),null);
  assert.ok(advance(resume,1).state.resus.perfusion.compressions>0);
});

test('phase commands near a tick accrue only time in the new phase and cannot renew the clock', () => {
  const arrest = begin();
  const cpr = issueResuscitation(arrest.state,arrest.clock,{type:'cpr',run:'initial'},
    'follower',1480,'unused');
  assert.equal(cpr.clock.at,1000);
  assert.equal(cpr.clock.owner,'owner');
  assert.equal(tickPhysiology(cpr.state,cpr.clock,'follower',1490),null);
  const first = tickPhysiology(cpr.state,cpr.clock,'owner',1500);
  assert.equal(first.state.resus.elapsed,0.02);
  assert.equal(first.clock.at,1500);
  assert.equal(advance(first,1).state.resus.elapsed,0.52);
  assert.equal(tickPhysiology(cpr.state,cpr.clock,'owner',5000).state.resus.paused,true);
});

test('manual, phase and legacy actions take precedence and wire patches cannot spoof resuscitation', () => {
  const arrest = begin();
  const ordinary = applySessionEdit(arrest.state,{spo2:80,resus:{phase:'rosc'}},arrest.clock);
  assert.equal(ordinary.state.spo2,80);
  assert.equal(ordinary.state.resus.phase,'arrest');
  assert.equal(ordinary.clock,arrest.clock);
  assert.deepEqual(ordinary.state.trk,{sys:0,etco2:0,spo2:60,hr:0,dia:0,rr:0});
  assert.equal(applySessionEdit(adult,{resus:arrest.state.resus},null).state.resus,undefined);
  const phase = applySessionEdit(arrest.state,{caseId:'old-case',phaseIdx:1,rhythm:'sinus',hr:98,
    sys:108,dia:55,rr:22,etco2:30},arrest.clock);
  assert.equal(phase.state.resus,null);
  assert.equal(phase.clock,null);
  assert.equal(phase.state.rr,22);
  assert.equal(phase.state.etco2,30);
  assert.equal(phase.state.rhythm,'sinus');
  const manual = act(arrest,'manual');
  assert.equal(manual.state.resus,null);
  assert.equal(manual.state.rhythm,'pea');
  assert.equal(manual.state.sys,0);
  const older = applySessionEdit(arrest.state,{...adult,rhythm:'vf'},arrest.clock,false,true);
  assert.equal(older.state.rhythm,'vf');
  assert.equal(older.state.resus,null);
  assert.equal(older.clock,null);
});

test('scope gates pediatric and scripted scenarios and no available circulation cannot recover implicitly', () => {
  assert.deepEqual(begin({...adult,pz:'PEDIATRICO'}),{reason:'unavailable'});
  assert.deepEqual(begin({...adult,caseId:'scripted'}),{reason:'unavailable'});
  assert.deepEqual(begin(adult,{rhythm:'invalid'}),{reason:'rhythm'});
  const noReference = begin({...adult,sys:0,dia:0});
  assert.deepEqual(act(noReference,'rosc'),{reason:'unavailable'});
  const veryLow = begin({...adult,sys:4,dia:1,rr:0},{ventilating:true});
  assert.equal(veryLow.state.rr,10);
  const earlyRosc = act(veryLow,'rosc');
  const deviceEdit = applySessionEdit(earlyRosc.state,{vent:{on:true},vAppl:{act:true}},earlyRosc.clock);
  assert.deepEqual(deviceEdit.state.resus,earlyRosc.state.resus);
  assert.equal(deviceEdit.state.sys,1);
  assert.equal(deviceEdit.state.dia,0);
  assert.equal(deviceEdit.clock,earlyRosc.clock);
  const rosc = advance(act(veryLow,'rosc'),160);
  assert.equal(rosc.state.sys,4);
  assert.equal(rosc.state.dia,1);
  assert.ok(rosc.state.resus.perfusion.spontaneous>0);
  assert.equal(startCompensation(rosc.state,{},'owner',20000),null);
});
