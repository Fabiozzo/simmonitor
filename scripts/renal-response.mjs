// Matched synthetic trajectories, no prescribing guidance.
import {pathToFileURL} from 'node:url';
import {issueScenario} from '../src/session-scenario.js';
import {apply} from './nitrate-response.mjs';
import {advance} from './copd-response.mjs';
import {support} from './edema-response.mjs';

export const diuretic={id:'f',type:'dose',route:'iv',drug:'furosemide',unit:'mg',dose:40};
export function startRenal(reserve,profile='hf-congestion'){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-'+profile);
  doc.diseaseScenario.patient.renalReserve=reserve;
  return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'test',caseId:doc.id},'owner',0,'first',doc);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const profile of ['hf-congestion','lv-shock','scape']){
    for(const reserve of [100,25]){
      const start=support(startRenal(reserve,profile));
      for(const drug of [false,true]){
        const {state:s}=advance(drug?apply(start,diuretic):start,1800);
        const r=s.renal;
        console.log(profile,reserve,drug,...[r.urine,r.rate,r.vascular,r.gfr,s.disease.congestion,
          s.cardioPulmonary.perfusion,s.sys,s.dia].map(x=>x.toFixed(3)));
      }
    }
  }
}
