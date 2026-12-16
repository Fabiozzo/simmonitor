// Offline synthetic benchmark against aggregate observations, not patient guidance.
import {start,advance,mask} from './copd-response.mjs';
import {issueScenario} from '../src/session-scenario.js';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';
import {issueAirwaySettings} from '../src/session-airway.js';

export function cohort(vd=45,paco2=72.2,ph=7.29){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd');
  const {patient}=doc.diseaseScenario;
  patient.respiration.variability=false;
  Object.assign(patient.metabolism,{paco2,bicarbonate:0.0307*paco2*10**(ph-6.1)});
  Object.assign(doc.fasi[0].stato,{rr:28,spo2:92,lVd:vd});
  return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'cohort',caseId:doc.id},'owner',0,'first',doc);
}

export function support(run,dps,fio2=22,mode='NIV'){
  const vent=validatedVentilator({mode,on:true,peep:5,dps,fio2,h:174,sex:'m'});
  return {...run,state:setIntegratedVentilator(run.state,vent)};
}

export function sample({state:s}){
  const {mechanics:m,muscles:f,gas:g}=s.cardioPulmonary;
  const n=x=>Number.isFinite(x)?+x.toFixed(3):null;
  return {t:s.scenario.elapsed/60,rr:s.rr,spo2:s.spo2,pH:n(s.metabolism.acidBase.ph),
    co2:n(g.paco2*0.133322368),o2:n(g.pao2*0.133322368),vt:n(m?.tidalVolume/m?.pbw),
    va:n(m?.alveolarVentilation),peepi:n(m?.autoPeep),load:n(f?.load),reserve:n(f?.reserve),
    trapped:n(m?.autoPeep*m?.compliance),wasted:n(m?.deadSpace),signal:s.pulseOxUsable};
}

export function oxygen({state,clock},fio2=22){
  const off=state.vent?.on?setIntegratedVentilator(state,{...state.vent,on:false}):state;
  return issueAirwaySettings(off,clock,{settings:{fio2:fio2/100}});
}

export function trajectory(run,minutes){
  let previous=0;
  return minutes.map(minute=>{
    run=advance(run,60*(minute-previous));
    previous=minute;
    return sample(run);
  });
}

if(import.meta.main){
  const reference=cohort();
  console.table(trajectory(support(reference,12),[0,1,5,15,30,60,120]));
  console.table([25,35,40,45,50].map(vd=>({vd,...sample(advance(support(cohort(vd),12),7200))})));
  console.table(trajectory(support(cohort(45,61.4,7.31),12),[0,60]));
  const base=advance(start(),120);
  const stable=advance(support(base,10,30),480);
  const rows=[];
  for(const [name,run] of Object.entries({oxygen:oxygen(base,30),weak:support(base,4,30),
      niv:support(base,10,30),leak:mask(stable,true),off:oxygen(stable,30),continued:stable})){
    const after=advance(run,300);
    rows.push({name,...sample(after)});
    if(name==='off')rows.push({name:'restart',...sample(advance(support(after,10,30),300))});
  }
  console.table(rows);
}
