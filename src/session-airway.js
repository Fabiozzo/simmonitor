import '../public/pharmacology-core.js';
import {physiologyPatient} from './session-eligibility.js';

const pharmacology = globalThis.SimtactPharmacology;
const controls = {fio2:[0.21,1],pain:[0,1],respiratoryReserve:[0,1],
  bagging:null,airwayObstructed:null};
const neutral = {sedation:0,analgesia:0,respiratoryDepression:0,neuromuscularBlock:0};

export function issueAirwaySettings(state,clock,action) {
  if (!physiologyPatient(state)) return {reason:'unavailable'};
  const patch = action?.settings;
  if (!patch || typeof patch!=='object' || Array.isArray(patch) || Object.keys(action).length!==1 ||
      !Object.keys(patch).length) return {reason:'invalid'};
  for (const [key,value] of Object.entries(patch)) {
    if (!Object.hasOwn(controls,key)) return {reason:'invalid'};
    const range = controls[key];
    if (range ? !Number.isFinite(value)||value<range[0]||value>range[1] : typeof value!=='boolean') {
      return {reason:'invalid'};
    }
  }
  // Keep the 2.24 obstruction field as the sole authority on airway patency.
  const {airwayObstructed,...inputs} = patch;
  const airwaySettings = {...state.airwaySettings,...inputs};
  const metabolismSettings = airwayObstructed===undefined ? state.metabolismSettings
    : {...state.metabolismSettings,airwayObstructed};
  return {state:{...state,airwaySettings,
    ...(metabolismSettings ? {metabolismSettings} : {})},clock};
}

export function respiratoryInputs(state,arrest) {
  const {pain=0,respiratoryReserve,fio2,bagging} = state.airwaySettings ?? {};
  const effects = state.therapy ? pharmacology.deriveNeuroRespiratory(state.therapy) : neutral;
  const {sedation,...respiratoryEffects} = effects;
  // Combine loss of central respiratory drive with the remaining drug-adjusted
  // activity. The same signal limits spontaneous rate and tidal contribution.
  const inhibition=Math.max(0,Math.min(1,((state.disease?.response?.impairment??0)-0.75)/0.25));
  if(inhibition>0)respiratoryEffects.respiratoryDepression+=
    (1-respiratoryEffects.respiratoryDepression)*0.55*inhibition;
  // The PK/PD central depression already includes respiratory drug effects.
  // It can be independent of hypnosis, so sedation is not multiplied again.
  return {pain,sedation,...respiratoryEffects,options:{respiratoryEffects,
    painDrive:arrest?0:12*pain,respiratoryReserve,fio2,bagging,describeSpontaneous:true}};
}

export function describeNeurology(state,inputs,mechanics,spontaneousVentilation) {
  const {pain,sedation,analgesia,respiratoryDepression,neuromuscularBlock} = inputs;
  const arrest = state.resus && state.resus.phase!=='rosc';
  const impairment=state.disease?.response?.impairment??0;
  const consciousness = arrest ? 'arrest' : sedation>=0.65||impairment>=0.8 ? 'unresponsive'
    : impairment>=0.35 ? 'obtunded' : sedation>=0.22 ? 'reduced' : 'awake';
  const airwayPatent = !state.metabolismSettings?.airwayObstructed;
  return {consciousness,sedation,analgesia,respiratoryDepression,pain,perceivedPain:pain*(1-analgesia),
    muscleStrength:1-neuromuscularBlock,centralDrive:mechanics.drive,
    spontaneousVentilation:airwayPatent?spontaneousVentilation:0,
    ventilationSource:mechanics.source,airwayPatent};
}
