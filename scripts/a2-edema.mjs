// Synthetic paired challenges. Experimental inputs, not treatment instructions.
import {startRenal,diuretic} from './renal-response.mjs';
import {support} from './edema-response.mjs';
import {apply,infusion} from './nitrate-response.mjs';
import {advance} from './copd-response.mjs';
import {oxygen} from './a2-copd.mjs';

export const profiles=['pulmonary-edema','scape','hf-congestion','lv-shock'];
export function initial(profile,reserve=100){
  const run=startRenal(reserve,profile);
  run.state.airwaySettings.variability=false;
  return run;
}
export function arm(run,{peep=8,ps=8,fio2=40,ntg=0,loop=false}={}){
  let next=peep===null?oxygen(run,fio2):support(run,peep,ps,fio2);
  if(ntg)next=apply(next,{...infusion,dose:ntg});
  if(loop)next=apply(next,diuretic);
  return next;
}
export function read({state:s}){
  const {circulation:c,gas:g,mechanics:m,perfusion}=s.cardioPulmonary;
  const n=v=>Number.isFinite(v)?+v.toFixed(3):null;
  return {hr:s.hr,rr:s.rr,sbp:s.sys,co:n(perfusion),vr:n(c.venousReturn),lv:n(c.lvAfterload),
    pleural:n(m?.pleuralPressure),recruit:n(m?.recruitment),congestion:n(s.disease.congestion),
    va:n(m?.alveolarVentilation),co2:n(g.paco2*0.133322368),ph:n(s.metabolism.acidBase.ph),
    o2:n(g.pao2*0.133322368),urine:n(s.renal?.urine),signal:s.pulseOxUsable};
}
export const trials={
  oxygen:{peep:null},cpap:{ps:0},niv:{},high:{peep:20},
  nitrate:{ntg:60},diuretic:{loop:true},both:{ntg:60,loop:true}
};
if(import.meta.main){
  for(const profile of profiles){
    const base=initial(profile);
    const rows=[];
    for(const [name,settings] of Object.entries(trials)){
      let run=arm(base,settings);
      for(const t of [1,5,15,60]){
        run=advance(run,60*t-run.state.scenario.elapsed);
        rows.push({profile,name,t,...read(run)});
      }
    }
    if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
    else console.table(rows.filter(r=>r.t===60));
  }
}

// Separate the admission transient from the incremental nitrate response.
export function delayedScape(){
  const start=initial('scape');
  const common=advance(start,60);
  const rows=[];
  for(const ntg of [0,60,120]){
    let run=arm(common,{ntg});
    for(const seconds of [30,60,300,900]){
      run=advance(run,60+seconds-run.state.scenario.elapsed);
      rows.push({ntg,seconds,...read(run)});
    }
  }
  return {admission:read(start),baseline:read(common),rows};
}
if(import.meta.main&&!process.argv.includes('--json')){
  const {admission,baseline,rows}=delayedScape();
  console.log('SCAPE SBP at 0 and 60 s',admission.sbp,baseline.sbp);
  console.table(rows);
}
