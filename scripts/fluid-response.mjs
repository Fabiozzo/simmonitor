// Paired simulation inputs only. No clinical recommendation.
import {pathToFileURL} from 'node:url';
import {startRenal} from './renal-response.mjs';
import {support} from './edema-response.mjs';
import {advance} from './copd-response.mjs';
import {apply} from './nitrate-response.mjs';
import {issueDisease} from '../src/session-physiology.js';

export function prepared(profile){
  let run=startRenal(100,profile);
  if(profile==='hemorrhage'){
    const {state,clock}=run;
    run=issueDisease(state,clock,{type:'intervene',generation:state.disease.generation,
      run:clock.run,action:{type:'control'}},'owner',clock.at);
  }
  return advance(['hf-congestion','lv-shock','scape'].includes(profile)?support(run):run,180);
}
export function challenge(run,ml=500,id='bag'){
  const infusion=apply(run,{type:'start',drug:'crystalloid',unit:'mL/min',dose:ml/5,route:'iv',id});
  return apply(advance(infusion,300),{type:'stop',infusionId:id,id:'stop-'+id});
}
export function sample({state:s}){
  const {circulation:c,mechanics:m,gas:g}=s.cardioPulmonary;
  const {sv,co,map}=s.diseaseStatus;
  return {sv,co,map,venous:c.venousPressure,gfr:s.renal.gfr,congestion:s.disease.congestion??0,
    compliance:m.compliance,sao2:g.sao2};
}
export function paired(profile){
  const start=prepared(profile);
  return {start,control:advance(start,300),treated:challenge(start)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const profile of ['hemorrhage','copd','sepsis','cardiogenic-right','hf-congestion','lv-shock','scape']){
    const {start,control,treated}=paired(profile);
    const a=sample(control),b=sample(treated);
    console.log(profile,'ΔSV %',+(100*(b.sv/a.sv-1)).toFixed(1),'initial SV',sample(start).sv.toFixed(1));
    console.table([a,b].map(s=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,+v.toFixed(2)]))));
  }
}
