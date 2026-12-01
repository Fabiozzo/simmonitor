/* SIMTACT Physiology Core, experimental educational model (not clinically validated).
 * Pure, deterministic functions. No DOM, transport, or device state.
 */
(function(root){
  "use strict";
  function bounded(value,min,max,fallback){
    const n=Number(value);
    return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;
  }
  function pressureHeadroom(limit,peep){return Math.max(0,limit-peep);}
  function bilevelTiming({mode,f,th,tl}){
    if(mode==='APRV')return {ti:th,te:tl};
    if(mode!=='DuoPAP')return null;
    const period=60/f;
    // Keep a low phase when a legacy setting requests the entire cycle or more.
    return th<period?{ti:th,te:period-th}:{ti:period-0.1,te:0.1};
  }
  function hemodynamics(input={}){
    const volume=bounded(input.volume,30,130,100)/100;
    const contractility=bounded(input.contractility,20,150,100)/100;
    const svr=16*bounded(input.svr,25,180,100)/100;
    const hr=bounded(input.hr,30,200,75);
    const obstruction=bounded(input.obstruction,0,85,0)/100;
    const compliance=bounded(input.compliance,0.7,3,1.65); // ml/mmHg
    // Saturating preload proxy and simplified tachycardia filling penalty.
    const preload=Math.min(1.12,volume<=1?volume:1+(volume-1)*0.4);
    const filling=Math.min(1,110/hr);
    const sv=70*preload*contractility*(1-obstruction)*filling;
    const co=sv*hr/1000;
    const map=5+co*svr; // CVP fixed at 5 mmHg for this first demonstrator
    const pp=sv/compliance;
    const dia=Math.max(0,map-pp/3);
    const sys=dia+pp;
    return {hr,sv,co,map,sys,dia,pp,svr};
  }
  const bounds={volume:[30,130,100],contractility:[20,150,100],svr:[25,180,100],hr:[30,200,75],obstruction:[0,85,0],compliance:[0.7,3,1.65]};
  function cleanInputs(raw){
    const inputs={};
    for(const [key,[lo,hi,fallback]] of Object.entries(bounds)){
      inputs[key]=bounded(raw?.[key]??fallback,lo,hi,fallback);
    }
    return inputs;
  }
  function initializeAutonomicState(inputs){
    const drivers=cleanInputs(inputs);
    return {version:1,referenceMap:hemodynamics(drivers).map,response:0,drivers};
  }
  function cleanAutonomicState(raw){
    if(raw?.version!==1||!Number.isFinite(raw.referenceMap)||raw.referenceMap<5||
      raw.referenceMap>500||!Number.isFinite(raw.response))return null;
    if(!Object.keys(bounds).every(key=>Number.isFinite(raw.drivers?.[key])))return null;
    return {version:1,referenceMap:raw.referenceMap,response:bounded(raw.response,-1,1,0),drivers:cleanInputs(raw.drivers)};
  }
  function deriveHemodynamics(inputs={},state){
    const reflex=cleanAutonomicState(state);
    if(!reflex)return hemodynamics(inputs);
    const x=reflex.response;
    const intrinsic=reflex.drivers;
    const result=hemodynamics({...intrinsic,hr:intrinsic.hr+35*x,
      svr:intrinsic.svr+65*x,contractility:intrinsic.contractility+15*x});
    // Limit pulse pressure when the legacy pressure split would clip DBP.
    const pp=Math.min(result.pp,3*result.map);
    const dia=result.map-pp/3;
    return {...result,pp,dia,sys:dia+pp};
  }
  function stepAutonomicState(state,dt,inputs,reserve=100){
    const reflex=cleanAutonomicState(state);
    if(!reflex||!Number.isFinite(dt)||dt<=0)return reflex;
    const step=Math.min(dt,0.5);
    const drivers={...reflex.drivers};
    const targets=cleanInputs(inputs);
    const driverAlpha=-Math.expm1(-step/2);
    for(const key of Object.keys(drivers))drivers[key]+=(targets[key]-drivers[key])*driverAlpha;
    const {map}=deriveHemodynamics(inputs,{...reflex,drivers});
    const error=(reflex.referenceMap-map)/reflex.referenceMap;
    const capacity=bounded(reserve,0,100,100)/100;
    const target=capacity*bounded(2*error,-1,1,0);
    const alpha=-Math.expm1(-step/6);
    return {...reflex,drivers,response:bounded(reflex.response+(target-reflex.response)*alpha,-1,1,0)};
  }
  function cleanHemodynamicState(raw){
    if(!raw||typeof raw!=='object')return null;
    const model={linked:raw.linked===true,inputs:cleanInputs(raw.inputs),transition:bounded(raw.transition??20,5,120,20)};
    if(raw.reserve!=null)model.reserve=bounded(raw.reserve,0,100,100);
    if(raw.autonomic!=null){
      const reflex=cleanAutonomicState(raw.autonomic);
      if(reflex&&model.linked)model.autonomic=reflex;
      else model.linked=false;
    }
    const paused=cleanAutonomicState(raw.paused);
    if(paused&&!model.linked)model.paused=paused;
    return model;
  }
  function canLink(s){return !!s&&s.rhythm==='sinus'&&s.hr>0&&s.pz==='ADULTO'&&!s.caseId&&!s.vent?.on&&!s.vAppl?.act;}
  function targetPatch(h){
    const model=cleanHemodynamicState(h);if(!model)return null;
    const x=deriveHemodynamics(model.inputs,model.autonomic);
    if(x.sys>260||x.dia>180||(!model.autonomic&&x.pp<3))return null;
    const dia=Math.round(x.dia);
    return {hr:Math.round(x.hr),sys:Math.max(dia+1,Math.round(x.sys)),dia};
  }
  // Explicit relative effective volume change, not a patient fluid-dose calculation.
  function volumeChange(h,delta){
    const model=cleanHemodynamicState(h);if(!model)return null;
    model.inputs.volume=bounded(model.inputs.volume+bounded(delta,-30,30,0),30,130,100);
    return model;
  }
  root.SimtactPhysiology=Object.freeze({pressureHeadroom,bilevelTiming,hemodynamics,cleanHemodynamicState,canLink,targetPatch,volumeChange,initializeAutonomicState,stepAutonomicState,deriveHemodynamics});
})(globalThis);
