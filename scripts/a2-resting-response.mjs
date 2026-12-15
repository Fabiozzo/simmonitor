// Matched synthetic scenarios only. No clinical or prescribing use.
import {pathToFileURL} from 'node:url';
import '../public/scenario-examples.js';
import {issueScenario} from '../src/session-scenario.js';
import {advance} from './copd-response.mjs';
import {challenge} from './fluid-response.mjs';
import {trace} from './a2-baseline.mjs';

export function start(variability=true,reserve=100){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-healthy');
  doc.diseaseScenario.patient.respiration.variability=variability;
  doc.diseaseScenario.patient.renalReserve=reserve;
  return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'start',caseId:doc.id},'owner',0,'first',doc);
}

export function renal(ml,reserve=100){
  const run=advance(start(true,reserve),300);
  let next=ml?challenge(run,ml):advance(run,300);
  const snapshots=[];
  for(const seconds of [0,300,900,1800]){
    if(seconds)next=advance(next,seconds);
    const {renal:r,scenario}=next.state;
    snapshots.push({min:scenario.elapsed/60,ml,reserve,urine:r.urine,rate:r.rate,
      vascular:r.vascular,interstitial:r.interstitial,residual:r.urine+r.vascular+r.interstitial-ml});
  }
  return snapshots;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const variability of [false,true]){
    const {min,max,means,rows,errors}=trace({start,variability});
    console.log({variability,errors});
    console.table(['hr','sys','dia','map','co','pao2','paco2','ph','spo2'].map(key=>({
      key,min:min[key],max:max[key],early:means[1][key],late:means[11][key],end:rows[60][key]})));
  }
  console.table([100,25,0].flatMap(r=>[0,250,500].flatMap(ml=>renal(ml,r))));
}
