// A2.8: synthetic comparison only, not a patient treatment protocol.
import {startSepsis,pressor,inotrope,fluid,control,sample} from './a2-sepsis.mjs';
import {action} from './a2-hemorrhage.mjs';
import {advance} from './copd-response.mjs';
import {diseaseModifiers} from '../src/session-disease.js';
export function startMixed(profile,severity='moderate'){
  return startSepsis('vasoplegic','moderate',true,{mixedWith:profile,mixedSeverity:severity});
}
export function secondaryControl(run){
  const profile=run.state.disease.secondary.config.profile;
  return profile==='hemorrhage'?action(run,{type:'control'}):
    profile==='pulmonary-embolism'?action(run,{type:'relieve',remaining:0}):run;
}
const n=x=>Number.isFinite(x)?+x.toFixed(5):null;
export function mixedSample(run,profile,branch,seconds){
  const s=run.state,d=s.disease,sec=d.secondary,l=sec?.hemorrhage,m=diseaseModifiers(s),o=s.metabolism.oxygen;
  return {...sample(run,profile,branch,seconds),secondarySource:sec?.source??null,
    mixedReserve:n(d.mixedReserve??1),effectiveReserve:n(m.reserve),hb:n(o.hb),
    pump:n(m.contractility),svrOffset:n(m.svr),obstruction:n(m.obstruction),shunt:n(m.shunt),
    bloodLoss:n(l?.bloodLoss??0),redCellMass:n(l?.redCellMass??0),removedHbMass:n(l?.removedHbMass??0),
    productHbMass:n(l?.productHbMass??0),productVolume:n(l?.productVolume??0),refill:n(l?.refill??0),
    nativeLeak:n(d.septic.leak),rvLoad:n(s.cardioPulmonary.circulation.rvVascularLoad??0)};
}
export function mixedMatrix(){
  const rows=[];
  for(const profile of ['hemorrhage','cardiogenic-left','pulmonary-embolism']){
    const common=advance(startMixed(profile),60);
    const support=inotrope(pressor(fluid(common)));
    const first=control(common),second=secondaryControl(common);
    const combined=secondaryControl(control(support));
    const arms={untreated:common,fluid:fluid(common),pressor:pressor(common),inotrope:inotrope(common),
      support,primaryControl:first,secondaryControl:second,combined};
    if(profile==='hemorrhage')arms.blood=action(second,{type:'transfuse',product:'rbc',ml:600,id:'mixed-rbc'});
    for(const [branch,initial] of Object.entries(arms)){
      let run=initial,previous=0;
      for(const seconds of [5,60,300,900,1800]){
        run=advance(run,seconds-previous);rows.push(mixedSample(run,profile,branch,seconds));previous=seconds;
      }
    }
  }
  let pure=advance(startSepsis('vasoplegic','moderate'),60),previous=0;
  for(const seconds of [5,60,300,900,1800]){
    pure=advance(pure,seconds-previous);rows.push(mixedSample(pure,'pure-sepsis','untreated',seconds));previous=seconds;
  }
  return rows;
}
if(import.meta.main){
  const rows=mixedMatrix();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.table(rows.filter(x=>x.seconds===1800));
}
