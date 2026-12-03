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
  const model = globalThis.SimtactPhysiology;
  const vitals = model.targetPatch({linked:true,inputs,autonomic:model.initializeAutonomicState(inputs)});
  const beating = startCompensation({...adult,...vitals},{inputs},'owner',1000,'hemo');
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
  const coupled = globalThis.SimtactPhysiology.deriveHemodynamics(inputs,before.state.hemo.autonomic);
  assert.deepEqual(arrest.state.resus.substrate,{volume:43,obstruction:33,svr:coupled.svr/16*100,contractility:58});
  assert.equal(startCompensation(arrest.state,{},'owner',4100,'hemo2'),null);
  assert.equal(applySessionEdit(arrest.state,{hemo:{linked:true,volumeDelta:10}},arrest.clock,true),null);
  assert.deepEqual(act(arrest,'cpr',{run:'wrong'}),{reason:'stale'});

  const cpr = act(arrest,'cpr',{quality:100},'other');
  assert.equal(tickPhysiology(cpr.state,cpr.clock,'other',4500),null);
  const pulseless = advance(cpr,3);
  assert.deepEqual(pulseless.state.hemo.paused,before.state.hemo.autonomic);
  const rosc = act(pulseless,'rosc',{rhythm:'sinus',hr:75});
  const handoff = startCompensation(rosc.state,{inputs:{volume:100}},'owner',7000,'hemo2');
  assert.equal(handoff.state.resus,null);
  assert.deepEqual(handoff.state.hemo.inputs,before.state.hemo.inputs);
  assert.deepEqual(handoff.state.hemo.autonomic,before.state.hemo.autonomic);
  assert.equal(handoff.clock.run,'hemo2');
  for (const key of ['hr','sys','dia','rr','etco2']) assert.equal(handoff.state[key],rosc.state[key]);
  assert.equal(handoff.state.hemoHandoff.co,rosc.state.resus.perfusion.spontaneous);
  const midway = advance(handoff,4);
  assert.equal(midway.state.hemoHandoff.elapsed,2);
  assert.ok(midway.state.sys>rosc.state.sys);
  const paused = pausePhysiology(midway.state);
  const resumed = startCompensation(paused,{},'owner-2',12000,'resumed');
  assert.deepEqual(resumed.state.hemoHandoff,midway.state.hemoHandoff);
  for (const key of ['hr','sys','dia','rr','etco2']) assert.equal(resumed.state[key],midway.state[key]);
  const settled = advance(resumed,8);
  assert.equal(settled.state.hemoHandoff,null);
  assert.deepEqual(globalThis.SimtactPhysiology.targetPatch(settled.state.hemo),
    {hr:settled.state.hr,sys:settled.state.sys,dia:settled.state.dia});
  assert.equal(applySessionEdit(midway.state,{sys:40},midway.clock).state.hemoHandoff,null);
});

test('authority loss stops compression perfusion and resumes with a new lease and no catch-up', () => {
  const cpr = advance(act(begin(),'cpr',{ventilating:true,rate:100,quality:65}),8);
  const before = cpr.state.resus;
  const paused = pausePhysiology(cpr.state);
  assert.equal(paused.resus.paused,true);
  assert.equal(paused.resus.phase,'cpr');
  assert.equal(paused.hemoRun,'');
  assert.ok(Object.values(paused.resus.perfusion).every(value=>value===0));
  assert.deepEqual(paused.resus.time,before.time);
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

test('phase commands conserve the counters across the owner interval and cannot renew the clock', () => {
  const arrest = begin();
  const cpr = issueResuscitation(arrest.state,arrest.clock,{type:'cpr',run:'initial'},
    'follower',1480,'unused');
  assert.equal(cpr.clock.at,1000);
  assert.equal(cpr.clock.owner,'owner');
  assert.equal(tickPhysiology(cpr.state,cpr.clock,'follower',1490),null);
  const first = tickPhysiology(cpr.state,cpr.clock,'owner',1500);
  assert.equal(first.state.resus.elapsed,0.02);
  assert.deepEqual(first.state.resus.time,{noFlow:0.48,lowFlow:0.02,compressions:0.02});
  assert.equal(first.clock.at,1500);
  const stopped = issueResuscitation(first.state,first.clock,{type:'stop-cpr',run:'initial'},
    'follower',1750,'unused');
  assert.deepEqual(advance(stopped,1).state.resus.time,{noFlow:0.73,lowFlow:0.27,compressions:0.27});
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
  const spoof = applySessionEdit(adult,{resusPacing:{electrical:true},hemoHandoff:{co:5}},null).state;
  assert.equal(spoof.hemoHandoff,undefined);
  assert.equal(spoof.resusPacing,undefined);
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

test('defibrillation and electrical pacing leave arrest in place while mechanical capture is separately selected', () => {
  const arrest = begin(adult,{rhythm:'vf'});
  const unchanged = act(arrest,'shock');
  assert.equal(unchanged.state.rhythm,'vf');
  assert.equal(unchanged.state.fxK,'shock');
  assert.equal(unchanged.state.fxN,1);
  const converted = act(unchanged,'shock',{rhythm:'sinus',hr:82,artifact:false});
  assert.equal(converted.state.fxN,1);
  assert.equal(converted.state.rhythm,'sinus');
  assert.deepEqual(converted.state.resus,unchanged.state.resus);
  const pacing = act(converted,'pace',{electrical:true,rate:175});
  assert.equal(pacing.state.rhythm,'paced');
  assert.equal(pacing.state.hr,175);
  assert.equal(pacing.state.resusPacing.mechanical,false);
  assert.equal(advance(pacing,2).state.resus.perfusion.spontaneous,0);
  assert.deepEqual(act(pacing,'rosc'),{reason:'rhythm'});
  const contracting = advance(act(pacing,'pace',{electrical:true,mechanical:true,rate:70}),6);
  assert.equal(contracting.state.resus.phase,'arrest');
  assert.ok(contracting.state.resus.perfusion.spontaneous>0);
  assert.ok(contracting.state.resus.perfusion.spontaneous<0.5);
  const stopped = act(contracting,'pace',{electrical:false});
  assert.equal(stopped.state.rhythm,'sinus');
  assert.equal(stopped.state.hr,82);
  assert.equal(stopped.state.resusPacing,null);
  assert.equal(stopped.state.resus.perfusion.spontaneous,0);
  assert.equal(act(contracting,'manual').state.resusPacing,null);
  assert.deepEqual(act(converted,'pace',{electrical:false,mechanical:true}),{reason:'invalid'});
});

test('pseudo-PEA and ROSC contractility are deliberate settings and expired commands are rejected', () => {
  const vf = begin(adult,{rhythm:'vf'});
  assert.deepEqual(act(vf,'settings',{pseudoPea:10}),{reason:'rhythm'});
  const pea = act(vf,'rhythm',{rhythm:'pea',hr:70});
  const residual = advance(act(pea,'settings',{pseudoPea:16,ventilation:40}),8);
  assert.equal(residual.state.rr,adult.rr);
  assert.ok(residual.state.resus.perfusion.spontaneous>0);
  assert.deepEqual(act(residual,'rhythm',{rhythm:'asys'}),{reason:'rhythm'});
  const organized = act(residual,'rhythm',{rhythm:'sinus',hr:70});
  const shock = advance(act(organized,'rosc',{roscFunction:20}),160);
  assert.equal(shock.state.resus.phase,'rosc');
  assert.equal(shock.state.resus.roscFunction,20);
  assert.ok(shock.state.sys<adult.sys);
  assert.ok(shock.state.resus.perfusion.spontaneous>0);
  const rearrest = act(shock,'arrest',{rhythm:'pea',hr:60});
  assert.equal(rearrest.state.resus.myocardial,0);
  assert.ok(rearrest.state.resus.time.lowFlow>0);
  assert.deepEqual(act(rearrest,'settings',{ventilation:201}),{reason:'invalid'});
  assert.deepEqual(act(rearrest,'settings',{effects:{inotropy:20}}),{reason:'invalid'});
  assert.deepEqual(begin(adult,{run:'expired'}),{reason:'stale'});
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
