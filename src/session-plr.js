// Educational, time-limited passive leg raise. No drug or fluid ledger entries.
import '../public/physiology-core.js';
import {conventionalTherapyEffects} from './session-therapy.js';
import {physiologyPatient} from './session-eligibility.js';

const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(id);
const duration=60, recovery=45;
function sample(state){
  const {hemo,cardioPulmonary:cp}=state;
  const {co,sv}=globalThis.SimtactPhysiology.deriveHemodynamics(hemo.inputs,hemo.autonomic,
    conventionalTherapyEffects(state,hemo),cp.circulation);
  return {co,sv};
}
// Flag changes that can obscure interpretation. This is not a stability test.
function context(state){
  return JSON.stringify([state.disease?.generation,state.disease?.source,state.therapy?.journal?.length,
    state.vlink!==false&&state.vent?.on?state.vent:null,state.airwaySettings,state.hemo?.inputs,
    state.scenario?.override?.values]);
}
function withTest(state,plr){
  return {...state,cardioPulmonary:{...state.cardioPulmonary,plr}};
}
export function issuePlr(state,clock,action){
  const {id,type,run,reference}=action;
  if(!['plr-start','plr-stop'].includes(type)||!valid(id)||!valid(run)||!(reference===null||valid(reference))||
    Object.keys(action).some(k=>!['id','type','run','reference'].includes(k)))return {reason:'invalid'};
  if(!clock||clock.run!==run)return {reason:'stale'};
  const cp=state.cardioPulmonary;
  if(!physiologyPatient(state)||state.resus||state.hemoHandoff||!state.hemo?.autonomic||
    cp?.version!==1||!cp.circulation||state.scenario&&state.scenario.status!=='running')return {reason:'unavailable'};
  const old=cp.plr;
  if(old&&(old.id===id||old.stopId===id))return {duplicate:true};
  if(reference!==(old?.id??null))return {reason:'stale'};
  if(type==='plr-stop'){
    if(old?.phase!=='raise')return {reason:'unavailable'};
    return {state:withTest(state,{...old,phase:'return',stopId:id,lowered:old.elapsed}),clock};
  }
  if(old&&old.phase!=='done'||state.scenario?.override||!(cp.perfusion>0))return {reason:'unavailable'};
  const baseline=sample(state);
  if(!(baseline.co>0&&baseline.sv>0))return {reason:'unavailable'};
  return {state:withTest(state,{id,phase:'raise',elapsed:0,baseline,current:baseline,
    peak:null,shift:0,context:context(state),changed:false}),clock};
}

// Smooth change in posture, expressed as percentage points of nominal blood
// volume. Clock suspension freezes both the manoeuvre and the circulation.
export function advancePlr(state,seconds){
  const p=state.cardioPulmonary?.plr;
  if(!p||p.phase==='done')return state;
  const elapsed=p.elapsed+seconds;
  const raising=p.phase==='raise';
  const shift=p.shift+((raising?6:0)-p.shift)*-Math.expm1(-seconds/(raising?7:4));
  return withTest(state,{...p,elapsed,shift});
}
export function measurePlr(state){
  const p=state.cardioPulmonary?.plr;
  if(!p||p.phase==='done')return state;
  const current=sample(state);
  const next={...p,current,changed:p.changed||p.context!==context(state)};
  if(p.phase==='raise'){
    if(!p.peak||current.co>p.peak.co)next.peak={...current,at:p.elapsed};
    if(p.elapsed>=duration)Object.assign(next,{phase:'return',lowered:p.elapsed});
  }else if(p.elapsed-p.lowered>=recovery)Object.assign(next,{phase:'done',shift:0});
  return withTest(state,next);
}
