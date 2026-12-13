import {pathToFileURL} from 'node:url';
import {startEdema,support} from './edema-response.mjs';
import {advance} from './copd-response.mjs';
import {apply} from './nitrate-response.mjs';
import {cardiacDemandIncrement} from '../src/session-metabolism.js';

// Synthetic regression inputs, not presets for the operator.
export const nor={type:'start',drug:'norepinephrine',id:'nor',dose:0.1,unit:'mcg/kg/min',route:'iv'};
export const dob={...nor,drug:'dobutamine',id:'dob',dose:5};
export function trial(profile){
  const initial=advance(support(advance(startEdema(profile),60)),60);
  const exposed=apply(apply(initial,nor),dob);
  const step=run=>advance(run,300);
  return {initial,control:step(initial),nor:step(apply(initial,nor)),dob:step(apply(initial,dob)),both:step(exposed)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=[];
  for(const profile of ['scape','hf-congestion','lv-shock']){
    for(const [arm,{state:s}] of Object.entries(trial(profile))){
      const {perfusion,circulation:c}=s.cardioPulmonary;
      const {oxygen:o,lactate}=s.metabolism;
      const r=x=>+x.toFixed(2);
      rows.push({profile,arm,t:s.scenario.elapsed,PA:s.sys+'/'+s.dia,FC:s.hr,CO:r(perfusion),
        SVR:r(s.diseaseStatus.svr),stressed:r(c.stressed),DO2:r(o.do2),VO2:r(o.vo2),
        demand:r(o.demand),extraPct:r(100*cardiacDemandIncrement(s)),lactate:r(lactate.arterial)});
    }
  }
  console.table(rows);
}
