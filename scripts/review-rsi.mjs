import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/pharmacology-core.js';
import '../public/physiology-core.js';
import '../public/respiratory-core.js';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {issueAirwaySettings} from '../src/session-airway.js';
import {issueResuscitation,issueTherapy,requestCompensation,
  setIntegratedVentilator,tickPhysiology} from '../src/session-physiology.js';

const cardio=globalThis.SimtactPhysiology;
const respiratory=globalThis.SimtactRespiratory;
const owner='dossier';
const epoch=Date.UTC(2026,0,1);
const nominal={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const profile={cardiopulmonary:true,metabolism:true};
const pressureControl=respiratory.cleanVentilator({on:true,mode:'PCV+',f:14,dpc:12,peep:5,fio2:45,pHi:40,plim:40});
const bolus=(id,drug,dose,unit='mg')=>({type:'dose',id,drug,dose,unit,route:'iv'});
const infusion=(id,drug,dose,unit)=>({type:'start',id,drug,dose,unit,route:'iv'});
const at=(t,action)=>[t,action];

function requireState(result,label){
  assert.ok(result?.state&&result.clock,`${label} · ${JSON.stringify(result?.reason??result?.state?.hemoReason)}`);
  return result;
}
function patient({hemo={},lung={}}){
  const {reserve=100,...inputs}=hemo;
  const configured=Object.keys(inputs);
  const saved=cardio.cleanHemodynamicState({inputs,configured,reserve});
  const autonomic=cardio.initializeAutonomicState(inputs);
  return {...nominal,...cardio.targetPatch({...saved,linked:true,autonomic}),...lung,hemo:saved};
}
const drug=action=>({state,clock})=>issueTherapy(state,clock,{...action,run:clock.run},owner,clock.at);
const settings=settings=>({state,clock})=>issueAirwaySettings(state,clock,{settings});
const ventilator=({state,clock})=>({state:setIntegratedVentilator(state,pressureControl),clock});
const phase=settings=>({state,clock})=>issueResuscitation(state,clock,{...settings,run:clock.run},owner,clock.at,'arrest');
const handoff=({state,clock})=>{
  const result=requestCompensation(state,profile,clock,owner,clock.at,'recovery');
  assert.deepEqual(result.state.metabolism.stores,state.metabolism.stores);
  assert.equal(result.state.metabolism.elapsed,state.metabolism.elapsed);
  assert.deepEqual(result.state.therapy,state.therapy);
  return result;
};
const ids=['00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000222'];
const sample=index=>({state,clock})=>issueBloodGas(state,clock,{type:'sample',id:ids[index]},clock.at);
const mapPressure=({sys,dia})=>dia+(sys-dia)/3;

const propofol=bolus('propofol-1','propofol',140);
const midazolam=bolus('midazolam-1','midazolam',4);
const fentanyl=bolus('fentanyl-1','fentanyl',120,'mcg');
const rocuronium=bolus('rocuronium-1','rocuronium',70);
const succinylcholine=bolus('succinylcholine-1','succinylcholine',85);
const induction=[at(150,settings({fio2:0.21})),at(150,drug(propofol)),at(168,drug(rocuronium)),
  at(235,settings({bagging:true,fio2:0.45})),at(270,ventilator),at(270,settings({bagging:false}))];
const inductionTimes=[0,149.5,160,180,215,234.5,250,280,360];
const cases=[
 {name:'Sedazione singola',events:[at(20,drug(midazolam))],times:[0,20,45,95,120,260]},
 {name:'Sedazione ripetuta',events:[at(20,drug(midazolam)),at(95,drug({...midazolam,id:'midazolam-2'}))],times:[0,45,94.5,120,260]},
 {name:'Sedativo associato a oppioide',events:[at(20,drug(midazolam)),at(20,drug(fentanyl))],times:[0,45,95,260]},
 {name:'Induzione normovolemica',events:[at(20,drug(propofol))],times:[0,19.5,30,45,90,160]},
 {name:'Induzione ipovolemica',hemo:{volume:45,reserve:30},events:[at(20,drug(propofol))],times:[0,19.5,30,45,90,160]},
 {name:'Riserva respiratoria ridotta',lung:{lC:35,lShunt:22},settings:{respiratoryReserve:0.45},
   events:[at(20,drug(midazolam)),at(20,drug(fentanyl))],times:[0,19.5,45,95,160]},
 {name:'Curarizzazione senza sedazione',events:[at(20,drug(rocuronium)),at(115,ventilator)],times:[0,30,60,90,114.5,135,210]},
 {name:'RSI senza preossigenazione',events:induction,times:inductionTimes},
 {name:'RSI con preossigenazione',settings:{fio2:1},events:induction,times:inductionTimes},
 {name:'Apnea e ventilazione manuale',events:[at(20,drug(succinylcholine)),at(95,settings({bagging:true,fio2:0.40})),
   at(180,settings({bagging:false}))],times:[0,40,94.5,115,179.5,205,340]},
 {name:'Sedazione continua e recupero',events:[at(20,drug(infusion('maintenance','propofol',300,'mg/h'))),
   at(280,drug({type:'stop',id:'maintenance-stop',infusionId:'maintenance'}))],times:[0,60,180,280,380,700]},
 {name:'Antagonismo oppioide selettivo',events:[at(20,drug(fentanyl)),at(20,drug(midazolam)),
   at(100,drug(bolus('naloxone-1','naloxone',250,'mcg')))],times:[0,80,99.5,123,240,480,780,1080]},
 {name:'Antagonismo del rocuronio',events:[at(20,drug(rocuronium)),at(20,drug(midazolam)),
   at(90,drug(bolus('sugammadex-1','sugammadex',290)))],times:[0,75,89.5,107,130,240]},
 {name:'Ketamina con riserva conservata',events:[at(20,drug(bolus('ketamine-1','ketamine',95)))],times:[0,19.5,45,95,210]},
 {name:'Ketamina con riserva compromessa',hemo:{volume:45,contractility:55,reserve:20},
   events:[at(20,drug(bolus('ketamine-1','ketamine',95)))],times:[0,19.5,45,95,210]},
 {name:'Induzione con etomidato',events:[at(20,drug(bolus('etomidate-1','etomidate',20)))],
   times:[0,19.5,30,45,95,210]},
 {name:'Continuità arresto, RCP e ROSC',events:[at(0,ventilator),at(20,drug(midazolam)),
   at(45,phase({type:'arrest',rhythm:'pea',hr:55,metabolism:true})),at(75,phase({type:'cpr',quality:100})),
   at(130,phase({type:'rosc',rhythm:'sinus',hr:80})),at(175,handoff)],times:[0,44.5,45,74.5,90,129.5,130,160,175,182]},
 {name:'EGA prima e dopo induzione',events:[at(20,sample(0)),at(30,drug(propofol)),at(80,sample(1)),
   at(85,settings({bagging:true,fio2:0.4}))],times:[0,20,35,70,80,95,100,150]}
];

function replay(testCase){
  const initial=patient(testCase);
  const settingsResult=testCase.settings?issueAirwaySettings(initial,null,{settings:testCase.settings}):{state:initial};
  let result=requireState(requestCompensation(settingsResult.state,profile,null,owner,epoch,'initial'),testCase.name);
  const rows=[];
  for(let t=0;t<=testCase.times.at(-1);t+=0.5){
    for(const [atTime,action] of testCase.events)if(atTime===t)result=requireState(action(result),`${testCase.name} t=${t}`);
    if(testCase.times.includes(t))rows.push({time:t,state:result.state});
    if(t<testCase.times.at(-1))result=requireState(tickPhysiology(result.state,result.clock,owner,result.clock.at+500),testCase.name);
  }
  return {name:testCase.name,rows,samples:result.state.egaSamples??[]};
}

const trajectories=cases.map(replay);
const trajectory=name=>trajectories.find(item=>item.name===name);
const atTime=(name,time)=>trajectory(name).rows.find(item=>item.time===time).state;
const single=time=>atTime('Sedazione singola',time);
const repeated=atTime('Sedazione ripetuta',120);
const combined=atTime('Sedativo associato a oppioide',95);
const normovolemic=atTime('Induzione normovolemica',45);
const hypovolemic=atTime('Induzione ipovolemica',45);
const lowReserve=atTime('Riserva respiratoria ridotta',95);
const paralyzed=time=>atTime('Curarizzazione senza sedazione',time);
const airRSI=time=>atTime('RSI senza preossigenazione',time);
const oxygenRSI=atTime('RSI con preossigenazione',234.5);
const manual=time=>atTime('Apnea e ventilazione manuale',time);
const continuous=time=>atTime('Sedazione continua e recupero',time);
const opioid=time=>atTime('Antagonismo oppioide selettivo',time).neurology;
const block=time=>atTime('Antagonismo del rocuronio',time).neurology;
const ketamine=(time,normal)=>atTime(`Ketamina con riserva ${normal?'conservata':'compromessa'}`,time);
const etomidate=atTime('Induzione con etomidato',45);
const resuscitation=trajectory('Continuità arresto, RCP e ROSC');
const resus=time=>atTime(resuscitation.name,time);
const bloodGas=trajectory('EGA prima e dopo induzione');

assert.ok(repeated.neurology.sedation>single(120).neurology.sedation);
assert.ok(combined.neurology.centralDrive<single(95).neurology.centralDrive);
assert.ok(combined.neurology.analgesia>single(95).neurology.analgesia);
assert.ok(lowReserve.metabolism.gas.sao2<combined.metabolism.gas.sao2);
assert.ok(mapPressure(hypovolemic)<mapPressure(normovolemic));
assert.equal(paralyzed(90).neurology.consciousness,'awake');
assert.equal(paralyzed(90).neurology.analgesia,0);
assert.equal(paralyzed(90).neurology.centralDrive,14);
assert.equal(paralyzed(90).neurology.ventilationSource,'apnea');
assert.equal(paralyzed(135).neurology.ventilationSource,'mechanical');
assert.ok(paralyzed(135).cardioPulmonary.mechanics.alveolarVentilation>0);
assert.equal(airRSI(250).neurology.ventilationSource,'manual');
assert.equal(airRSI(280).neurology.ventilationSource,'mechanical');
assert.ok(oxygenRSI.metabolism.gas.sao2>airRSI(234.5).metabolism.gas.sao2);
assert.equal(manual(94.5).metabolism.gas.etco2,0);
assert.ok(manual(115).metabolism.gas.etco2>0);
assert.equal(continuous(280).neurology.consciousness,'reduced');
assert.equal(continuous(700).neurology.consciousness,'awake');
assert.ok(opioid(123).analgesia<opioid(99.5).analgesia);
assert.ok(opioid(123).sedation>0);
assert.ok(opioid(1080).analgesia>opioid(123).analgesia);
assert.ok(block(130).muscleStrength>block(89.5).muscleStrength);
assert.ok(block(130).sedation>0);
assert.ok(mapPressure(ketamine(45,true))>mapPressure(ketamine(19.5,true)));
assert.ok(mapPressure(ketamine(45,false))<mapPressure(ketamine(19.5,false)));
assert.equal(etomidate.neurology.consciousness,'unresponsive');
assert.equal(etomidate.neurology.analgesia,0);
assert.equal(resus(45).metabolism.oxygen.do2,0);
assert.ok(resus(90).metabolism.oxygen.do2>0);
assert.ok(resus(160).metabolism.oxygen.do2>resus(90).metabolism.oxygen.do2);
assert.equal(resus(175).resus,null);

const samples=bloodGas.samples;
assert.equal(samples.length,2);
assert.deepEqual(samples.map(({sampledAt,availableAt})=>[sampledAt,availableAt]),[[20,35],[80,95]]);
for(const sample of samples){
  const {state:drawn}=bloodGas.rows.find(({time})=>time===sample.sampledAt);
  const {state:released}=bloodGas.rows.find(({time})=>time===sample.availableAt);
  const drawnSample=drawn.egaSamples.find(({id})=>id===sample.id);
  const releasedSample=released.egaSamples.find(({id})=>id===sample.id);
  assert.equal(drawnSample.issuedDate,null);
  assert.equal(sample.issuedDate,epoch+sample.availableAt*1000);
  assert.deepEqual(releasedSample,sample);
  assert.deepEqual({...sample,issuedDate:null},drawnSample);
  assert.deepEqual(sample.snapshot.gas,drawn.metabolism.gas);
  assert.equal(sample.results.paco2,drawn.metabolism.gas.paco2);
  assert.equal(sample.results.pao2,drawn.metabolism.gas.pao2);
  assert.equal(sample.results.ph,drawn.metabolism.acidBase.ph);
  assert.notEqual(sample.results.paco2,released.metabolism.gas.paco2);
}
assert.ok(samples[0].results.paco2<samples[1].results.paco2);

const n=(x,precision=1)=>Number.isFinite(x)?Number(x.toFixed(precision)).toString().replace('.',','):'—';
const pct=x=>n(x*100,0);
const table=list=>'| '+list.join(' | ')+' |';
const consciousness={awake:'vigile',reduced:'sedato',unresponsive:'non responsivo',arrest:'arresto'};
const ventilation={spontaneous:'spontanea',apnea:'apnea',manual:'manuale',mechanical:'meccanica'};
const phases={arrest:'No-flow',cpr:'RCP',rosc:'ROSC'};
const lines=[
 ['Traiettoria','t (s)','Coscienza','Sed. / Analg. (%)','Drive / Forza (/min · %)','Fonte / VA (L/min)','FC / PAM (bpm · mmHg)','SaO₂ (%)','PaCO₂ / EtCO₂ (mmHg)'],
 ['---','---:','---','---:','---:','---','---:','---:','---:']
].map(table);
for(const {name,rows} of trajectories){
  for(const {time,state} of rows){
    const neuro=state.neurology;
    const gas=state.metabolism.gas;
    lines.push(table([name,n(time),consciousness[neuro?.consciousness]??'—',
      neuro?`${pct(neuro.sedation)} / ${pct(neuro.analgesia)}`:'—',
      neuro?`${n(neuro.centralDrive)} / ${pct(neuro.muscleStrength)}`:'—',
      `${ventilation[neuro?.ventilationSource]??'—'} / ${n(state.cardioPulmonary.mechanics?.alveolarVentilation)}`,
      `${state.hr} / ${n(mapPressure(state))}`,n(gas.sao2),`${n(gas.paco2)} / ${gas.etco2>0?n(gas.etco2):'—'}`]));
  }
}
lines.push('',table(['t (s)','Fase','Perfusione (L/min)','DO₂ (mL/min)','Riserva polmonare O₂ (mL STPD)']),
  table(['---:','---','---:','---:','---:']));
for(const {time,state} of resuscitation.rows){
  const {oxygen,stores}=state.metabolism;
  lines.push(table([n(time),phases[state.resus?.phase]??'Convenzionale',n(state.cardioPulmonary.perfusion,2),
    n(oxygen.do2,0),n(stores.lungO2,0)]));
}
lines.push('',table(['EGA','Prelievo (s)','Disponibile (s)','PaCO₂ (mmHg)','PaO₂ (mmHg)','pH']),table(['---','---:','---:','---:','---:','---:']));
for(const [i,result] of samples.entries()){
  const {paco2,pao2,ph}=result.results;
  lines.push(table([i===0?'Prima':'Dopo',n(result.sampledAt),n(result.availableAt),n(paco2),n(pao2),n(ph,3)]));
}
const output='<!-- BEGIN GENERATED -->\n'+lines.join('\n')+'\n<!-- END GENERATED -->';
if(process.argv.includes('--check')){
  const saved=readFileSync(new URL('../docs/REVIEW-RSI-2.24.1.md',import.meta.url),'utf8');
  assert.ok(saved.includes(output),'Rigenerare i valori del dossier RSI');
  console.log(`${trajectories.length} traiettorie corrispondono al dossier RSI.`);
}else console.log(output);
