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
  const nominalHeartRate=75;
  const nominalReferenceMap=89; // mmHg at nominal HR, stroke volume, vascular resistance and CVP.
  const legacyFilling=hr=>Math.min(1,110/hr);
  // Illustrative fixed systolic occupancy and exponential filling, in seconds.
  // At the supported maximum of 200 bpm the cycle still leaves 0.06 s for filling.
  const systolicOccupancy=0.24;
  const fillingTimeConstant=0.15;
  const diastolicFilling=hr=>-Math.expm1(-(60/hr-systolicOccupancy)/fillingTimeConstant);
  const nominalFilling=diastolicFilling(nominalHeartRate);
  function ventricularFilling(hr){
    return diastolicFilling(bounded(hr,30,200,nominalHeartRate))/nominalFilling;
  }
  function hemodynamics(input={}){
    return calculateHemodynamics(input,legacyFilling);
  }
  function calculateHemodynamics(input,fillingAt){
    const volume=bounded(input.volume,30,130,100)/100;
    const contractility=bounded(input.contractility,20,150,100)/100;
    const svr=16*bounded(input.svr,25,180,100)/100;
    const hr=bounded(input.hr,30,200,nominalHeartRate);
    const obstruction=bounded(input.obstruction,0,85,0)/100;
    const compliance=bounded(input.compliance,0.7,3,1.65); // ml/mmHg
    // Saturating preload proxy, followed by the filling curve for this model version.
    const preload=Math.min(1.12,volume<=1?volume:1+(volume-1)*0.4);
    const filling=fillingAt(hr);
    const sv=70*preload*contractility*(1-obstruction)*filling;
    const co=sv*hr/1000;
    const map=5+co*svr; // CVP fixed at 5 mmHg for this first demonstrator
    const pp=sv/compliance;
    const dia=Math.max(0,map-pp/3);
    const sys=dia+pp;
    return {hr,sv,co,map,sys,dia,pp,svr};
  }
  const bounds={volume:[30,130,100],contractility:[20,150,100],svr:[25,180,100],
    hr:[30,200,nominalHeartRate],obstruction:[0,85,0],compliance:[0.7,3,1.65]};
  // Existing illustrative gains: bpm, contractility percentage points, and tone percentage points.
  const reflexGains={chronotropic:35,inotropic:15,vasoconstrictor:65};
  const channels=Object.keys(reflexGains);
  function cleanInputs(raw){
    const inputs={};
    for(const [key,[lo,hi,fallback]] of Object.entries(bounds)){
      inputs[key]=bounded(raw?.[key]??fallback,lo,hi,fallback);
    }
    return inputs;
  }
  function cleanChannels(raw,lo,hi,fallback){
    return Object.fromEntries(channels.map(channel=>[channel,bounded(raw?.[channel]??fallback,lo,hi,fallback)]));
  }
  function initializeAutonomicState(inputs,version=2){
    const drivers=cleanInputs(inputs);
    if(version===1)return {version:1,referenceMap:hemodynamics(drivers).map,response:0,drivers};
    return {version:2,referenceMap:nominalReferenceMap,responses:cleanChannels(null,-1,1,0),drivers};
  }
  function cleanAutonomicState(raw){
    if(!raw||(raw.version!==1&&raw.version!==2)||!Number.isFinite(raw.referenceMap)||
      raw.referenceMap<5||raw.referenceMap>500)return null;
    if(!Object.keys(bounds).every(key=>Number.isFinite(raw.drivers?.[key])))return null;
    const drivers=cleanInputs(raw.drivers);
    if(raw.version===1){
      if(!Number.isFinite(raw.response))return null;
      return {version:1,referenceMap:raw.referenceMap,response:bounded(raw.response,-1,1,0),drivers};
    }
    if(!channels.every(channel=>Number.isFinite(raw.responses?.[channel])))return null;
    return {version:2,referenceMap:nominalReferenceMap,responses:cleanChannels(raw.responses,-1,1,0),drivers};
  }
  function applyEffectorOffsets(inputs,effects){
    if(!effects)return inputs;
    const adjusted={...inputs};
    for(const [parameter,channel] of [['hr','chronotropy'],['contractility','inotropy'],['svr','arterialTone'],['volume','volume']]){
      const offset=effects[channel];
      if(Number.isFinite(offset)&&offset!==0){
        const base=Number(inputs[parameter]);
        adjusted[parameter]=(Number.isFinite(base)?base:bounds[parameter][2])+offset;
      }
    }
    return adjusted;
  }
  function deriveHemodynamics(inputs={},state,effects){
    const reflex=cleanAutonomicState(state);
    if(!reflex)return hemodynamics(applyEffectorOffsets(inputs,effects));
    const intrinsic=reflex.drivers;
    const responseFor=channel=>reflex.responses?.[channel]??reflex.response;
    const effective={...intrinsic,
      hr:intrinsic.hr+reflexGains.chronotropic*responseFor('chronotropic'),
      svr:intrinsic.svr+reflexGains.vasoconstrictor*responseFor('vasoconstrictor'),
      contractility:intrinsic.contractility+reflexGains.inotropic*responseFor('inotropic')};
    const result=calculateHemodynamics(applyEffectorOffsets(effective,effects),
      reflex.version===1?legacyFilling:ventricularFilling);
    // Limit pulse pressure when the legacy pressure split would clip DBP.
    const pp=Math.min(result.pp,3*result.map);
    const dia=result.map-pp/3;
    return {...result,pp,dia,sys:dia+pp};
  }
  function stepAutonomicState(state,dt,inputs,reserve=100,reserves,effects){
    const reflex=cleanAutonomicState(state);
    if(!reflex||!Number.isFinite(dt)||dt<=0)return reflex;
    const step=Math.min(dt,0.5);
    const drivers={...reflex.drivers};
    const targets=cleanInputs(inputs);
    const driverAlpha=-Math.expm1(-step/2);
    for(const key of Object.keys(drivers))drivers[key]+=(targets[key]-drivers[key])*driverAlpha;
    const {map}=deriveHemodynamics(inputs,{...reflex,drivers},effects);
    const error=(reflex.referenceMap-map)/reflex.referenceMap;
    const capacity=bounded(reserve,0,100,100)/100;
    const stimulus=bounded(2*error,-1,1,0);
    const alpha=-Math.expm1(-step/6);
    const approach=(current,target)=>bounded(current+(target-current)*alpha,-1,1,0);
    if(reflex.version===1)return {...reflex,drivers,response:approach(reflex.response,capacity*stimulus)};
    const capacities=cleanChannels(reserves,0,100,100);
    const responses=Object.fromEntries(channels.map(channel=>{
      const target=capacity*(capacities[channel]/100)*stimulus;
      return [channel,approach(reflex.responses[channel],target)];
    }));
    return {...reflex,drivers,responses};
  }
  function cleanHemodynamicState(raw){
    if(!raw||typeof raw!=='object')return null;
    const model={linked:raw.linked===true,inputs:cleanInputs(raw.inputs),transition:bounded(raw.transition??20,5,120,20)};
    if(raw.reserve!=null)model.reserve=bounded(raw.reserve,0,100,100);
    if(raw.reserves&&typeof raw.reserves==='object'&&!Array.isArray(raw.reserves)){
      model.reserves=cleanChannels(raw.reserves,0,100,100);
    }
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
  function targetPatch(h,effects){
    const model=cleanHemodynamicState(h);if(!model)return null;
    const x=deriveHemodynamics(model.inputs,model.autonomic,effects);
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
  root.SimtactPhysiology=Object.freeze({pressureHeadroom,bilevelTiming,hemodynamics,cleanHemodynamicState,canLink,targetPatch,volumeChange,
    initializeAutonomicState,stepAutonomicState,deriveHemodynamics,ventricularFilling});
})(globalThis);
