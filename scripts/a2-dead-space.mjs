// Synthetic NIV sensitivity analysis. Inputs are effective volumes, not mask sizes.
import {cohort,support,sample} from './a2-copd.mjs';
import {advance} from './copd-response.mjs';

export function withMaskVolume(run,nivMaskMl){
  const state=run.state;
  return {...run,state:{...state,cardioPulmonary:{...state.cardioPulmonary,nivMaskMl}}};
}

export function experiment(vd,ml,secondary=false){
  const initial=secondary?cohort(vd,61.4,7.31):cohort(vd);
  const run=advance(withMaskVolume(support(initial,12),ml),secondary?3600:7200);
  const {co2,pH,rr,vt,spo2,signal}=sample(run);
  const budget=run.state.cardioPulmonary.mechanics.ventilationBudget;
  const flows=Object.fromEntries(Object.entries(budget).map(([k,v])=>[k,+v.toFixed(3)]));
  return {min:secondary?60:120,vd,ml,co2,pH,rr,vt,spo2,signal,...flows};
}

if(import.meta.main){
  for(const secondary of [false,true]){
    console.table([25,45].flatMap(vd=>(vd===45?[0,30,35,40,45,50,55,60]:[0,30,60]).map(ml=>experiment(vd,ml,secondary))));
  }
}
