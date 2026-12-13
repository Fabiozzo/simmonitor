import {hasMetabolism,inspiredOxygen} from './session-metabolism.js';
import {combineProgrammedBloodGas,syntheticBloodGas} from './synthetic-blood-gas.js';

const sampleLimit = 24;
const sampleId = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const audiences = new Set(['monitor','schermo','tutti']);
const templates = new Set(['simtact','poct']);
const units = new Set(['conventional','si','si-mmHg','conventional-kPa']);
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

export function physiologicalBloodGasAvailable(state) {
  // A temporary display override does not change the sampled physiological compartments.
  if (!hasMetabolism(state)||state.scenario?.status==='manual') return false;
  const {gas,oxygen,acidBase,lactate,elapsed}=state.metabolism;
  return [gas?.paco2,gas?.pao2,gas?.sao2,oxygen?.hb,acidBase?.ph,acidBase?.bicarbonate,acidBase?.baseExcess,
    lactate?.arterial,elapsed].every(Number.isFinite);
}

function publishableSample(id,now,fio2,elapsed,source,results,baseline,snapshot,sources,samplingQuality) {
  const sampledResults=withAnionGap({...results,hct:3*results.hb},baseline);
  return {id,sampleType:'arterial',sampledAt:elapsed,availableAt:elapsed,sampledDate:now,issuedDate:now,fio2,source,
    ...(samplingQuality&&{samplingQuality}),...(sources&&{sources}),
    snapshot:structuredClone({...snapshot,results:sampledResults,baseline,source,...(sources&&{sources})}),
    results:sampledResults,baseline,manual:{}};
}

function preparePhysiologicalSample(state,id,now,baseline) {
  const {gas,oxygen,acidBase,lactate,stores,elapsed,samplingQuality} = state.metabolism;
  const mechanics = state.cardioPulmonary.mechanics;
  const {hr,sys,dia,rr,temp10} = state;
  const fio2 = inspiredOxygen(state,mechanics);
  // Hb is modeled. Hct is an estimate assuming a fixed normal MCHC, expressed here in percent.
  const results = {
    ph:acidBase.ph,paco2:gas.paco2,pao2:gas.pao2,hco3:acidBase.bicarbonate,
    baseExcess:acidBase.baseExcess,sao2:gas.sao2,lactate:lactate.arterial,hb:oxygen.hb
  };
  const snapshot={vitals:{hr,sys,dia,rr,temp10},phase:state.resus?.phase??'conventional',
    perfusion:state.cardioPulmonary.perfusion,mechanics,
    airwayObstructed:state.metabolismSettings?.airwayObstructed===true,gas,oxygen,acidBase,lactate,stores};
  return publishableSample(id,now,fio2,elapsed,'physiological',results,baseline,snapshot,null,samplingQuality);
}

function prepareSample(state,id,now,{generation,startedAt,programmed}={}) {
  const baseline=metabolismModel.cleanBloodChemistry(state.metabolismSettings);
  if (physiologicalBloodGasAvailable(state)) return preparePhysiologicalSample(state,id,now,baseline);
  const projected={...state,...state.scenario?.override?.values};
  const elapsed=state.scenario?.elapsed??Math.max(0,(now-(startedAt??now))/1000);
  const mechanics=state.cardioPulmonary?.mechanics;
  const oxygen=state.airwaySettings?.fio2;
  const fi=Number.isFinite(oxygen)&&!mechanics&&!(state.vent?.on&&state.vlink!==false)
    ? oxygen : inspiredOxygen(state,mechanics);
  const seed=generation??state.scenario?.generation??state.caseId??'manual';
  const synthetic=syntheticBloodGas(projected,fi,seed,elapsed);
  const authored=programmed&&combineProgrammedBloodGas(
    programmed.fio2===undefined?synthetic:syntheticBloodGas(projected,programmed.fio2,seed,elapsed),baseline,programmed);
  const {hr,sys,dia,rr,temp10,etco2,spo2}=projected;
  const vitals={hr,sys,dia,rr,temp10,spo2};
  if(!globalThis.SimtactRespiratory.egaOnlyCO2(projected))vitals.etco2=etco2;
  const snapshot={vitals,phase:state.resus?.phase??'conventional'};
  const source=authored?'programmed':'synthetic';
  const noFlow=hr===0||['vf','asys','pea','tdp'].includes(projected.rhythm)||projected.rhythm==='vt'&&!projected.vtPulse;
  const quality=noFlow?'stagnant':sys<75?'low-flow':undefined;
  return publishableSample(id,now,authored?(programmed.fio2??fi):fi,elapsed,source,authored?.results??synthetic,
    authored?.baseline??baseline,snapshot,authored?.sources,quality);
}

export function completeBloodGasResults(state,now) {
  const {egaSamples,metabolism} = state;
  if (!metabolism || !egaSamples?.some(sample=>sample.issuedDate===null && sample.availableAt<=metabolism.elapsed)) return state;
  return {...state,egaSamples:egaSamples.map(sample=>sample.issuedDate===null && sample.availableAt<=metabolism.elapsed
    ? {...sample,issuedDate:now} : sample)};
}

export function validBloodGasRequest(action) {
  if (typeof action?.type!=='string' || !Object.hasOwn(allowedFields,action.type) || typeof action.id!=='string' ||
      !sampleId.test(action.id) || !Object.keys(action).every(key=>key==='type' || key==='id' ||
        allowedFields[action.type].includes(key))) return false;
  return action.type!=='sample'||((action.sampleType===undefined||action.sampleType==='arterial')&&
    (action.immediate===undefined||typeof action.immediate==='boolean'));
}

export function issueBloodGas(state,clock,action,now,context) {
  if (!state||!validBloodGasRequest(action)) return {reason:'invalid'};

  const samples = state.egaSamples ?? [];
  const index = samples.findIndex(sample=>sample.id===action.id);
  if (action.type==='sample') {
    if (index!==-1) return {duplicate:true};
    const sample = prepareSample(state,action.id,now,context);
    // Historic delayed samples keep their deadline. Reserve one ready result even if the old queue was full.
    let remaining=Math.max(0,samples.length-sampleLimit+1);
    const retained=samples.filter(entry=>{
      if (remaining<=0||entry.issuedDate===null) return true;
      remaining--;
      return false;
    });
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

  const {to,template='simtact',units:system='si'} = action;
  if (!audiences.has(to) || !templates.has(template) || !units.has(system)) return {reason:'invalid'};
  const {id,sampleType,sampledAt,availableAt,sampledDate,issuedDate,fio2,results,manual,baseline,samplingQuality,source,sources} = sample;
  const report = {id,sampleType,sampledAt,availableAt,sampledDate,issuedDate,fio2,
    results,manual,template,units:system,...(baseline ? {baseline} : {}),...(samplingQuality ? {samplingQuality} : {}),
    ...(source&&{source}),...(sources&&{sources})};
  const previous = Number.isSafeInteger(state.show?.n) ? state.show.n : 0;
  return {state:{...state,show:{id,to,n:Math.max(now,previous+1),report}},clock};
}
