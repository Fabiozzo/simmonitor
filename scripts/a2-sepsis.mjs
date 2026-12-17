// Matched simulation inputs, not treatment recommendations.
import {issueDisease} from '../src/session-physiology.js';
import {advance} from './copd-response.mjs';
import {apply} from './nitrate-response.mjs';
import {action} from './a2-hemorrhage.mjs';
const patient={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:95,sys:117,dia:75,rr:20,spo2:96,etco2:34,
  temp10:385,vlink:true,drive:20,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
export function startSepsis(phenotype='vasoplegic',severity='severe',enhanced=true,secondary={}){
  const config={profile:'sepsis',severity,progression:true,...(enhanced?{sepsisModel:2,sepsisPhenotype:phenotype,...secondary}:{})};
  const run=issueDisease(structuredClone(patient),null,{type:'start',config},'owner',0,'septic');
  if(!run.state||!run.clock)throw Error('Admission '+run.reason);
  return run;
}
export function pressor(run,dose=15){return apply(run,{type:'start',drug:'norepinephrine',dose,unit:'mcg/min',route:'iv',id:'nora'});}
export function inotrope(run){return apply(run,{type:'start',drug:'dobutamine',dose:350,unit:'mcg/min',route:'iv',id:'dobu'});}
export function fluid(run){return apply(run,{type:'dose',drug:'crystalloid',dose:1000,unit:'mL',route:'iv',id:'fluid'});}
export function control(run){return action(run,{type:'control-infection'});}
const n=x=>Number.isFinite(x)?+x.toFixed(5):null;
export function sample(run,phenotype,branch,seconds){
  const s=run.state,q=s.disease.septic,o=s.metabolism.oxygen,g=s.metabolism.gas,c=s.cardioPulmonary.circulation,r=s.renal;
  return {phenotype,branch,seconds,source:s.disease.source,hr:s.hr,rr:s.rr,
    map:n((s.sys+2*s.dia)/3),co:n(s.cardioPulmonary.perfusion),do2:n(o.do2),vo2:n(o.vo2),demand:n(o.demand),
    svo2:n(o.svo2),extraction:n(o.extraction),debt:n(s.metabolism.stores.oxygenDebt),
    lactate:n(s.metabolism.lactate.arterial),ph:n(s.metabolism.acidBase.ph),be:n(s.metabolism.acidBase.baseExcess),
    paco2:n(g.paco2*0.133322368),pao2:n(g.pao2*0.133322368),inflammation:n(q?.inflammation??s.disease.burden),
    leak:n(q?.leak??0),micro:n(q?.micro??1),utilization:n(q?.utilization??1),clearance:n(q?.clearance??1),
    lungWater:n(q?.lungWater??0),renalIndex:n(q?.renal??1),gfr:n(r?.gfr??0),urine:n(r?.urine??0),
    intake:n(r?.intake??0),vascular:n(r?.vascular??0),interstitial:n(r?.interstitial??0),volume:n(c.stressed+c.unstressed)};
}
export function sepsisMatrix(){
  const rows=[];
  for(const phenotype of ['hyperdynamic','vasoplegic','mixed']){
    const common=advance(startSepsis(phenotype),120);
    const arms={control:common,fluid:fluid(common),pressor:pressor(common),highPressor:pressor(common,60),
      inotrope:inotrope(common),combined:inotrope(pressor(fluid(common))),
      source:control(common),combinedSource:control(inotrope(pressor(fluid(common))))};
    for(const [branch,initial] of Object.entries(arms)){
      let run=initial,previous=0;
      for(const seconds of [5,60,300,900,3600]){
        run=advance(run,seconds-previous);rows.push(sample(run,phenotype,branch,seconds));previous=seconds;
      }
    }
  }
  return rows;
}
if(import.meta.main){
  const rows=sepsisMatrix();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.table(rows.filter(x=>x.seconds===3600));
}
