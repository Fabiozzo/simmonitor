// Educational adult model. All volumes are mL relative to the starting patient.
// Only the session clock advances this state. See docs/A1-RENAL.md.
import '../public/pharmacology-core.js';
import {healthyPhase} from './session-eligibility.js';
const pk=globalThis.SimtactPharmacology;
const unit=x=>Math.max(0,Math.min(1,x));
const bloodVolume=therapy=>70*therapy.weight;

export function initializeRenal(reserve,therapy,late=false){
  if(reserve===undefined&&!therapy?.journal.some(e=>e.drug==='furosemide'))return null;
  const intake=therapy.fluidDelivered;
  // On late activation preserve the preload already attributed to previous fluids.
  const vascular=late?bloodVolume(therapy)*pk.deriveTherapy(therapy).volume/100:intake;
  return {reserve:reserve??100,intake,urine:0,vascular,interstitial:intake-vascular,
    ...(late&&intake>0?{priorIntake:intake}:{}),
    gradient:null,gfr:null,rate:0};
}

export function receiveFluid(renal,therapy){
  const intake=therapy.fluidDelivered;
  return intake===renal.intake?renal:{...renal,intake,vascular:renal.vascular+(intake-renal.intake)};
}

export function volumeEffects(state,effects){
  if(!state.renal||!effects)return effects;
  const volume=100*state.renal.vascular/bloodVolume(state.therapy);
  return {...effects,volume:Math.min(45,Math.max(state.disease?.config.hemorrhageModel===2?-20:-70,volume))};
}

// Do not reclassify fluid given before late renal activation as a fresh challenge.
export function loadingVolume(state){
  const r=state.renal;
  if(!r||!state.therapy)return 0;
  const added=Math.min(r.vascular,r.intake-(r.priorIntake??0));
  return 100*Math.max(0,added)/bloodVolume(state.therapy);
}

export function stepRenal(state,therapy,seconds,flow){
  const r=receiveFluid(state.renal,therapy);
  const venous=state.cardioPulmonary?.circulation?.venousPressure??5;
  const map=(state.sys+2*state.dia)/3;
  const gradient=Number.isFinite(map)?Math.max(0,map-venous):0;
  const forward=Number.isFinite(flow)?unit(flow/4.5):0;
  const available=forward*unit((gradient-15)/55)/(1+0.07*Math.max(0,venous-8));
  const filtering=available>0&&(!state.resus||state.resus.phase==='rosc');
  const septic=state.disease?.config.sepsisModel===2?state.disease.septic:null;
  const target=115*(r.reserve/100)*available*(septic?.renal??1);
  const relax=(from,to,tau)=>from+(to-from)*-Math.expm1(-seconds/tau);
  const gfr=filtering?relax(r.gfr??target,target,35):0;
  const response=pk.diureticIntensity(therapy);
  // Experimental k10 (per minute) applied to retained vascular expansion
  // only. Reuse the filtration gate and the existing 75 s response lag.
  const expansion=healthyPhase(state)?Math.max(0,Math.min(r.vascular,
    r.intake-(r.priorIntake??0)-r.urine)):0;
  const loadRate=Math.min(0.022*60*expansion,therapy.weight*15);
  const desired=(therapy.weight*(0.9+17*response)+loadRate)*(gfr/115)*Math.sqrt(available);
  const rate=filtering?relax(r.rate,desired,75):0;
  const urine=r.urine+rate*seconds/3600;
  const net=r.intake-urine;
  // A single exchange flux. Removed urine comes from plasma before refill.
  const retained=septic?0.25*(1-0.60*septic.inflammation):0.25;
  const vascular=relax(r.vascular-(urine-r.urine),retained*net,septic?600/(1+septic.inflammation):600);
  return {...r,gradient,gfr,rate,urine,vascular,interstitial:net-vascular};
}
