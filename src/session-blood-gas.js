import {hasMetabolism,inspiredOxygen} from './session-metabolism.js';

const turnaroundSeconds = 15;
const sampleLimit = 24;
const sampleId = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const audiences = new Set(['monitor','schermo','tutti']);
const templates = new Set(['simtact','poct']);
const units = new Set(['conventional','si']);
const allowedFields = {
  sample:['sampleType','immediate'],publish:['to','template','units'],supplement:['values']
};
const metabolismModel = globalThis.SimtactMetabolism;

function withAnionGap(results,baseline,manual) {
  const updated = {...results};
  const na = manual?.na ?? baseline?.na;
  const cl = manual?.cl ?? baseline?.cl;
  const hco3 = results.hco3;
  if ([na,cl,hco3].every(Number.isFinite)) updated.anionGap = na-(cl+hco3);
  else delete updated.anionGap;
  return updated;
}

function prepareSample(state,id,now,immediate) {
  const {gas,oxygen,acidBase,lactate,stores,elapsed,samplingQuality} = state.metabolism;
  const mechanics = state.cardioPulmonary.mechanics;
  const {hr,sys,dia,rr,temp10} = state;
  const fio2 = inspiredOxygen(state,mechanics);
  const baseline = metabolismModel.cleanBloodChemistry(state.metabolismSettings);
  // Hb is modeled. Hct is an estimate assuming a fixed normal MCHC, expressed here in percent.
  const results = withAnionGap({
    ph:acidBase.ph,paco2:gas.paco2,pao2:gas.pao2,hco3:acidBase.bicarbonate,
    baseExcess:acidBase.baseExcess,sao2:gas.sao2,lactate:lactate.arterial,hb:oxygen.hb,hct:3*oxygen.hb
  },baseline);
  return {
    id,sampleType:'arterial',sampledAt:elapsed,availableAt:immediate ? elapsed : elapsed+turnaroundSeconds,
    sampledDate:now,issuedDate:immediate ? now : null,fio2,...(samplingQuality ? {samplingQuality} : {}),
    snapshot:structuredClone({vitals:{hr,sys,dia,rr,temp10},phase:state.resus?.phase??'conventional',
      perfusion:state.cardioPulmonary.perfusion,mechanics,
      airwayObstructed:state.metabolismSettings?.airwayObstructed===true,gas,oxygen,acidBase,lactate,stores}),
    results,baseline,manual:{}
  };
}

export function completeBloodGasResults(state,now) {
  const {egaSamples,metabolism} = state;
  if (!metabolism || !egaSamples?.some(sample=>sample.issuedDate===null && sample.availableAt<=metabolism.elapsed)) return state;
  return {...state,egaSamples:egaSamples.map(sample=>sample.issuedDate===null && sample.availableAt<=metabolism.elapsed
    ? {...sample,issuedDate:now} : sample)};
}

export function issueBloodGas(state,clock,action,now) {
  if (!state || !action || !Object.hasOwn(allowedFields,action.type) || typeof action.id!=='string' ||
      !sampleId.test(action.id) || !Object.keys(action).every(key=>key==='type' || key==='id' ||
        allowedFields[action.type].includes(key))) return {reason:'invalid'};

  const samples = state.egaSamples ?? [];
  const index = samples.findIndex(sample=>sample.id===action.id);
  if (action.type==='sample') {
    if (action.sampleType!==undefined && action.sampleType!=='arterial' ||
        action.immediate!==undefined && typeof action.immediate!=='boolean') return {reason:'invalid'};
    if (index!==-1) return {duplicate:true};
    if (!hasMetabolism(state) || (!action.immediate && !clock)) return {reason:'unavailable'};
    const oldestReady = samples.length>=sampleLimit ? samples.findIndex(entry=>entry.issuedDate!==null) : -1;
    if (samples.length>=sampleLimit && oldestReady===-1) return {reason:'capacity'};
    const sample = prepareSample(state,action.id,now,action.immediate);
    const retained = oldestReady===-1 ? samples : samples.toSpliced(oldestReady,1);
    return {state:{...state,egaSamples:[...retained,sample]},clock};
  }

  const sample = samples[index];
  if (!sample || sample.issuedDate===null) return {reason:'unavailable'};
  if (action.type==='supplement') {
    const {values} = action;
    if (!values || typeof values!=='object' || Array.isArray(values) || !Object.keys(values).length) return {reason:'invalid'};
    for (const [key,value] of Object.entries(values)) {
      if (!Object.hasOwn(metabolismModel.bloodChemistryLimits,key) ||
          value!==null && !metabolismModel.validBloodChemistry(key,value)) return {reason:'invalid'};
    }
    const manual = {...sample.manual,...values};
    for (const [key,value] of Object.entries(values)) if (value===null) delete manual[key];
    const results = withAnionGap(sample.results,sample.baseline,manual);
    const updated = samples.with(index,{...sample,manual,results});
    return {state:{...state,egaSamples:updated},clock};
  }

  const {to,template='simtact',units:system='conventional'} = action;
  if (!audiences.has(to) || !templates.has(template) || !units.has(system)) return {reason:'invalid'};
  const {id,sampleType,sampledAt,availableAt,sampledDate,issuedDate,fio2,results,manual,baseline,samplingQuality} = sample;
  const report = {id,sampleType,sampledAt,availableAt,sampledDate,issuedDate,fio2,
    results,manual,template,units:system,...(baseline ? {baseline} : {}),...(samplingQuality ? {samplingQuality} : {})};
  const previous = Number.isSafeInteger(state.show?.n) ? state.show.n : 0;
  return {state:{...state,show:{id,to,n:Math.max(now,previous+1),report}},clock};
}
