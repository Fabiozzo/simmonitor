import '../public/physiology-core.js';

const engine = globalThis.SimtactPhysiology;
const vitalKeys = ['hr', 'sys', 'dia'];
export const overrideKeys = [...vitalKeys, 'rhythm', 'caseId', 'phaseIdx', 'pz'];
export const clockTimeout = 4000;

export function stopCompensation(state, reason) {
  const hemo = engine.cleanHemodynamicState({...state.hemo, linked:false,
    autonomic:null, paused:reason === 'connection' ? state.hemo?.autonomic : null});
  return {...state, hemo, hemoReason:reason, hemoRun:''};
}

export function startCompensation(state, inputs, owner, now, run = owner) {
  if (state.hemo?.autonomic || !engine.canLink(state)) return null;
  const hemo = engine.cleanHemodynamicState({...inputs, linked:true, autonomic:null});
  hemo.autonomic = engine.cleanHemodynamicState(state.hemo)?.paused || engine.initializeAutonomicState(hemo.inputs);
  const next = project(state, hemo);
  return next && {state:{...next, hemoReason:'', hemoRun:run}, clock:{owner, at:now, run}};
}

function project(state, hemo) {
  const targets = engine.targetPatch(hemo);
  if (!targets) return null;
  const trk = {...state.trk};
  for (const key of vitalKeys) trk[key] = 0;
  return {...state, ...targets, trk, hemo};
}

export function tickCompensation(state, clock, sender, now) {
  if (!clock || clock.owner !== sender || !state.hemo?.autonomic) return null;
  const elapsed = now - clock.at;
  if (elapsed >= clockTimeout) return {state:stopCompensation(state,'connection'), clock:null};
  if (elapsed < 450) return null;
  if (!engine.canLink(state)) return {state:stopCompensation(state,'unsupported'), clock:null};
  const hemo = engine.cleanHemodynamicState(state.hemo);
  hemo.autonomic = engine.stepAutonomicState(hemo.autonomic, elapsed / 1000, hemo.inputs, hemo.reserve);
  const next = hemo.autonomic && project(state, hemo);
  return next ? {state:next, clock:{...clock, at:now}} :
    {state:stopCompensation(state,'range'), clock:null};
}

export function applySessionEdit(state, changes, clock, dynamicEdit = false, legacy = false) {
  const patch = {...changes};
  delete patch.rev;
  delete patch.hemoReason;
  delete patch.hemoRun;
  if ('hemo' in patch) patch.hemo = engine.cleanHemodynamicState({...patch.hemo, autonomic:null, paused:null});
  if (changes.hemo === null) patch.hemo = null;
  if (dynamicEdit) {
    if (!clock || !state.hemo?.autonomic || !patch.hemo?.linked) return null;
    const hemo = engine.cleanHemodynamicState({
      ...state.hemo, ...changes.hemo, inputs:{...state.hemo.inputs, ...changes.hemo.inputs},
      linked:true, autonomic:state.hemo.autonomic
    });
    const volumeDelta = changes.hemo.volumeDelta;
    const updated = Number.isFinite(volumeDelta) ? engine.volumeChange(hemo,volumeDelta) : hemo;
    return {state:{...state, hemo:updated}, clock};
  }
  if (!legacy && patch.trk) {
    patch.trk = {...state.trk, ...patch.trk};
    for (const key of Object.keys(patch.trk)) if (patch.trk[key] === null) delete patch.trk[key];
  }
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
