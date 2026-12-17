import '../public/disease-core.js';
import '../public/metabolism-core.js';
import '../public/scenario-core.js';
import {initializeRenal} from './session-renal.js';
import {managedScenario,physiologyPatient} from './session-eligibility.js';

const disease = globalThis.SimtactDisease;
const metabolism = globalThis.SimtactMetabolism;
const driverKeys = ['volume','contractility','svr','obstruction'];
const noDrivers={volume:0,contractility:0,svr:0,obstruction:0};
const fields = {start:['config'],intervene:['generation','action'],clear:['generation']};

export function diseaseModifiers(state,settings) {
  if(!state?.disease)return null;
  const modifiers=disease.modifiers(state.disease,settings);
  if(!disease.leftProfile(state.disease.config.profile))return modifiers;
  // The authored heart rate already includes initial distress. Only its change
  // contributes to sympathetic drive, upstream of the existing baroreflex.
  const {distress,burden}=state.disease;
  return {...modifiers,distressRate:15*(distress-0.65*burden)*modifiers.reserve/100};
}

export function diseaseDrivers(inputs, modifiers) {
  if (!modifiers) return inputs;
  const adjusted = {...inputs};
  for (const key of driverKeys) adjusted[key] += modifiers[key] ?? 0;
  if(modifiers.distressRate)adjusted.hr+=modifiers.distressRate;
  return adjusted;
}

export function diseaseLungInputs(state) {
  if(state.disease?.config.profile==='copd'){
    // Scale obstruction from a normal lung. Do not stack it on an existing preset.
    const scale=state.disease.burden/0.84;
    return {lC:Math.max(state.lC??50,50+10*scale),lR:Math.max(state.lR??10,10+12*scale),
      lVd:Math.max(state.lVd??5,5+20*scale),lVq:Math.max(state.lVq??0,12*scale),lShunt:Math.max(state.lShunt??5,5+7*scale),
      lRecl:Math.min(state.lRecl??30,30-20*scale)};
  }
  const modifiers = diseaseModifiers(state);
  if (!modifiers || (state.vevt==='pnx' && state.disease.config.profile==='tension-pneumothorax')) return null;
  let {complianceMultiplier=1,shunt=0,alveolarDeadSpace=0,thoracicPressure=0,lowVq=0} = modifiers;
  const thorax=state.disease.config.profile==='tension-pneumothorax'?state.disease.thorax:null;
  if(thorax&&Number.isFinite(thorax.pressure)&&Number.isFinite(thorax.collapse)){
    thoracicPressure=thorax.pressure;
    complianceMultiplier=1-0.50*thorax.collapse;
    shunt=20*thorax.collapse;
    alveolarDeadSpace=15*thorax.collapse;
  }
  if (complianceMultiplier===1 && shunt===0 && alveolarDeadSpace===0 && thoracicPressure===0 && lowVq===0 &&
      !(Number.isFinite(state.disease.edemaFluid)&&state.disease.edemaFluid>0)) return null;
  const edema=disease.leftProfile(state.disease.config.profile);
  // A fraction of the lung impairment persists after hydrostatic unloading.
  // The fast congestion index still drives haemodynamics. Residual fluid
  // affects lung mechanics only; it is not an additional blood-volume pool.
  const residual=edema&&Number.isFinite(state.disease.edemaFluid)?
    0.35*Math.max(0,state.disease.edemaFluid-state.disease.congestion):0;
  // Recover a limited fraction of the edema-related compliance loss as
  // units reopen. Use the previous step, never the current pressure target,
  // and do not exceed authored compliance or alter the fluid index.
  const loss=1-complianceMultiplier+0.56*residual;
  const cp=state.cardioPulmonary;
  const recruited=edema&&!state.resus&&cp?.edemaEffort?.generation===state.disease.generation&&
    Number.isFinite(cp?.mechanics?.recruitment)?Math.min(1,Math.max(0,cp.mechanics.recruitment)):0;
  const effectiveLoss=loss*(1-0.35*recruited);
  return {...(edema?{lRecl:state.lRecl??65}:{}),lC:(state.lC??50)*(1-effectiveLoss),
    lShunt:(state.lShunt??5)+shunt+32*residual,
    lVd:(state.lVd??5)+alveolarDeadSpace,...(lowVq>0?{lVq:Math.min(60,(state.lVq??0)+lowVq)}:{}),thoracicPressure};
}

function retainedCrystalloid(state) {
  const {weight,compartments} = state.therapy ?? {};
  if(state.renal&&weight>0)return Math.max(0,state.renal.vascular)/(70*weight);
  const atEffectSite = compartments?.crystalloid?.effect;
  // The PK pool contains delivered fluid in mL. Reuse its 30% retention and
  // nominal blood volume of 70 mL/kg for dilution only, not for preload again.
  return weight>0 && atEffectSite>0 ? 0.30*atEffectSite/(70*weight) : 0;
}

// Relative congestion, not a wedge pressure or a measured lung water volume.
// Read the preceding sample so mechanics never depend on their own output.
function advanceEdema(patient,next,seconds,profile){
  const cp=patient.cardioPulmonary;
  if(!cp?.mechanics||patient.resus)return next;
  const {mechanics:m,circulation:c,gas}=cp;
  const bound=x=>Math.min(1,Math.max(0,x));
  const relax=(x,target,tau)=>x+(bound(target)-x)*-Math.expm1(-seconds/tau);
  // Differentiate hydrostatic load from redistribution and pump failure.
  const load=profile.substrate*next.burden+0.45*(c.lvAfterload-1)+
    0.012*(c.stressed-30)-0.055*(c.pleuralPressure+4.3);
  // Accumulation also responds to loss of forward stroke volume. Avoid
  // interpreting high venous tone as newly administered volume.
  const backlog=next.config.profile==='pulmonary-edema'?0:0.25*Math.max(0,1-c.strokeFactor);
  const target=load+backlog+(c.pulmonaryLoad??0);
  const congestion=relax(next.congestion,target,target>next.congestion?profile.fill:profile.drain);
  // Rapid changes in pulmonary vascular pressure are not equivalent to
  // absorption of alveolar/interstitial fluid. The slow index is dimensionless.
  // Legacy snapshots start from their saved congestion, not from a dry lung.
  const fluid=Number.isFinite(next.edemaFluid)?bound(next.edemaFluid):next.congestion;
  // A nominal four-hour time constant describes residual clearance, not a
  // measured EVLW volume or validated patient-specific clearance rate.
  const edemaFluid=relax(fluid,target,target>fluid?profile.fill:14400);
  const hypoxia=bound((95-gas.sao2)/15);
  const distress=relax(next.distress,0.85*congestion+0.35*hypoxia-0.042*(m.muscleAssist??0),14);
  return {...next,congestion,distress,edemaFluid};
}

// Pressure unloading and reopening of compressed units are separate.
// No direct change to vital signs or metabolic pools.
function advanceThorax(patient,next,seconds){
  const previous=patient.disease;
  const old=previous.thorax;
  const open=next.burden*next.source;
  const priorOpen=previous.burden*previous.source;
  const pressure=Number.isFinite(old?.pressure)?old.pressure:12*priorOpen;
  const collapse=Number.isFinite(old?.collapse)?old.collapse:priorOpen;
  const mechanical=patient.cardioPulmonary?.mechanics;
  // A patent one-way leak can accumulate more pressure under positive
  // pressure ventilation; the proxy is not a measured pleural pressure.
  const airway=Math.max(0,Math.min(30,mechanical?.meanAirwayPressure??0));
  const target=Math.min(24,open*(12+0.45*airway));
  const relax=(a,b,tau)=>a+(b-a)*-Math.expm1(-seconds/tau);
  const p=relax(pressure,target,target>pressure?8:2);
  const lost=relax(collapse,open,open>collapse?12:45);
  return {...next,thorax:{pressure:p<1e-6?0:p,collapse:lost<1e-6?0:lost}};
}

export function advanceDisease(state,seconds,{hemorrhageFlowFraction}={}) {
  if (!state.disease || seconds<=0) return state;
  const enhanced=state.disease.config.hemorrhageModel===2;
  const therapy=state.therapy;
  const volume=state.renal&&therapy?.weight>0?Math.min(45,Math.max(-20,100*state.renal.vascular/(70*therapy.weight))):
    (therapy?globalThis.SimtactPharmacology.deriveTherapy(therapy).volume:0);
  const oxygen=state.metabolism?.oxygen;
  const map=(state.sys+2*state.dia)/3;
  const flow=state.cardioPulmonary?.perfusion;
  const next=disease.advance(state.disease,seconds,enhanced?{
    retainedCrystalloidFraction:volume/100,
    hemorrhageFlowFraction:hemorrhageFlowFraction??(flow===0?0:1),
    pressureFraction:Number.isFinite(map)?Math.max(0.15,Math.min(1.4,0.35+0.65*map/90)):1,
    oxygenSupply:oxygen?.demand>0?oxygen.vo2/oxygen.demand:1
  }:{retainedCrystalloidFraction:state.disease.config.mixedWith?volume/100:retainedCrystalloid(state),
    hemorrhageFlowFraction:hemorrhageFlowFraction??(state.disease.config.mixedWith&&flow===0?0:undefined),
    ...(state.disease.config.mixedWith?{pressureFraction:Number.isFinite(map)?Math.max(0.15,Math.min(1.4,0.35+0.65*map/90)):1}:{}),
    ...(state.disease.config.sepsisModel===2?{sepsisContext:{map,flow,fluid:Math.max(0,volume/100),
      supply:oxygen?.demand>0?oxygen.vo2/oxygen.demand:1,
      pressor:therapy?globalThis.SimtactPharmacology.therapySummary(therapy).active.find(x=>x.drug==='norepinephrine')?.intensity??0:0}}:{})});
  const profile=disease.leftProfile(next?.config.profile);
  return {...state,disease:profile?advanceEdema(state,next,seconds,profile):
    next?.config.profile==='tension-pneumothorax'?advanceThorax(state,next,seconds):next};
}

export function applyDiseaseCommand(state,clock,command,generation) {
  if (!command || typeof command.type!=='string' || !Object.hasOwn(fields,command.type) ||
      !Object.keys(command).every(key=>key==='type'||key==='run'||fields[command.type].includes(key)) ||
      (command.run!==undefined && (typeof command.run!=='string'||command.run.length>64))) return {reason:'invalid'};
  if (!physiologyPatient(state)) return {reason:'unavailable'};
  if (command.run!==clock?.run) return {reason:'stale'};
  if (command.type==='start') {
    if (state.disease || state.resus) return {reason:'active'};
    const config=disease.validateSettings(command.config);
    if (!config) return {reason:'invalid'};
    const hemoglobin = metabolism.cleanSettings(state.metabolismSettings).hemoglobin;
    const therapy=config.sepsisModel===2?(state.therapy??globalThis.SimtactPharmacology.initializeTherapy()):state.therapy;
    const renal=config.sepsisModel===2?(state.renal??initializeRenal(100,therapy,true)):state.renal;
    return {state:{...state,...(config.sepsisModel===2?{therapy,renal}:{}),disease:{...disease.initialize(config,{hemoglobin}),generation},diseaseStatus:null},clock};
  }
  if (!state.disease) return {reason:'unavailable'};
  if (typeof command.generation!=='string' || command.generation!==state.disease.generation) return {reason:'stale'};
  if (command.type==='clear') {
    if (state.resus) return {reason:'unavailable'};
    return {state:{...state,disease:null,diseaseStatus:null,diseaseResus:null},clock};
  }
  const requested = command.action;
  if (!requested || typeof requested!=='object' || Array.isArray(requested) ||
      !Object.keys(requested).every(key=>key==='type'||(requested.type==='relieve'&&key==='remaining')||
        (requested.type==='transfuse'&&['product','ml','id'].includes(key)))) return {reason:'invalid'};
  const changed = disease.intervene(state.disease,requested,{weight:state.therapy?.weight??70,
    hemoglobin:metabolism.cleanSettings(state.metabolismSettings).hemoglobin});
  return changed && changed!==state.disease ? {state:{...state,disease:changed},clock} : {reason:'unavailable'};
}

export function diseaseResuscitationReference(state,resus) {
  const active=diseaseModifiers(state);
  if (!active && !managedScenario(state)) return null;
  const modifiers={...(active??noDrivers)};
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
  if (!resus || !original) return resus;
  const current=diseaseModifiers(state)??noDrivers;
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
  return (state.disease || state.diseaseResus || diseaseMetabolism) && !physiologyPatient(next)
    ? {...next,disease:null,diseaseStatus:null,diseaseResus:null,...(diseaseMetabolism ? {metabolism:null} : {})} : next;
}

export function validCaseDisease(document) {
  return globalThis.SimtactScenario.validateCase(document).ok;
}
