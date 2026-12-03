import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import '../public/physiology-core.js';
import '../public/resuscitation-core.js';
import '../public/pharmacology-core.js';

const hemo=globalThis.SimtactPhysiology;
const resus=globalThis.SimtactResuscitation;
const pk=globalThis.SimtactPharmacology;
const standard={sys:117,dia:75,hr:75,rr:14,etco2:36,co:5.25};
const nominal=standard.co;
const step=0.5;

function command(state,action){
  const updated=pk.applyTherapy(state.therapy,action);
  assert.ok(updated,JSON.stringify(action));
  state.therapy=updated;
}

function dose(drug,dose,unit,id=drug,route='iv'){
  return {type:'dose',id,drug,dose,unit,route};
}

const start=(drug,dose,unit,id=drug)=>({type:'start',id,drug,dose,unit,route:'iv'});
const rate=(infusionId,dose,unit)=>({type:'rate',id:infusionId+'-change',infusionId,dose,unit});
const stop=infusionId=>({type:'stop',id:infusionId+'-stop',infusionId});
const later=(time,action)=>[time,state=>command(state,action)];
const changePhase=(time,type,settings={})=>[time,state=>{
  state.model=resus.applyResuscitation(state.model,{type,...settings});
  assert.ok(state.model,type);
  if(type==='rosc') state.rhythm='sinus';
}];

function run({domain='hemo',inputs={},rhythm='sinus',events=[],times}){
  const state={rhythm,therapy:pk.initializeTherapy(70),model:domain==='hemo'
    ? hemo.initializeAutonomicState(inputs)
    : domain==='resus'?resus.initializeResuscitation(standard):null};
  let output=domain==='hemo'?hemo.deriveHemodynamics(inputs,state.model):null;
  const phases=new Map();
  for(const [t,transition] of events){
    if(!phases.has(t)) phases.set(t,[]);
    phases.get(t).push(transition);
  }
  const rows=[];
  for(let t=0;t<=times.at(-1);t+=step){
    for(const transition of phases.get(t)??[]) transition(state);
    const context={rhythm:state.rhythm,intrinsicRate:inputs.hr??standard.hr};
    if(times.includes(t)){
      const summary=pk.therapySummary(state.therapy,context);
      rows.push({t,output:domain==='resus'?state.model.perfusion:output,
        effects:pk.deriveTherapy(state.therapy,context),phase:state.model?.phase??domain,
        summary,therapy:state.therapy});
    }
    if(domain==='resus'&&state.model.paused) continue;
    const perfusion=domain==='resus'?state.model.perfusion.pulmonary:output?.co??nominal;
    state.therapy=pk.stepTherapy(state.therapy,step,{perfusion});
    if(domain==='hemo'){
      const effects=pk.deriveConventionalTherapy(state.therapy,state.model.drivers.hr);
      state.model=hemo.stepAutonomicState(state.model,step,inputs,100,undefined,effects);
      output=hemo.deriveHemodynamics(inputs,state.model,effects);
    }
    if(domain==='resus') state.model=resus.stepResuscitation(state.model,step,pk.deriveTherapy(state.therapy,context));
  }
  return rows;
}

const epi=dose('epinephrine',0.37,'mg');
const norepinephrine=start('norepinephrine',5.5,'mcg/min');
const norepinephrineSchedule=[
  later(0,norepinephrine),later(45,rate('norepinephrine',8.5,'mcg/min')),later(95,stop('norepinephrine'))
];
const comparisons=[
  ['Adrenalina IV, bolo singolo',{drug:'epinephrine',events:[later(0,epi)],times:[0,5,20,45,120,240]}],
  ['Adrenalina, tre boli',{drug:'epinephrine',events:[
    later(0,epi),later(25,{...epi,id:'epi2'}),later(50,{...epi,id:'epi3'})],times:[20,45,70,120,240]}],
  ['Adrenalina, ingresso estremo',{domain:'electrical',drug:'epinephrine',events:[
    later(0,dose('epinephrine',60,'mg'))],times:[0,10,30,120]}],
  ['Noradrenalina, vasoplegia',{inputs:{svr:45},drug:'norepinephrine',events:norepinephrineSchedule,times:[0,20,45,65,95,115,180]}],
  ['Noradrenalina, ipovolemia',{inputs:{volume:54},drug:'norepinephrine',events:norepinephrineSchedule,times:[0,20,45,65,95,115,180]}],
  ['Dobutamina, disfunzione miocardica',{inputs:{contractility:46},drug:'dobutamine',events:[
    later(0,start('dobutamine',2.4,'mcg/kg/min')),later(95,stop('dobutamine'))],times:[0,20,60,95,140]}],
  ['Atropina, bradicardia sinusale',{inputs:{hr:48},drug:'atropine',events:[
    later(0,dose('atropine',0.53,'mg'))],times:[0,10,25,90]}],
  ['Cristalloide, ipovolemia',{inputs:{volume:54},drug:'crystalloid',events:[
    later(0,dose('crystalloid',228,'mL','fluido-bolo')),
    later(0,start('crystalloid',168,'mL/min')),later(55,stop('crystalloid'))],times:[0,15,35,55,80,150]}],
  ['Noradrenalina e dobutamina',{inputs:{svr:55,contractility:54},drug:'norepinephrine',second:'dobutamine',events:[
    later(0,norepinephrine),later(35,start('dobutamine',2.4,'mcg/kg/min'))],times:[25,35,65,100]}]
];

const n=(x,digits=1)=>Number.isFinite(x)?x.toFixed(digits).replace('.',','):'—';
const activity=(row,drug)=>row.summary.active.find(item=>item.drug===drug);
const relative=(row,drug)=>n(100*(activity(row,drug)?.intensity??0))+'%';
const tableRow=values=>console.log('| '+values.join(' | ')+' |');
console.log('| Traiettoria | t (s) | Effetto relativo | FC (bpm) | PAM e GC con terapia | PAM e GC controllo | mL / Δ precarico (p.p.) |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
for(const [title,scenario] of comparisons){
  const untreated=run({...scenario,events:[]});
  const pAndCo=output=>[n(output?.map),n(output?.co,2)].join(' · ');
  for(const [i,row] of run(scenario).entries()){
    tableRow([title,row.t,relative(row,scenario.drug)+(scenario.second?' / '+relative(row,scenario.second):''),
      n(row.output?.hr),pAndCo(row.output),pAndCo(untreated[i].output),
      n(row.summary.fluidDelivered)+' / '+n(row.effects.volume)]);
  }
}

const electrical=[
  ['Atropina, sinusale a 48 bpm','atropine','sinus',48,0.53,[0,8,25,90]],
  ['Atropina, BAV III a 38 bpm','atropine','bav3',38,0.53,[0,8,25,90]],
  ['Adenosina, ritmo sopraventricolare','adenosine','svt',145,2.85,[0,2,5,12,30,60]],
  ['Adenosina, TV','adenosine','vt',145,2.85,[0,2,5,12]],
  ['Amiodarone, TV','amiodarone','vt',145,122,[0,10,35,90]]
];
console.log('\n| Substrato elettrico | t (s) | Effetto relativo | Δ cronotropo (bpm) | Δ AV (indice) | Ritmo impostato |');
console.log('| --- | ---: | ---: | ---: | ---: | --- |');
for(const [label,drug,rhythm,hr,quantity,times] of electrical){
  for(const row of run({domain:'electrical',rhythm,inputs:{hr},events:[later(0,dose(drug,quantity,'mg'))],times})){
    tableRow([label,row.t,relative(row,drug),n(row.effects.chronotropy),n(row.effects.conduction,2),rhythm]);
  }
}

const cpr=changePhase(30,'cpr',{quality:100,ventilation:100});
const recover=changePhase(65,'rosc',{roscFunction:70});
const times=[0,20,30,36,45,60,65,75,100,140];
const noDrug=run({domain:'resus',rhythm:'pea',events:[cpr,recover],times});
const treated=run({domain:'resus',rhythm:'pea',events:[later(0,epi),cpr,recover],times});
const io=run({domain:'resus',rhythm:'pea',events:[later(0,{...epi,route:'io'}),cpr,recover],times});
console.log('\n| Fase | t (s) | Adrenalina IV in attesa / effetto | Adrenalina IO in attesa / effetto | PAD, CPP e flusso senza farmaco | PAD, CPP e flusso con adrenalina IV |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
function delivery(row){
  const active=activity(row,'epinephrine');
  return n(active?.pending??0,2)+' / '+n(100*(active?.intensity??0))+'%';
}
function circulation(row){
  const p=row.output;
  return [n(p.dia),n(p.cpp),n(p.spontaneous+p.compressions,2)].join(' · ');
}
for(const [i,row] of treated.entries()){
  tableRow([row.phase,row.t,delivery(row),delivery(io[i]),circulation(noDrug[i]),circulation(row)]);
}

const held=pk.initializeTherapy(70);
const injected=pk.applyTherapy(held,epi);
assert.equal(pk.applyTherapy(injected,epi),injected);
assert.equal(pk.applyTherapy(injected,{...epi,id:'wrong-unit',unit:'mL'}),null);
assert.equal(pk.applyTherapy(injected,{...epi,id:'extreme-overflow',dose:Number.MAX_VALUE}),null);
const restored=pk.cleanTherapy(JSON.parse(JSON.stringify(injected)));
assert.deepEqual(pk.stepTherapy(restored,0.5,{perfusion:nominal}),
  pk.stepTherapy(injected,0.5,{perfusion:nominal}));
let beforePause=injected;
for(let i=0;i<40;i++)beforePause=pk.stepTherapy(beforePause,step,{perfusion:nominal});
const afterReconnect=pk.cleanTherapy(JSON.parse(JSON.stringify(beforePause)));
const afterResume=pk.stepTherapy(afterReconnect,step,{perfusion:nominal});
assert.deepEqual(beforePause,afterReconnect);
console.log('\n| Clock e serializzazione | Tempo simulato (s) | Intensità adrenalina | Somministrazioni nel registro |');
console.log('| --- | ---: | ---: | ---: |');
for(const [label,state] of [['Prima della sospensione',beforePause],['Dopo riconnessione, senza tick',afterReconnect],
  ['Dopo il primo tick esplicito',afterResume]]){
  const summary=pk.therapySummary(state);
  tableRow([label,n(state.elapsed),relative({summary},'epinephrine'),state.journal.length]);
}

if(process.argv[2]){
  const dir=process.argv[2];
  const baseline={};
  for(const name of ['physiology-core.js','resuscitation-core.js']){
    runInNewContext(readFileSync(resolve(dir,name),'utf8'),baseline);
  }
  const original=baseline.SimtactPhysiology;
  const originalResus=baseline.SimtactResuscitation;
  const neutral=pk.deriveTherapy(pk.initializeTherapy(70),{rhythm:'sinus',intrinsicRate:75});
  const pure=value=>JSON.parse(JSON.stringify(value));
  let equalityChecks=0;
  for(const version of [1,2]){
    for(const inputs of [{},{volume:48,svr:55,contractility:62},{hr:152,volume:80,obstruction:52}]){
      let a=original.initializeAutonomicState({},version);
      let b=hemo.initializeAutonomicState({},version);
      for(let i=0;i<240;i++){
        a=original.stepAutonomicState(a,step,inputs);
        b=hemo.stepAutonomicState(b,step,inputs,100,undefined,neutral);
        assert.deepEqual(pure(a),b);
        assert.deepEqual(pure(original.deriveHemodynamics(inputs,a)),hemo.deriveHemodynamics(inputs,b,neutral));
        equalityChecks++;
      }
    }
  }
  for(const substrate of [{},{volume:45,obstruction:55,svr:150}]){
    let a=originalResus.initializeResuscitation(standard,substrate);
    let b=resus.initializeResuscitation(standard,substrate);
    for(const action of [{type:'cpr',quality:100,ventilation:100},{type:'stop-cpr'},
      {type:'rosc',roscFunction:45},{type:'arrest'}]){
      a=originalResus.applyResuscitation(a,action);
      b=resus.applyResuscitation(b,action);
      for(let i=0;i<120;i++){
        a=originalResus.stepResuscitation(a,step);
        b=resus.stepResuscitation(b,step,neutral);
        assert.deepEqual(pure(a),b);
        equalityChecks++;
      }
    }
  }
  console.error(`${equalityChecks} campioni senza farmaci identici alla baseline 2.21.1-dev.`);
}
