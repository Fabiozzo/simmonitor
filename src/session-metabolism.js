import '../public/metabolism-core.js';
import '../public/physiology-core.js';
import {conventionalTherapyEffects} from './session-therapy.js';
import '../public/pharmacology-core.js';
import {diseaseModifiers} from './session-disease.js';
import {healthyPhase,managedScenario,physiologyPatient} from './session-eligibility.js';

const metabolism = globalThis.SimtactMetabolism;
const pharmacology = globalThis.SimtactPharmacology;
const initialSettings = ['bicarbonate','paco2','lactate'];

export function hasMetabolism(state) {
  return state?.cardioPulmonary?.metabolic===true && state.metabolism?.version===1;
}

export function issueMetabolicSettings(state,clock,action) {
  if (!physiologyPatient(state)) return {reason:'unavailable'};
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
    } else if (Object.hasOwn(metabolism.bloodChemistryLimits,key)) {
      if (!metabolism.validBloodChemistry(key,value)) return {reason:'invalid'};
    } else if (!Object.hasOwn(cleaned,key) || cleaned[key]!==value ||
        (value===null && key!=='paco2')) return {reason:'invalid'};
  }
  return {state:{...state,metabolismSettings:settings},clock};
}

export function effectiveMetabolicMechanics(state,mechanics) {
  if (!state.metabolismSettings?.airwayObstructed) return mechanics;
  const {ventilationBudget,...openAirway}=mechanics;
  return {...openAirway,source:'apnea',rr:0,tidalVolume:0,minuteVentilation:0,alveolarVentilation:0,deadSpace:1};
}

// Estimate only the extra metabolic load due to the two active agents.
// Keep other drugs, reflex responses and filling fixed for both projections.
// This comparison never advances a second patient or changes oxygen stores.
export function cardiacDemandIncrement(state){
  const {hemo,therapy,cardioPulmonary}=state;
  if(state.resus||!hemo?.autonomic||!therapy||
     !['norepinephrine','dobutamine'].some(id=>therapy.compartments?.[id]?.effect>0))return 0;
  const engine=globalThis.SimtactPhysiology;
  function work(withoutSupport){
    const effects=conventionalTherapyEffects(state,hemo,withoutSupport);
    const {hr,sys}=engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,effects,cardioPulmonary?.circulation);
    const pump=engine.effectiveContractility(hemo.autonomic,effects);
    return 0.65*hr*sys/(75*120)+0.35*pump/100;
  }
  return Math.min(0.18,0.10*Math.max(0,work(false)-work(true)));
}

function metabolicContext(state,mechanics,perfusion) {
  const {airwayObstructed} = state.metabolismSettings ?? {};
  const therapy = state.therapy && pharmacology.therapySummary(state.therapy);
  const adrenergic = therapy?.active.find(({drug})=>drug==='epinephrine')?.intensity ?? 0;
  const baselineHemoglobin = metabolism.cleanSettings(state.metabolismSettings).hemoglobin;
  const {microcirculation,oxygenUse,clearance,demand,stress,hemoglobin,leftCongestion} =
    diseaseModifiers(state,{hemoglobin:baselineHemoglobin}) ?? {};
  // Relative cost of spontaneous effort above quiet breathing. Do not
  // debit oxygen from the stores twice: the transport model limits uptake.
  // Replace, rather than stack, the previous effort-based metabolic cost.
  // A pressure-time proxy contributes above the nominal resting burden;
  // oxygen delivery still limits actual uptake in the metabolism engine.
  const load=mechanics?.workProxy?.pressureTimeLoad;
  const extraDemand=leftCongestion==null||state.resus||mechanics?.source==='apnea'?0:
    Number.isFinite(load)?Math.min(0.20,0.022*Math.max(0,load-2)):
      Math.min(0.20,0.025*Math.max(0,(mechanics?.muscleSwing??0)-1));
  return {settings:state.metabolismSettings,mechanics,perfusion,
    weight:therapy?.weight ?? mechanics?.pbw,
    temperature:Number.isFinite(state.temp10) ? state.temp10/10 : undefined,
    apneicFio2:inspiredOxygen(state,mechanics),
    airwayObstructed,effects:{adrenergic,tissuePerfusion:microcirculation,oxygenUtilization:oxygenUse,
      extractionOverlap:state.disease?.config.sepsisModel===2&&state.disease.config.clinicalRefinement===1,
      clearanceMultiplier:clearance,demandMultiplier:(demand??1)+extraDemand+cardiacDemandIncrement(state),lactateStress:stress,
      hemoglobinDelta:hemoglobin==null ? undefined : hemoglobin-baselineHemoglobin}};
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
  if (hasMetabolism(state) && !reset) return state.disease ? upgradeSessionMetabolism(state) : state;
  const previous = !reset && (state.disease||managedScenario(state)) && state.metabolism?.version===1 ? state.metabolism : null;
  const initialized = previous ?? metabolism.initializeMetabolism({gas:state.cardioPulmonary.gas,
    ...metabolicContext(state,mechanics,perfusion),co2Model:healthyPhase(state)?2:undefined,
    modelVersion:state.disease?2:undefined});
  const current = {...initialized,elapsed:state.metabolism?.elapsed ?? initialized.elapsed};
  return {...state,metabolism:current,pulseOxUsable:pulseOxUsable(state,perfusion),
    cardioPulmonary:{...state.cardioPulmonary,metabolic:true,gas:current.gas,perfusion}};
}

export function upgradeSessionMetabolism(state) {
  if (!hasMetabolism(state) || state.metabolism.modelVersion===2) return state;
  return {...state,metabolism:metabolism.upgradeMetabolism(state.metabolism)};
}

export function advanceMetabolism(state,mechanics,perfusion,seconds) {
  return metabolism.stepMetabolism(state.metabolism,seconds,metabolicContext(state,mechanics,perfusion));
}

export function pulseOxUsable(state,perfusion) {
  const flow = state.resus ? (state.resus.phase==='rosc' ? state.resus.perfusion.spontaneous : 0) : perfusion;
  return flow>=0.7 && state.sys-state.dia>=10;
}
