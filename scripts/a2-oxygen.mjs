import {issueScenario} from '../src/session-scenario.js';
import {advance} from './copd-response.mjs';
import {sample,oxygen,support} from './a2-copd.mjs';

export function patient(sensitivity,variant='reserve'){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd-'+variant);
  const settings=doc.diseaseScenario.patient.respiration;
  settings.variability=false;
  if(sensitivity!==undefined)settings.oxygenSensitivity=sensitivity;
  const run=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'oxygen',caseId:doc.id},'owner',0,'first',doc);
  if(!run.state)throw new Error(run.reason);
  return run;
}

export function report(run){
  const {rr,spo2,co2,o2,pH,va,signal}=sample(run);
  const {mechanics:m}=run.state.cardioPulmonary;
  return {rr,spo2,co2,o2,pH,va,ve:+m.minuteVentilation.toFixed(2),vd:+m.alveolarDeadSpace.toFixed(3),
    shift:+(run.state.metabolism.stores.haldane??0).toFixed(4),signal,alert:run.state.neurology.consciousness};
}

if(import.meta.main){
  for(const niv of [false,true]){
    const rows=[];
    for(const sensitivity of [0,0.25,1]){
      const start=patient(sensitivity);
      for(const fio2 of [24,30,40,100]){
        const run=niv?support(start,7,fio2):oxygen(start,fio2);
        rows.push({niv,sensitivity,fio2,...report(advance(run,1200))});
      }
    }
    console.table(rows);
  }
}
