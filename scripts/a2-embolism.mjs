// A2.5a: matched pulmonary embolism challenges. Synthetic inputs, not treatment guidance.
import {issueDisease} from '../src/session-physiology.js';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';
import {advance} from './copd-response.mjs';
import {oxygen} from './a2-copd.mjs';

const patient={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:90,sys:117,dia:75,rr:20,spo2:96,etco2:34,
  temp10:370,vlink:true,drive:20,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
export function startEmbolism(severity='moderate',profile='pulmonary-embolism'){
  const run=issueDisease(structuredClone(patient),null,{type:'start',config:{profile,severity}},'owner',0,'embolic');
  if(!run.state||!run.clock)throw Error('Admission failed: '+run.reason);
  return run;
}
export function relieve(run,remaining=0){
  const {state,clock}=run;
  const next=issueDisease(state,clock,{type:'intervene',run:clock.run,generation:state.disease.generation,
    action:{type:'relieve',remaining}},'owner',clock.at);
  if(!next.state)throw Error('Relief failed: '+next.reason);
  return next;
}
export function pressure(run,peep,ps=0){
  const vent=validatedVentilator({mode:'NIV',on:true,peep,dps:ps,fio2:40,h:174,sex:'m'});
  return {...run,state:setIntegratedVentilator(run.state,vent)};
}
const n=x=>Number.isFinite(x)?+x.toFixed(4):null;
export function sample(run,profile,severity,branch,seconds){
  const s=run.state,cp=s.cardioPulmonary,m=cp.mechanics,g=cp.gas;
  return {profile,severity,branch,seconds,source:s.disease.source,rr:s.rr,hr:s.hr,sys:s.sys,dia:s.dia,
    map:n(s.dia+(s.sys-s.dia)/3),co:n(cp.perfusion),pao2:n(g.pao2*0.133322368),
    paco2:n(g.paco2*0.133322368),etco2:n(g.etco2*0.133322368),
    gap:n((g.paco2-g.etco2)*0.133322368),ph:n(s.metabolism.acidBase.ph),
    lactate:n(s.metabolism.lactate.arterial),vd:n(m.alveolarDeadSpace),lowVq:n(m.lowVq),
    shunt:n(m.shunt),va:n(m.alveolarVentilation),ve:n(m.minuteVentilation),
    increment:n(cp.embolicDrive?.increment),rvAfterload:n(cp.circulation.rvAfterload),
    venousPressure:n(cp.circulation.venousPressure),obstruction:n(s.hemo.autonomic.drivers.obstruction)};
}
export function embolismMatrix(){
  const rows=[];
  for(const severity of ['mild','moderate','severe']){
    const profile='pulmonary-embolism';
    const common=advance(startEmbolism(severity),60);
    const arms={air:common,oxygen40:oxygen(common,40),cpap:pressure(common,8),
      highPressure:pressure(common,16,8),partial:relieve(common,0.25),complete:relieve(common,0)};
    for(const [branch,initial] of Object.entries(arms)){
      let run=initial,previous=0;
      for(const seconds of [5,30,60,300,900]){
        run=advance(run,seconds-previous);
        rows.push(sample(run,profile,severity,branch,seconds));
        previous=seconds;
      }
    }
  }
  const right=advance(startEmbolism('severe','cardiogenic-right'),60);
  for(const seconds of [5,30,60,300,900]){
    rows.push(sample(advance(right,seconds),'cardiogenic-right','severe','air',seconds));
  }
  return rows;
}
if(import.meta.main){
  const rows=embolismMatrix();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.table(rows.filter(r=>r.seconds===900));
}
