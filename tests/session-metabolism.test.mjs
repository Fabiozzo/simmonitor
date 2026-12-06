import test from 'node:test';
import assert from 'node:assert/strict';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {issueMetabolicSettings} from '../src/session-metabolism.js';
import {programmedBloodGas} from '../src/synthetic-blood-gas.js';
import {
  applySessionEdit, issueResuscitation, issueTherapy, pausePhysiology, requestCompensation,
  setIntegratedVentilator, tickPhysiology, validatedVentilator
} from '../src/session-physiology.js';

const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const owner='trainer', run='initial', epoch=1_800_000;
const activate=(state=adult,profile={cardiopulmonary:true,metabolism:true})=>
  requestCompensation(state,profile,null,owner,epoch,run);
const commandId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

function advance(session,count=1){
  for(let turn=0;turn<count;turn++){
    const next=tickPhysiology(session.state,session.clock,owner,session.clock.at+500);
    assert.ok(next?.clock);
    session=next;
  }
  return session;
}
function change({state,clock},settings){
  return issueMetabolicSettings(state,clock,{settings});
}
function edit({state,clock},patch){
  return applySessionEdit(state,patch,clock);
}
function resuscitate({state,clock},action,offset=0){
  return issueResuscitation(state,clock,{run:clock?.run,...action},owner,(clock?.at??epoch)+offset,'resus');
}
function draw({state,clock},index){
  return issueBloodGas(state,clock,{type:'sample',id:commandId(index)},clock.at);
}
function drawImmediate({state,clock},index,now=clock?.at??epoch){
  return issueBloodGas(state,clock,{type:'sample',id:commandId(index),immediate:true},now);
}

const displayed=state=>[state.hr,state.sys,state.dia,state.rr,state.spo2,state.etco2];

test('current activation preserves all six vital values and evolves only on owner ticks',()=>{
  const seeded={...adult,hr:52,spo2:95,etco2:38};
  const initial=activate(seeded);
  assert.deepEqual(displayed(initial.state),displayed(seeded));
  assert.equal(initial.state.metabolism.elapsed,0);
  assert.equal(tickPhysiology(initial.state,initial.clock,'observer',epoch+500),null);
  const legacy=advance(activate(seeded,{cardiopulmonary:true}));
  assert.equal(Object.hasOwn(legacy.state,'metabolism'),false);
  assert.equal(legacy.state.cardioPulmonary.mechanics.source,'spontaneous');
  const next=advance(initial);
  assert.equal(next.state.metabolism.elapsed,0.5);
  assert.deepEqual(next.state.cardioPulmonary.gas,next.state.metabolism.gas);
  assert.equal(next.state.hemoRun,run);
  assert.deepEqual(change(next,{bicarbonate:32}),{reason:'initial-only'});
  assert.deepEqual(change(next,{hemodilution:0.3}),{reason:'invalid'});
  const manually=edit(next,{spo2:91});
  assert.equal(manually.clock,null);
  assert.deepEqual([manually.state.spo2,manually.state.cardioPulmonary,manually.state.pulseOxUsable],[91,null,null]);
  assert.equal(manually.state.metabolism.elapsed,0.5);
});

test('an EGA keeps sample-time results across concurrent changes and simulated pause',()=>{
  const first=draw(activate(),1);
  const original=structuredClone(first.state.egaSamples[0]);
  assert.deepEqual(draw(first,1),{duplicate:true});
  assert.equal(original.issuedDate,original.sampledDate);
  assert.equal(original.availableAt,original.sampledAt);
  assert.equal(first.state.show,undefined);
  let working=advance(change(edit(first,{drive:0}),{hemoglobin:7,apneicFio2:0.75}),12);
  const second=draw(working,2);
  assert.equal(second.state.egaSamples[1].fio2,0.75);
  assert.equal(second.state.egaSamples[1].results.hb,7);
  const paused=pausePhysiology(second.state);
  assert.equal(paused.metabolism.elapsed,6);
  assert.equal(paused.egaSamples[0].issuedDate,original.issuedDate);
  assert.equal(tickPhysiology(paused,null,owner,epoch+100_000),null);
  const resumed=requestCompensation(paused,{metabolism:true},null,owner,epoch+100_000,'resume');
  assert.deepEqual(resumed.state.metabolism,paused.metabolism);
  working=advance(resumed,30);
  const [firstResult,secondResult]=working.state.egaSamples;
  assert.deepEqual(firstResult.results,original.results);
  assert.deepEqual(firstResult.snapshot,original.snapshot);
  assert.equal(firstResult.issuedDate,original.issuedDate);
  assert.equal(secondResult.issuedDate,second.clock.at);
  assert.notEqual(firstResult.results.paco2,secondResult.results.paco2);

  const supplemented=issueBloodGas(working.state,working.clock,{type:'supplement',id:original.id,values:{na:138}},working.clock.at);
  assert.deepEqual(supplemented.state.egaSamples[0].manual,{na:138});
  const updatedResults={...original.results,anionGap:138-(original.baseline.cl+original.results.hco3)};
  assert.deepEqual(supplemented.state.egaSamples[0].results,updatedResults);
  assert.deepEqual(supplemented.state.egaSamples[0].snapshot.results,original.results);
  assert.deepEqual(supplemented.state.egaSamples[0].snapshot.baseline,original.baseline);
  const publish=issueBloodGas(supplemented.state,supplemented.clock,
    {type:'publish',id:original.id,to:'schermo',template:'poct',units:'si'},supplemented.clock.at);
  assert.equal(Object.hasOwn(publish.state.show.report,'snapshot'),false);
  assert.deepEqual(publish.state.show.report.results,updatedResults);
  assert.equal(publish.state.show.report.manual.na,138);
  const afterSupplement=issueBloodGas(publish.state,publish.clock,{type:'supplement',id:original.id,values:{na:142}},publish.clock.at);
  assert.equal(afterSupplement.state.show.report.manual.na,138);
  assert.equal(afterSupplement.state.egaSamples[0].manual.na,142);
  const hidden=edit(afterSupplement,{show:null});
  assert.equal(hidden.state.show,null);
  assert.equal(hidden.state.egaSamples.length,2);
});

test('an immediate EGA stores the authoritative snapshot ready to preview while paused',()=>{
  const pending=draw(advance(activate(),3),1);
  const [collectedBeforeUpgrade]=pending.state.egaSamples;
  const legacy={...collectedBeforeUpgrade,issuedDate:null,availableAt:collectedBeforeUpgrade.sampledAt+15};
  const paused=pausePhysiology({...pending.state,egaSamples:[legacy]});
  const command={type:'sample',id:commandId(2),sampleType:'arterial',immediate:true};
  const now=epoch+4_000;
  const collected=issueBloodGas(paused,null,command,now);
  const [old,ready]=collected.state.egaSamples;
  assert.equal(old.issuedDate,null);
  assert.equal(ready.sampledAt,paused.metabolism.elapsed);
  assert.equal(ready.availableAt,ready.sampledAt);
  assert.equal(ready.issuedDate,now);
  assert.equal(ready.sampledDate,now);
  assert.equal(ready.results.paco2,paused.metabolism.gas.paco2);
  assert.equal(ready.results.ph,paused.metabolism.acidBase.ph);
  assert.equal(ready.source,'physiological');
  assert.deepEqual(ready.snapshot.stores,paused.metabolism.stores);
  assert.notEqual(ready.snapshot.stores,paused.metabolism.stores);
  assert.equal(collected.state.metabolism,paused.metabolism);
  assert.equal(collected.state.show,paused.show);
  assert.equal(collected.clock,null);
  assert.deepEqual(issueBloodGas(collected.state,null,command,now+1),{duplicate:true});
  const restored=JSON.parse(JSON.stringify(collected.state));
  assert.deepEqual(restored.egaSamples[1],ready);
  const published=issueBloodGas(restored,null,{type:'publish',id:ready.id,to:'schermo',template:'poct'},now+1);
  assert.deepEqual(published.state.show.report.results,ready.results);
  assert.equal(published.state.show.report.snapshot,undefined);
  assert.equal(published.state.show.report.source,'physiological');
  assert.equal(published.state.show.to,'schermo');
});

test('a stable manually controlled patient has immediate synthetic EGA without any state edits or evolution',()=>{
  const command={type:'sample',id:commandId(1)};
  const context={generation:'fixed-exercise',startedAt:epoch};
  const taken=issueBloodGas(adult,null,command,epoch,context);
  const {egaSamples,...preserved}=taken.state;
  assert.deepEqual(preserved,adult);
  assert.equal(taken.clock,null);
  const [sample]=egaSamples;
  assert.equal(sample.source,'synthetic');
  assert.equal(sample.sampledDate,sample.issuedDate);
  assert.equal(sample.sampledAt,sample.availableAt);
  assert.equal(sample.fio2,0.21);
  assert.deepEqual(sample.manual,{});
  const values=sample.results;
  assert.ok(values.ph>=7.35&&values.ph<=7.45);
  assert.ok(values.paco2>=35&&values.paco2<=45);
  assert.ok(values.pao2>=80&&values.pao2<=100);
  assert.equal(values.ph,6.1+Math.log10(values.hco3/(0.0307*values.paco2)));
  assert.equal(values.hct,3*values.hb);
  assert.equal(values.anionGap,sample.baseline.na-(sample.baseline.cl+values.hco3));
  assert.deepEqual(sample.baseline,{na:140,k:4,cl:104,ica:1.2,glucose:5});
  assert.deepEqual(issueBloodGas(taken.state,null,command,epoch+100,context),{duplicate:true});
  const second=issueBloodGas(JSON.parse(JSON.stringify(taken.state)),null,{...command,id:commandId(2),immediate:false},epoch+60_000,context);
  const later=second.state.egaSamples.at(-1);
  assert.equal(later.issuedDate,epoch+60_000);
  assert.equal(later.sampledAt,60);
  assert.equal(later.results.hb,values.hb);
  assert.ok(Math.abs(later.results.paco2-values.paco2)<=0.8);
  assert.ok(Math.abs(later.results.lactate-values.lactate)<=0.2);
  assert.deepEqual(second.state.egaSamples[0],sample);
  assert.notDeepEqual(issueBloodGas(adult,null,command,epoch,{...context,generation:'other-exercise'}).state.egaSamples[0].results,values);

  const cardiopulmonary=activate(adult,{cardiopulmonary:true});
  assert.equal(issueBloodGas(cardiopulmonary.state,cardiopulmonary.clock,command,epoch).state.egaSamples[0].source,'synthetic');
  const manually=edit(activate(),{spo2:88});
  assert.ok(manually.state.metabolism);
  const manual=issueBloodGas(manually.state,manually.clock,command,epoch).state.egaSamples[0];
  assert.equal(manual.source,'synthetic');
  assert.ok(manual.results.pao2<values.pao2);
  const critical=issueBloodGas({...adult,rhythm:'asys',hr:0,sys:0,dia:0,rr:0,etco2:0,spo2:30},null,command,epoch,context).state.egaSamples[0];
  assert.ok(critical.results.ph<values.ph&&critical.results.lactate>values.lactate);
  assert.ok(critical.results.pao2<manual.results.pao2&&critical.results.paco2>values.paco2);
  assert.equal(critical.samplingQuality,'stagnant');
  const model=activate();
  assert.deepEqual(issueBloodGas(model.state,model.clock,{...command,immediate:'yes'},epoch),{reason:'invalid'});
});

test('programmed case blood gas honors authored values and fills gaps without overwriting physiological results',()=>{
  const row=(test,value,unit='')=>({test,value,unit});
  const authored={sample:'sangue arterioso',rows:[row('pH','7,29'),row('PaCO₂','5,2','kPa'),row('Na+','130','mmol/L'),
    row('Hémoglobine','102','g/L'),row('Lattati','3,2','mmol/L'),row('Glucosio','108','mg/dL')]};
  assert.equal(programmedBloodGas({...authored,sample:'venous'}),null);
  assert.equal(programmedBloodGas({rows:[row('Glucose','7')]}),null);
  const programmed=programmedBloodGas(authored);
  const context={programmed,generation:'case',startedAt:epoch};
  const command={type:'sample',id:commandId(1)};
  const state={...adult,metabolismSettings:{k:5.5,cl:100,ica:1.1}};
  const saved=issueBloodGas(state,null,command,epoch,context);
  const [sample]=saved.state.egaSamples;
  assert.equal(sample.source,'programmed');
  assert.equal(sample.results.ph,7.29);
  assert.equal(sample.results.paco2,5.2*7.50062);
  assert.equal(sample.results.hco3,0.0307*sample.results.paco2*10**(7.29-6.1));
  assert.equal(sample.results.hb,10.2);
  assert.equal(sample.results.lactate,3.2);
  assert.equal(sample.baseline.na,130);
  assert.equal(sample.baseline.k,5.5);
  assert.ok(Math.abs(sample.baseline.glucose-6)<0.02);
  assert.equal(sample.sources.ph,'programmed');
  assert.equal(sample.sources.hco3,'derived');
  assert.equal(sample.sources.pao2,'synthetic');
  assert.equal(sample.results.anionGap,130-(100+sample.results.hco3));
  const modeled=activate(state);
  const physiological=issueBloodGas(modeled.state,modeled.clock,command,epoch,context).state.egaSamples[0];
  assert.equal(physiological.source,'physiological');
  assert.equal(physiological.results.ph,modeled.state.metabolism.acidBase.ph);
  const hybrid={...modeled.state,scenario:{mode:'hybrid',elapsed:2,override:{values:{spo2:85}}}};
  const projected=issueBloodGas(hybrid,modeled.clock,command,epoch,{generation:'case'});
  assert.equal(projected.state.egaSamples[0].source,'physiological');
  assert.equal(projected.state.egaSamples[0].results.sao2,modeled.state.metabolism.gas.sao2);
  assert.equal(projected.state.metabolism,modeled.state.metabolism);
  assert.equal(projected.state.spo2,modeled.state.spo2);
});

test('baseline chemistry survives ticks and reconnect without changing the model or earlier samples',()=>{
  const model=activate();
  const first=drawImmediate(model,1);
  const initial=first.state.egaSamples[0];
  assert.deepEqual(initial.baseline,{na:140,k:4,cl:104,ica:1.2,glucose:5});
  assert.deepEqual(initial.manual,{});
  assert.equal(initial.results.hct,3*initial.results.hb);
  assert.equal(initial.results.anionGap,140-(104+initial.results.hco3));
  assert.equal(initial.issuedDate,initial.sampledDate);
  assert.equal(initial.availableAt,initial.sampledAt);

  const overrides={na:129,k:5.8,cl:91,ica:0.91,glucose:8.4};
  const configured=change(first,overrides);
  assert.equal(configured.clock,first.clock);
  assert.equal(configured.state.metabolism,first.state.metabolism);
  assert.deepEqual(change(configured,{na:135,k:21}),{reason:'invalid'});
  assert.deepEqual(change(configured,{ica:null}),{reason:'invalid'});
  assert.deepEqual(change(configured,{anionGap:13}),{reason:'invalid'});
  const elapsed=advance(configured,40);
  assert.deepEqual(elapsed.state.metabolism,advance(model,40).state.metabolism);
  const restored=JSON.parse(JSON.stringify(pausePhysiology(elapsed.state)));
  assert.deepEqual(restored.metabolismSettings,overrides);
  const second=drawImmediate({state:restored,clock:null},2,epoch+30_000);
  const [older,latest]=second.state.egaSamples;
  assert.deepEqual(older,initial);
  assert.deepEqual(latest.baseline,overrides);
  assert.equal(latest.results.anionGap,overrides.na-(overrides.cl+latest.results.hco3));
  assert.equal(latest.issuedDate,latest.sampledDate);
  assert.equal(latest.availableAt,latest.sampledAt);
});

test('manual sample supplements recalculate the gap and resetting them reveals the sampled baseline',()=>{
  const collected=drawImmediate(activate(),1);
  const original=collected.state.egaSamples[0];
  const supplement=(patient,values)=>issueBloodGas(patient,collected.clock,
    {type:'supplement',id:original.id,values},epoch+1);
  const values={na:131,cl:110,ica:0.94,k:6.2,glucose:7};
  const supplemented=supplement(collected.state,values);
  const sample=supplemented.state.egaSamples[0];
  assert.deepEqual(sample.manual,values);
  assert.deepEqual(sample.baseline,original.baseline);
  assert.equal(sample.results.anionGap,values.na-(values.cl+original.results.hco3));
  assert.equal(sample.results.hct,original.results.hct);
  assert.deepEqual(supplement(collected.state,{ica:4}),{reason:'invalid'});
  const cleared=supplement(supplemented.state,{na:null,cl:null,ica:null,k:null,glucose:null});
  assert.deepEqual(cleared.state.egaSamples[0],original);
  for(const template of ['simtact','poct']){
    const published=issueBloodGas(supplemented.state,supplemented.clock,
      {type:'publish',id:original.id,template,to:'monitor',units:'si'},epoch+2);
    assert.deepEqual(published.state.show.report.baseline,original.baseline);
    assert.deepEqual(published.state.show.report.manual,values);
    assert.equal(published.state.show.report.results.anionGap,sample.results.anionGap);
    assert.equal(published.state.show.report.template,template);
    assert.equal(published.state.show.report.units,'si');
  }
});

test('legacy sampled records omit unsampled baselines and derive a gap only with all inputs',()=>{
  const legacy={id:commandId(1),sampleType:'arterial',sampledAt:1,availableAt:16,sampledDate:epoch,
    issuedDate:epoch+15_000,fio2:0.21,results:{ph:7.4,hco3:25,hb:13},manual:{na:134,k:4.2,glucose:5}};
  const restored={...adult,egaSamples:[legacy]};
  const supplemented=issueBloodGas(restored,null,{type:'supplement',id:legacy.id,values:{ica:1.16}},epoch+16_000);
  assert.equal(Object.hasOwn(supplemented.state.egaSamples[0].results,'anionGap'),false);
  const published=issueBloodGas(restored,null,{type:'publish',id:legacy.id,to:'monitor'},epoch+16_000);
  assert.equal(Object.hasOwn(published.state.show.report,'baseline'),false);
  assert.deepEqual(published.state.show.report.results,legacy.results);
  const withChloride=issueBloodGas(restored,null,{type:'supplement',id:legacy.id,values:{cl:100}},epoch+16_000);
  assert.equal(withChloride.state.egaSamples[0].results.anionGap,9);
  const reset=issueBloodGas(withChloride.state,null,{type:'supplement',id:legacy.id,values:{cl:null}},epoch+16_001);
  assert.deepEqual(reset.state.egaSamples[0],legacy);
});

test('new EGA space is bounded and a full historic queue can still yield an immediate sample',()=>{
  let working=activate();
  for(let index=0;index<24;index++)working=draw(working,index);
  assert.equal(working.state.egaSamples.length,24);
  const expanded=draw(working,24);
  assert.equal(expanded.state.egaSamples.length,24);
  assert.equal(expanded.state.egaSamples[0].id,commandId(1));
  working.state={...working.state,egaSamples:working.state.egaSamples.map(sample=>({...sample,availableAt:15,issuedDate:null}))};
  working=draw(working,24);
  working=draw(working,25);
  assert.equal(working.state.egaSamples.length,25);
  assert.equal(working.state.egaSamples.filter(sample=>sample.issuedDate===null).length,24);
  assert.equal(working.state.egaSamples.at(-1).issuedDate,epoch);
  working=draw(advance(working,30),26);
  assert.equal(working.state.egaSamples.length,24);
  assert.equal(working.state.egaSamples[0].id,commandId(2));
  assert.equal(working.state.egaSamples.at(-1).issuedDate,working.clock.at);
});

test('mechanical compression, hand ventilation, ROSC and handoff share one metabolic clock',()=>{
  const integrated=advance(activate(),2);
  const initial=integrated.state.metabolism;
  const arrested=resuscitate(integrated,{type:'arrest',rhythm:'pea',hr:50,metabolism:true});
  assert.equal(arrested.clock.run,run);
  assert.deepEqual(arrested.state.metabolism.stores,initial.stores);
  assert.deepEqual([arrested.state.metabolism.oxygen.do2,arrested.state.metabolism.oxygen.vo2,arrested.state.etco2],[0,0,0]);
  assert.equal(arrested.state.pulseOxUsable,false);
  assert.equal(arrested.state.metabolism.gas.sao2,initial.gas.sao2);
  assert.equal(draw(arrested,1).state.egaSamples[0].snapshot.oxygen.do2,0);

  const compressing=resuscitate(arrested,{type:'cpr',quality:100,ventilation:100},250);
  const after=advance(compressing);
  assert.equal(after.state.metabolism.elapsed,initial.elapsed+0.5);
  assert.equal(after.state.cardioPulmonary.mechanics.source,'manual');
  assert.ok(after.state.metabolism.oxygen.do2>0);
  assert.ok(after.state.metabolism.stores.oxygenDebt>initial.stores.oxygenDebt);
  assert.equal(after.state.metabolism.gas.etco2,after.state.etco2);
  assert.equal(after.state.pulseOxUsable,false);
  const resuscitated=resuscitate(advance(after,12),{type:'rosc',rhythm:'sinus',hr:80});
  assert.equal(resuscitated.state.resus.perfusion.compressions,0);
  assert.ok(resuscitated.state.resus.perfusion.spontaneous>0);
  const recovery=advance(resuscitated,6);
  const handoff=requestCompensation(recovery.state,{cardiopulmonary:true,metabolism:true},recovery.clock,
    owner,recovery.clock.at,'handoff');
  assert.deepEqual(handoff.state.metabolism,recovery.state.metabolism);
  assert.deepEqual(displayed(handoff.state),displayed(recovery.state));
  assert.equal(advance(handoff).state.metabolism.elapsed,recovery.state.metabolism.elapsed+0.5);
});

test('standalone no-flow arrest and first compatible therapy use consistent metabolic admission',()=>{
  const ready={...adult,hemo:null};
  const immediate=issueResuscitation(ready,null,{type:'arrest',metabolism:true},owner,epoch,'new-arrest');
  assert.equal(immediate.state.metabolism.oxygen.do2,0);
  assert.equal(immediate.state.metabolism.gas.sao2,97);
  assert.equal(immediate.state.metabolism.gas.etco2,0);
  const therapy=issueTherapy(ready,null,{id:'dose-1',type:'dose',drug:'atropine',route:'iv',dose:500,unit:'mcg',metabolism:true},
    owner,epoch,'new-therapy');
  assert.ok(therapy.state.therapy.journal.length===1);
  assert.deepEqual(displayed(therapy.state),displayed(ready));
  assert.equal(advance(therapy).state.metabolism.elapsed,0.5);
});

test('mechanical ventilation replaces manual CPR ventilation and occlusion suppresses effective ventilation',()=>{
  const vent=validatedVentilator({on:true,mode:'PCV+',f:10,vt:400,fio2:60,peep:5,dpc:10});
  const conventional=advance(activate({...adult,vent}));
  const pausedDrive=edit(conventional,{drive:0});
  const arrested=resuscitate(pausedDrive,{type:'arrest',rhythm:'pea',hr:50,ventilation:200});
  const compressing=advance(resuscitate(arrested,{type:'cpr'}));
  assert.equal(compressing.state.cardioPulmonary.mechanics.source,'mechanical');
  assert.equal(compressing.state.rr,10);
  assert.ok(compressing.state.metabolism.rates.co2Elimination>0);
  assert.ok(compressing.state.metabolism.rates.co2Transport>0);
  assert.equal(draw(compressing,2).state.egaSamples[0].fio2,0.6);

  const blocked=advance(change(compressing,{airwayObstructed:true}));
  assert.equal(blocked.state.cardioPulmonary.mechanics.source,'apnea');
  assert.deepEqual([blocked.state.rr,blocked.state.etco2,blocked.state.metabolism.rates.co2Elimination],[0,0,0]);
  assert.ok(blocked.state.metabolism.oxygen.do2>0);
  assert.equal(blocked.state.vent.f,10);
  const sampled=draw(blocked,3).state.egaSamples[0];
  assert.equal(sampled.snapshot.airwayObstructed,true);
  assert.equal(sampled.fio2,0.6);

  const restored=change(blocked,{airwayObstructed:false});
  restored.state=setIntegratedVentilator(restored.state,{...vent,on:false});
  const manuallyVentilated=advance(restored);
  assert.equal(manuallyVentilated.state.cardioPulmonary.mechanics.source,'manual');
  assert.ok(manuallyVentilated.state.metabolism.rates.co2Elimination>0);
});
