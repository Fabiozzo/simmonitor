// Deterministic synthetic patients, not a clinical sample or treatment protocol.
import {advance,assist,start} from './copd-response.mjs';
import {cohort,sample as copdSample,support} from './a2-copd.mjs';
import {reference} from './a2-3cpo.mjs';
import {initial,arm,read} from './a2-edema.mjs';
import {startHemorrhage,action,sample as bloodSample} from './a2-hemorrhage.mjs';
import {startSepsis,pressor,control,sample as sepsisSample} from './a2-sepsis.mjs';
import {startEmbolism,relieve,sample as peSample} from './a2-embolism.mjs';
import {startMixed,mixedSample} from './a2-mixed-shock.mjs';
import {groups,simulate} from './a2-calibration.mjs';
import {issueScenario} from '../src/session-scenario.js';
import {isDeepStrictEqual} from 'node:util';
import {performance} from 'node:perf_hooks';
import '../public/metabolism-core.js';
import '../public/cardiopulmonary-core.js';
const kPa=0.133322368;
const round=x=>Number.isFinite(x)?+x.toFixed(5):null;
export function snapshot(run){
  const s=run.state,c=s.cardioPulmonary,g=c.gas,o=s.metabolism.oxygen;
  return {map:round((s.sys+2*s.dia)/3),co:round(c.perfusion),hr:s.hr,rr:s.rr,
    pao2:round(g.pao2*kPa),paco2:round(g.paco2*kPa),ph:round(s.metabolism.acidBase.ph),
    do2:round(o.do2),vo2:round(o.vo2),lactate:round(s.metabolism.lactate.arterial)};
}
export function fixture(name){
  const run=name==='copd'?assist(advance(start(),60),6):
    name==='edema'?arm(advance(initial('scape'),60)):
    name==='pe'?advance(startEmbolism('severe'),60):
    name==='hemorrhage'?advance(startHemorrhage({severity:'severe'}),60):
    name==='sepsis'?advance(startSepsis(),60):
    name==='mixed'?advance(startMixed('hemorrhage'),60):null;
  if(!run)throw Error('Unknown fixture '+name);
  return snapshot(advance(run,1800));
}
function summary(values){
  const sorted=[...values].sort((a,b)=>a-b);
  const q=p=>{const i=(sorted.length-1)*p;return sorted[Math.floor(i)]+(sorted[Math.ceil(i)]-sorted[Math.floor(i)])*(i-Math.floor(i));};
  return {n:values.length,min:round(sorted[0]),p10:round(q(.1)),median:round(q(.5)),p90:round(q(.9)),max:round(sorted.at(-1)),mean:round(values.reduce((a,b)=>a+b,0)/values.length)};
}
export function cohortMatrix(){
  const rows=[];
  const add=(family,id,branch,run,seconds=900)=>rows.push({family,id,branch,seconds,...snapshot(advance(run,seconds))});
  for(const severity of ['mild','moderate','severe']){
    for(const reserve of [25,60,100]){
      const common=advance(startHemorrhage({severity,reserve}),60),id=severity+'-'+reserve;
      add('hemorrhage',id,'ongoing',common);
      add('hemorrhage',id,'controlled',action(common,{type:'control'}));
    }
    for(const phenotype of ['hyperdynamic','vasoplegic','mixed']){
      const common=advance(startSepsis(phenotype,severity),60),id=severity+'-'+phenotype;
      add('sepsis',id,'untreated',common);
      add('sepsis',id,'pressor',pressor(common));
      add('sepsis',id,'source',control(common));
    }
    for(const profile of ['pulmonary-embolism','tension-pneumothorax']){
      const common=advance(startEmbolism(severity,profile),60);
      add(profile,severity,'untreated',common);
      add(profile,severity,'relieved',relieve(common));
    }
  }
  for(const profile of ['scape','hf-congestion','lv-shock']){
    for(const reserve of [25,100]){
      const common=advance(initial(profile,reserve),60);
      add(profile,String(reserve),'oxygen',arm(common,{peep:null}));
      add(profile,String(reserve),'cpap',arm(common,{ps:0}));
      add(profile,String(reserve),'bilevel',arm(common));
    }
  }
  for(const vd of [35,45,50]){
    for(const pa of [61.4,72.2,82.7]){
      const common=cohort(vd,pa,7.29),id=vd+'-'+pa;
      add('copd',id,'lowPS',support(common,6,22));
      add('copd',id,'higherPS',support(common,12,22));
    }
  }
  return rows;
}
export function referenceComparisons(){
  const apnea=groups.map(g=>{const r=simulate(g);return {fio2:g.fio2,observed:g.target,sd:g.sd,simulated:r.seconds,
    error:round(r.seconds-g.target),massError:r.error};});
  const copd=[];
  for(const [study,co2,ph,minutes,end] of [['Cortegiani per-protocol',72.2,7.29,120,62.7],
    ['Shaheen success',61.4,7.31,60,50.9],['Shaheen failure',82.7,7.25,60,77]]){
    for(const vd of [35,45,50]){
      const s=copdSample(advance(support(cohort(vd,co2,ph),12,22),minutes*60));
      copd.push({study,vd,observed:round(end*kPa),simulated:s.co2,error:round(s.co2-end*kPa),ph:s.pH});
    }
  }
  const edema=[];
  // Pair each synthetic patient across all three branches. This grid is not
  // sampled from the trial distribution and is not fitted to its outcomes.
  for(const co2 of [6.6,7.6,8.6]){
    for(const ph of [7.18,7.26]){
      const common=reference({paco2Kpa:co2,ph});
      const states=Object.fromEntries(Object.entries({oxygen:{peep:null},cpap:{ps:0},bilevel:{ps:8}}).
        map(([branch,settings])=>[branch,read(advance(arm(common,settings),3600))]));
      const {oxygen,cpap,bilevel}=states;
      edema.push({initialCO2:co2,initialPH:ph,states,
        co2Benefit:round(oxygen.co2-(cpap.co2+bilevel.co2)/2),
        phBenefit:round((cpap.ph+bilevel.ph)/2-oxygen.ph),
        hrBenefit:round(oxygen.hr-(cpap.hr+bilevel.hr)/2)});
    }
  }
  const nominal=reference(),arms=Object.fromEntries(Object.entries({oxygen:{peep:null},cpap:{ps:0},bilevel:{ps:8}}).
    map(([branch,settings])=>[branch,read(advance(arm(nominal,settings),3600))]));
  return {apnea,copd,edema,nominal3cpo:arms,contrasts:{
    co2:summary(edema.map(x=>x.co2Benefit)),ph:summary(edema.map(x=>x.phBenefit)),hr:summary(edema.map(x=>x.hrBenefit))},
    clinical3cpo:{co2:{mean:0.7,ci:[0.4,0.9]},ph:{mean:0.03,ci:[0.02,0.04]},hr:{mean:4,ci:[1,6]}}};
}
export function stability(){
  const results=[];
  for(const [name,startRun] of [['healthy',()=>{const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-healthy');
    doc.diseaseScenario.patient.respiration.variability=false;
    return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,{type:'start',id:'a3',caseId:doc.id},'owner',0,'first',doc);}],
    ['copd',()=>assist(start(),10)],['scape',()=>arm(initial('scape'))],
    ['sepsis',()=>startSepsis()],['mixed',()=>startMixed('hemorrhage')]]){
    const start=startRun(),t=performance.now(),mid=advance(start,600),end=advance(mid,600);
    const elapsedMs=performance.now()-t;
    const replay=advance(JSON.parse(JSON.stringify(mid)),600);
    const a=snapshot(end),b=snapshot(replay);
    if(!isDeepStrictEqual(end.state,replay.state))throw Error('Replay divergence '+name);
    results.push({name,seconds:1200,steps:2400,elapsedMs:round(elapsedMs),msPerStep:round(elapsedMs/2400),
      snapshotBytes:Buffer.byteLength(JSON.stringify(end.state)),replay:true,initial:snapshot(start),final:a,replayed:b});
  }
  return results;
}
// Isolated core convergence, not a variable-timestep session integrator.
export function convergence(){
  const met=globalThis.SimtactMetabolism,circ=globalThis.SimtactCardiopulmonary,rows=[];
  for(const flow of [1.5,5.25]){
    for(const step of [0.5,0.25,0.125]){
      const normal={source:'spontaneous',fio2:0.21,rr:14,shunt:0.05,alveolarDeadSpace:0.05,alveolarVentilation:4.437};
      const baseline={mechanics:normal,perfusion:5.25,weight:70,modelVersion:2,co2Model:2};
      let m=met.initializeMetabolism(baseline);
      const ctx={...baseline,perfusion:flow,mechanics:{...normal,rr:25,fio2:0.4,alveolarVentilation:2.5,shunt:0.25}};
      let c=circ.initializeCirculation();
      const cc={baseline:{co:5.25,hr:75,svr:16},volume:65,rvFunction:70,contractility:80,
        mechanics:{pleuralPressure:5,shunt:0.25,recruitment:0.25,overdistension:0.1}};
      for(let i=0;i<120/step;i++){m=met.stepMetabolism(m,step,ctx);c=circ.stepCirculation(c,step,cc);}
      const result={paco2:round(m.gas.paco2*kPa),pao2:round(m.gas.pao2*kPa),ph:round(m.acidBase.ph),
        lactate:round(m.lactate.arterial),strokeFactor:round(c.strokeFactor),stressed:round(c.stressed)};
      for(const v of Object.values(result))if(!Number.isFinite(v))throw Error('Nonfinite convergence');
      rows.push({flow,step,...result});
    }
  }
  return rows.map(r=>{const fine=rows.find(x=>x.flow===r.flow&&x.step===0.125);
    return {...r,deltaPaCO2:round(r.paco2-fine.paco2),deltaPaO2:round(r.pao2-fine.pao2),deltaPH:round(r.ph-fine.ph),deltaStrokeFactor:round(r.strokeFactor-fine.strokeFactor)};});
}
export function verifyRows(rows){
  for(const row of rows){
    for(const k of ['map','co','pao2','paco2','ph','do2','vo2','lactate'])if(!Number.isFinite(row[k]))throw Error('Nonfinite '+k+' '+JSON.stringify(row));
    if(row.co<0||row.do2<0||row.vo2<0||row.vo2>row.do2+0.00002)throw Error('Oxygen/flow constraint '+JSON.stringify(row));
  }
}
if(import.meta.main){
  if(process.argv[2]==='--fixture'){console.log(JSON.stringify(fixture(process.argv[3])));}
  else{
    const cohorts=cohortMatrix();verifyRows(cohorts);
    const comparisons=referenceComparisons(),numerics=stability();
    verifyRows(numerics.map(r=>r.final));
    console.log(JSON.stringify({cohorts,comparisons,numerics,convergence:convergence(),
      counts:{cohorts:cohorts.length,referenceCases:comparisons.apnea.length+comparisons.copd.length+comparisons.edema.length*3+3,numerics:numerics.length}},null,2));
  }
}
