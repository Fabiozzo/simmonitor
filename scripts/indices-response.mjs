import {pathToFileURL} from 'node:url';
import {advance} from './copd-response.mjs';
import {challenge} from './fluid-response.mjs';
import {issueScenario} from '../src/session-scenario.js';
import {applySessionEdit} from '../src/session-physiology.js';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';

export function ventilate(run,settings={}){
  const vent=validatedVentilator({on:true,mode:'(S)CMV',sex:'m',h:174,peep:5,f:14,vt:600,plim:45,...settings});
  return {...run,state:setIntegratedVentilator(run.state,vent)};
}
export function startIndices(profile='hemorrhage',settings={},inputs={},reserve){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-'+profile);
  doc.diseaseScenario.initial.progression=false;
  if(profile==='hemorrhage')delete doc.fasi[1].diseaseAction;
  doc.diseaseScenario.patient.respiration={variability:true};
  if(reserve!==undefined)doc.diseaseScenario.patient.renalReserve=reserve;
  Object.assign(doc.fasi[0].stato,{drive:0,artOn:true,...inputs});
  const run=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'test',caseId:doc.id},'owner',0,'first',doc);
  if(!run.state)throw Error(run.reason);
  return ventilate(applySessionEdit(run.state,{drive:inputs.drive??0},run.clock),settings);
}
export const result=run=>run.state.cardioPulmonary.variation?.indices;
export function compareFluid(profile){
  const start=advance(startIndices(profile,{},{},100),60);
  const control=advance(start,300),loaded=challenge(start);
  const gain=100*(loaded.state.diseaseStatus.sv/control.state.diseaseStatus.sv-1);
  return {profile,baseline:result(start).ppv,control:result(control).ppv,loaded:result(loaded).ppv,gain};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.table([['hemorrhage'],['sepsis'],['cardiogenic-right'],['hf-congestion'],['hemorrhage',{vt:420}],
    ['hemorrhage',{mode:'NIV-ST'}],['hemorrhage',{}, {drive:12}],['hemorrhage',{f:32}]].map(args=>{
    const run=advance(startIndices(...args),60);
    const {ppv,svv,blocked,flags}=result(run);
    const m=run.state.cardioPulmonary.mechanics;
    return {profile:args[0],vt:m.tidalVolume.toFixed(0),rr:m.rr,effort:m.effectiveDrive,
      ppv:ppv?.toFixed(1),svv:svv?.toFixed(1),limits:(blocked??flags).join(',')};
  }));
  console.table(["hemorrhage","cardiogenic-right","hf-congestion"].map(compareFluid));
}
