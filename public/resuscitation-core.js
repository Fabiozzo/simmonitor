/* SIMTACT resuscitation physiology. Electrical activity and device measurements
 * belong to the session and monitor layers. All coefficients are illustrative.
 */
(function(root){
  "use strict";

  const limits={
    sys:[0,300],dia:[0,250],hr:[0,300],rr:[0,80],etco2:[0,120],co:[0,30],
    spontaneous:[0,30],compressions:[0,1.6]
  };
  const phases=['arrest','cpr','rosc'];
  const baselineKeys=['sys','dia','hr','rr','etco2','co'];
  const perfusionKeys=['spontaneous','compressions','sys','dia','etco2'];
  const defaults={quality:75,rate:110};
  // CPR scales from zero to these illustrative steady-state ceilings. The rate
  // scale saturates at the reference rate without defining an optimal rate.
  const cprCeiling={flow:1.6,sys:65,dia:24,etco2:14};
  const cprTime=2;
  const arrestPressureTime=1;
  const capnographyTime=2.5;
  const roscTime=8;
  const initialRoscFraction=0.2;
  const maxStep=0.5;
  const maxElapsed=86400;
  const zeroCutoff=0.0001;

  function bounded(value,min,max,fallback){
    return Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
  }
  function cleanReadings(raw,keys){
    const values=Object.fromEntries(keys.map(key=>[key,bounded(raw?.[key],...limits[key],0)]));
    values.dia=Math.min(values.sys,values.dia);
    return values;
  }
  function noFlow(){
    return {spontaneous:0,compressions:0,sys:0,dia:0,etco2:0};
  }
  function initializeResuscitation(baseline){
    return {version:1,phase:'arrest',paused:false,quality:defaults.quality,rate:defaults.rate,
      ventilating:false,elapsed:0,myocardial:0,baseline:cleanReadings(baseline,baselineKeys),perfusion:noFlow()};
  }
  function cleanResuscitation(raw){
    if(raw?.version!==1||!phases.includes(raw.phase)||typeof raw.paused!=='boolean'||
      typeof raw.ventilating!=='boolean'||![raw.quality,raw.rate,raw.elapsed].every(Number.isFinite)||
      (raw.myocardial!==undefined&&!Number.isFinite(raw.myocardial))||
      !baselineKeys.every(key=>Number.isFinite(raw.baseline?.[key]))||
      !perfusionKeys.every(key=>Number.isFinite(raw.perfusion?.[key])))return null;

    const quality=bounded(raw.quality,0,100,defaults.quality);
    const perfusion=raw.paused&&raw.phase!=='rosc'?noFlow():cleanReadings(raw.perfusion,perfusionKeys);
    if(raw.phase!=='rosc')perfusion.spontaneous=0;
    if(raw.phase!=='cpr'||quality===0)perfusion.compressions=0;
    const elapsed=bounded(raw.elapsed,0,maxElapsed,0);
    // Early 2.21 draft snapshots had the ROSC clock but no myocardial state.
    const myocardial=raw.phase==='rosc'
      ? bounded(raw.myocardial,0,1,approach(initialRoscFraction,1,elapsed,roscTime))
      : 0;
    return {version:1,phase:raw.phase,paused:raw.paused,
      quality,rate:bounded(raw.rate,60,140,defaults.rate),
      ventilating:raw.ventilating,elapsed,myocardial,
      baseline:cleanReadings(raw.baseline,baselineKeys),perfusion};
  }
  function applyResuscitation(raw,action){
    const state=cleanResuscitation(raw);
    if(!state||state.paused||!action)return null;
    const configured={...state,quality:bounded(action.quality,0,100,state.quality),
      rate:bounded(action.rate,60,140,state.rate),
      ventilating:typeof action.ventilating==='boolean'?action.ventilating:state.ventilating};
    const {phase,baseline,perfusion}=state;
    switch(action.type){
      case 'settings':
        return cleanResuscitation(configured);
      case 'cpr':
        return phase==='arrest'?{...configured,phase:'cpr',elapsed:0}:null;
      case 'stop-cpr':
        return phase==='cpr'?{...configured,phase:'arrest',elapsed:0,
          perfusion:{...perfusion,compressions:0}}:null;
      case 'rosc':
        return phase!=='rosc'?{...configured,phase:'rosc',elapsed:0,myocardial:initialRoscFraction,perfusion:{
          spontaneous:baseline.co*initialRoscFraction,compressions:0,
          sys:baseline.sys*initialRoscFraction,dia:baseline.dia*initialRoscFraction,etco2:perfusion.etco2
        }}:null;
      case 'arrest':
        return {...configured,phase:'arrest',elapsed:0,myocardial:0,perfusion:{...noFlow(),etco2:perfusion.etco2}};
      default:
        return null;
    }
  }
  function pauseResuscitation(raw){
    const state=cleanResuscitation(raw);
    if(!state)return null;
    return {...state,paused:true,perfusion:state.phase==='rosc'?state.perfusion:noFlow()};
  }
  function resumeResuscitation(raw){
    const state=cleanResuscitation(raw);
    return state?{...state,paused:false}:null;
  }
  function approach(current,target,dt,tau){
    const next=current+(target-current)*-Math.expm1(-dt/tau);
    return target===0&&next<zeroCutoff?0:next;
  }
  function stepResuscitation(raw,dt){
    const state=cleanResuscitation(raw);
    if(!state||state.paused||!Number.isFinite(dt)||dt<=0)return state;
    const step=Math.min(dt,maxStep);
    const {phase,quality,rate,baseline,perfusion}=state;
    const elapsed=Math.min(maxElapsed,state.elapsed+step);
    // Relative contraction state is independent of the ECG, pressure and flow.
    const myocardial=phase==='rosc'?approach(state.myocardial,1,step,roscTime):0;
    const strength=phase==='cpr'?quality/100*Math.min(1,rate/defaults.rate):0;
    const ordinaryFlow=phase==='rosc'?baseline.co:0;
    const spontaneous=approach(perfusion.spontaneous,ordinaryFlow,step,roscTime);
    const compressions=approach(perfusion.compressions,strength*cprCeiling.flow,step,cprTime);
    const pressureTime=phase==='rosc'?roscTime:phase==='cpr'&&strength>0?cprTime:arrestPressureTime;
    const sys=approach(perfusion.sys,phase==='rosc'?baseline.sys:strength*cprCeiling.sys,step,pressureTime);
    const dia=approach(perfusion.dia,phase==='rosc'?baseline.dia:strength*cprCeiling.dia,step,pressureTime);
    const capnogramTarget=phase==='rosc'
      ? (baseline.co>0?baseline.etco2*spontaneous/baseline.co:0)
      : cprCeiling.etco2*compressions/cprCeiling.flow;
    const etco2=approach(perfusion.etco2,state.ventilating?capnogramTarget:0,step,capnographyTime);
    return {...state,elapsed,myocardial,perfusion:{spontaneous,compressions,sys,dia,etco2}};
  }

  root.SimtactResuscitation=Object.freeze({
    initializeResuscitation,cleanResuscitation,applyResuscitation,
    stepResuscitation,pauseResuscitation,resumeResuscitation
  });
})(globalThis);
