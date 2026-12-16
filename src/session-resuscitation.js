import '../public/physiology-core.js';
import '../public/resuscitation-core.js';
import {respiratoryStress} from './respiratory-stress.js';
import {
  activateMetabolism, applyGasExchange, cardiopulmonaryVitalKeys, editCardiopulmonaryDrive, hasCardiopulmonaryState,
  prepareRespiration, resetCirculation, resuscitationVentilator, startCardiopulmonary, stopCardiopulmonary
} from './session-cardiopulmonary.js';
import {effectiveMetabolicMechanics,hasMetabolism} from './session-metabolism.js';
import {managedScenario,physiologyPatient,scenarioControl} from './session-eligibility.js';
import {advanceDisease,diseaseResuscitationReference,resuscitationDiseaseState} from './session-disease.js';
import {advanceTherapy, conventionalTherapyEffects, resuscitationElectricalProjection, sympatheticReserve,
  therapyEffects} from './session-therapy.js';

const hemodynamics = globalThis.SimtactPhysiology;
const engine = globalThis.SimtactResuscitation;

const organizedRhythms = new Set(['sinus','af','svt','bav1','bav2a','bav2b','bav3','paced']);
const rhythms = new Set([...organizedRhythms,'vf','vt','asys','pea','tdp']);
const outputs = ['hr','sys','dia','etco2','rr'];
const controlFields = ['rhythm','caseId','phaseIdx','pz',...outputs];
const ranges = {
  hr:[0,300], quality:[0,100], depth:[0,8], recoil:[0,100],
  ventilation:[0,200], pseudoPea:[0,20], roscFunction:[5,150],
};
const settings = ['rate','quality','depth','recoil','ventilation','ventilating','pseudoPea','roscFunction'];
const ecg = ['rhythm','hr'];
const commandFields = {
  arrest:[...ecg,...settings,'metabolism'], cpr:settings, 'stop-cpr':settings, rosc:[...ecg,...settings],
  rhythm:ecg, settings, resume:['metabolism'], manual:[],
  shock:[...ecg,'artifact'], pace:['electrical','mechanical','rate'],
};
const intervalKeys = ['noFlow','lowFlow','compressions'];

const bounded = (value,min,max,fallback) =>
  Number.isFinite(value) ? Math.min(max,Math.max(min,value)) : fallback;

function validCommand(action) {
  if (!action || !Object.hasOwn(commandFields,action.type) ||
      !Object.keys(action).every(key=>key==='type' || key==='run' || commandFields[action.type].includes(key))) return false;
  if (action.run!==undefined && (typeof action.run!=='string' || action.run.length>64)) return false;
  for (const [key,[min,max]] of Object.entries(ranges)) {
    if (Object.hasOwn(action,key) && (!Number.isFinite(action[key]) || action[key]<min || action[key]>max)) return false;
  }
  for (const key of ['ventilating','artifact','electrical','mechanical','metabolism']) {
    if (Object.hasOwn(action,key) && typeof action[key]!=='boolean') return false;
  }
  if (Object.hasOwn(action,'rate')) {
    const [min,max] = action.type==='pace' ? [30,180] : [60,140];
    if (!Number.isInteger(action.rate) || action.rate<min || action.rate>max) return false;
  }
  return action.type!=='pace' ||
    (action.electrical ? Number.isInteger(action.rate) : action.electrical===false && !action.mechanical);
}

export function eligibleForResuscitation(state) {
  return physiologyPatient(state);
}

function prearrestState(state, hemo) {
  const offsets = hemo?.autonomic && conventionalTherapyEffects(state,hemo);
  const circulation=state.disease ? state.cardioPulmonary?.circulation : undefined;
  // The drugs remain active in resuscitation. Capture a reference without drug
  // modifiers so their pressure and flow effects are not applied twice after ROSC.
  const unmedicated = offsets && [offsets.inotropy,offsets.arterialTone,offsets.volume,offsets.chronotropy]
    .some(value=>value!==0) ? hemodynamics.targetPatch(hemo,undefined,circulation) : null;
  const sys = bounded(unmedicated?.sys ?? state.sys,0,300,0);
  const dia = bounded(unmedicated?.dia ?? state.dia,0,sys,0);
  const map = dia + (sys-dia)/3;
  const autonomic = hemo?.autonomic || hemo?.paused;
  const dynamic = autonomic ? hemodynamics.deriveHemodynamics(hemo.inputs,autonomic,undefined,circulation) : null;
  const staticModel = hemo?.linked ? hemodynamics.hemodynamics(hemo.inputs) : null;
  // Manual sessions have pressures but no modeled output. Use the existing pressure-flow estimate.
  const bridgeCo = unmedicated ? undefined : state.hemoHandoff?.co;
  const co = map > 0 ? (bridgeCo ?? dynamic?.co ?? staticModel?.co ?? map/16) : 0;
  const prearrestInputs = autonomic?.drivers ?? hemo?.inputs;
  const substrate = {volume:prearrestInputs?.volume,obstruction:prearrestInputs?.obstruction,
    svr:dynamic ? dynamic.svr/16*100 : prearrestInputs?.svr,contractility:prearrestInputs?.contractility};
  return engine.initializeResuscitation({sys,dia,hr:bounded(state.hr,0,300,0),
    rr:bounded(state.rr,0,80,0),etco2:bounded(state.etco2,0,120,0),co},substrate);
}

function holdHemodynamics(raw) {
  const hemo = hemodynamics.cleanHemodynamicState(raw);
  if (!hemo) return null;
  return hemodynamics.cleanHemodynamicState({...hemo,linked:false,autonomic:null,
    paused:hemo.autonomic || hemo.paused});
}

function resuscitationRespiration(state,seconds,{phase,ventilation,baseline}) {
  const arrest = phase!=='rosc';
  const respiration = prepareRespiration(state,seconds,{arrest});
  const {mechanics} = respiration;
  if (usesIntegratedRespiration(state) || ventilation<=0) return respiration;
  // The existing hand-ventilation control becomes an explicit input to the
  // same gas stores. The reference volume scales with predicted body weight.
  const alveolarVentilation = 4.2*mechanics.pbw/70*ventilation/100;
  const rr = baseline.rr || 10;
  // This simplified manual input replaces all spontaneous flow estimates.
  const {ventilationBudget,...manual}=mechanics;
  const effective = effectiveMetabolicMechanics(state,{...manual,source:'manual',rr,alveolarVentilation,deadSpace:0.35,
    minuteVentilation:alveolarVentilation/0.65,tidalVolume:alveolarVentilation/0.65/rr*1000});
  return {...respiration,mechanics:effective};
}

function usesIntegratedRespiration(state) {
  return !!(resuscitationVentilator(state) || state.airwaySettings?.bagging || state.metabolismSettings?.airwayObstructed);
}

export function activateResuscitationMetabolism(state,resus=state.resus) {
  if (hasMetabolism(state)) return state;
  const patient = startCardiopulmonary(state);
  const {mechanics} = resuscitationRespiration(patient,0,resus);
  return activateMetabolism(patient,resus.perfusion.pulmonary,{mechanics});
}

function project(state, resus, run, observe=true) {
  const {sys,dia,etco2} = resus.perfusion;
  const rr = resus.ventilation>0 ? (resus.baseline.rr || 10) : 0;
  const metabolic = hasMetabolism(state);
  const gas = (metabolic || usesIntegratedRespiration(state)) && state.cardioPulmonary?.gas;
  const sampling = gas && resus.perfusion.pulmonary>0;
  const trk = {...state.trk};
  for (const key of outputs) trk[key] = 0;
  let projected = {...state,resus,hemoRun:run,trk,sys:Math.round(sys),dia:Math.round(dia),
    ...(state.diseaseStatus ? {diseaseStatus:null} : {}),
    etco2:gas ? sampling ? gas.etco2 : 0 : etco2,rr:gas ? Math.round(gas.rr) : rr};
  if (metabolic && observe) {
    const respiration = resuscitationRespiration(projected,0,resus);
    projected = applyGasExchange(projected,respiration,resus.perfusion.pulmonary,0);
    projected.resus = {...resus,perfusion:{...resus.perfusion,etco2:projected.etco2}};
  } else if (!metabolic && gas && !sampling && gas.etco2>0) {
    projected.cardioPulmonary = {...state.cardioPulmonary,
      gas:{...gas,etco2:0},perfusion:resus.perfusion.pulmonary};
  }
  return resuscitationElectricalProjection(projected,therapyEffects(projected));
}

function electricalState(state, action, defaults={}) {
  const rhythm = Object.hasOwn(action,'rhythm') ? action.rhythm : (defaults.rhythm ?? state.rhythm);
  if (!rhythms.has(rhythm)) return null;
  if (action.hr!=null && (!Number.isInteger(action.hr) || action.hr<0 || action.hr>300)) return null;
  const fallbackRate = bounded(state.therapyElectrical?.hr ?? state.hr,0,300,0);
  const hr = rhythm === 'vf' || rhythm === 'asys' ? 0 : (action.hr ?? defaults.hr ?? fallbackRate);
  return {rhythm,hr,vtPulse:false};
}

function reject(reason) { return {reason}; }

function needsOrganizedRhythm(electrical) {
  return !organizedRhythms.has(electrical.rhythm) || electrical.hr===0;
}

function supportsResidualContraction(electrical) {
  return (electrical.rhythm==='pea' || organizedRhythms.has(electrical.rhythm)) && electrical.hr>0;
}

function pacingChange(state,action) {
  const previous = state.resusPacing?.previous;
  const restored = previous && state.therapyElectrical ? {therapyElectrical:null} : {};
  if (!action.electrical) return {...state,...previous,...restored,resusPacing:null};
  const {rhythm,vtPulse,pacerSpikes} = state;
  const hr = state.therapyElectrical?.hr ?? state.hr;
  const resusPacing = {electrical:true,mechanical:action.mechanical===true,
    previous:previous ?? {rhythm,hr,vtPulse,pacerSpikes}};
  return {...state,...(state.therapyElectrical ? {therapyElectrical:null} : {}),
    rhythm:'paced',hr:action.rate,vtPulse:false,pacerSpikes:false,resusPacing};
}

function nextInterval(clock,before,after,now,restart,beforeEffects,afterEffects) {
  const from = engine.measureResuscitationInterval(before,0.5,beforeEffects);
  const to = engine.measureResuscitationInterval(after,0.5,afterEffects);
  if (!restart && intervalKeys.every(key=>from[key]===to[key])) return clock;

  // Commit elapsed accounting at the next owner tick. Commands leave the lease watchdog alone.
  const seconds = Math.max(0,now - (clock.phaseAt ?? clock.at))/1000;
  const increment = engine.measureResuscitationInterval(before,seconds,beforeEffects);
  const pendingTime = Object.fromEntries(intervalKeys.map(key=>
    [key,(clock.pendingTime?.[key]??0)+increment[key]]));
  const updated = {...clock,phaseAt:now,pendingTime};
  if (beforeEffects && seconds>0) {
    // Sample the previous pulmonary flow for the accepted part of this tick.
    // Keeping weighted flow on the lease avoids an independent therapy timer.
    updated.pendingTherapy = {
      seconds:(clock.pendingTherapy?.seconds??0)+seconds,
      flowSeconds:(clock.pendingTherapy?.flowSeconds??0)+before.perfusion.pulmonary*seconds,
    };
  }
  if (seconds>0) {
    const {phase,ventilation,baseline:{rr},perfusion:{pulmonary}} = before;
    updated.pendingMetabolism = [...clock.pendingMetabolism??[],{seconds,phase,ventilation,baseline:{rr},pulmonary}];
  }
  return updated;
}

export function issueResuscitation(state,clock,action,owner,now,newRun) {
  if (!state || !owner) return reject('unavailable');
  if (!validCommand(action)) return reject('invalid');
  if (managedScenario(state) && state.scenario.status!=='running' && !['resume','manual'].includes(action.type)) {
    return reject('unavailable');
  }
  const current = engine.cleanResuscitation(resuscitationDiseaseState(state,state.resus));
  if (!current) {
    if (action.type !== 'arrest' || !eligibleForResuscitation(state)) return reject('unavailable');
    if (clock && clock.owner !== owner) return reject('active');
    if (clock && action.run !== clock.run) return reject('stale');
    if (!clock && action.run) return reject('stale');
    const electrical = electricalState(state,action,{rhythm:'pea',hr:60});
    if (!electrical || action.pseudoPea>0 && !supportsResidualContraction(electrical)) return reject('rhythm');
    const hemo = hemodynamics.cleanHemodynamicState(state.hemo);
    const resus = engine.applyResuscitation(prearrestState(state,hemo),{...action,type:'settings'});
    const lease = {owner,at:now,run:clock?.run || newRun};
    const updated = {...state,...electrical,resusPacing:null,hemoHandoff:null,
      hemo:holdHemodynamics(hemo),hemoReason:''};
    if (state.disease || managedScenario(state)) updated.diseaseResus=diseaseResuscitationReference(state,resus);
    if (state.therapyElectrical) updated.therapyElectrical = null;
    const patient = action.metabolism===true ? activateResuscitationMetabolism(updated,resus)
      : resuscitationVentilator(updated) ? startCardiopulmonary(updated) : updated;
    return {state:project(resetCirculation(patient),resus,lease.run),clock:lease,acquired:!clock};
  }
  if ((!current.paused && (!clock || action.run!==clock.run)) || (current.paused && action.run)) return reject('stale');
  if (action.type === 'manual') {
    return {state:leaveResuscitation(state),clock:null};
  }
  if (!eligibleForResuscitation(state)) return reject('unavailable');
  if (current.paused) {
    if (action.type !== 'resume' || clock) return reject('unavailable');
    const lease = {owner,at:now,run:newRun};
    const resus = engine.resumeResuscitation(current);
    const patient = action.metabolism===true && resus ? activateResuscitationMetabolism(state,resus) : state;
    return resus ? {state:project(patient,resus,lease.run),clock:lease,acquired:true} : reject('unavailable');
  }
  if (action.type === 'resume') return reject('active');

  let updated = state, modelAction = action;
  if (action.type === 'pace') {
    updated = pacingChange(state,action);
    if ((current.phase==='rosc' && needsOrganizedRhythm(updated)) ||
        (current.pseudoPea>0 && !supportsResidualContraction(updated))) return reject('rhythm');
    modelAction = {type:'settings',pacingMechanical:!!updated.resusPacing?.mechanical};
  } else if (['rhythm','shock','rosc','arrest'].includes(action.type)) {
    const defaults = action.type === 'arrest' ? {rhythm:'pea',hr:60} : {};
    const electrical = electricalState(state,action,defaults);
    const switchesRhythm = action.type==='arrest' || Object.hasOwn(action,'rhythm') || Object.hasOwn(action,'hr');
    const requiresOrganized = action.type==='rosc' || (current.phase==='rosc' && action.type!=='arrest');
    if (!electrical || (requiresOrganized && needsOrganizedRhythm(electrical)) ||
        (action.type==='rosc' && !switchesRhythm && state.resusPacing && !state.resusPacing.mechanical) ||
        (action.type!=='arrest' && current.pseudoPea>0 && !supportsResidualContraction(electrical))) return reject('rhythm');
    updated = {...state,...electrical};
    if (switchesRhythm) {
      updated.resusPacing = null;
      if (state.therapyElectrical) updated.therapyElectrical = null;
    }
    if (action.type==='shock' && action.artifact!==false) {
      updated = {...updated,fxK:'shock',fxN:(Number.isSafeInteger(state.fxN)?state.fxN:0)+1};
    }
    if (action.type==='rhythm' || action.type==='shock') {
      modelAction = switchesRhythm && state.resusPacing
        ? {type:'settings',pacingMechanical:false} : null;
    } else if (switchesRhythm && state.resusPacing) {
      modelAction = {...action,pacingMechanical:false};
    }
  }
  if (action.pseudoPea>0 && (action.type==='rosc' ||
      (current.phase==='rosc' && action.type!=='arrest') || !supportsResidualContraction(updated))) return reject('rhythm');
  if (action.type === 'rosc' && (current.baseline.co<=0 || current.baseline.sys<=0)) return reject('unavailable');
  const resus = modelAction ? engine.applyResuscitation(current,modelAction) : current;
  if (!resus) return reject('unavailable');
  const startsPhase = resus.phase!==current.phase || action.type==='arrest';
  return {state:project(updated,resus,clock.run),
    clock:nextInterval(clock,current,resus,now,startsPhase,therapyEffects(state),therapyEffects(updated))};
}

export function advanceResuscitation(state,clock,elapsed) {
  const now = clock.at+elapsed;
  const phaseStart = clock.phaseAt ?? clock.at;
  const seconds = Math.max(0,now - phaseStart)/1000;
  const current = engine.cleanResuscitation(state.resus);
  if (!current) return null;
  const time = clock.pendingTime ? Object.fromEntries(intervalKeys.map(key=>
    [key,current.time[key] + clock.pendingTime[key]])) : current.time;
  const therapySeconds = (clock.pendingTherapy?.seconds??0)+seconds;
  const perfusion = therapySeconds>0
    ? ((clock.pendingTherapy?.flowSeconds??0)+current.perfusion.pulmonary*seconds)/therapySeconds : 0;
  const previousMetabolicSeconds=(clock.pendingMetabolism??[]).reduce((total,segment)=>total+segment.seconds,0);
  const priorFlow=(clock.pendingMetabolism??[]).reduce((total,segment)=>total+segment.pulmonary*segment.seconds,0);
  const diseaseSeconds=previousMetabolicSeconds+seconds;
  const meanFlow=diseaseSeconds>0 ? (priorFlow+current.perfusion.pulmonary*seconds)/diseaseSeconds : 0;
  const treated = advanceDisease(advanceTherapy(state,therapySeconds,perfusion),diseaseSeconds,
    {hemorrhageFlowFraction:Math.min(1,meanFlow/5.25)});
  // ROSC retains its own pressure/flow model. Reassess awareness and drive only.
  const medicated=current.phase==='rosc'?respiratoryStress(treated,seconds):treated;
  const integrated = hasCardiopulmonaryState(medicated);
  const metabolic = hasMetabolism(medicated);
  const supported = integrated && usesIntegratedRespiration(medicated);
  const respiration = integrated ? prepareRespiration(medicated,seconds,{arrest:current.phase!=='rosc'}) : null;
  const adjusted=resuscitationDiseaseState(medicated,{...current,time});
  const lungInputs=respiration?.mechanics.lungInputs;
  const mechanics=supported ? respiration.mechanics : metabolic ? {lungInputs} : undefined;
  const resus = engine.stepResuscitation(adjusted,seconds,therapyEffects(medicated),mechanics);
  if (!resus || resus.paused) return null;
  let next = project(medicated,resus,clock.run,false);
  if (metabolic || supported && (seconds>0 || previousMetabolicSeconds>0)) {
    for (const segment of clock.pendingMetabolism??[]) {
      for (let elapsed=0;elapsed<segment.seconds;elapsed+=0.5) {
        const step=Math.min(0.5,segment.seconds-elapsed);
        const breathing=resuscitationRespiration(next,step,segment);
        next=applyGasExchange(next,breathing,segment.pulmonary,step);
      }
    }
    if (seconds>0 || metabolic) {
      const breathing=metabolic||previousMetabolicSeconds>0
        ? resuscitationRespiration(next,seconds,resus) : respiration;
      next=applyGasExchange(next,breathing,resus.perfusion.pulmonary,seconds);
    }
    next.resus = {...resus,perfusion:{...resus.perfusion,etco2:next.etco2}};
  } else if (integrated && !supported) {
    // Keep lung gas stores for the next mechanical breath. Until then the
    // instructor's existing ventilation control supplies the live CPR values.
    const {neurology,...cardioPulmonary} = respiration;
    next.neurology = {...neurology,ventilationSource:current.ventilation>0?'manual':'apnea',
      sympatheticReserve:sympatheticReserve(next)};
    next.cardioPulmonary = {...cardioPulmonary,mechanics:null,perfusion:resus.perfusion.pulmonary,
      gas:{...cardioPulmonary.gas,rr:next.rr,etco2:next.etco2}};
  }
  return {state:next,clock:{owner:clock.owner,run:clock.run,at:now}};
}

export function pauseSessionResuscitation(state) {
  const resus = engine.pauseResuscitation(state.resus);
  if (!resus) return leaveResuscitation(state);
  return project(state,resus,'');
}

export function mayHandOffResuscitation(state) {
  const resus = engine.cleanResuscitation(state.resus);
  return resus?.phase==='rosc' && !resus.paused && resus.perfusion.spontaneous>0 &&
    !!hemodynamics.cleanHemodynamicState(state.hemo)?.paused;
}

function leaveResuscitation(state, changes={}) {
  const next = {...stopCardiopulmonary(state),...changes,resus:null,resusPacing:null,hemoRun:''};
  if (state.diseaseResus) next.diseaseResus=null;
  if (state.therapyElectrical) next.therapyElectrical = null;
  // Legacy monitors infer mechanical activity from rhythm.
  if (!Object.hasOwn(changes,'rhythm') && state.resus?.phase!=='rosc' &&
      organizedRhythms.has(next.rhythm)) next.rhythm = 'pea';
  const hemo = hemodynamics.cleanHemodynamicState(next.hemo);
  if (hemo) next.hemo = hemodynamics.cleanHemodynamicState({...hemo,
    linked:hemo.linked && hemodynamics.canLink(next),paused:null});
  return scenarioControl(next,'manual',true);
}

export function editDuringResuscitation(state,patch,clock,legacy) {
  const resus = engine.cleanResuscitation(state.resus);
  const integrated = hasCardiopulmonaryState(state);
  if (!resus || legacy || controlFields.some(key=>Object.hasOwn(patch,key)) || Object.hasOwn(patch,'hemo') ||
      (integrated && cardiopulmonaryVitalKeys.some(key=>Object.hasOwn(patch,key)))) {
    return {state:leaveResuscitation(state,patch),clock:null};
  }
  return {state:project(editCardiopulmonaryDrive({...state,...patch},patch.drive),resus,clock?.run || ''),clock};
}
