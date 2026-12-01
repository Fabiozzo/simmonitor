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
  function mandatoryInspiratoryTime({mode,frequency,totalFrequency,spontaneousFrequency,ie,highTime}){
    if(mode==='APRV'||mode==='DuoPAP'){
      return Math.min(highTime,60/Math.max(totalFrequency,1)*0.9);
    }
    return frequency>0?60/frequency/(1+ie):1;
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
  function cleanHemodynamicState(raw){
    if(!raw||typeof raw!=='object')return null;
    const inputs={};for(const [k,[lo,hi,d]] of Object.entries(bounds))inputs[k]=bounded(raw.inputs?.[k]??d,lo,hi,d);
    return {linked:raw.linked===true,inputs,transition:bounded(raw.transition??20,5,120,20)};
  }
  function canLink(s){return !!s&&s.rhythm==='sinus'&&s.hr>0&&s.pz==='ADULTO'&&!s.caseId&&!s.vent?.on&&!s.vAppl?.act;}
  function targetPatch(h){
    const model=cleanHemodynamicState(h);if(!model)return null;
    const x=hemodynamics(model.inputs);
    if(x.sys>260||x.dia>180||x.sys-x.dia<3)return null;
    return {hr:Math.round(x.hr),sys:Math.round(x.sys),dia:Math.round(x.dia)};
  }
  // Explicit relative effective volume change, not a patient fluid-dose calculation.
  function volumeChange(h,delta){
    const model=cleanHemodynamicState(h);if(!model)return null;
    model.inputs.volume=bounded(model.inputs.volume+bounded(delta,-30,30,0),30,130,100);
    return model;
  }
  root.SimtactPhysiology=Object.freeze({pressureHeadroom,mandatoryInspiratoryTime,hemodynamics,cleanHemodynamicState,canLink,targetPatch,volumeChange});
})(globalThis);
