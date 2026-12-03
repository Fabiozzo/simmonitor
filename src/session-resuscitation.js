import '../public/physiology-core.js';
import '../public/resuscitation-core.js';

const hemodynamics = globalThis.SimtactPhysiology;
const engine = globalThis.SimtactResuscitation;

const organizedRhythms = new Set(['sinus','af','svt','bav1','bav2a','bav2b','bav3','paced']);
const rhythms = new Set([...organizedRhythms,'vf','vt','asys','pea','tdp']);
const types = new Set(['arrest','cpr','stop-cpr','rosc','rhythm','settings','resume','manual']);
const outputs = ['hr','sys','dia','etco2','rr'];
const controlFields = ['rhythm','caseId','phaseIdx','pz',...outputs];

const bounded = (value,min,max,fallback) =>
  Number.isFinite(value) ? Math.min(max,Math.max(min,value)) : fallback;

export function eligibleForResuscitation(state) {
  return state?.pz === 'ADULTO' && !state.caseId;
}

function prearrestBaseline(state, hemo) {
  const sys = bounded(state.sys,0,300,0);
  const dia = bounded(state.dia,0,sys,0);
  const map = dia + (sys-dia)/3;
  const autonomic = hemo?.autonomic || hemo?.paused;
  const dynamic = autonomic ? hemodynamics.deriveHemodynamics(hemo.inputs,autonomic) : null;
  const staticModel = hemo?.linked ? hemodynamics.hemodynamics(hemo.inputs) : null;
  // A manual session has pressure targets but no modelled CO. Use an illustrative
  // pressure-flow estimate and preserve zero as no available recovery reference.
  const co = map > 0 ? (dynamic?.co ?? staticModel?.co ?? map/16) : 0;
  return {sys,dia,hr:bounded(state.hr,0,300,0),rr:bounded(state.rr,0,80,0),
    etco2:bounded(state.etco2,0,120,0),co};
}

function holdHemodynamics(raw) {
  const hemo = hemodynamics.cleanHemodynamicState(raw);
  if (!hemo) return null;
  return hemodynamics.cleanHemodynamicState({...hemo,linked:false,autonomic:null,
    paused:hemo.autonomic || hemo.paused});
}

function project(state, resus, run) {
  const {sys,dia,etco2} = resus.perfusion;
  const rr = resus.ventilating ? (resus.baseline.rr || 10) : 0;
  const trk = {...state.trk};
  for (const key of outputs) trk[key] = 0;
  return {...state,resus,hemoRun:run,trk,sys:Math.round(sys),dia:Math.round(dia),etco2,rr};
}

function electricalState(state, action, defaults={}) {
  const rhythm = action.rhythm ?? defaults.rhythm ?? state.rhythm;
  if (!rhythms.has(rhythm)) return null;
  if (action.hr!=null && (!Number.isInteger(action.hr) || action.hr<0 || action.hr>300)) return null;
  const fallbackRate = bounded(state.hr,0,300,0);
  const hr = rhythm === 'vf' || rhythm === 'asys' ? 0 : (action.hr ?? defaults.hr ?? fallbackRate);
  return {rhythm,hr,vtPulse:false};
}

function reject(reason) { return {reason}; }

export function issueResuscitation(state,clock,action,owner,now,newRun) {
  if (!state || !owner || !types.has(action?.type)) return reject('unavailable');
  const current = engine.cleanResuscitation(state.resus);
  if (!current) {
    if (action.type !== 'arrest' || !eligibleForResuscitation(state)) return reject('unavailable');
    if (clock && clock.owner !== owner) return reject('active');
    if (clock && action.run !== clock.run) return reject('stale');
    const electrical = electricalState(state,action,{rhythm:'pea',hr:60});
    if (!electrical) return reject('rhythm');
    const hemo = hemodynamics.cleanHemodynamicState(state.hemo);
    const baseline = engine.initializeResuscitation(prearrestBaseline(state,hemo));
    const resus = engine.applyResuscitation(baseline,{...action,type:'settings'});
    const lease = {owner,at:now,run:clock?.run || newRun};
    const updated = {...state,...electrical,hemo:holdHemodynamics(hemo),hemoReason:''};
    return {state:project(updated,resus,lease.run),clock:lease,acquired:!clock};
  }
  if (!current.paused && (!clock || action.run!==clock.run)) return reject('stale');
  if (action.type === 'manual') {
    return {state:leaveResuscitation(state),clock:null};
  }
  if (!eligibleForResuscitation(state)) return reject('unavailable');
  if (current.paused) {
    if (action.type !== 'resume' || clock) return reject('unavailable');
    const lease = {owner,at:now,run:newRun};
    const resus = engine.resumeResuscitation(current);
    return resus ? {state:project(state,resus,lease.run),clock:lease,acquired:true} : reject('unavailable');
  }
  if (action.type === 'resume') return reject('active');

  let updated = state;
  if (action.type === 'rhythm' || action.type === 'rosc' || action.type === 'arrest') {
    const defaults = action.type === 'arrest' ? {rhythm:'pea',hr:60} : {};
    const electrical = electricalState(state,action,defaults);
    if (!electrical || ((action.type==='rosc' || (current.phase==='rosc' && action.type==='rhythm')) &&
      (!organizedRhythms.has(electrical.rhythm) || electrical.hr===0))) return reject('rhythm');
    updated = {...state,...electrical};
  }
  if (action.type === 'rosc' && (current.baseline.co<=0 || current.baseline.sys<=0)) return reject('unavailable');
  const resus = action.type === 'rhythm' ? current : engine.applyResuscitation(current,action);
  if (!resus) return reject('unavailable');
  const startsPhase = resus.phase!==current.phase || action.type==='arrest';
  return {state:project(updated,resus,clock.run),clock:startsPhase ? {...clock,phaseAt:now} : clock};
}

export function advanceResuscitation(state,clock,elapsed) {
  const now = clock.at+elapsed;
  const phaseStart = Math.max(clock.at,clock.phaseAt ?? clock.at);
  const resus = engine.stepResuscitation(state.resus,(now-phaseStart)/1000);
  if (!resus || resus.paused) return null;
  return {state:project(state,resus,clock.run),clock:{owner:clock.owner,run:clock.run,at:now}};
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
  const next = {...state,...changes,resus:null,hemoRun:''};
  // Legacy monitors infer mechanical activity from rhythm. Preserve no-pulse
  // semantics on manual exit unless the instructor explicitly chose a rhythm.
  if (!Object.hasOwn(changes,'rhythm') && state.resus?.phase!=='rosc' &&
      organizedRhythms.has(next.rhythm)) next.rhythm = 'pea';
  const hemo = hemodynamics.cleanHemodynamicState(next.hemo);
  if (hemo) next.hemo = hemodynamics.cleanHemodynamicState({...hemo,
    linked:hemo.linked && hemodynamics.canLink(next),paused:null});
  return next;
}

export function editDuringResuscitation(state,patch,clock,legacy) {
  if (legacy || controlFields.some(key=>Object.hasOwn(patch,key)) || Object.hasOwn(patch,'hemo')) {
    return {state:leaveResuscitation(state,patch),clock:null};
  }
  return {state:project({...state,...patch},state.resus,clock?.run || ''),clock};
}
