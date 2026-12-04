import '../public/metabolism-core.js';
import '../public/pharmacology-core.js';

const metabolism = globalThis.SimtactMetabolism;
const pharmacology = globalThis.SimtactPharmacology;
const initialSettings = ['bicarbonate','paco2','lactate'];

export function hasMetabolism(state) {
  return state?.cardioPulmonary?.metabolic===true && state.metabolism?.version===1;
}

export function issueMetabolicSettings(state,clock,action) {
  if (state?.pz!=='ADULTO' || state.caseId) return {reason:'unavailable'};
  const patch = action?.settings;
  if (!patch || typeof patch!=='object' || Array.isArray(patch) || Object.keys(action).length!==1 ||
      !Object.keys(patch).length) return {reason:'invalid'};
  if (hasMetabolism(state) && initialSettings.some(key=>Object.hasOwn(patch,key))) return {reason:'initial-only'};

  const settings = {...state.metabolismSettings,...patch};
  const cleaned = metabolism.cleanSettings(settings);
  for (const [key,value] of Object.entries(patch)) {
    if (key==='airwayObstructed') {
      if (typeof value!=='boolean') return {reason:'invalid'};
    } else if (key==='apneicFio2') {
      if (!Number.isFinite(value) || value<0.21 || value>1) return {reason:'invalid'};
    } else if (!Object.hasOwn(cleaned,key) || cleaned[key]!==value ||
        (value===null && key!=='paco2')) return {reason:'invalid'};
  }
  return {state:{...state,metabolismSettings:settings},clock};
}

export function effectiveMetabolicMechanics(state,mechanics) {
  if (!state.metabolismSettings?.airwayObstructed) return mechanics;
  return {...mechanics,source:'apnea',rr:0,tidalVolume:0,minuteVentilation:0,alveolarVentilation:0,deadSpace:1};
}

function metabolicContext(state,mechanics,perfusion) {
  const {airwayObstructed} = state.metabolismSettings ?? {};
  const therapy = state.therapy && pharmacology.therapySummary(state.therapy);
  const adrenergic = therapy?.active.find(({drug})=>drug==='epinephrine')?.intensity ?? 0;
  return {settings:state.metabolismSettings,mechanics,perfusion,
    weight:therapy?.weight ?? mechanics?.pbw,
    temperature:Number.isFinite(state.temp10) ? state.temp10/10 : undefined,
    apneicFio2:inspiredOxygen(state,mechanics),
    airwayObstructed,effects:{adrenergic}};
}

export function inspiredOxygen(state,mechanics) {
  const vent = state.vlink!==false && state.vent?.on ? state.vent : null;
  const ventFio2 = Number.isFinite(vent?.fio2) ? vent.fio2/100 : 0.21;
  const supplied = mechanics?.fio2 ?? ventFio2;
  const ventilating = mechanics ? mechanics.alveolarVentilation>0 : !!vent;
  if (ventilating && !state.metabolismSettings?.airwayObstructed) return supplied;
  return Math.max(supplied,state.metabolismSettings?.apneicFio2??0.21);
}

export function initializeSessionMetabolism(state,mechanics,perfusion,{reset=false}={}) {
  if (hasMetabolism(state) && !reset) return state;
  const initialized = metabolism.initializeMetabolism({gas:state.cardioPulmonary.gas,
    ...metabolicContext(state,mechanics,perfusion)});
  const current = {...initialized,elapsed:state.metabolism?.elapsed ?? initialized.elapsed};
  return {...state,metabolism:current,pulseOxUsable:pulseOxUsable(state,perfusion),
    cardioPulmonary:{...state.cardioPulmonary,metabolic:true,gas:current.gas,perfusion}};
}

export function advanceMetabolism(state,mechanics,perfusion,seconds) {
  return metabolism.stepMetabolism(state.metabolism,seconds,metabolicContext(state,mechanics,perfusion));
}

export function pulseOxUsable(state,perfusion) {
  const flow = state.resus ? (state.resus.phase==='rosc' ? state.resus.perfusion.spontaneous : 0) : perfusion;
  return flow>=0.7 && state.sys-state.dia>=10;
}
