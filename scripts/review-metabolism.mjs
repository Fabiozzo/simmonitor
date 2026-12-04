import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/metabolism-core.js';
import {issueBloodGas} from '../src/session-blood-gas.js';
import {issueMetabolicSettings} from '../src/session-metabolism.js';
import {applySessionEdit,issueResuscitation,requestCompensation,tickPhysiology} from '../src/session-physiology.js';

const model=globalThis.SimtactMetabolism;
const respiratory=globalThis.SimtactRespiratory;
const step=0.5;
const normalFlow=5.25;
const epoch=Date.UTC(2026,0,1);
const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
const normalGas={pao2:90.6,paco2:40,sao2:97,etco2:36,rr:14};
const ventOptions={on:true,mode:'PCV+',f:14,dpc:9,peep:5,fio2:35,pHi:40,plim:40};
const watch=[0,60,180];
const owner='dossier';

function breathing({drive=14,fio2,rate=14,pressure=9}={}){
  const vent=fio2==null?null:respiratory.cleanVentilator({...ventOptions,fio2,f:rate,dpc:pressure});
  return respiratory.mechanics(adult,vent,{drive});
}

function balanced(previous,next){
  const before=previous.stores, after=next.stores, rate=next.rates, dt=step/60;
  const oxygenChange=after.lungO2+after.bloodO2-before.lungO2-before.bloodO2;
  const oxygenFlux=dt*(rate.oxygenVentilation+rate.oxygenApneic-rate.oxygenConsumption)+
    rate.hemoglobinOxygenChange+rate.lungVolumeOxygenChange;
  const co2Change=after.arterialCO2+after.tissueCO2-before.arterialCO2-before.tissueCO2;
  const lactateChange=after.arterialLactate+after.tissueLactate-before.arterialLactate-before.tissueLactate;
  assert.ok(Math.abs(oxygenChange-oxygenFlux)<1e-8,'O₂ mass balance');
  assert.ok(Math.abs(co2Change-dt*(rate.co2Production-rate.co2Elimination))<1e-8,'CO₂ mass balance');
  assert.ok(Math.abs(lactateChange-dt*(rate.lactateProduction-rate.lactateClearance))<1e-9,'lactate mass balance');
  assert.ok(next.gas.etco2<=next.gas.paco2);
  assert.ok(next.oxygen.vo2<=next.oxygen.do2*next.settings.extractionLimit+1e-8);
  assert.ok(next.stores.oxygenDebt>=previous.stores.oxygenDebt);
  assert.ok(Math.abs(next.acidBase.ph-(6.1+Math.log10(next.acidBase.bicarbonate/(0.0307*next.gas.paco2))))<1e-8);
}

function challenge({title,settings={},context=()=>({}),at=watch}){
  const nominal=breathing();
  const inputs=time=>({weight:70,temperature:37,perfusion:normalFlow,settings,mechanics:nominal,...context(time)});
  let state=model.initializeMetabolism({gas:normalGas,...inputs(0)});
  const rows=[];
  for(let time=0;time<=at.at(-1);time+=step){
    const observed=inputs(Math.max(0,time-step));
    if(at.includes(time))rows.push({time,state,flow:observed.perfusion,va:observed.mechanics.alveolarVentilation});
    if(time===at.at(-1))break;
    const next=model.stepMetabolism(state,step,inputs(time));
    balanced(state,next);
    state=next;
  }
  return [title,rows];
}

const air=breathing();
const apnea=breathing({drive:0});
const moderateOxygen=breathing({drive:0,fio2:40});
const pureOxygen=breathing({drive:0,fio2:100});
const shallow=breathing({drive:9});
const slow=breathing({drive:6});
const rapid=breathing({drive:0,fio2:35,rate:24,pressure:16});
const cases=[
  {title:'Normometabolico stabile'},
  {title:'Anemia con SaO₂ conservata',settings:{hemoglobin:7},context:()=>({mechanics:moderateOxygen})},
  {title:'Ipoperfusione con ossigenazione conservata',context:t=>({perfusion:t<30?normalFlow:2.1,mechanics:moderateOxygen}),at:[0,30,90,240]},
  {title:'Febbre e fabbisogno metabolico maggiore',context:t=>t<30?{}:
    {temperature:39.5,settings:{metabolicDemand:145}},at:[0,30,90,180]},
  {title:'Apnea in aria ambiente',context:t=>({mechanics:t<60?air:apnea}),at:[0,60,90,120,135,180]},
  {title:'Apnea in aria ambiente con FRC ridotta',settings:{frc:1.2},
    context:t=>({mechanics:t<60?air:apnea}),at:[60,90,120,135]},
  {title:'Apnea dopo preossigenazione',context:t=>({mechanics:t<200?pureOxygen:apnea}),at:[0,200,260,320,440,620]},
  {title:'Ossigenazione apneica con via pervia',context:t=>({mechanics:t<60?air:apnea,apneicFio2:t<60?0.21:1}),at:[0,60,135,240,480]},
  {title:'Ostruzione completa con ossigeno disponibile esternamente',context:t=>({mechanics:t<60?air:apnea,apneicFio2:1,airwayObstructed:t>=60}),at:[0,60,90,135,180]},
  {title:'Ipoventilazione e successiva iperventilazione',context:t=>({mechanics:t<30?air:t<180?slow:rapid}),at:[0,30,90,180,240,360,480]},
  {title:'Ipercapnia cronica inizializzata',settings:{paco2:60,bicarbonate:32},context:()=>({mechanics:shallow}),at:[0,30,120]},
  {title:'Acidosi metabolica iniziale',settings:{bicarbonate:15}},
  {title:'Alcalosi metabolica iniziale',settings:{bicarbonate:32}},
  {title:'Acidosi mista',settings:{paco2:58,bicarbonate:17},context:()=>({mechanics:shallow}),at:[0,30,120]},
  {title:'Lattato, accumulo e clearance',context:t=>t<60?{}:t<240?
    {perfusion:1.4,effects:{adrenergic:0.55},settings:{clearance:0.6}}:{settings:{clearance:1}},at:[0,60,120,240,300,480,900,1440,2400]}
];
const trajectories=cases.map(challenge);
const lactateRecovery=trajectories.at(-1)[1].map(({state})=>state.lactate.arterial);
assert.ok(lactateRecovery.at(-1)<Math.max(...lactateRecovery), 'lactate clears after the peak');
const ventilationTransition=trajectories.find(([title])=>title.startsWith('Ipoventilazione'))[1];
assert.ok(ventilationTransition.find(({time})=>time===180).state.gas.paco2>45,'hypoventilation raises PaCO₂');
assert.ok(ventilationTransition.at(-1).state.acidBase.ph>7.45,'hyperventilation leads to respiratory alkalosis');

function stepSession(result){
  const {state,clock}=result;
  const now=clock.at+500;
  const next=tickPhysiology(state,clock,owner,now);
  assert.ok(next?.state?.metabolism,'integrated metabolism tick');
  return next;
}
function startSession(vent=null,settings={}){
  const result=requestCompensation({...adult,vent,...settings},{cardiopulmonary:true,metabolism:true},null,owner,epoch,'initial');
  assert.ok(result?.state?.metabolism,'integrated metabolism activation');
  for(const key of ['hr','sys','dia','rr','spo2','etco2'])assert.equal(result.state[key],adult[key]);
  return result;
}

function integratedShock({title,vent,settings,at,edits}){
  let result=startSession(vent,settings);
  const rows=[];
  for(let time=0;time<=at.at(-1);time+=step){
    const change=edits[time];
    if(change)result=applySessionEdit(result.state,{hemo:{linked:true,...change}},result.clock,true);
    const {state}=result;
    if(at.includes(time))rows.push({time,state:state.metabolism,flow:state.cardioPulmonary.perfusion,
      va:state.cardioPulmonary.mechanics?.alveolarVentilation??null});
    if(time<at.at(-1)){
      result=stepSession(result);
      balanced(state.metabolism,result.state.metabolism);
    }
  }
  assert.ok(rows.find(({time})=>time===90).state.oxygen.debt>0,'low delivery creates oxygen debt');
  return [title,rows];
}

const hypovolemic=integratedShock({title:'Shock ipovolemico e parziale recupero',
  at:[0,30,90,180,300],edits:{30:{inputs:{volume:34},reserve:0},180:{inputs:{volume:65}}}});
const cardiogenic=integratedShock({title:'Shock cardiogeno con ossigeno supplementare',
  vent:respiratory.cleanVentilator({...ventOptions,fio2:40}),settings:{drive:0,metabolismSettings:{clearance:0.6}},
  at:[0,30,90,240],edits:{30:{inputs:{contractility:28,svr:110},reserve:35}}});
trajectories.splice(2,0,hypovolemic,cardiogenic);

function pairedApnea(){
  const times=[0,15,30,60,75,90];
  let legacy=requestCompensation(adult,{cardiopulmonary:true},null,owner,epoch,'legacy');
  let current=startSession();
  const result=[];
  for(let time=0;time<=times.at(-1);time+=step){
    if(time===15){
      legacy=applySessionEdit(legacy.state,{drive:0},legacy.clock);
      current=applySessionEdit(current.state,{drive:0},current.clock);
    }
    if(times.includes(time))result.push({time,legacy:legacy.state.cardioPulmonary.gas,current:current.state.metabolism.gas});
    if(time===times.at(-1))break;
    legacy=tickPhysiology(legacy.state,legacy.clock,owner,legacy.clock.at+500);
    current=stepSession(current);
  }
  const onset=result.find(({time})=>time===15);
  const minute=result.find(({time})=>time===75);
  assert.ok(Math.abs(result.at(-1).legacy.paco2-107)<0.2,'2.23 reproduces published apnea baseline');
  assert.ok(minute.current.paco2-onset.current.paco2>5&&minute.current.paco2-onset.current.paco2<13,
    '2.24 first-minute apnea compared with physiological order of magnitude');
  return result;
}

function resuscitation(){
  let result=startSession(respiratory.cleanVentilator({...ventOptions,fio2:60,mode:'CPR',f:10,dpc:18}));
  const at=[0,15,15.5,45,46,74.5,75,80,100,110,115];
  const rows=[];
  for(let time=0;time<=at.at(-1);time+=step){
    if([15,45,75].includes(time)){
      const action=time===15?{type:'arrest',rhythm:'pea',hr:52,metabolism:true}:
        time===45?{type:'cpr',quality:100,ventilation:0}:{type:'rosc',rhythm:'sinus',hr:80};
      const previous=result.state.metabolism;
      result=issueResuscitation(result.state,result.clock,{...action,run:result.clock.run},owner,result.clock.at,'resus');
      assert.deepEqual(result.state.metabolism.stores,previous.stores);
    }
    if(time===110){
      const previous=result.state;
      result=requestCompensation(previous,{cardiopulmonary:true,metabolism:true},result.clock,owner,result.clock.at,'handoff');
      assert.deepEqual(result.state.metabolism.stores,previous.metabolism.stores);
      assert.equal(result.state.metabolism.elapsed,previous.metabolism.elapsed);
    }
    const {state}=result;
    if(at.includes(time))rows.push({time,state:state.metabolism,flow:state.resus?.perfusion.pulmonary??state.cardioPulmonary.perfusion??normalFlow,
      va:state.cardioPulmonary.mechanics?.alveolarVentilation??null});
    if(time<at.at(-1))result=stepSession(result);
  }
  assert.equal(rows.find(row=>row.time===15).state.oxygen.do2,0);
  assert.ok(rows.find(row=>row.time===74.5).state.oxygen.do2>0);
  return ['No-flow, RCP ventilata, ROSC e raccordo',rows];
}

function serialBloodGas(){
  let result=startSession();
  const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002'];
  const archived=[];
  for(let time=0;time<=28;time+=step){
    if(time===7||time===12){
      const id=ids[archived.length];
      result=issueBloodGas(result.state,result.clock,{type:'sample',id},result.clock.at);
      archived.push(structuredClone(result.state.egaSamples.at(-1)));
      assert.equal(issueBloodGas(result.state,result.clock,{type:'publish',id,to:'tutti'},result.clock.at).reason,'unavailable');
    }
    if(time===9){
      result=applySessionEdit(result.state,{drive:0},result.clock);
      result=issueMetabolicSettings(result.state,result.clock,{settings:{hemoglobin:7}});
    }
    if(time<28)result=stepSession(result);
  }
  const samples=result.state.egaSamples;
  for(const [index,sample] of samples.entries()){
    const original=archived[index];
    assert.deepEqual(sample.results,original.results);
    assert.deepEqual(sample.snapshot,original.snapshot);
    assert.equal(sample.issuedDate-epoch,sample.availableAt*1000);
  }
  assert.deepEqual(samples.map(sample=>sample.results.hb),[13,7]);
  return samples;
}

function n(value,digits=1){
  if(value==null)return '—';
  const fixed=value.toFixed(digits);
  return (Number(fixed)===0?fixed.replace('-',''):fixed).replace('.',',');
}
const row=list=>'| '+list.join(' | ')+' |';
const sections=[
  ['Apnea: t sessione (s)','t dall’inizio apnea (s)','2.23 PaCO₂ · SaO₂ (mmHg · %)','2.24 PaCO₂ · SaO₂ (mmHg · %)'],
  ['---:','---:','---:','---:'],
  ...pairedApnea().map(({time,legacy,current})=>[n(time,0),time<15?'—':n(time-15,0),
    `${n(legacy.paco2)} · ${n(legacy.sao2)}`,`${n(current.paco2)} · ${n(current.sao2)}`]),
  [],
  ['Traiettoria','t (s)','Q · VA (L/min)','Hb · SaO₂ (g/dL · %)','CaO₂ · CvO₂ (mL/dL)','DO₂ · VO₂ / domanda (mL/min)','PaO₂ · PaCO₂ · EtCO₂ (mmHg)','pH · HCO₃⁻ · BE','Lattato (mmol/L)','Deficit O₂ (mL)'],
  ['---','---:','---:','---:','---:','---:','---:','---:','---:','---:']
].map(cols=>cols.length?row(cols):'');
const arrestTrace=resuscitation();
for(const [title,entries] of [...trajectories,arrestTrace]){
  for(const {time,state,flow,va} of entries){
    const {gas,oxygen:o,acidBase:a,lactate:l}=state;
    sections.push(row([title,n(time,Number.isInteger(time)?0:1),`${n(flow,2)} · ${n(va)}`,`${n(o.hb)} · ${n(gas.sao2)}`,
      `${n(o.cao2)} · ${n(o.cvo2)}`,`${n(o.do2,0)} · ${n(o.vo2,0)} / ${n(o.demand,0)}`,
      `${n(gas.pao2)} · ${n(gas.paco2)} · ${n(gas.etco2)}`,`${n(a.ph,3)} · ${n(a.bicarbonate)} · ${n(a.baseExcess)}`,
      n(l.arterial,2),n(o.debt,0)]));
  }
}
sections.push('',row(['RCP/ROSC · t (s)','CO₂ tissutale (mL)','Trasporto · eliminazione CO₂ (mL/min)',
  'Lattato tissutale (mmol)','Washout · clearance lattato (mmol/min)','Estrazione O₂ (%)','SvO₂ stimata (%)']),
  row(['---:','---:','---:','---:','---:','---:','---:']));
for(const {time,state} of arrestTrace[1].filter(({time})=>[15.5,45,46,74.5,80,100,115].includes(time))){
  const {stores,rates,oxygen}=state;
  sections.push(row([n(time,Number.isInteger(time)?0:1),n(stores.tissueCO2),
    `${n(rates.co2Transport)} · ${n(rates.co2Elimination)}`,n(stores.tissueLactate,2),
    `${n(rates.lactateWashout,2)} · ${n(rates.lactateClearance,2)}`,n(oxygen.extraction*100),n(oxygen.svo2)]));
}
sections.push('',row(['Prelievo','Prelievo (s)','Disponibile (s)','Hb (g/dL)','PaCO₂ (mmHg)','SaO₂ (%)']),row(['---','---:','---:','---:','---:','---:']));
for(const [index,sample] of serialBloodGas().entries()){
  const r=sample.results;
  sections.push(row([`Arterioso ${index+1}`,n(sample.sampledAt,0),n(sample.availableAt,0),n(r.hb),n(r.paco2),n(r.sao2)]));
}
const generated='<!-- BEGIN GENERATED -->\n'+sections.join('\n')+'\n<!-- END GENERATED -->';
if(process.argv.includes('--check')){
  const saved=readFileSync(new URL('../docs/REVIEW-METABOLISM-2.24.md',import.meta.url),'utf8');
  assert.ok(saved.includes(generated),'Il dossier deve corrispondere al ricalcolo.');
  console.log(`${trajectories.length+2} prove riproducono il dossier metabolico, con confronto appaiato e verifica dei bilanci.`);
}else console.log(generated);
