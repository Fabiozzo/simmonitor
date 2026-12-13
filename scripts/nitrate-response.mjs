// Synthetic test input only. This is not a prescribing model.
import {pathToFileURL} from 'node:url';
import {startEdema,support} from './edema-response.mjs';
import {advance} from './copd-response.mjs';
import {issueTherapy} from '../src/session-physiology.js';

export const infusion={id:'ntg',type:'start',drug:'nitroglycerin',route:'iv',unit:'mcg/min',dose:60};
export function apply(run,action){
  const next=issueTherapy(run.state,run.clock,{run:run.clock.run,...action});
  if(!next.state)throw Error(next.reason??'therapy command failed');
  return next;
}
export function compare(profile){
  const initial=advance(support(advance(startEdema(profile),60)),60);
  const started=apply(initial,infusion);
  const control=advance(initial,300);
  const treated=advance(started,300);
  const stopped=apply(treated,{type:'stop',id:'off',infusionId:infusion.id});
  return {initial,control,treated,continued:advance(treated,600),withdrawn:advance(stopped,600)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=[];
  for(const profile of ['scape','hf-congestion','lv-shock']){
    for(const [stage,{state:s}] of Object.entries(compare(profile))){
      const {circulation:c,perfusion,gas}=s.cardioPulmonary;
      const n=x=>+x.toFixed(2);
      rows.push({profile,stage,min:s.scenario.elapsed/60,PA:s.sys+'/'+s.dia,FC:s.hr,CO:n(perfusion),
        total:n(c.stressed+c.unstressed),stressed:n(c.stressed),afterload:n(c.lvAfterload),
        congestion:n(s.disease.congestion),PaO2:n(gas.pao2*0.133322368),
        intensity:n(globalThis.SimtactPharmacology.therapySummary(s.therapy).active.find(x=>x.drug==='nitroglycerin')?.intensity??0)});
    }
  }
  console.table(rows);
}
