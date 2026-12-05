import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/metabolism-core.js';
import '../public/disease-core.js';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {issueDisease,issueResuscitation,issueTherapy,requestCompensation,tickPhysiology} from '../src/session-physiology.js';

const disease=globalThis.SimtactDisease;
const metabolism=globalThis.SimtactMetabolism;
const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const epoch=Date.UTC(2026,0,1);
const owner='disease-review';
const integrated={cardiopulmonary:true,metabolism:true};
const step=0.5;
const minutesPerStep=step/60;
const observations=[0,5,10,20,30];
const near=(actual,expected,name)=>assert.ok(Math.abs(actual-expected)<1e-8,`${name} (${actual}, ${expected})`);
const pressure=state=>state.dia+(state.sys-state.dia)/3;

function command(result,name){
  assert.ok(result?.state&&result.clock,`${name} · ${result?.reason??result?.state?.hemoReason??'nessun risultato'}`);
  return result;
}

function cause(action){
  return ({state,clock})=>issueDisease(state,clock,{type:'intervene',action,run:clock.run,
    generation:state.disease.generation},owner,clock.at);
}

function therapy(type,id,drug,dose,unit){
  return ({state,clock})=>issueTherapy(state,clock,{type,id,drug,dose,unit,route:'iv',run:clock.run},owner,clock.at);
}

function phase(action){
  return ({state,clock})=>issueResuscitation(state,clock,{...action,run:clock.run},owner,clock.at,'resuscitation');
}

function ega(index){
  return ({state,clock})=>issueBloodGas(state,clock,{type:'sample',id:`00000000-0000-4000-8000-00000000025${index}`},clock.at);
}

const handoff=({state,clock})=>requestCompensation(state,integrated,clock,owner,clock.at,'handoff');
const flow=state=>state.cardioPulmonary.perfusion;
const volume=({disease})=>disease.hemorrhage.bloodLoss;
const hgb=({metabolism})=>metabolism.oxygen.hb;
const hemorrhage={profile:'hemorrhage',severity:'moderate'};
const bleeding={...hemorrhage,progression:true,bleedingRate:0.018};
const sepsis={profile:'sepsis',severity:'moderate'};
const cardiogenic={profile:'cardiogenic-left',severity:'severe'};
const cases={
  control:{name:'Controllo integrato'},
  compensated:{name:'Emorragia compensata',config:hemorrhage},
  decompensated:{name:'Emorragia scompensata',config:{...hemorrhage,compensation:'decompensated'}},
  ongoing:{name:'Emorragia progressiva',config:bleeding},
  controlled:{name:'Emorragia con controllo della fonte',config:bleeding,actions:[[5,cause({type:'control'})]]},
  crystalloid:{name:'Cristalloidi a emorragia attiva',config:bleeding,
    actions:[[0,ega(1)],[5,therapy('dose','fluid','crystalloid',1400,'mL')],[10,ega(2)],[20,ega(3)]]},
  preservedPressure:{name:'Sepsi con PAM conservata',config:{...sepsis,severity:'mild'}},
  vasoplegia:{name:'Vasoplegia senza supporto',config:sepsis},
  vasopressor:{name:'Vasoplegia con noradrenalina',config:sepsis,actions:[[5,therapy('start','vasopressor','norepinephrine',14,'mcg/min')]]},
  leftVentricular:{name:'Shock cardiogeno sinistro',config:cardiogenic},
  inotrope:{name:'Cardiogeno con dobutamina',config:cardiogenic,actions:[[5,therapy('start','inotrope','dobutamine',400,'mcg/min')]]},
  rightVentricular:{name:'Disfunzione ventricolare destra',config:{profile:'cardiogenic-right',severity:'severe'}},
  embolism:{name:'Embolia polmonare',config:{profile:'pulmonary-embolism',severity:'severe'}},
  pneumothorax:{name:'Pneumotorace iperteso, poi rimozione',
    config:{profile:'tension-pneumothorax',severity:'moderate',progression:true,priorMinutes:8},
    actions:[[5,cause({type:'relieve'})]]},
  lowReserve:{name:'Emorragia con riserva al 10%',config:{...hemorrhage,reserve:10}},
  resuscitation:{name:'Emorragia, arresto, RCP e ROSC',config:bleeding,times:[0,2,4,5,8,10,12,20,30],
    actions:[[1,therapy('dose','prior-fluid','crystalloid',500,'mL')],
      [2,phase({type:'arrest',rhythm:'pea',hr:55,ventilation:0,metabolism:true})],[4,ega(1)],
      [5,phase({type:'cpr',quality:100,ventilation:100})],[8,ega(2)],
      [10,phase({type:'rosc',rhythm:'sinus',hr:80,ventilation:100,roscFunction:85})],[12,handoff],[20,ega(3)]]}
};

function verifyMetabolism(previous,next){
  const {stores,rates,gas,acidBase}=next;
  near(next.elapsed-previous.elapsed,step,'tempo metabolico');
  near(stores.tissueLactate-previous.stores.tissueLactate,
    minutesPerStep*(rates.lactateProduction-rates.lactateWashout),'lattato tissutale');
  near(stores.arterialLactate-previous.stores.arterialLactate,
    minutesPerStep*(rates.lactateWashout-rates.lactateClearance),'lattato arterioso');
  if(next.modelVersion===2){
    near(stores.tissueAcid-previous.stores.tissueAcid,
      minutesPerStep*(rates.acidProduction-rates.acidWashout),'acidi tissutali');
    near(stores.arterialAcid-previous.stores.arterialAcid,
      minutesPerStep*(rates.acidWashout-rates.acidClearance),'acidi arteriosi');
    near(stores.buffer-previous.stores.buffer,
      -minutesPerStep*(rates.acidWashout-rates.acidClearance)/(0.22*next.referenceWeight),'pool tampone');
  }
  near(acidBase.ph,6.1+Math.log10(acidBase.bicarbonate/(0.0307*gas.paco2)),'Henderson–Hasselbalch');
  assert.ok(next.oxygen.vo2<=next.oxygen.demand && next.oxygen.vo2<=next.oxygen.do2);
}

function replay({name,config,actions=[],times=observations}){
  const started=config?issueDisease(adult,null,{type:'start',config},owner,epoch,'disease')
    :requestCompensation(adult,integrated,null,owner,epoch,'control');
  let session=command(started,name);
  assert.deepEqual([session.state.hr,session.state.sys,session.state.dia],[adult.hr,adult.sys,adult.dia]);
  const rows=[];
  for(let second=0;second<=60*times.at(-1);second+=step){
    const minute=second/60;
    for(const [when,action] of actions){
      if(when!==minute)continue;
      const previous=session;
      session=command(action(session),`${name} a ${minute} min`);
      if(action!==handoff)assert.equal(session.clock.run,previous.clock.run);
      assert.equal(session.clock.owner,previous.clock.owner);
      assert.equal(session.clock.at,previous.clock.at);
      assert.deepEqual(session.state.metabolism.stores,previous.state.metabolism.stores);
    }
    if(times.includes(minute))rows.push({minute,state:session.state});
    if(minute===times.at(-1))break;
    const next=command(tickPhysiology(session.state,session.clock,owner,session.clock.at+1000*step),name+' · tick');
    assert.equal(next.clock.run,session.clock.run);
    verifyMetabolism(session.state.metabolism,next.state.metabolism);
    if(config)near(next.state.disease.elapsed-session.state.disease.elapsed,step,'tempo patologico');
    session=next;
  }
  return {name,rows,samples:session.state.egaSamples??[]};
}

const trajectories=Object.fromEntries(Object.entries(cases).map(([key,fixture])=>[key,replay(fixture)]));
const row=(key,minute)=>trajectories[key].rows.find(item=>item.minute===minute).state;
assert.ok(pressure(row('compensated',10))>pressure(row('decompensated',10)));
assert.ok(pressure(row('compensated',10))>pressure(row('lowReserve',10)));
assert.ok(volume(row('ongoing',30))>volume(row('controlled',30)));
assert.equal(volume(row('controlled',20)),volume(row('controlled',5)));
assert.equal(row('controlled',30).disease.source,0);
assert.ok(row('crystalloid',10).disease.hemorrhage.retainedCrystalloid>0);
assert.ok(flow(row('crystalloid',10))>flow(row('ongoing',10)));
near(volume(row('crystalloid',30)),volume(row('ongoing',30)),'i cristalloidi non fermano la fonte');
assert.ok(hgb(row('crystalloid',10))<hgb(row('ongoing',10)));
assert.ok(pressure(row('preservedPressure',30))>0.9*pressure(row('control',30)));
assert.ok(disease.modifiers(row('preservedPressure',30).disease).microcirculation<1);
assert.ok(row('preservedPressure',30).metabolism.lactate.arterial>row('control',30).metabolism.lactate.arterial);
assert.ok(pressure(row('vasopressor',10))>pressure(row('vasoplegia',10)));
assert.equal(row('vasopressor',10).disease.burden,row('vasoplegia',10).disease.burden);
assert.ok(flow(row('inotrope',10))>flow(row('leftVentricular',10)));
assert.ok(row('embolism',10).cardioPulmonary.mechanics.alveolarDeadSpace>
  row('rightVentricular',10).cardioPulmonary.mechanics.alveolarDeadSpace);
assert.ok(row('pneumothorax',10).cardioPulmonary.mechanics.pleuralPressure<
  row('pneumothorax',5).cardioPulmonary.mechanics.pleuralPressure);
assert.ok(flow(row('pneumothorax',10))>flow(row('pneumothorax',5)));
assert.equal(row('resuscitation',4).metabolism.samplingQuality,'stagnant');
assert.equal(row('resuscitation',4).metabolism.oxygen.do2,0);
assert.equal(volume(row('resuscitation',4)),volume(row('resuscitation',2)));
assert.ok(row('resuscitation',8).metabolism.oxygen.do2>0);
assert.ok(flow(row('resuscitation',12))>0);
assert.equal(row('resuscitation',12).resus,null);
assert.equal(row('resuscitation',12).therapy.journal[0].id,'prior-fluid');
assert.ok(volume(row('resuscitation',30))>volume(row('resuscitation',12)));

const number=new Intl.NumberFormat('it-IT',{useGrouping:false,maximumFractionDigits:2});
const shown=value=>Number.isFinite(value)?number.format(value):'—';
const phases={arrest:'No-flow',cpr:'RCP',rosc:'ROSC'};
const displayState=state=>phases[state.resus?.phase]??'Integrata';

function pairedMetabolism(){
  const mechanics={rr:14,alveolarVentilation:4.5,fio2:0.21,shunt:0.08,lowVq:0,alveolarDeadSpace:0.05};
  const baseline={weight:70,temperature:37,perfusion:5.25,mechanics};
  const settings=[
    {label:'Normoperfusione',perfusion:5.25},
    {label:'Low-flow a 1,56 L/min',perfusion:1.56},
    {label:'Low-flow a 1,44 L/min',perfusion:1.44},
    {label:'Low-flow a 1,56 L/min con riserva microcircolatoria e clearance ridotte',perfusion:1.56,
      effects:{tissuePerfusion:0.7,clearanceMultiplier:0.7}},
    {label:'5 min no-flow e 30 min a 1,16 L/min',perfusion:1.16,noFlow:5,ventilation:4.2}
  ];
  return settings.map(({label,perfusion,noFlow=0,ventilation=4.5,effects})=>{
    const models=[1,2].map(modelVersion=>{
      let state=metabolism.initializeMetabolism({...baseline,modelVersion});
      for(let elapsed=0;elapsed<60*(30+noFlow);elapsed+=step){
        const active=elapsed>=60*noFlow;
        const inputs={...baseline,perfusion:active?perfusion:0,mechanics:{...mechanics,alveolarVentilation:ventilation},effects};
        const next=metabolism.stepMetabolism(state,step,inputs);
        verifyMetabolism(state,next);
        state=next;
      }
      return state;
    });
    const [legacy,refined]=models;
    if(perfusion===baseline.perfusion)assert.deepEqual(refined.acidBase,legacy.acidBase);
    else {
      assert.ok(refined.acidBase.baseExcess<legacy.acidBase.baseExcess);
      assert.ok(refined.lactate.arterial>legacy.lactate.arterial);
    }
    return '| '+[label,...models.flatMap(model=>[shown(model.lactate.arterial),shown(model.acidBase.baseExcess),
      shown(model.acidBase.ph)])].join(' | ')+' |';
  });
}

function table(){
  const rows=[
    '| Traiettoria | min | Fase | PAM | Q | Hb | DO₂ / VO₂ | Lattato | BE / pH |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |'
  ];
  for(const {name,rows:samples} of Object.values(trajectories)){
    for(const {minute,state} of samples){
      const {oxygen,lactate,acidBase}=state.metabolism;
      const values=[name,minute,displayState(state),shown(pressure(state)),shown(flow(state)),shown(oxygen.hb),
        shown(oxygen.do2)+' / '+shown(oxygen.vo2),shown(lactate.arterial),
        shown(acidBase.baseExcess)+' / '+shown(acidBase.ph)];
      rows.push('| '+values.join(' | ')+' |');
    }
  }
  rows.push('','| Prelievi | min prelievo | min emissione | Circolo campionato | Hb | Lattato | BE |',
    '| --- | ---: | ---: | --- | ---: | ---: | ---: |');
  for(const {name,samples,rows:recorded} of Object.values(trajectories)){
    for(const sample of samples){
      assert.equal(sample.issuedDate,epoch+1000*sample.availableAt);
      const when=recorded.find(item=>item.minute*60===sample.sampledAt).state.metabolism;
      assert.equal(sample.samplingQuality,when.samplingQuality);
      assert.equal(sample.results.lactate,when.lactate.arterial);
      assert.equal(sample.results.baseExcess,when.acidBase.baseExcess);
      assert.equal(sample.results.hb,when.oxygen.hb);
      const quality={stagnant:'Stagnante',perfused:'Perfuso','low-flow':'A flusso ridotto'};
      const values=[name,shown(sample.sampledAt/60),shown(sample.availableAt/60),quality[sample.samplingQuality],
        shown(sample.results.hb),shown(sample.results.lactate),shown(sample.results.baseExcess)];
      rows.push('| '+values.join(' | ')+' |');
    }
  }
  rows.push('','| Prova appaiata | Lattato v1 | BE v1 | pH v1 | Lattato v2 | BE v2 | pH v2 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',...pairedMetabolism());
  return rows.join('\n');
}

const output=table();
if(process.argv.includes('--check')){
  const doc=readFileSync(new URL('../docs/REVIEW-DISEASE-MODELS-2.25.md',import.meta.url),'utf8');
  const expected=doc.split('<!-- BEGIN GENERATED -->\n')[1]?.split('\n<!-- END GENERATED -->')[0];
  assert.equal(output,expected,'Le tabelle del dossier devono corrispondere alle traiettorie.');
  console.log(`${Object.keys(trajectories).length} traiettorie, sei EGA e cinque confronti v1/v2 riproducono il dossier patologico.`);
}else console.log(output);
