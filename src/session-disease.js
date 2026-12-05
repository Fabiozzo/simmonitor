import '../public/disease-core.js';
import '../public/metabolism-core.js';

const disease = globalThis.SimtactDisease;
const metabolism = globalThis.SimtactMetabolism;
const driverKeys = ['volume','contractility','svr','obstruction'];
const fields = {start:['config'],intervene:['generation','action'],clear:['generation']};

export function diseaseModifiers(state,settings) {
  return state?.disease ? disease.modifiers(state.disease,settings) : null;
}

export function diseaseDrivers(inputs, modifiers) {
  if (!modifiers) return inputs;
  const adjusted = {...inputs};
  for (const key of driverKeys) adjusted[key] += modifiers[key] ?? 0;
  return adjusted;
}

export function diseaseLungInputs(state) {
  const modifiers = diseaseModifiers(state);
  if (!modifiers || (state.vevt==='pnx' && state.disease.config.profile==='tension-pneumothorax')) return null;
  const {complianceMultiplier=1,shunt=0,alveolarDeadSpace=0,thoracicPressure=0} = modifiers;
  if (complianceMultiplier===1 && shunt===0 && alveolarDeadSpace===0 && thoracicPressure===0) return null;
  return {lC:(state.lC??50)*complianceMultiplier,lShunt:(state.lShunt??5)+shunt,
    lVd:(state.lVd??5)+alveolarDeadSpace,thoracicPressure};
}

function retainedCrystalloid(state) {
  const {weight,compartments} = state.therapy ?? {};
  const atEffectSite = compartments?.crystalloid?.effect;
  // The PK pool contains delivered fluid in mL. Reuse its 30% retention and
  // nominal blood volume of 70 mL/kg for dilution only, not for preload again.
  return weight>0 && atEffectSite>0 ? 0.30*atEffectSite/(70*weight) : 0;
}

export function advanceDisease(state,seconds,{hemorrhageFlowFraction}={}) {
  if (!state.disease || seconds<=0) return state;
  return {...state,disease:disease.advance(state.disease,seconds,
    {retainedCrystalloidFraction:retainedCrystalloid(state),hemorrhageFlowFraction})};
}

export function applyDiseaseCommand(state,clock,command,generation) {
  if (!command || typeof command.type!=='string' || !Object.hasOwn(fields,command.type) ||
      !Object.keys(command).every(key=>key==='type'||key==='run'||fields[command.type].includes(key)) ||
      (command.run!==undefined && (typeof command.run!=='string'||command.run.length>64))) return {reason:'invalid'};
  if (state?.pz!=='ADULTO'||state.caseId) return {reason:'unavailable'};
  if (command.run!==clock?.run) return {reason:'stale'};
  if (command.type==='start') {
    if (state.disease || state.resus) return {reason:'active'};
    const config=disease.validateSettings(command.config);
    if (!config) return {reason:'invalid'};
    const hemoglobin = metabolism.cleanSettings(state.metabolismSettings).hemoglobin;
    return {state:{...state,disease:{...disease.initialize(config,{hemoglobin}),generation},diseaseStatus:null},clock};
  }
  if (!state.disease) return {reason:'unavailable'};
  if (typeof command.generation!=='string' || command.generation!==state.disease.generation) return {reason:'stale'};
  if (command.type==='clear') {
    if (state.resus) return {reason:'unavailable'};
    return {state:{...state,disease:null,diseaseStatus:null,diseaseResus:null},clock};
  }
  const requested = command.action;
  if (!requested || typeof requested!=='object' || Array.isArray(requested) ||
      !Object.keys(requested).every(key=>key==='type'||(requested.type==='relieve'&&key==='remaining'))) return {reason:'invalid'};
  const changed = disease.intervene(state.disease,requested);
  return changed && changed!==state.disease ? {state:{...state,disease:changed},clock} : {reason:'unavailable'};
}

export function diseaseResuscitationReference(state,resus) {
  const modifiers=diseaseModifiers(state);
  if (!modifiers) return null;
  const {inputs,autonomic}=state.hemo??{};
  if (inputs && autonomic) {
    // At an abrupt arrest, the existing hemodynamic drivers may still be
    // approaching the disease inputs. Capture the offset actually reached.
    for (const key of driverKeys) {
      if (modifiers[key]!==0) modifiers[key]=autonomic.drivers[key]-inputs[key];
    }
  }
  return {modifiers,substrate:resus.substrate,baseline:resus.baseline,
    thoracicPressure:state.cardioPulmonary?.mechanics?.lungInputs?.thoracicPressure??0};
}

export function resuscitationDiseaseState(state,resus) {
  const original=state.diseaseResus;
  const current=diseaseModifiers(state);
  if (!resus || !original || !current) return resus;
  const {substrate,baseline,modifiers,thoracicPressure}=original;
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const adjust=(key,min,max)=>clamp(substrate[key]+current[key]-modifiers[key],min,max);
  const volume=adjust('volume',30,130), obstruction=adjust('obstruction',0,85), svr=adjust('svr',25,180);
  const filling=value=>value<=100 ? value/100 : 1+0.004*(value-100);
  const pressure=diseaseLungInputs(state)?.thoracicPressure??0;
  const thoracicReturn=value=>Math.max(0.25,1-0.045*value);
  const inotropy=clamp(substrate.contractility+current.contractility-modifiers.contractility,20,150);
  // The baseline already contains the disease at the time of arrest. Only
  // subsequent relative changes affect recovery; apply no absolute penalty again.
  const flowFactor=filling(volume)/filling(substrate.volume)*(100-obstruction)/(100-substrate.obstruction)*
    thoracicReturn(pressure)/thoracicReturn(thoracicPressure)*inotropy/substrate.contractility;
  const dia=baseline.dia*flowFactor*svr/substrate.svr;
  const sys=dia+(baseline.sys-baseline.dia)*flowFactor;
  return {...resus,substrate:{...substrate,volume,obstruction,svr},
    baseline:{...baseline,co:baseline.co*flowFactor,sys,dia}};
}

export function keepDiseaseForPatient(state,next) {
  const diseaseMetabolism=state.metabolism?.modelVersion===2;
  return (state.disease || state.diseaseResus || diseaseMetabolism) && (next.pz!=='ADULTO'||next.caseId)
    ? {...next,disease:null,diseaseStatus:null,diseaseResus:null,...(diseaseMetabolism ? {metabolism:null} : {})} : next;
}

// The case library preserves the opt-in contract for the scenario runtime.
// The 2.25 live runner only executes it in free adult sessions.
export function validCaseDisease(document) {
  const specification=document?.diseaseScenario;
  const phases=Array.isArray(document?.fasi) ? document.fasi : [];
  if (specification===undefined) return phases.every(phase=>phase?.diseaseAction===undefined);
  if (!specification || specification.version!==1 || !['dynamic','hybrid'].includes(specification.mode) ||
      !Object.keys(specification).every(key=>['version','mode','initial'].includes(key))) return false;
  const initial=disease.validateSettings(specification.initial);
  if (!initial) return false;
  const initialSubstrate=disease.initialize(initial);
  return phases.every(phase=>{
    const action=phase?.diseaseAction;
    return action===undefined || specification.mode==='hybrid' && !!disease.intervene(initialSubstrate,action);
  });
}
