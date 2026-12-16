import '../public/physiology-core.js';
import {
  activateMetabolism, advanceCirculation, applyGasExchange, canLinkCardiopulmonary, cardiopulmonaryVitalKeys,
  editCardiopulmonaryDrive, hasCardiopulmonaryState, prepareRespiration, resetCirculation,
  startCardiopulmonary, stopCardiopulmonary
} from './session-cardiopulmonary.js';
import {completeBloodGasResults} from './session-blood-gas.js';
import {hasMetabolism, upgradeSessionMetabolism} from './session-metabolism.js';
import {advanceDisease,applyDiseaseCommand,diseaseDrivers,diseaseModifiers,keepDiseaseForPatient} from './session-disease.js';
import {issuePlr,advancePlr,measurePlr} from './session-plr.js';
import {measureIndices,resetIndices} from './session-indices.js';
import {loadingVolume} from './session-renal.js';
import {clearPatient,managedScenario,scenarioControl} from './session-eligibility.js';
import {
  activateResuscitationMetabolism, advanceResuscitation, editDuringResuscitation, issueResuscitation,
  mayHandOffResuscitation, pauseSessionResuscitation
} from './session-resuscitation.js';
import {advanceTherapy, conventionalTherapyEffects, requiresIntegratedTherapy,
  issueTherapy as applyTherapyCommand} from './session-therapy.js';
import {respiratoryStress,respiratoryDrivers,collapseRisk} from './respiratory-stress.js';
export {issueResuscitation};
export {hasCardiopulmonaryState, resuscitationVentilator, setIntegratedVentilator,
  startCardiopulmonary, validatedVentilator} from './session-cardiopulmonary.js';

const engine = globalThis.SimtactPhysiology;
const vitalKeys = ['hr', 'sys', 'dia'];
export const overrideKeys = [...vitalKeys, 'rhythm', 'caseId', 'phaseIdx', 'pz'];
export const clockTimeout = 4000;
const handoffDuration = 6;
const nominalInputs = engine.cleanHemodynamicState({}).inputs;

function mergeReserves(previous, incoming) {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return previous;
  return {...previous, ...incoming};
}

function configuredInputs(model) {
  if (model?.configured) return model.configured;
  return Object.keys(nominalInputs).filter(key=>model?.inputs && model.inputs[key]!==nominalInputs[key]);
}

function prepareProfile(previous,profile) {
  const saved = configuredInputs(previous);
  const incoming = engine.cleanHemodynamicState(profile);
  const selected = configuredInputs(incoming).filter(key=>!saved.includes(key));
  const inputs = {...previous?.inputs};
  for (const key of selected) inputs[key] = incoming.inputs[key];
  return engine.cleanHemodynamicState({linked:true,inputs,configured:[...saved,...selected],
    transition:previous?.transition??profile?.transition, reserve:previous?.reserve??profile?.reserve,
    reserves:mergeReserves(profile?.reserves,previous?.reserves)});
}

export function stopCompensation(state, reason) {
  const hemo = engine.cleanHemodynamicState({...state.hemo, linked:false,
    autonomic:null, paused:reason === 'connection' ? state.hemo?.autonomic : null});
  const patient = reason==='connection' ? state : stopCardiopulmonary(state);
  return {...patient, hemo, hemoReason:reason, hemoRun:'',
    ...(state.diseaseStatus ? {diseaseStatus:null} : {}),
    ...(reason!=='connection' && state.hemoHandoff ? {hemoHandoff:null} : {})};
}

function linkedAllowed(state, integrated=hasCardiopulmonaryState(state)) {
  return integrated ? canLinkCardiopulmonary(state) : engine.canLink(state);
}

function canStartCompensation(state,profile) {
  return linkedAllowed(state,hasCardiopulmonaryState(state)||profile?.cardiopulmonary===true||profile?.metabolism===true) &&
    (!state.resus || mayHandOffResuscitation(state));
}

function initializeMetabolicProjection(state,{reset=false,mechanics}={}) {
  if (hasMetabolism(state) && !reset) return state.disease ? upgradeSessionMetabolism(state) : state;
  const {hemo} = state;
  const flow = state.hemoHandoff?.co ?? state.cardioPulmonary?.perfusion ?? engine.deriveHemodynamics(
    hemo.inputs,hemo.autonomic,conventionalTherapyEffects(state,hemo),state.cardioPulmonary?.circulation).co;
  return activateMetabolism(state,flow,{reset,mechanics});
}

// Solve the inverse admission problem with disease, thoracic pressure and
// baroreflex already present. Only these local iterates evolve. The ventilator
// (even if already on) acts from the first real tick, never as a fit target.
function fitScape(state,seed){
  const modifiers=diseaseModifiers(state);
  const {hr,sys,dia}=state;
  const pp=sys-dia, map=dia+pp/3;
  const inputs={...seed.inputs};
  const reserve=(seed.reserve??100)*modifiers.reserve/100;
  const reference=prepareRespiration({...state,vent:null,airwaySettings:{...state.airwaySettings,variability:false}},0);
  let cp=reference,autonomic=seed.autonomic;
  for(let i=0;i<450;i++){
    const hemo={...seed,inputs,autonomic};
    const effects=conventionalTherapyEffects(state,hemo);
    const baseline=engine.deriveHemodynamics(inputs,autonomic,effects);
    const previousStroke=cp.circulation.strokeFactor;
    cp=advanceCirculation(cp,0.5,{hemo,effects,baseline,modifiers,loading:0});
    const targets=diseaseDrivers(inputs,modifiers);
    autonomic=engine.stepAutonomicState(autonomic,0.5,targets,reserve,hemo.reserves,effects,cp.circulation);
    const x=engine.deriveHemodynamics(inputs,autonomic,effects,cp.circulation);
    if(i>100&&Math.abs(previousStroke-cp.circulation.strokeFactor)<1e-5&&
        Math.max(Math.abs(x.hr-hr),Math.abs(x.sys-sys),Math.abs(x.dia-dia))<0.01){
      const checked=engine.cleanHemodynamicState({...hemo,autonomic});
      if(!checked||['hr','contractility','svr'].some(k=>checked.inputs[k]!==inputs[k]))return null;
      return project({...state,cardioPulmonary:{...state.cardioPulmonary,circulation:cp.circulation}},checked);
    }
    // Numerical relaxation gains only. Subtract the MAP change predicted
    // from the pulse-pressure correction (delta SV = compliance * delta PP)
    // before adjusting vascular resistance.
    inputs.hr+=0.06*(hr-x.hr);
    inputs.contractility+=0.06*(pp-x.pp);
    inputs.svr+=0.04*(map-x.map-(pp-x.pp)*x.svr*inputs.compliance*hr/1000);
  }
  return null;
}

export function startCompensation(state, profile, owner, now, run = owner) {
  if (state?.hemo?.autonomic || !canStartCompensation(state,profile)) return null;
  const previous = engine.cleanHemodynamicState(state.hemo);
  const settings = prepareProfile(previous,previous?.paused ? {} : profile);
  const clock = {owner,at:now,run};
  const metabolic = profile?.metabolism===true || !!state.disease;
  let starting = profile?.cardiopulmonary===true || metabolic ? startCardiopulmonary(state) : state;
  const sameVitals = sample=>sample && vitalKeys.every(key=>sample[key]===state[key]);
  const finish = (sample,mechanics)=>{
    if (!sample) return null;
    const patient = metabolic ? initializeMetabolicProjection(sample,{
      mechanics,reset:!hasCardiopulmonaryState(state)&&!state.disease&&!managedScenario(state)
    }) : sample;
    return {state:{...patient,hemoReason:'',hemoRun:run},clock};
  };
  if (previous?.paused) {
    const hemo = {...settings,autonomic:previous.paused};
    if (state.resus) {
      starting = {...beginHandoff(resetCirculation(starting),state.resus.perfusion.spontaneous),
        resus:null,resusPacing:null,...(state.diseaseResus ? {diseaseResus:null} : {})};
      if (state.therapyElectrical) starting.therapyElectrical = null;
    }
    const next = project(starting,hemo);
    if (sameVitals(next) || state.resus) return finish(next);
    if (state.hemoReason==='range' && managedScenario(state)) return finish(next);
    if (state.hemoHandoff) return finish(project(beginHandoff(starting,state.hemoHandoff.co),hemo));
    // A therapy override can change the projection while the clock is paused.
    // Reconstruct from the last committed sample for v2. Retain the saved v1 model on resume.
    if (previous.paused.version===1) return null;
  }
  const effectsAt = state.therapy ? hr=>conventionalTherapyEffects(state,{...settings,inputs:{...settings.inputs,hr}}) : undefined;
  // A low-output presentation should not be fitted as a normal pump with
  // vasodilation. Fit the initial drivers, then remove the disease offsets
  // from the underlying targets only. Respect any explicitly fixed inputs.
  let hemo;
  if(state.disease?.config.profile==='lv-shock'&&managedScenario(state)&&
      !previous?.paused&&!settings.configured?.length){
    const delta=diseaseModifiers(state);
    const contractility=100+delta.contractility;
    const fit=engine.fitHemodynamicState(state,{...settings,inputs:{...settings.inputs,contractility}},
      {effectsAt,configured:['contractility']});
    if(fit&&fit.inputs.svr-delta.svr>=25){
      hemo={...fit,configured:[],inputs:{...fit.inputs,contractility:100,svr:fit.inputs.svr-delta.svr}};
    }
  }
  hemo??=engine.fitHemodynamicState(state,settings,{effectsAt});
  if(hemo&&state.disease?.config.profile==='scape'&&managedScenario(state)&&
      state.scenario.elapsed===0&&!previous&&!state.cardioPulmonary&&!state.resus&&
      !settings.configured?.length&&!state.therapy?.journal?.length&&!state.vevt&&
      !state.metabolismSettings?.airwayObstructed&&!state.airwaySettings?.bagging&&
      state.rr>0&&starting.cardioPulmonary?.drive>0){
    const fitted=fitScape(starting,hemo);
    if(sameVitals(fitted)){
      // Seed gas stores from the same pre-support patient, even with NIV already on.
      return finish(fitted,prepareRespiration({...fitted,vent:null},0).mechanics);
    }
  }
  const next = hemo && project(resetCirculation(starting),hemo);
  return sameVitals(next) ? finish(next) : null;
}

function beginHandoff(state,co) {
  const {hr,sys,dia} = state;
  const cardioPulmonary = hasCardiopulmonaryState(state)
    ? {...state.cardioPulmonary,perfusion:co} : state.cardioPulmonary;
  return {...state,...(cardioPulmonary ? {cardioPulmonary} : {}),
    hemoHandoff:{from:{hr,sys,dia,co},co,elapsed:0}};
}

export function requestCompensation(state,profile,clock,owner,now,run = owner) {
  if (state?.disease || managedScenario(state)) profile = {...profile,cardiopulmonary:true,metabolism:true};
  if (state?.hemo?.autonomic) {
    if (owner && clock && profile?.metabolism===true && hasCardiopulmonaryState(state) && !hasMetabolism(state)) {
      return {state:initializeMetabolicProjection(state),clock,upgraded:true};
    }
    return {reason:'active'};
  }
  if (!owner || !canStartCompensation(state,profile) || (state.resus ? clock?.owner!==owner : !!clock)) {
    return {reason:'unavailable'};
  }
  return startCompensation(state,profile,owner,now,run) ?? {reason:'unrepresentable'};
}

export function issueDisease(state,clock,action,owner,now,run=owner) {
  if (!owner || (managedScenario(state) && action?.type!=='intervene')) return {reason:'unavailable'};
  const next=applyDiseaseCommand(state,clock,action,run);
  if (!next.state || action.type!=='start') return next;
  if (!clock) {
    const started=requestCompensation(next.state,{cardiopulmonary:true,metabolism:true},clock,owner,now,run);
    return started.state ? {...started,acquired:true} : started;
  }
  if (!state.hemo?.autonomic || !canLinkCardiopulmonary(state)) return {reason:'unavailable'};
  const patient=initializeMetabolicProjection(startCardiopulmonary(next.state));
  return {state:upgradeSessionMetabolism(patient),clock};
}

export function issueTherapy(state,clock,action,owner,now,run = owner) {
  if(action?.type==='plr-start'||action?.type==='plr-stop'){
    return owner?issuePlr(state,clock,action):{reason:'unavailable'};
  }
  const integrated=requiresIntegratedTherapy(action);
  const metabolic = action?.metabolism===true || integrated;
  const next = applyTherapyCommand(state,clock,action,()=>state.resus || managedScenario(state)
    ? {reason:'unavailable'}
    : requestCompensation(state,{cardiopulmonary:action?.cardiopulmonary===true,metabolism:metabolic},
      clock,owner,now,run));
  if (clock && metabolic && next.state && !hasMetabolism(next.state)) {
    const patient = integrated ? startCardiopulmonary(next.state) : next.state;
    if (hasCardiopulmonaryState(patient)) {
      if (patient.resus) return {...next,state:activateResuscitationMetabolism(patient)};
      if (patient.hemo?.autonomic) return {...next,state:initializeMetabolicProjection(patient)};
    }
  }
  return next;
}

function project(state, hemo, seconds=0) {
  const effects = conventionalTherapyEffects(state,hemo);
  const circulation = state.cardioPulmonary?.circulation;
  const targets = engine.targetPatch(hemo,effects,circulation);
  if (!targets) return null;
  const trk = {...state.trk};
  for (const key of vitalKeys) trk[key] = 0;
  const projected = {...state,...targets,trk,hemo};
  if (state.disease) projected.diseaseStatus=engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,effects,circulation);
  const handoff = state.hemoHandoff;
  if (!handoff) return projected;

  const elapsed = handoff.elapsed+seconds;
  if (elapsed>=handoffDuration) return {...projected,hemoHandoff:null};
  const mix = elapsed/handoffDuration;
  const interpolate = (from,to)=>from+(to-from)*mix;
  for (const key of vitalKeys) projected[key] = Math.round(interpolate(handoff.from[key],targets[key]));
  const {co} = engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,effects,circulation);
  projected.hemoHandoff = {...handoff,elapsed,co:interpolate(handoff.from.co,co)};
  return projected;
}

function advanceCompensation(state,seconds) {
  const hemo = engine.cleanHemodynamicState(state.hemo);
  const perfusion = state.therapy ? state.hemoHandoff?.co ?? state.cardioPulmonary?.perfusion ??
    engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,conventionalTherapyEffects(state,hemo),
      state.cardioPulmonary?.circulation).co : undefined;
  const treated=advanceTherapy(state,seconds,perfusion);
  const current=advancePlr(respiratoryStress(advanceDisease(treated,seconds),seconds),seconds);
  const modifiers = diseaseModifiers(current);
  const effects = conventionalTherapyEffects(current,hemo);
  const integrated = hasCardiopulmonaryState(current);
  const cardiorespiration = integrated ? advanceCirculation(prepareRespiration(current,seconds),seconds,{
    hemo,effects,modifiers,loading:loadingVolume(current),baseline:engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,effects)
  }) : undefined;
  const circulation = cardiorespiration?.circulation;
  const targets=diseaseDrivers(hemo.inputs,modifiers);
  const reserve=modifiers ? (hemo.reserve??100)*modifiers.reserve/100 : hemo.reserve;
  const adjusted=respiratoryDrivers(targets,reserve,current.disease?.response);
  hemo.autonomic = engine.stepAutonomicState(hemo.autonomic,seconds,adjusted.inputs,
    adjusted.reserve,hemo.reserves,effects,circulation);
  let next = hemo.autonomic && project(integrated ? {...current,cardioPulmonary:cardiorespiration} : current,hemo,seconds);
  if (next && integrated) {
    const hemodynamics=next.diseaseStatus??engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,effects,circulation);
    const flow=next.hemoHandoff?.co??hemodynamics.co;
    next=measureIndices(measurePlr(applyGasExchange(next,cardiorespiration,flow,seconds)),hemodynamics.sv);
  }
  return next;
}

function advanceClock(state,clock,sender,now,managed) {
  if (!clock || clock.owner!==sender || (state.resus ? state.resus.paused : !state.hemo?.autonomic)) return null;
  const elapsed=now-clock.at;
  if (elapsed>=clockTimeout) return {state:pausePhysiology(state),clock:null};
  if (elapsed<450) return null;
  if (!state.resus && !linkedAllowed(state)) {
    return {state:scenarioControl(stopCompensation(state,'unsupported'),'paused'),clock:null};
  }
  let patient=state;
  let lease=clock;
  // A resuscitation command may have divided the interval before the next tick.
  // Its pending accounting belongs to the first step, which must reach that phase boundary.
  let at=lease.at;
  while (at<now) {
    const boundary=Math.min(now,Math.max(at,lease.phaseAt??at)+500);
    if (patient.resus) {
      const next=advanceResuscitation(patient,lease,boundary-at);
      if (!next) return {state:pausePhysiology(patient),clock:null};
      patient=next.state;
      lease=next.clock;
    } else {
      const next=advanceCompensation(patient,(boundary-at)/1000);
      if (!next) {
        // Keep the last representable step intact for instructor recovery.
        const frozen=managedScenario(patient)?{...pausePhysiology(patient),hemoReason:'range'}:
          stopCompensation(patient,'range');
        return {state:frozen,clock:null};
      }
      patient=next;
      lease={...lease,at:boundary};
      if(managed&&managedScenario(patient)&&patient.disease?.config.autoPea===true&&
          !patient.hemoHandoff&&collapseRisk(patient)){
        const arrest=issueResuscitation(patient,lease,{type:'arrest',run:lease.run,
          rhythm:'pea',hr:patient.hr,ventilation:0},sender,boundary,lease.run);
        if(arrest.state){
          patient=arrest.state;
          lease=arrest.clock;
        }
      }
    }
    if (managed && managedScenario(patient)) {
      const {scenario}=patient;
      const elapsed=scenario.elapsed+(boundary-at)/1000;
      const override=scenario.override?.expiresAt>elapsed ? scenario.override : null;
      patient={...patient,scenario:{...scenario,elapsed,override}};
    }
    at=boundary;
  }
  return {state:managed ? completeBloodGasResults(patient,now) : patient,clock:lease};
}

export function tickCompensation(state,clock,sender,now) {
  if (state.resus) return null;
  return advanceClock(state,clock,sender,now,false);
}

export function pausePhysiology(state) {
  const patient = state.resus ? pauseSessionResuscitation(state) : stopCompensation(state,'connection');
  return scenarioControl(patient,'paused');
}

export function tickPhysiology(state,clock,sender,now) {
  return advanceClock(state,clock,sender,now,true);
}

export function applySessionEdit(state, changes, clock, dynamicEdit = false, legacy = false) {
  const patch = {...changes};
  const startPatient=patch.startPatient===true&&patch.caseId&&patch.phaseIdx===0&&!managedScenario(state);
  delete patch.startPatient;
  // Only a live edit can attach intent to a zero. Never infer it from a
  // full seed or an older snapshot, where zero was also the empty value.
  delete patch.apneaRequested;
  if(!managedScenario(state)&&(legacy||['drive','rr','caseId','pz'].some(k=>Object.hasOwn(patch,k)))){
    if(!legacy&&patch.drive===0&&!patch.caseId)patch.apneaRequested=true;
    else if(state.apneaRequested)patch.apneaRequested=false;
  }
  delete patch.rev;
  delete patch.hemoReason;
  delete patch.hemoRun;
  delete patch.resus;
  delete patch.resusPacing;
  delete patch.hemoHandoff;
  delete patch.renal;
  delete patch.urineMl;
  delete patch.ppv;
  delete patch.therapy;
  delete patch.therapyElectrical;
  delete patch.cardioPulmonary;
  delete patch.metabolism;
  delete patch.metabolismSettings;
  delete patch.pulseOxUsable;
  delete patch.egaSamples;
  delete patch.airwaySettings;
  delete patch.neurology;
  delete patch.disease;
  delete patch.diseaseStatus;
  delete patch.diseaseResus;
  delete patch.scenario;
  delete patch.scenarioPlan;
  delete patch.scenarioReceipts;
  if (patch.show?.source==='scenario') {
    const {source,...manualShow}=patch.show;
    patch.show=manualShow;
  }
  if (managedScenario(state)) {
    if (legacy || ['caseId','phaseIdx','pz'].some(key=>Object.hasOwn(patch,key)&&patch[key]!==state[key])) return null;
    for (const key of ['caseId','phaseIdx','pz']) delete patch[key];
  }
  if (Object.hasOwn(patch.show??{},'report') || state.egaSamples?.some(sample=>sample.id===patch.show?.id)) delete patch.show;
  const integrated = hasCardiopulmonaryState(state);
  if (integrated) delete patch.vent;
  if(startPatient){
    // A new exercise owns its clinical state, even on a same-case restart.
    const fresh=clearPatient({...state,...patch});
    return {state:{...fresh,show:patch.show??null,trend:patch.trend??0,vAppl:{act:false,dSys:0,dHr:0},
      patientRevision:(state.patientRevision??0)+1},clock:null};
  }
  if (dynamicEdit) {
    if (state.resus) return null;
    if (!clock || !state.hemo?.autonomic || changes.hemo?.linked !== true) return null;
    const volumeDelta = changes.hemo.volumeDelta;
    const edited = Object.keys(nominalInputs).filter(key=>Number.isFinite(changes.hemo.inputs?.[key]));
    if (Number.isFinite(volumeDelta) && volumeDelta!==0) edited.push('volume');
    const hemo = engine.cleanHemodynamicState({
      ...state.hemo, ...changes.hemo, inputs:{...state.hemo.inputs, ...changes.hemo.inputs},
      configured:[...new Set([...configuredInputs(state.hemo),...edited])],
      reserves:mergeReserves(state.hemo.reserves,changes.hemo.reserves),
      linked:true, autonomic:state.hemo.autonomic
    });
    const updated = Number.isFinite(volumeDelta) ? engine.volumeChange(hemo,volumeDelta) : hemo;
    return {state:{...state, hemo:updated}, clock};
  }
  if ('hemo' in patch && patch.hemo !== null) {
    patch.hemo = engine.cleanHemodynamicState({...patch.hemo, autonomic:null, paused:null,
      reserves:mergeReserves(state.hemo?.reserves,changes.hemo?.reserves)});
  }
  if (!legacy && patch.trk) {
    patch.trk = {...state.trk, ...patch.trk};
    for (const key of Object.keys(patch.trk)) if (patch.trk[key] === null) delete patch.trk[key];
  }
  if (state.resus) {
    const edit = editDuringResuscitation(state,patch,clock,legacy);
    return edit && {...edit,state:keepDiseaseForPatient(state,edit.state)};
  }
  let next = editCardiopulmonaryDrive(keepDiseaseForPatient(state,{...state,...patch}),patch.drive);
  if(['artOn','drive','vlink','vevt','lC','lR'].some(k=>state[k]!==next[k]))next=resetIndices(next);
  const manual = overrideKeys.some(key=>Object.hasOwn(patch,key)) ||
    ((integrated||managedScenario(state)) && cardiopulmonaryVitalKeys.some(key=>Object.hasOwn(patch,key)));
  // An explicit legacy calculation carries its own static targets.
  const staticCalculation = patch.hemo?.linked && vitalKeys.every(key => Object.hasOwn(patch,key));
  if (managedScenario(state) && (manual || (Object.hasOwn(patch,'hemo') && !patch.hemo?.linked))) {
    return {state:scenarioControl(stopCompensation(next,'manual'),'manual',true),clock:null};
  }
  if (state.hemo?.autonomic || clock) {
    if (!linkedAllowed(next)) return {state:stopCompensation(next,'unsupported'), clock:null};
    if (manual || legacy || (patch.hemo && !patch.hemo.linked) || patch.hemo === null) {
      return {state:stopCompensation(next,'manual'), clock:null};
    }
    next.hemo = state.hemo;
    return {state:next, clock};
  }
  if (next.hemo?.linked && (!engine.canLink(next) || (manual && !staticCalculation && !legacy))) {
    return {state:stopCompensation(next,engine.canLink(next)?'manual':'unsupported'), clock:null};
  }
  if (next.hemo?.paused && (manual || !linkedAllowed(next))) {
    return {state:stopCompensation(next,linkedAllowed(next)?'manual':'unsupported'), clock:null};
  }
  if (patch.hemo) next.hemoReason = patch.hemo.linked ? '' : ((state.hemo?.linked||state.hemo?.paused) ? 'manual' : state.hemoReason);
  return {state:next, clock:null};
}
