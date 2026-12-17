import '../public/physiology-core.js';
import {resetIndices} from './session-indices.js';
import {breathingVariation,advanceVariation} from './session-variability.js';
import '../public/respiratory-core.js';
import '../public/cardiopulmonary-core.js';
import {
  advanceMetabolism,effectiveMetabolicMechanics,hasMetabolism,initializeSessionMetabolism,pulseOxUsable
} from './session-metabolism.js';
import {describeNeurology,respiratoryInputs} from './session-airway.js';
import {sympatheticReserve} from './session-therapy.js';
import {diseaseLungInputs} from './session-disease.js';
import {managedScenario,physiologyPatient} from './session-eligibility.js';

const respiratory = globalThis.SimtactRespiratory;
const coupling = globalThis.SimtactCardiopulmonary;
const oxygenBoostDuration = 120;
const gasVitals = ['rr','spo2','etco2'];
const boundedDrive = value => Math.max(0,Math.min(60,value));

export function validatedVentilator(raw) {
  if (typeof raw?.on!=='boolean' || typeof raw.mode!=='string') return null;
  if (Object.values(raw).some(value=>value!==null &&
    typeof value!=='string' && typeof value!=='boolean' && !Number.isFinite(value))) return null;
  const vent = respiratory.cleanVentilator(raw);
  return vent?.mode===raw.mode ? {...vent,o2:Number.isSafeInteger(vent.o2)&&vent.o2>0 ? vent.o2 : 0} : null;
}

export function activeVentilator(state) {
  return state?.vlink!==false && state?.vent?.on ? state.vent : null;
}

export function resuscitationVentilator(state) {
  const vent = activeVentilator(state);
  return vent?.mode==='HiFlowO2' ? null : vent;
}

export function hasCardiopulmonaryState(state) {
  return state?.cardioPulmonary?.version===1;
}

export function canLinkCardiopulmonary(state) {
  return physiologyPatient(state) && state.rhythm==='sinus' && state.hr>0;
}

export function startCardiopulmonary(state) {
  if (hasCardiopulmonaryState(state)) return state;
  const {drive,rr,vAppl} = state;
  // Legacy snapshots default to zero even when no drive has been chosen.
  // Managed scenarios already resolve an absent drive from the authored RR.
  const explicitZero=drive===0&&(managedScenario(state)||state.apneaRequested===true);
  const simulatedDrive = Number.isFinite(drive) && (drive>0 || explicitZero || vAppl?.act || activeVentilator(state))
    ? drive : Number.isFinite(rr) ? rr : 14;
  const saved=state.disease?.savedMuscles;
  const {savedMuscles,...disease}=state.disease??{};
  return {...state,...(saved?{disease}:{}),cardioPulmonary:{
    ...(saved?{muscles:saved}:{}),
    version:1,drive:boundedDrive(simulatedDrive),gas:respiratory.initializeGasExchange(state),
    mechanics:null,circulation:coupling.initializeCirculation(),perfusion:null,oxygenBoostRemaining:0
  }};
}

export function stopCardiopulmonary(state) {
  return hasCardiopulmonaryState(state) ? {...state,cardioPulmonary:null,
    ...(state.disease?.config.profile==='copd'&&state.cardioPulmonary.muscles?
      {disease:{...state.disease,savedMuscles:state.cardioPulmonary.muscles}}:{}),
    ...(Object.hasOwn(state,'neurology') ? {neurology:null} : {}),
    ...(Object.hasOwn(state,'pulseOxUsable') ? {pulseOxUsable:null} : {})} : state;
}

export function editCardiopulmonaryDrive(state,drive) {
  if (!hasCardiopulmonaryState(state) || !Number.isFinite(drive)) return state;
  const value = boundedDrive(drive);
  return {...state,drive:value,cardioPulmonary:{...state.cardioPulmonary,drive:value}};
}

export function setIntegratedVentilator(state,vent) {
  const next = {...state,vent};
  if (!hasCardiopulmonaryState(state)) return next;
  const oxygenBoostRemaining = !vent?.on || !vent.o2 ? 0
    : vent.o2!==state.vent?.o2 ? oxygenBoostDuration
    : state.cardioPulmonary.oxygenBoostRemaining;
  const updated={...next,cardioPulmonary:{...state.cardioPulmonary,oxygenBoostRemaining}};
  const changed=['on','mode','f','vt','peep','dpc','dps','ie','h','sex','plim','ph','th','tl','pHi','pmv','ped']
    .some(key=>state.vent?.[key]!==vent?.[key]);
  return changed?resetIndices(updated):updated;
}

export function prepareRespiration(state,seconds,{arrest=false}={}) {
  const cardiorespiration = state.cardioPulmonary;
  const oxygenBoost = cardiorespiration.oxygenBoostRemaining>0;
  const inputs = respiratoryInputs(state,arrest);
  // A zero central drive must still allow assisted ventilation, but a pain
  // stimulus alone must not reverse the instructor's stop command.
  if(cardiorespiration.drive===0&&(managedScenario(state)||state.apneaRequested))inputs.options.painDrive=0;
  const lungInputs = diseaseLungInputs(state);
  const variation=breathingVariation(state,inputs,arrest);
  const edema=globalThis.SimtactDisease.leftProfile(state.disease?.config.profile)&&!arrest?state.disease:null;
  // Left-heart scenarios have a distress drive but no COPD fatigue loop.
  // Use the preceding arterial pool and a filtered change from the case baseline.
  const prior=cardiorespiration.edemaEffort;
  const reference=Math.max(35,Math.min(45,state.metabolism?.settings?.paco2??40));
  const before=edema&&prior?.generation===edema.generation?prior.change:0;
  const target=edema&&state.metabolism&&cardiorespiration.drive>0?
    Math.tanh((state.metabolism.gas.paco2-reference)/12):0;
  const change=before+(target-before)*-Math.expm1(-Math.max(0,seconds)/20);
  // A smaller, faster arterial H+ channel complements the CO2 channel.
  // Arterial pH already includes respiratory acid-base effects, so this is
  // a bounded incremental peripheral gain, not a second full CO2 response.
  // No bicarbonate correction or target PaCO2 is imposed on gas exchange.
  const ph=state.metabolism?.acidBase?.ph;
  const priorAcid=edema&&prior?.generation===edema.generation&&Number.isFinite(prior.acid)?prior.acid:0;
  const acidTarget=edema&&cardiorespiration.drive>0&&Number.isFinite(ph)?
    Math.tanh((7.4-ph)/0.16):0;
  const acid=priorAcid+(acidTarget-priorAcid)*-Math.expm1(-Math.max(0,seconds)/8);
  const edemaEffort=edema?{generation:edema.generation,change,acid}:null;
  // The previous breath supplies the load signal; do not solve a circular
  // instantaneous drive/mechanics equation. Fatigue is reversible and only
  // alters patient effort, never the ventilator's pressure-generated volume.
  const priorNeuro=cardiorespiration.edemaNeuro;
  const sameNeuro=edema&&priorNeuro?.generation===edema.generation;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const priorLoad=cardiorespiration.mechanics?.workProxy?.pressureTimeLoad;
  const load=edema&&prior?.generation===edema.generation&&Number.isFinite(priorLoad)?priorLoad:null;
  const dt=Math.max(0,Math.min(5,seconds));
  const oxygen=state.metabolism?.oxygen;
  const supply=oxygen?.demand>0?clamp(oxygen.vo2/oxygen.demand,0,1):1;
  const initialReserve=clamp(state.airwaySettings?.respiratoryReserve??1,0,1);
  const reserveBefore=sameNeuro?priorNeuro.reserve:initialReserve;
  // A falling reserve should not collapse the fatigue threshold a second time.
  // Use weak capacity feedback and slower exhaustion until clinically calibrated.
  const capacity=5.2*(0.8+0.2*reserveBefore);
  const relative=load==null?1:load/capacity;
  const active=edema&&cardiorespiration.drive>0&&!state.metabolismSettings?.airwayObstructed;
  const exhaustion=active?Math.max(0,relative-1)*(1+1.5*(1-supply))/2400:0;
  const recovery=active&&load!=null?Math.max(0,1-relative)*supply/600:0;
  const speed=exhaustion+recovery;
  const reserve=speed>0?reserveBefore+(recovery/speed-reserveBefore)*-Math.expm1(-speed*dt):reserveBefore;
  const beforePattern=sameNeuro?priorNeuro.pattern:0;
  const patternTarget=active&&load!=null?clamp((relative-1)*0.35,-0.25,0.5):0;
  const pattern=beforePattern+(patternTarget-beforePattern)*-Math.expm1(-dt/25);
  const edemaNeuro=edema?{generation:edema.generation,reserve,pattern,relativeLoad:relative,supply}:null;
  // Previous recruitment improves effective inspiratory displacement in a
  // partially reopened lung, separately from the ventilator's pressure term.
  // Use the same tidalTransmission channel already sent to device clients.
  const reopening=edema?.config.clinicalRefinement===1&&prior?.generation===edema.generation?
    1+0.35*clamp(cardiorespiration.mechanics?.recruitment??0,0,1):1;
  const depth=clamp(reopening*(1-0.16*pattern)*(1-0.25*(1-reserve)**2)*
    clamp(state.airwaySettings?.inspiratoryStrength??1,0.3,1),0.65,1.15);
  const drive=edema&&cardiorespiration.drive>0?
    Math.max(1,(cardiorespiration.drive+15*(edema.distress-0.65*edema.burden))*(1+0.35*change+0.15*acid)*
      (1+0.15*pattern)*(0.9+0.1*reserve)):cardiorespiration.drive;
  // Embolic wasted ventilation can coexist with hypocapnia. A filtered
  // vascular stimulus plus arterial chemoreflex augments spontaneous effort,
  // without writing a target PaCO2 or overriding an explicit zero drive.
  const embolism=state.disease?.config.profile==='pulmonary-embolism'&&!arrest?state.disease:null;
  const gas=state.metabolism?.gas??cardiorespiration.gas;
  const priorEmbolism=cardiorespiration.embolicDrive;
  const embolicBurden=embolism?embolism.burden*embolism.source:0;
  const embolicTarget=embolism&&cardiorespiration.drive>0?
    clamp(22*embolicBurden+0.28*(gas.paco2-reference)+
      0.24*Math.max(0,94-gas.sao2),-6,25):0;
  const embolicBefore=embolism&&priorEmbolism?.generation===embolism.generation?
    priorEmbolism.increment:0;
  const embolicIncrement=embolicBefore+(embolicTarget-embolicBefore)*-Math.expm1(-dt/18);
  const embolicDrive=embolism?{generation:embolism.generation,increment:embolicIncrement}:null;
  const septic=state.disease?.config.sepsisModel===2&&!arrest?state.disease:null;
  const priorSepsis=cardiorespiration.septicDrive;
  const septicTarget=septic&&cardiorespiration.drive>0?
    clamp(12*septic.septic.inflammation+(septic.secondary?.config.profile==='pulmonary-embolism'?12*septic.secondary.burden*septic.secondary.source:0)+18*Math.tanh((7.4-(ph??7.4))/0.22)+
      0.22*(gas.paco2-reference)+0.18*Math.max(0,94-gas.sao2),-6,30):0;
  const septicBefore=septic&&priorSepsis?.generation===septic.generation?priorSepsis.increment:0;
  const septicIncrement=septicBefore+(septicTarget-septicBefore)*-Math.expm1(-dt/18);
  const septicDrive=septic?{generation:septic.generation,increment:septicIncrement}:null;
  const spontaneousDrive=(embolicDrive||septicDrive)&&cardiorespiration.drive>0?
    boundedDrive(drive+(embolicDrive?embolicIncrement:septicIncrement)):drive;
  const muscles=state.disease?.config.profile==='copd'
    ?respiratory.muscleResponse(state,seconds,arrest):null;
  // Optional COPD experiment. Use arterial pools, never displayed SpO2 or assumed FiO2.
  // The existing saturation term in muscleResponse already modulates drive.
  const sensitivity=state.airwaySettings?.oxygenSensitivity;
  if(muscles&&Number.isFinite(sensitivity)&&sensitivity>0){
    const gas=cardiorespiration.gas;
    const prior=cardiorespiration.muscles;
    const same=prior?.generation===muscles.generation;
    const previous=same?prior.oxygenMismatch??0:0;
    const target=Math.min(1,sensitivity)*Math.max(0,Math.min(1,(gas.pao2-75)/100));
    // Preserve the pre-arrest reference and suspend V/Q adaptation until ROSC.
    const dt=arrest?0:Math.max(0,Math.min(5,seconds));
    muscles.oxygenMismatch=previous+(target-previous)*-Math.expm1(-dt/120);
    muscles.referenceSat=same?prior.referenceSat??gas.sao2:gas.sao2;
    lungInputs.lVd=Math.min(70,lungInputs.lVd+12*muscles.oxygenMismatch);
  }
  const {spontaneousVentilation,...ventilation} = respiratory.mechanics(lungInputs ? {...state,...lungInputs} : state,
    activeVentilator(state),{
    drive:arrest?0:(muscles?.rate??spontaneousDrive)*(variation?.rate??1),
    // Optional internal sensitivity input. No new instructor/device command.
    nivMaskMl:cardiorespiration.nivMaskMl,
    ...(edema?{neuromechanical:{depth}}:{}),
    ...(globalThis.SimtactDisease.leftProfile(state.disease?.config.profile)&&lungInputs?
      {edemaShunt:Math.max(0,lungInputs.lShunt-(state.lShunt??5))/100}:{}),
    ...(edema?{recruitmentHistory:{seconds,previous:prior?.generation===edema.generation?
      cardiorespiration.mechanics?.recruitment??0:0}}:{}),
    depthScale:variation?.volume,edemaEffort:edemaEffort?edemaEffort.change+0.2*edemaEffort.acid:undefined,distress:edema?.distress,muscles,oxygenBoost,thoracicPressure:lungInputs?.thoracicPressure,...inputs.options
  });
  if(muscles?.referenceSat!==undefined){
    ventilation.haldaneReference=muscles.referenceSat;
    ventilation.oxygenSensitivity=Math.min(1,sensitivity);
  }
  const mechanics = effectiveMetabolicMechanics(state,lungInputs ? {...ventilation,lungInputs} : ventilation);
  const neurology = describeNeurology(state,inputs,mechanics,spontaneousVentilation);
  const {muscles:previous,variation:oldVariation,edemaEffort:oldEffort,edemaNeuro:oldNeuro,embolicDrive:oldEmbolism,septicDrive:oldSepsis,...rest}=cardiorespiration;
  const balance=muscles&&!arrest?respiratory.muscleBalance(muscles,mechanics,seconds):muscles;
  return {...rest,...(edemaEffort?{edemaEffort}:{}),...(edemaNeuro?{edemaNeuro}:{}),...(embolicDrive?{embolicDrive}:{}),...(septicDrive?{septicDrive}:{}),...(variation?{variation:advanceVariation(state,mechanics,variation,seconds)}:{}),
    ...(balance?{muscles:balance}:{}),mechanics,neurology,
    oxygenBoostRemaining:Math.max(0,cardiorespiration.oxygenBoostRemaining-seconds)};
}

export function activateMetabolism(state,perfusion,{reset=false,mechanics}={}) {
  if (hasMetabolism(state) && !reset) return state;
  const patient = startCardiopulmonary(state);
  const breathing = mechanics ?? prepareRespiration(patient,0,{arrest:patient.resus && patient.resus.phase!=='rosc'}).mechanics;
  return initializeSessionMetabolism(patient,effectiveMetabolicMechanics(patient,breathing),perfusion,{reset});
}

export function advanceCirculation(cardiorespiration,seconds,{hemo,effects,baseline,modifiers,loading}) {
  const drivers = hemo.autonomic.drivers;
  const rightFunction = modifiers?.rvFunction==null ? undefined
    : modifiers.rvFunction-0.65*hemo.inputs.obstruction;
  const circulation = coupling.stepCirculation(cardiorespiration.circulation,seconds,{
    transit:!!cardiorespiration.variation,loading,legRaise:cardiorespiration.plr?.shift,
    mechanics:cardiorespiration.mechanics,baseline,volume:drivers.volume+Math.min(0,effects?.volume??0),
    fluid:Math.max(0,effects?.volume??0),
    contractility:drivers.contractility,obstruction:drivers.obstruction,
    venousTone:100*(hemo.autonomic.responses?.vasoconstrictor??hemo.autonomic.response??0)+(modifiers?.venousTone??0)+(effects?.venousTone??0),
    leftCongestion:modifiers?.leftCongestion,embolicLoad:modifiers?.embolicLoad,
    rightDisease:modifiers?.rvFunction!=null&&modifiers.rvFunction<100,
    rvFunction:rightFunction,lvFunction:modifiers?.leftCongestion==null?modifiers?.lvFunction:
      globalThis.SimtactPhysiology.effectiveContractility(hemo.autonomic,effects)
  });
  const sinus=cardiorespiration.variation?.sinus;
  return {...cardiorespiration,circulation:sinus?{...circulation,sinus}:circulation};
}

export function applyGasExchange(state,cardiorespiration,perfusion,seconds) {
  const {mechanics,neurology,...cardioPulmonary} = cardiorespiration;
  const metabolic = hasMetabolism(state) && advanceMetabolism(state,mechanics,perfusion,seconds);
  const gas = metabolic ? metabolic.gas : respiratory.stepGasExchange(cardiorespiration.gas,mechanics,perfusion,seconds);
  const trk = {...state.trk};
  for (const key of gasVitals) trk[key] = 0;
  return {...state,...(neurology ? {neurology:{...neurology,ventilationSource:mechanics.source,
      sympatheticReserve:sympatheticReserve(state)}} : {}),
    ...(metabolic ? {metabolism:metabolic,pulseOxUsable:pulseOxUsable(state,perfusion)} : {}),
    cardioPulmonary:{...cardioPulmonary,mechanics,gas,perfusion},trk,
    drive:cardiorespiration.drive,rr:Math.round(gas.rr),spo2:Math.round(gas.sao2),etco2:gas.etco2};
}

export function resetCirculation(state) {
  if (!hasCardiopulmonaryState(state)) return state;
  const {plr,...rest}=state.cardioPulmonary;
  return {...state,cardioPulmonary:{...rest,circulation:coupling.initializeCirculation(),perfusion:null}};
}

export const cardiopulmonaryVitalKeys = gasVitals;
