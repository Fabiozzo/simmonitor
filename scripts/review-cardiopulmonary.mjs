import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  applySessionEdit, issueResuscitation, issueTherapy, requestCompensation,
  setIntegratedVentilator, tickPhysiology
} from '../src/session-physiology.js';

const respiratory=globalThis.SimtactRespiratory;
const coupling=globalThis.SimtactCardiopulmonary;
const cardiovascular=globalThis.SimtactPhysiology;
const pharmacology=globalThis.SimtactPharmacology;
const owner='dossier';
const stepMs=500;
const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const pcv={on:true,mode:'PCV+',f:14,dpc:9,peep:5,fio2:35,pHi:40,plim:40};

function liveOptions(options){
  return respiratory.cleanVentilator({...pcv,...options});
}

function patient(inputs,lung,vent){
  const autonomic=cardiovascular.initializeAutonomicState(inputs);
  const hemo=cardiovascular.cleanHemodynamicState({inputs,configured:Object.keys(inputs)});
  const vitals=cardiovascular.targetPatch({...hemo,linked:true,autonomic});
  return {...adult,...vitals,...lung,hemo,vent};
}

function requireStep(result,label){
  assert.ok(result?.state && result.clock, label+' · '+JSON.stringify(
    result?.reason??{hemoReason:result?.state?.hemoReason,hr:result?.state?.hr,sys:result?.state?.sys,dia:result?.state?.dia}));
  return result;
}

const ventilation=(time,options)=>[time,session=>({
  ...session,state:setIntegratedVentilator(session.state,liveOptions({...session.state.vent,...options}))
})];
const edit=(time,patch)=>[time,session=>applySessionEdit(session.state,patch,session.clock)];
const treatment=(time,action)=>[time,session=>
  issueTherapy(session.state,session.clock,{...action,run:session.clock.run},owner,session.clock.at)];
const resuscitation=(time,action)=>[time,session=>
  issueResuscitation(session.state,session.clock,{...action,run:session.clock.run},owner,session.clock.at)];
const handoff=time=>[time,session=>{
  const next=requestCompensation(session.state,{cardiopulmonary:true},session.clock,owner,session.clock.at,'handoff');
  assert.equal(next.state.hemoHandoff.co,session.state.resus.perfusion.spontaneous);
  assert.equal(next.state.cardioPulmonary.perfusion,session.state.resus.perfusion.spontaneous);
  assert.deepEqual(next.state.cardioPulmonary.gas,session.state.cardioPulmonary.gas);
  for(const key of ['hr','sys','dia','rr','spo2','etco2'])assert.equal(next.state[key],session.state[key],key);
  return next;
}];
const bolus=(id,drug,dose,unit)=>({id,type:'dose',drug,dose,unit,route:'iv'});
const drip=(id,drug,dose,unit)=>({id,type:'start',drug,dose,unit,route:'iv'});

function sample(session,time){
  const {state}=session;
  const cp=state.cardioPulmonary;
  const perfusion=state.resus?.perfusion;
  const flow=perfusion?.pulmonary??state.hemoHandoff?.co??cp.perfusion??
    cardiovascular.deriveHemodynamics(state.hemo.inputs,state.hemo.autonomic).co;
  const mechanics=cp.mechanics??respiratory.mechanics(state,state.vent,
    {drive:state.resus&&state.resus.phase!=='rosc'?0:cp.drive});
  const phase=state.resus?.phase??(state.hemoHandoff?'raccordo':'spontanea');
  const map=(state.sys+2*state.dia)/3;
  const drugs=pharmacology.therapySummary(state.therapy,{rhythm:state.rhythm,intrinsicRate:state.hr});
  return {time,phase,map,flow,mechanics,gas:cp.gas,circulation:cp.circulation,
    drugs,journal:state.therapy?.journal.length??0,run:session.clock.run,pressure:[state.sys,state.dia]};
}

function run({title,inputs={},lung={},vent=null,events=[],times}){
  const initial=patient(inputs,lung,vent?liveOptions(vent):null);
  let session=requireStep(requestCompensation(initial,{cardiopulmonary:true},null,owner,0,'iniziale'),title);
  for(const key of ['hr','sys','dia','rr','spo2','etco2'])assert.equal(session.state[key],initial[key],title+' · '+key);
  const rows=[];
  for(let t=0;t<=times.at(-1);t+=0.5){
    for(const [at,send] of events){
      if(at===t)session=requireStep(send(session),title+' · comando '+t);
    }
    if(times.includes(t))rows.push(sample(session,t));
    if(t<times.at(-1)){
      session=requireStep(tickPhysiology(session.state,session.clock,owner,session.clock.at+stepMs),title+' · tick '+t);
    }
  }
  for(const row of rows){
    for(const value of [row.map,row.flow,...Object.values(row.gas)])assert.ok(Number.isFinite(value),title);
    assert.ok(row.mechanics.alveolarVentilation<=row.mechanics.minuteVentilation+1e-10,title);
    assert.ok(row.gas.etco2<=row.gas.paco2,title);
  }
  return rows;
}

function rightVentricularTrajectory(){
  const title='Disfunzione ventricolare destra (prova pura)';
  const lung={...adult,drive:0,lC:38,lShunt:22};
  const baseline=cardiovascular.deriveHemodynamics({});
  let circulation=coupling.initializeCirculation();
  let gas=respiratory.initializeGasExchange(lung);
  const rows=[];
  for(let t=0;t<=95;t+=0.5){
    const peep=t<15?5:t<60?15:5;
    const mechanics=respiratory.mechanics(lung,liveOptions({peep,dpc:16}));
    const derived=cardiovascular.deriveHemodynamics({},undefined,undefined,circulation);
    if([0,14.5,20,45,59.5,75,95].includes(t)){
      rows.push({time:t,phase:'prova VD',map:derived.map,flow:derived.co,mechanics,gas,circulation});
    }
    circulation=coupling.stepCirculation(circulation,0.5,{baseline,mechanics,rvFunction:42});
    const output=cardiovascular.deriveHemodynamics({},undefined,undefined,circulation);
    gas=respiratory.stepGasExchange(gas,mechanics,output.co,0.5);
  }
  return [title,rows];
}

const cases=[
  {title:'Respirazione spontanea normale',times:[0,5,30,90]},
  {title:'Apnea',events:[edit(15,{drive:0})],times:[0,14.5,15.5,30,60,90]},
  {title:'Ventilazione controllata',events:[edit(15,{drive:0}),ventilation(15,{f:16,dpc:14,peep:7})],
    times:[0,14.5,15.5,30,60,100]},
  {title:'PEEP crescente e decrescente in normovolemia',lung:{drive:0},vent:{peep:4,dpc:12},
    events:[ventilation(20,{peep:12}),ventilation(70,{peep:4})],times:[0,19.5,20.5,45,69.5,85,110]},
  {title:'Ventilazione in ipovolemia',inputs:{volume:54},events:[edit(15,{drive:0}),ventilation(15,{peep:12})],
    times:[0,14.5,15.5,35,65,100]},
  {title:'Disfunzione ventricolare sinistra',inputs:{contractility:46,svr:120},lung:{drive:0,lC:25,lShunt:25,lRecl:75},
    vent:{peep:3,dpc:19},events:[ventilation(20,{peep:8}),ventilation(70,{peep:16})],times:[0,19.5,35,69.5,85,110]},
  {title:'Edema polmonare reclutabile',inputs:{contractility:46,svr:120},
    lung:{drive:0,lC:15,lShunt:55,lRecl:100,spo2:88,etco2:42},vent:{peep:2,fio2:45,dpc:19},
    events:[ventilation(35,{peep:8}),ventilation(100,{peep:16})],times:[0,34.5,35.5,75,99.5,120,155]},
  {title:'Broncospasmo e auto-PEEP',lung:{drive:0,lR:20},vent:{f:25,dpc:17},
    events:[edit(20,{vevt:'broncospasmo'}),ventilation(75,{f:10})],times:[0,19.5,20.5,45,74.5,90,130]},
  {title:'Pneumotorace iperteso',lung:{drive:0},vent:{peep:7,dpc:14},
    events:[edit(25,{vevt:'pnx'}),edit(75,{vevt:''})],times:[0,24.5,25.5,45,74.5,90,125]},
  {title:'Disconnessione con drive conservato',lung:{drive:16},vent:{peep:9,fio2:55},
    events:[edit(25,{vevt:'disconnessione'}),edit(75,{vevt:''})],times:[0,24.5,25.5,45,74.5,90,125]},
  {title:'Variazione indipendente di FiO₂ e VA',lung:{drive:0},vent:{mode:'(S)CMV+',f:10,vt:520,fio2:30},
    events:[ventilation(40,{fio2:60}),ventilation(90,{f:18})],times:[0,39.5,40.5,75,89.5,100,140]},
  {title:'RCP con ventilazione meccanica',lung:{drive:0},vent:{mode:'CPR',f:10,dpc:19,fio2:70},
    events:[resuscitation(10,{type:'arrest'}),resuscitation(20,{type:'cpr',quality:100,ventilation:0}),
      ventilation(55,{f:14})],times:[9.5,19.5,20.5,35,54.5,65,90]},
  {title:'ROSC con ventilazione e terapie attive',lung:{drive:0},vent:{mode:'CPR',f:10,dpc:19,fio2:70},
    events:[resuscitation(10,{type:'arrest'}),resuscitation(15,{type:'cpr',quality:100,ventilation:0}),
      treatment(23,bolus('adrenalina-dossier','epinephrine',0.37,'mg')),
      resuscitation(55,{type:'rosc',rhythm:'sinus',hr:84,roscFunction:70}),handoff(85)],
    times:[9.5,14.5,34.5,54.5,55,56,84.5,85,85.5,91,115]},
  {title:'Cristalloidi e vasopressore in ventilazione',inputs:{volume:54,svr:72},lung:{drive:0},vent:{peep:10},
    events:[treatment(25,bolus('cristalloide-dossier','crystalloid',228,'mL')),
      treatment(60,drip('noradrenalina-dossier','norepinephrine',5.5,'mcg/min'))],
    times:[0,24.5,25,40,59.5,60,85,110,155]}
];

const traces=cases.map(profile=>[profile.title,run(profile)]);
traces.splice(6,0,rightVentricularTrajectory());
const results=new Map(traces);
const decimals=(value,count=1)=>Number.isFinite(value)?value.toFixed(count).replace('.',','):'—';
const format=(a,b,count=1)=>decimals(a,count)+' · '+decimals(b,count);
const rows=[];
const print=cells=>rows.push('| '+cells.join(' | ')+' |');
print(['Traiettoria','t (s)','Fase / fonte','FR (/min)','VM · VA (L/min)','PEEP · auto-PEEP (cmH₂O)',
  'Ppl (cmH₂O)','PAM · GC (mmHg · L/min)','PaCO₂ · EtCO₂ (mmHg)','PaO₂ · SaO₂ (mmHg · %)']);
print(['---','---:','---','---:','---:','---:','---:','---:','---:','---:']);
const sourceNames={spontaneous:'spontanea',apnea:'apnea',mechanical:'meccanica'};
const phaseNames={spontanea:'',arrest:'arresto',cpr:'RCP',rosc:'ROSC',raccordo:'raccordo','prova VD':'prova VD'};
for(const [title,trace] of traces){
  for(const row of trace){
    const {time,phase,map,flow,mechanics:m,gas:g}=row;
    const source=sourceNames[m.source]+(m.disconnected?' (circuito scollegato)':'');
    const flowOutput=decimals(map)+' · '+decimals(flow,2);
    print([title,decimals(time,time%1?1:0),[phaseNames[phase],source].filter(Boolean).join(' / '),
      decimals(g.rr),format(m.minuteVentilation,m.alveolarVentilation),format(m.peep,m.autoPeep),
      decimals(m.pleuralPressure),flowOutput,format(g.paco2,g.etco2),format(g.pao2,g.sao2)]);
  }
}

rows.push('');
print(['Sottoprotocolli','t (s)','Stressed · unstressed (p.p.)','Pmsf · Pra (mmHg)','Ritorno venoso (L/min)',
  'RVP (mmHg·min/L)','Postcarico destro · sinistro (indici)','mL erogati · incremento precarico (p.p.)','Intensità farmacologica']);
print(['---','---:','---:','---:','---:','---:','---:','---:','---:']);
const selected=[
  ['PEEP crescente e decrescente in normovolemia',[19.5,69.5,110]],
  ['Edema polmonare reclutabile',[34.5,99.5,155]],
  ['Disfunzione ventricolare destra (prova pura)',[14.5,59.5,95]],
  ['Cristalloidi e vasopressore in ventilazione',[24.5,59.5,110,155]],
  ['ROSC con ventilazione e terapie attive',[54.5,55,85,115]]
];
for(const [title,times] of selected){
  for(const row of results.get(title).filter(item=>times.includes(item.time))){
    const c=row.circulation;
    const physiologicalVenous=['spontanea','raccordo','prova VD'].includes(row.phase);
    const effects=row.drugs?.active.find(item=>item.drug==='norepinephrine'||item.drug==='epinephrine');
    print([title,decimals(row.time,row.time%1?1:0),physiologicalVenous?format(c.stressed,c.unstressed):'—',
      physiologicalVenous?format(c.pmsf,c.venousPressure):'—',
      physiologicalVenous?decimals(c.venousReturn,2):'—',physiologicalVenous?decimals(c.pulmonaryResistance,2):'—',
      physiologicalVenous?format(c.rvAfterload,c.lvAfterload,2):'—',
      row.drugs?format(row.drugs.fluidDelivered,row.drugs.effectiveVolume):'—',
      effects?decimals(100*effects.intensity)+'%':'—']);
  }
}

const track=(title,time)=>results.get(title).find(row=>row.time===time);
const spontaneous='Respirazione spontanea normale';
assert.ok(track(spontaneous,90).gas.sao2>95);
assert.ok(Math.abs(track(spontaneous,90).map-track(spontaneous,0).map)<1);
const apnea='Apnea';
assert.ok(track(apnea,90).gas.paco2>track(apnea,15.5).gas.paco2);
assert.ok(track(apnea,90).gas.sao2<track(apnea,15.5).gas.sao2);
assert.equal(track(apnea,15.5).gas.etco2,0);
const peep='PEEP crescente e decrescente in normovolemia';
assert.ok(track(peep,69.5).flow<track(peep,19.5).flow);
assert.ok(Math.abs(track(peep,110).flow-track(peep,19.5).flow)<0.02);
const edema='Edema polmonare reclutabile';
assert.ok(track(edema,99.5).flow>track(edema,34.5).flow);
assert.ok(track(edema,155).gas.sao2>track(edema,99.5).gas.sao2);
assert.ok(track(edema,155).flow<track(edema,99.5).flow);
const bronchospasm='Broncospasmo e auto-PEEP';
assert.ok(track(bronchospasm,74.5).mechanics.autoPeep>track(bronchospasm,19.5).mechanics.autoPeep);
assert.ok(track(bronchospasm,90).mechanics.autoPeep<track(bronchospasm,74.5).mechanics.autoPeep);
const disconnect='Disconnessione con drive conservato';
assert.equal(track(disconnect,25.5).mechanics.source,'spontaneous');
assert.equal(track(disconnect,25.5).mechanics.fio2,0.21);
assert.equal(track(disconnect,90).mechanics.source,'mechanical');
const exchange='Variazione indipendente di FiO₂ e VA';
assert.equal(track(exchange,39.5).mechanics.alveolarVentilation,track(exchange,75).mechanics.alveolarVentilation);
assert.ok(track(exchange,75).gas.pao2>track(exchange,39.5).gas.pao2);
assert.ok(track(exchange,140).gas.paco2<track(exchange,89.5).gas.paco2);
const cpr='RCP con ventilazione meccanica';
assert.equal(track(cpr,19.5).flow,0);
assert.equal(track(cpr,35).gas.rr,10);
assert.equal(track(cpr,65).gas.rr,14);
assert.ok(track(cpr,35).gas.etco2>0);
const rosc='ROSC con ventilazione e terapie attive';
assert.equal(track(rosc,54.5).journal,1);
assert.equal(track(rosc,115).journal,1);
assert.equal(track(rosc,115).run,'handoff');
assert.equal(track(rosc,85).phase,'raccordo');
const shock='Cristalloidi e vasopressore in ventilazione';
assert.equal(track(shock,155).drugs.fluidDelivered,228);
assert.equal(track(shock,155).journal,2);
assert.ok(track(shock,155).map>track(shock,59.5).map);

const output=rows.join('\n')+'\n';
if(process.argv.includes('--check')){
  const doc=readFileSync(new URL('../docs/REVIEW-CARDIOPULMONARY-2.23.md',import.meta.url),'utf8');
  assert.equal(doc.split('<!-- BEGIN GENERATED -->\n')[1]?.split('<!-- END GENERATED -->')[0],output);
  console.log(traces.length+' traiettorie corrispondono al dossier cardiopolmonare.');
}else{
  process.stdout.write(output);
}
