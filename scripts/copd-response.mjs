// Offline regression fixtures for the session engine. Only ventilator settings
// and the mask event are changed after the common spontaneous breathing period.
import '../public/scenario-examples.js';
import {issueScenario} from '../src/session-scenario.js';
import {applySessionEdit,tickPhysiology} from '../src/session-physiology.js';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';

export function start({autoPea=false,variability=false}={}){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd');
  // Keep published baseline tables repeatable with modulation disabled.
  doc.diseaseScenario.patient.respiration.variability=variability;
  if(autoPea)doc.diseaseScenario.initial.autoPea=true;
  return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'test',caseId:doc.id},'owner',0,'first',doc);
}

export function advance(session,seconds){
  for(let i=0;i<seconds*2;i++){
    session=tickPhysiology(session.state,session.clock,'owner',session.clock.at+500);
  }
  return session;
}

export function assist(session,dps,mode='NIV'){
  const vent=validatedVentilator({mode,on:true,peep:5,dps,fio2:30,h:174,sex:'m'});
  return {...session,state:setIntegratedVentilator(session.state,vent)};
}

export function mask(session,leak){
  return applySessionEdit(session.state,{vevt:leak?'perdita':''},session.clock);
}

function row({state},name){
  const {mechanics:m,muscles:f,gas:g}=state.cardioPulmonary;
  const n=value=>Number(value.toFixed(2));
  return {test:name,min:n(state.scenario.elapsed/60),rr:state.rr,vt_ml:n(m.tidalVolume),
    va_L_min:n(m.alveolarVentilation),autoPEEP:n(m.autoPeep),load:n(f.load),reserve_pct:n(100*f.reserve),
    PaCO2_kPa:n(g.paco2*0.133322368),PaO2_kPa:n(g.pao2*0.133322368),pH:n(state.metabolism.acidBase.ph),
    SaO2_pct:n(g.sao2),hr:state.hr,sys:state.sys,dia:state.dia,alertness:state.neurology.consciousness,phase:state.resus?.phase??'—'};
}

if(import.meta.main){
  const initial=advance(start(),120);
  const rows=[row(initial,'baseline')];
  for(const [name,dps] of [['unassisted',0],['lower',4],['higher',10],['leak',10],['restored',10]]){
    let session=dps?assist(initial,dps):initial;
    for(const min of [5,10,15,20,30]){
      session=advance(session,60*min-session.state.scenario.elapsed);
      rows.push(row(session,name));
      if(min===10&&['leak','restored'].includes(name))session=mask(session,true);
      if(min===15&&name==='restored')session=mask(session,false);
    }
  }
  const critical=advance(start({autoPea:true}),600);
  rows.push(row(critical,'common'));
  for(const [name,trial] of [['no change',critical],['assisted',assist(critical,10)]]){
    let s=trial;
    for(const seconds of [120,60,180]){
      s=advance(s,seconds);
      rows.push(row(s,name));
    }
  }
  console.table(rows);
}
