import {pathToFileURL} from 'node:url';
import {prepared} from './fluid-response.mjs';
import {issueTherapy} from '../src/session-physiology.js';
import {advance} from './copd-response.mjs';

function apply({state,clock},action){
  const next=issueTherapy(state,clock,{...action,run:clock.run},clock.owner,clock.at);
  if(!next.state)throw Error(next.reason??'PLR command failed');
  return next;
}
export const lift=(run,id='raise')=>apply(run,{type:'plr-start',id,reference:run.state.cardioPulmonary.plr?.id??null});
export const lower=(run,id='lower')=>apply(run,{type:'plr-stop',id,reference:run.state.cardioPulmonary.plr.id});
export const reading=run=>run.state.cardioPulmonary.plr;
export function trial(profile){
  const start=prepared(profile);
  const raised=advance(lift(start),60);
  const finished=advance(raised,45);
  const p=reading(finished);
  const controlPeak=advance(start,p.peak.at).state.diseaseStatus;
  const controlEnd=advance(start,105).state.diseaseStatus;
  return {start,raised,finished,controlPeak,controlEnd};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const delta=(a,b)=>+(100*(b/a-1)).toFixed(2);
  console.table(['hemorrhage','sepsis','cardiogenic-right','hf-congestion','lv-shock','scape'].map(profile=>{
    const {finished,controlPeak,controlEnd}=trial(profile);
    const {baseline,peak,current}=reading(finished);
    return {profile,at:peak.at,co:baseline.co.toFixed(2),max:peak.co.toFixed(2),
      dCO:delta(baseline.co,peak.co),dSV:delta(baseline.sv,peak.sv),vsControl:delta(controlPeak.co,peak.co),
      end:current.co.toFixed(2),endVsControl:delta(controlEnd.co,current.co)};
  }));
}
