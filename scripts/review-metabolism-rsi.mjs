import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/metabolism-core.js';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {issueMetabolicSettings} from '../src/session-metabolism.js';
import {applySessionEdit, issueResuscitation, requestCompensation, tickPhysiology} from '../src/session-physiology.js';

const metabolism=globalThis.SimtactMetabolism;
const respiratory=globalThis.SimtactRespiratory;
const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const normalGas={pao2:90.6,paco2:40,sao2:97,etco2:36,rr:14};
const owner='review-metabolism';
const epoch=Date.UTC(2026,0,1);
const step=0.5;
const minutesPerStep=step/60;
const times=[0,5,10,20,30];
const normalFlow=5.25;
const normalBreathing=respiratory.mechanics(adult,null,{drive:14});
const ventilator=respiratory.cleanVentilator({on:true,mode:'PCV+',f:14,dpc:9,peep:5,fio2:40,pHi:40,plim:40});

function near(actual,expected,message){
  assert.ok(Math.abs(actual-expected)<1e-8,`${message} (${actual} vs ${expected})`);
}

function verifyStep(before,after){
  const {stores:previous}=before;
  const {stores:next,rates,gas,acidBase}=after;
  near(after.elapsed-before.elapsed,step,'tempo metabolico sul medesimo tick');
  near(next.tissueLactate-previous.tissueLactate,
    minutesPerStep*(rates.lactateProduction-rates.lactateWashout),'lattato tissutale');
  near(next.arterialLactate-previous.arterialLactate,
    minutesPerStep*(rates.lactateWashout-rates.lactateClearance),'lattato arterioso');
  near(next.buffer-previous.buffer,
    -0.65*minutesPerStep*(rates.lactateWashout-rates.lactateClearance)/(0.22*after.referenceWeight),'pool tampone');
  near(after.lactate.arterial,next.arterialLactate/(0.22*after.referenceWeight),'concentrazione del lattato');
  near(acidBase.ph,6.1+Math.log10(acidBase.bicarbonate/(0.0307*gas.paco2)),'Henderson–Hasselbalch');
  assert.ok(next.tissueLactate>=0 && next.arterialLactate>=0 && next.oxygenDebt>=previous.oxygenDebt);
  assert.ok(gas.etco2<=gas.paco2);
}

function sample(minute,model,flow,phase,map=null){
  return {minute,model,flow,phase,map};
}

function commands(action,label){
  assert.ok(action?.state,'azione non accettata: '+label);
  return action;
}

function activate(patient=adult,settings={}){
  const {state}=commands(issueMetabolicSettings(patient,null,{settings:{clearance:1,...settings}}),'profilo iniziale');
  return commands(requestCompensation(state,{cardiopulmonary:true,metabolism:true},null,owner,epoch,'integrated'),'fisiologia');
}

function tick(session){
  const before=session.state.metabolism;
  const next=commands(tickPhysiology(session.state,session.clock,owner,session.clock.at+step*1000),'tick');
  assert.ok(next.clock);
  verifyStep(before,next.state.metabolism);
  return next;
}

function shock(session,inputs,reserve){
  return commands(applySessionEdit(session.state,{hemo:{linked:true,inputs,reserve}},session.clock,true),'shock');
}

function resuscitate(session,action){
  const next=commands(issueResuscitation(session.state,session.clock,{...action,run:session.clock.run},
    owner,session.clock.at,'resuscitation'),'rianimazione');
  assert.equal(next.clock.run,session.clock.run);
  assert.deepEqual(next.state.metabolism.stores,session.state.metabolism.stores);
  return next;
}

function integrated(label,{patient,settings,at=times,actions={},sampleBefore}={}){
  const rows=[];
  let session=activate(patient,settings);
  for(let second=0;second<=60*at.at(-1);second+=step){
    const minute=second/60;
    if(at.includes(minute)){
      const {state}=session;
      if(sampleBefore)session=sampleBefore(session,minute);
      rows.push(sample(minute,state.metabolism,state.cardioPulmonary.perfusion,state.resus?.phase??'fisiologia',
        (state.sys+2*state.dia)/3));
    }
    if(actions[minute])session=actions[minute](session);
    if(minute<at.at(-1))session=tick(session);
  }
  return {label,rows,session};
}

function isolated(label,{settings={},adrenergic=0}={}){
  const rows=[];
  const context={perfusion:normalFlow,mechanics:normalBreathing,temperature:37,weight:70,settings,effects:{adrenergic}};
  let model=metabolism.initializeMetabolism({gas:normalGas,...context});
  for(let seconds=0;seconds<=60*times.at(-1);seconds+=step){
    const minutes=seconds/60;
    if(times.includes(minutes))rows.push(sample(minutes,model,normalFlow,'isolata'));
    if(minutes===times.at(-1))break;
    const next=metabolism.stepMetabolism(model,step,context);
    verifyStep(model,next);
    model=next;
  }
  return {label,rows};
}

const arrest={type:'arrest',rhythm:'pea',hr:50,ventilation:0,metabolism:true};
const cpr={type:'cpr',quality:60,ventilation:100};
const rosc={type:'rosc',rhythm:'sinus',hr:80,ventilation:100};
const noFlow=integrated('No-flow prolungato',{actions:{0:s=>resuscitate(s,arrest)}});
const prolonged=integrated('No-flow 5 min, poi RCP prolungata',{
  at:[...times,35],actions:{0:s=>resuscitate(s,arrest),5:s=>resuscitate(s,cpr)}});
const recovered=integrated('No-flow 2 min, RCP, ROSC',{
  at:[0,2,5,10,11,15,20,30],
  actions:{0:s=>resuscitate(s,arrest),2:s=>resuscitate(s,cpr),10:s=>resuscitate(s,rosc)}});
const hypovolemic=integrated('Shock ipovolemico severo',{
  actions:{0:s=>shock(s,{volume:30},0)}});
const cardiogenic=integrated('Shock cardiogeno',{
  patient:{...adult,vent:ventilator,drive:0},actions:{0:s=>shock(s,{contractility:22},35)}});
const normal=isolated('Controllo normoperfuso');
const adrenergic=isolated('Stimolo adrenergico isolato',{adrenergic:1});
const preservedClearance=isolated('Lattato iniziale 4, clearance integra',{settings:{lactate:4}});
const reducedClearance=isolated('Lattato iniziale 4, clearance ridotta',{settings:{lactate:4,clearance:0.25}});
const confirmationId='00000000-0000-4000-8000-000000000224';
const pathological=integrated('Iperlattatemia e acidosi preesistenti',{
  settings:{lactate:6,bicarbonate:16,paco2:36},
  sampleBefore:(session,minute)=>minute===0?commands(issueBloodGas(session.state,session.clock,
    {type:'sample',id:confirmationId},session.clock.at),'EGA iniziale'):session});

const final=trial=>trial.rows.at(-1).model;
const beforeFlow=noFlow.rows[0].model;
assert.equal(final(noFlow).oxygen.do2,0);
assert.equal(final(noFlow).rates.lactateWashout,0);
assert.equal(final(noFlow).rates.lactateClearance,0);
near(final(noFlow).lactate.arterial,beforeFlow.lactate.arterial,'lattato arterioso fermo in no-flow');
near(final(noFlow).acidBase.baseExcess,beforeFlow.acidBase.baseExcess,'BE arterioso fermo in no-flow');
assert.ok(final(noFlow).stores.tissueLactate>100);
assert.ok(final(prolonged).lactate.arterial>prolonged.rows[1].model.lactate.arterial);
const atRosc=recovered.rows.find(row=>row.minute===10).model;
const afterRosc=recovered.rows.find(row=>row.minute===11).model;
assert.ok(afterRosc.rates.lactateWashout>atRosc.rates.lactateWashout);
assert.ok(afterRosc.lactate.arterial>atRosc.lactate.arterial);
assert.ok(final(recovered).lactate.arterial<Math.max(...recovered.rows.map(row=>row.model.lactate.arterial)));
assert.ok(final(hypovolemic).oxygen.debt>0 && final(cardiogenic).oxygen.debt>0);
assert.ok(final(adrenergic).lactate.arterial>final(normal).lactate.arterial);
near(final(adrenergic).oxygen.vo2,final(normal).oxygen.vo2,'drive adrenergico con consumo O₂ invariato');
assert.ok(final(reducedClearance).lactate.arterial>final(preservedClearance).lactate.arterial);

const {state,clock}=pathological.session;
const [initialBloodGas]=state.egaSamples;
assert.equal(initialBloodGas.sampledAt,0);
assert.equal(initialBloodGas.issuedDate,epoch+15000);
assert.equal(initialBloodGas.results.lactate,6);
assert.equal(initialBloodGas.results.paco2,36);
near(initialBloodGas.results.hco3,16,'bicarbonato iniziale in EGA');
assert.deepEqual(issueMetabolicSettings(state,clock,{settings:{lactate:8}}),{reason:'initial-only'});
const authored={...adult,caseId:'example'};
assert.deepEqual(issueMetabolicSettings(authored,null,{settings:{lactate:6}}),{reason:'unavailable'});
assert.deepEqual(requestCompensation(authored,{cardiopulmonary:true,metabolism:true},null,owner,epoch),{reason:'unavailable'});

const format=(value,digits=2)=>Number.isFinite(value)
  ?new Intl.NumberFormat('it',{useGrouping:false,minimumFractionDigits:digits,maximumFractionDigits:digits,signDisplay:'negative'}).format(value)
  :'—';
const phaseNames={fisiologia:'Fisiologia',arrest:'No-flow',cpr:'RCP',rosc:'ROSC',isolata:'Isolata'};
const trials=[normal,hypovolemic,cardiogenic,noFlow,prolonged,recovered,adrenergic,preservedClearance,reducedClearance,pathological];
const rows=trials.flatMap(({label,rows:readings})=>readings.map(({minute,phase,model,flow,map})=>{
  const {lactate,acidBase,stores,rates,gas}=model;
  const lactateRates=[rates.lactateProduction,rates.lactateWashout,rates.lactateClearance];
  return [label,minute,phaseNames[phase],format(flow),format(map,1),format(lactate.arterial),format(stores.tissueLactate,1),
    lactateRates.map(value=>format(value)).join(' / '),format(gas.paco2,1),format(acidBase.ph,3),format(acidBase.baseExcess)];
}));
const columns=['Prova','min','Fase','Q','PAM','Lattato','Deposito tissutale','Prod. / washout / clear.','PaCO₂','pH','BE'];
const table=[columns,columns.map((_,index)=>[0,2].includes(index)?'---':'---:'),...rows]
  .map(row=>'| '+row.join(' | ')+' |').join('\n');
const generated='<!-- BEGIN GENERATED -->\n'+table+'\n<!-- END GENERATED -->';
if(process.argv.includes('--check')){
  const saved=readFileSync(new URL('../docs/REVIEW-METABOLISM-2.24.1.md',import.meta.url),'utf8');
  assert.ok(saved.includes(generated),'Il dossier deve corrispondere al ricalcolo.');
  console.log('10 traiettorie metaboliche prolungate, bilanci, EGA iniziale e regressioni verificate.');
}else console.log(generated);
