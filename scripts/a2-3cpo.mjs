// Synthetic reference informed by 3CPO Table 5, no individual records.
import {issueScenario} from '../src/session-scenario.js';
import {advance} from './copd-response.mjs';
import {arm,read} from './a2-edema.mjs';
export function reference({paco2Kpa=7.6,ph=7.22,refined=false}={}){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-pulmonary-edema');
  const patient=doc.diseaseScenario.patient;
  if(refined)doc.diseaseScenario.initial.clinicalRefinement=1;
  const paco2=paco2Kpa/0.133322368;
  Object.assign(patient.metabolism,{paco2,bicarbonate:0.0307*paco2*10**(ph-6.1)});
  patient.respiration.variability=false;
  Object.assign(doc.fasi[0].stato,{hr:113,sys:162,dia:88,rr:32,drive:32,spo2:92});
  const run=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'reference',caseId:doc.id},'owner',0,'first',doc);
  if(!run.state)throw Error(run.reason);
  return run;
}
export function comparison(){
  const base=reference();
  return Object.entries({oxygen:{peep:null},cpap:{ps:0},bilevel:{ps:8}}).map(([name,settings])=>{
    const end=advance(arm(base,settings),3600);
    return {name,...read(end)};
  });
}
if(import.meta.main)console.table(comparison());
