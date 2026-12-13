import '../public/pharmacology-core.js';
import {physiologyPatient} from './session-eligibility.js';

const engine = globalThis.SimtactPharmacology;
const allowedFields = {
  dose:['drug','dose','unit','route','cardiopulmonary','metabolism'],
  start:['drug','dose','unit','route','cardiopulmonary','metabolism'],
  rate:['infusionId','dose','unit'],
  stop:['infusionId'],
  weight:['weight'],
  controls:['automaticConduction'],
  clear:[],
};
const administration = new Set(['dose','start']);
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);

export function requiresIntegratedTherapy(action) {
  return administration.has(action?.type) && (engine.isNeuroRespiratoryDrug(action.drug) || ['nitroglycerin','norepinephrine','dobutamine'].includes(action.drug));
}

export function issueTherapy(state,clock,action,activate) {
  if (!action || !validId(action.id) || typeof action.type!=='string' || !Object.hasOwn(allowedFields,action.type) ||
      !Object.keys(action).every(key=>key==='type' || key==='id' || key==='run' || allowedFields[action.type].includes(key)) ||
      (action.cardiopulmonary!==undefined && typeof action.cardiopulmonary!=='boolean') ||
      (action.metabolism!==undefined && typeof action.metabolism!=='boolean') ||
      (action.run!==undefined && !validId(action.run))) return {reason:'invalid'};
  if (!physiologyPatient(state)) return {reason:'unavailable'};
  if (action.run!==undefined && action.run!==clock?.run) return {reason:'stale'};

  const {run,cardiopulmonary,metabolism,...command} = action;
  const current = state.therapy ?? engine.initializeTherapy();
  if (!current.journal.some(entry=>entry.id===action.id) && !engine.canAppend(current,action.type)) {
    return {reason:'capacity'};
  }
  const therapy = engine.applyTherapy(current,command);
  if (!therapy) return {reason:'invalid'};
  // A replay of the first command can arrive without a run after it already acquired the clock.
  if (therapy===current) return {duplicate:true};
  if (action.run!==clock?.run) return {reason:'stale'};
  if (administration.has(action.type) && !clock) {
    const started = activate?.() ?? {reason:'unavailable'};
    if (started.reason) return started;
    return {...started,state:{...started.state,therapy},acquired:true};
  }
  return {state:{...state,therapy},clock};
}

export function advanceTherapy(state,seconds,perfusion) {
  if (!state.therapy || seconds<=0) return state;
  let therapy=state.therapy;
  for (let elapsed=0;elapsed<seconds;elapsed+=0.5) {
    therapy=engine.stepTherapy(therapy,Math.min(0.5,seconds-elapsed),{perfusion});
  }
  return therapy ? {...state,therapy} : state;
}

export function sympatheticReserve(state,hemo=state.hemo) {
  const substrate = state.resus?.substrate ?? hemo?.autonomic?.drivers ?? hemo?.paused?.drivers ?? hemo?.inputs;
  const {volume=100,contractility=100} = substrate ?? {};
  // Both hypovolaemia and ventricular dysfunction limit catecholamine support.
  const substrateReserve = Math.max(0,Math.min(1,(volume-30)/70,(contractility-20)/80));
  return substrateReserve*(hemo?.reserve??100)/100;
}

export function therapyEffects(state,intrinsicRate=state.therapyElectrical?.hr ?? state.hr) {
  if (!state.therapy) return undefined;
  return engine.deriveTherapy(state.therapy,{rhythm:state.rhythm,intrinsicRate,
    paceElectrical:state.rhythm==='paced' || !!state.resusPacing?.electrical,
    pumpFunction:state.resus?.substrate?.contractility,sympatheticReserve:sympatheticReserve(state)});
}

export function conventionalTherapyEffects(state,hemo,withoutSupport=false) {
  const rate = hemo.autonomic?.drivers.hr ?? hemo.inputs.hr;
  return engine.deriveConventionalTherapy(state.therapy,rate,{sympatheticReserve:sympatheticReserve(state,hemo),
    pumpFunction:hemo.autonomic?.drivers.contractility??hemo.inputs.contractility,withoutSupport});
}

export function resuscitationElectricalProjection(state,effects) {
  if (!effects || ['vf','asys','paced'].includes(state.rhythm)) return state;
  const intrinsicRate = state.therapyElectrical?.hr ?? state.hr;
  const conduction = ['bav2a','bav2b'].includes(state.rhythm) ? effects.conduction : Math.min(0,effects.conduction);
  const hr = Math.round(Math.max(0,Math.min(300,intrinsicRate+effects.chronotropy+intrinsicRate*conduction)));
  if (hr===intrinsicRate && !state.therapyElectrical) return state;
  return {...state,hr,therapyElectrical:{hr:intrinsicRate}};
}
