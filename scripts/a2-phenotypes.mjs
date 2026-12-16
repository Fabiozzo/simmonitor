import {issueScenario} from '../src/session-scenario.js';
import {advance} from './copd-response.mjs';
import {sample,support} from './a2-copd.mjs';

export const variants=['reserve','trapping','weakness'];

export function begin(variant,variability=false){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd-'+variant);
  doc.diseaseScenario.patient.respiration.variability=variability;
  const run=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'phenotype',caseId:doc.id},'owner',0,'first',doc);
  if(!run.state)throw new Error(run.reason);
  return run;
}

export function trial(variant,dps,variability=false){
  let run=support(begin(variant,variability),dps,30);
  const rows=[];
  for(const t of [1,5,15,30,60]){
    run=advance(run,60*t-run.state.scenario.elapsed);
    const {rr,co2,pH,peepi,va,vt,reserve,signal}=sample(run);
    rows.push({variant,dps,t,rr,co2,pH,peepi,va,vt,reserve,signal,alert:run.state.neurology.consciousness});
    if(!signal)break;
  }
  return rows;
}

if(import.meta.main){
  for(const dps of [6,7,10])console.table(variants.flatMap(v=>trial(v,dps)));
}
