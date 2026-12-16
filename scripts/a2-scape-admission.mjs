// Matched synthetic courses from a single admission. No clinical dosing guidance.
import {initial,arm,read} from './a2-edema.mjs';
import {advance} from './copd-response.mjs';

export function admission(variability=false){
  let run=initial('scape');
  run.state.airwaySettings.variability=variability;
  return [0,0.5,5,30,60,120,300,600].map(seconds=>{
    run=advance(run,seconds-run.state.scenario.elapsed);
    const {sbp,co,hr}=read(run);
    return {seconds,sbp,dbp:run.state.dia,hr,co};
  });
}

export function challenge(delay){
  const base=advance(initial('scape'),delay);
  return Object.entries({air:null,oxygen:{peep:null},mask:{peep:0,ps:0},cpap:{ps:0},niv:{},combined:{ntg:60}}).map(([armName,settings])=>{
    let run=settings?arm(base,settings):base;
    const first=advance(run,60);
    const {sbp,co,lv,o2}=read(advance(first,240));
    return {delay,armName,sbp60:first.state.sys,sbp300:sbp,co,lv,o2};
  });
}
if(import.meta.main){
  for(const variable of [false,true])console.table(admission(variable));
  console.table([0,60].flatMap(challenge));
}
