import '../public/physiology-core.js';
import {advanceResuscitation, editDuringResuscitation, mayHandOffResuscitation, pauseSessionResuscitation} from './session-resuscitation.js';
import {advanceTherapy, conventionalTherapyEffects} from './session-therapy.js';
export {issueResuscitation} from './session-resuscitation.js';
export {issueTherapy} from './session-therapy.js';

const engine = globalThis.SimtactPhysiology;
const vitalKeys = ['hr', 'sys', 'dia'];
export const overrideKeys = [...vitalKeys, 'rhythm', 'caseId', 'phaseIdx', 'pz'];
export const clockTimeout = 4000;
const handoffDuration = 6;

function mergeReserves(previous, incoming) {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return previous;
  return {...previous, ...incoming};
}

export function stopCompensation(state, reason) {
  const hemo = engine.cleanHemodynamicState({...state.hemo, linked:false,
    autonomic:null, paused:reason === 'connection' ? state.hemo?.autonomic : null});
  return {...state, hemo, hemoReason:reason, hemoRun:'',
    ...(reason!=='connection' && state.hemoHandoff ? {hemoHandoff:null} : {})};
}

export function startCompensation(state, profile, owner, now, run = owner) {
  if (state.hemo?.autonomic || !engine.canLink(state) ||
      (state.resus && !mayHandOffResuscitation(state))) return null;
  const previous = engine.cleanHemodynamicState(state.hemo);
  // Restore the retained substrate during the handoff. Further edits use the usual controls.
  if (state.resus || state.hemoHandoff) profile = {};
  const hemo = engine.cleanHemodynamicState({linked:true,
    inputs:{...previous?.inputs,...profile?.inputs}, transition:profile?.transition??previous?.transition,
    reserve:profile?.reserve??previous?.reserve, reserves:mergeReserves(previous?.reserves,profile?.reserves)});
  hemo.autonomic = previous?.paused || engine.initializeAutonomicState(hemo.inputs);
  let starting = state;
  if (state.resus) {
    const {hr,sys,dia} = state;
    const co = state.resus.perfusion.spontaneous;
    starting = {...state,resus:null,resusPacing:null,hemoHandoff:{from:{hr,sys,dia,co},co,elapsed:0}};
    if (state.therapyElectrical) starting.therapyElectrical = null;
  }
  const next = project(starting, hemo);
  return next && {state:{...next, hemoReason:'', hemoRun:run}, clock:{owner, at:now, run}};
}

function project(state, hemo, seconds=0) {
  const effects = conventionalTherapyEffects(state,hemo);
  const targets = engine.targetPatch(hemo,effects);
  if (!targets) return null;
  const trk = {...state.trk};
  for (const key of vitalKeys) trk[key] = 0;
  const projected = {...state,...targets,trk,hemo};
  const handoff = state.hemoHandoff;
  if (!handoff) return projected;

  const elapsed = handoff.elapsed+seconds;
  if (elapsed>=handoffDuration) return {...projected,hemoHandoff:null};
  const mix = elapsed/handoffDuration;
  const interpolate = (from,to)=>from+(to-from)*mix;
  for (const key of vitalKeys) projected[key] = Math.round(interpolate(handoff.from[key],targets[key]));
  const {co} = engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,effects);
  projected.hemoHandoff = {...handoff,elapsed,co:interpolate(handoff.from.co,co)};
  return projected;
}

export function tickCompensation(state, clock, sender, now) {
  if (!clock || clock.owner !== sender || !state.hemo?.autonomic) return null;
  const elapsed = now - clock.at;
  if (elapsed >= clockTimeout) return {state:stopCompensation(state,'connection'), clock:null};
  if (elapsed < 450) return null;
  if (!engine.canLink(state)) return {state:stopCompensation(state,'unsupported'), clock:null};
  const hemo = engine.cleanHemodynamicState(state.hemo);
  const seconds = Math.min(elapsed/1000,0.5);
  const perfusion = state.therapy ? state.hemoHandoff?.co ??
    engine.deriveHemodynamics(hemo.inputs,hemo.autonomic,conventionalTherapyEffects(state,hemo)).co : undefined;
  const current = advanceTherapy(state,seconds,perfusion);
  const effects = conventionalTherapyEffects(current,hemo);
  hemo.autonomic = engine.stepAutonomicState(hemo.autonomic,elapsed/1000,hemo.inputs,hemo.reserve,hemo.reserves,effects);
  const next = hemo.autonomic && project(current,hemo,seconds);
  return next ? {state:next, clock:{...clock, at:now}} :
    {state:stopCompensation(state,'range'), clock:null};
}

export function pausePhysiology(state) {
  return state.resus ? pauseSessionResuscitation(state) : stopCompensation(state,'connection');
}

export function tickPhysiology(state,clock,sender,now) {
  if (!state.resus) return tickCompensation(state,clock,sender,now);
  if (!clock || clock.owner!==sender || state.resus.paused) return null;
  const elapsed = now-clock.at;
  if (elapsed>=clockTimeout) return {state:pausePhysiology(state),clock:null};
  if (elapsed<450) return null;
  return advanceResuscitation(state,clock,elapsed);
}

export function applySessionEdit(state, changes, clock, dynamicEdit = false, legacy = false) {
  const patch = {...changes};
  delete patch.rev;
  delete patch.hemoReason;
  delete patch.hemoRun;
  delete patch.resus;
  delete patch.resusPacing;
  delete patch.hemoHandoff;
  delete patch.therapy;
  delete patch.therapyElectrical;
  if (dynamicEdit) {
    if (state.resus) return null;
    if (!clock || !state.hemo?.autonomic || changes.hemo?.linked !== true) return null;
    const hemo = engine.cleanHemodynamicState({
      ...state.hemo, ...changes.hemo, inputs:{...state.hemo.inputs, ...changes.hemo.inputs},
      reserves:mergeReserves(state.hemo.reserves,changes.hemo.reserves),
      linked:true, autonomic:state.hemo.autonomic
    });
    const volumeDelta = changes.hemo.volumeDelta;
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
  if (state.resus) return editDuringResuscitation(state,patch,clock,legacy);
  const next = {...state, ...patch};
  const manual = overrideKeys.some(key => Object.hasOwn(patch, key));
  // An explicit legacy calculation carries its own static targets.
  const staticCalculation = patch.hemo?.linked && vitalKeys.every(key => Object.hasOwn(patch,key));
  if (state.hemo?.autonomic || clock) {
    if (!engine.canLink(next)) return {state:stopCompensation(next,'unsupported'), clock:null};
    if (manual || legacy || (patch.hemo && !patch.hemo.linked) || patch.hemo === null) {
      return {state:stopCompensation(next,'manual'), clock:null};
    }
    next.hemo = state.hemo;
    return {state:next, clock};
  }
  if (next.hemo?.linked && (!engine.canLink(next) || (manual && !staticCalculation && !legacy))) {
    return {state:stopCompensation(next,engine.canLink(next)?'manual':'unsupported'), clock:null};
  }
  if (next.hemo?.paused && (manual || !engine.canLink(next))) {
    return {state:stopCompensation(next,engine.canLink(next)?'manual':'unsupported'), clock:null};
  }
  if (patch.hemo) next.hemoReason = patch.hemo.linked ? '' : ((state.hemo?.linked||state.hemo?.paused) ? 'manual' : state.hemoReason);
  return {state:next, clock:null};
}
