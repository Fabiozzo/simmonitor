/* SIMTACT resuscitation physiology. Electrical activity and device measurements
 * belong to the session and monitor layers. All coefficients are illustrative.
 */
(function(root){
  "use strict";

  const limits={
    sys:[0,300],dia:[0,250],hr:[0,300],rr:[0,80],etco2:[0,120],co:[0,30],
    spontaneous:[0,30],compressions:[0,5],rightAtrial:[0,80],cpp:[0,250],
    pulmonary:[0,35],coronaryFlow:[0,20]
  };
  const phases=['arrest','cpr','rosc'];
  const baselineKeys=['sys','dia','hr','rr','etco2','co'];
  const versionOnePerfusionKeys=['spontaneous','compressions','sys','dia','etco2'];
  const perfusionKeys=[...versionOnePerfusionKeys,'rightAtrial','cpp','pulmonary','coronaryFlow'];
  const timeKeys=['noFlow','lowFlow','compressions'];
  const defaults={quality:75,rate:110};
  const referenceCompression={depth:6,flow:2.35,dia:37,pulsePressure:50,etco2:29};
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
    if('sys' in values)values.dia=Math.min(values.sys,values.dia);
    return values;
  }
  function cleanSubstrate(raw){
    return {
      volume:bounded(raw?.volume,30,130,100),
      obstruction:bounded(raw?.obstruction,0,85,0),
      svr:bounded(raw?.svr,25,180,100),
      contractility:bounded(raw?.contractility,20,150,100)
    };
  }
  function presetFor(quality){
    const fraction=quality/100;
    return {depth:referenceCompression.depth*fraction,recoil:Math.sqrt(fraction)*100};
  }
  function compressionPreset(state){
    if(!state||!Number.isFinite(state.depth)||!Number.isFinite(state.recoil))return null;
    const quality=state.depth/referenceCompression.depth*100;
    if(quality>100||quality<0||Math.abs(presetFor(quality).recoil-state.recoil)>1e-8)return null;
    return Math.round(quality*1e8)/1e8;
  }
  function cleanEffects(raw){
    return {
      chronotropy:bounded(raw?.chronotropy,-120,120,0),
      inotropy:bounded(raw?.inotropy,-100,100,0),
      arterialTone:bounded(raw?.arterialTone,-100,100,0),
      coronaryPerfusion:bounded(raw?.coronaryPerfusion,-100,100,0),
      conduction:bounded(raw?.conduction,-1,1,0),
      volume:bounded(raw?.volume,-100,100,0)
    };
  }
  function modulateElectrical({rate,conduction=1}={},rawEffects){
    const effects=cleanEffects(rawEffects);
    return {
      rate:bounded((Number.isFinite(rate)?rate:0)+effects.chronotropy,0,300,0),
      conduction:bounded((Number.isFinite(conduction)?conduction:1)+effects.conduction,0,2,1)
    };
  }
  function noFlow(){
    return cleanReadings(null,perfusionKeys);
  }
  function initializeResuscitation(baseline,rawSubstrate){
    const substrate=cleanSubstrate(rawSubstrate);
    return {version:2,phase:'arrest',paused:false,quality:defaults.quality,rate:defaults.rate,
      ...presetFor(defaults.quality),ventilation:0,ventilating:false,elapsed:0,myocardial:0,
      pseudoPea:0,pacingMechanical:false,roscFunction:substrate.contractility,substrate,
      time:{noFlow:0,lowFlow:0,compressions:0},
      baseline:cleanReadings(baseline,baselineKeys),perfusion:noFlow()};
  }
  function cleanResuscitation(raw){
    if(![1,2].includes(raw?.version)||!phases.includes(raw.phase)||typeof raw.paused!=='boolean'||
      ![raw.quality,raw.rate,raw.elapsed].every(Number.isFinite)||
      (raw.myocardial!==undefined&&!Number.isFinite(raw.myocardial))||
      !baselineKeys.every(key=>Number.isFinite(raw.baseline?.[key]))||
      !versionOnePerfusionKeys.every(key=>Number.isFinite(raw.perfusion?.[key])))return null;

    const legacy=raw.version===1;
    if(legacy&&typeof raw.ventilating!=='boolean')return null;
    if(!legacy&&(![raw.depth,raw.recoil,raw.ventilation,raw.pseudoPea,raw.roscFunction,raw.myocardial].every(Number.isFinite)||
      typeof raw.pacingMechanical!=='boolean'||!timeKeys.every(key=>Number.isFinite(raw.time?.[key]))||
      !perfusionKeys.every(key=>Number.isFinite(raw.perfusion?.[key]))))return null;

    const quality=bounded(raw.quality,0,100,defaults.quality);
    const mechanics=legacy?presetFor(quality):{
      depth:bounded(raw.depth,0,8,0),recoil:bounded(raw.recoil,0,100,0)
    };
    const ventilation=legacy?(raw.ventilating?100:0):bounded(raw.ventilation,0,200,0);
    const pausedArrest=raw.paused&&raw.phase!=='rosc';
    const perfusion=pausedArrest?noFlow():cleanReadings(raw.perfusion,perfusionKeys);
    const elapsed=bounded(raw.elapsed,0,maxElapsed,0);
    const pseudoPea=legacy?0:bounded(raw.pseudoPea,0,20,0);
    const pacingMechanical=!legacy&&raw.pacingMechanical;
    if(raw.phase!=='rosc'&&!pseudoPea&&!pacingMechanical)perfusion.spontaneous=0;
    if(raw.phase!=='cpr'||!mechanics.depth)perfusion.compressions=0;
    perfusion.pulmonary=perfusion.spontaneous+perfusion.compressions;
    perfusion.cpp=Math.max(0,perfusion.dia-perfusion.rightAtrial);
    if(!perfusion.pulmonary)perfusion.coronaryFlow=0;
    const myocardial=pausedArrest?0:raw.phase==='rosc'
      ? bounded(raw.myocardial,0,1.5,approach(initialRoscFraction,1,elapsed,roscTime))
      : (pseudoPea||pacingMechanical)?bounded(raw.myocardial,0,0.2,0):0;
    const substrate=cleanSubstrate(raw.substrate);
    const time=Object.fromEntries(timeKeys.map(key=>[key,bounded(raw.time?.[key],0,maxElapsed,0)]));
    time.compressions=Math.min(time.compressions,time.noFlow+time.lowFlow);
    return {version:2,phase:raw.phase,paused:raw.paused,quality,
      rate:bounded(raw.rate,60,140,defaults.rate),...mechanics,ventilation,ventilating:ventilation>0,
      elapsed,myocardial,pseudoPea,pacingMechanical,
      roscFunction:bounded(raw.roscFunction,5,150,substrate.contractility),substrate,time,
      baseline:cleanReadings(raw.baseline,baselineKeys),perfusion};
  }
  function settings(state,action){
    const preset=Number.isFinite(action.quality);
    let quality=bounded(action.quality,0,100,state.quality);
    const prior=preset?presetFor(quality):state;
    const depth=bounded(action.depth,0,8,prior.depth);
    const recoil=bounded(action.recoil,0,100,prior.recoil);
    if(Number.isFinite(action.depth)||Number.isFinite(action.recoil)){
      quality=compressionPreset({depth,recoil})??100*Math.min(1,depth/referenceCompression.depth)*(0.22+0.78*recoil/100);
    }
    const previousVentilation=typeof action.ventilating==='boolean'?(action.ventilating?100:0):state.ventilation;
    const ventilation=bounded(action.ventilation,0,200,previousVentilation);
    return {...state,quality,depth,recoil,rate:bounded(action.rate,60,140,state.rate),
      ventilation,ventilating:ventilation>0,pseudoPea:bounded(action.pseudoPea,0,20,state.pseudoPea),
      pacingMechanical:typeof action.pacingMechanical==='boolean'?action.pacingMechanical:state.pacingMechanical,
      roscFunction:bounded(action.roscFunction,5,150,state.roscFunction)};
  }
  function applyResuscitation(raw,action){
    const state=cleanResuscitation(raw);
    if(!state||state.paused||!action)return null;
    const configured=settings(state,action);
    const {phase,baseline,perfusion}=state;
    switch(action.type){
      case 'settings':
        return cleanResuscitation(configured);
      case 'cpr':
        return phase==='arrest'?cleanResuscitation({...configured,phase:'cpr',elapsed:0}):null;
      case 'stop-cpr':
        return phase==='cpr'?cleanResuscitation({...configured,phase:'arrest',elapsed:0,
          perfusion:{...perfusion,compressions:0}}):null;
      case 'rosc': {
        if(phase==='rosc')return null;
        const myocardial=Math.max(state.myocardial,configured.roscFunction/100*initialRoscFraction);
        const ratio=myocardial/(state.substrate.contractility/100);
        // Keep existing spontaneous flow from pseudo-PEA if it is already greater
        // than this recovery starting point. Without active compressions, the
        // existing residual arterial envelope already comes from spontaneous flow.
        const spontaneous=Math.max(perfusion.spontaneous,baseline.co*ratio);
        const hasResidual=perfusion.spontaneous>0&&!perfusion.compressions;
        const pressures=hasResidual?{sys:perfusion.sys,dia:perfusion.dia,
          rightAtrial:perfusion.rightAtrial,coronaryFlow:perfusion.coronaryFlow}:recoveryPressure(baseline,ratio,1);
        return cleanResuscitation({...configured,phase:'rosc',elapsed:0,myocardial,
          pseudoPea:0,pacingMechanical:false,perfusion:{
            ...noFlow(),spontaneous,...pressures,etco2:perfusion.etco2
          }});
      }
      case 'arrest':
        return cleanResuscitation({...configured,phase:'arrest',elapsed:0,myocardial:0,
          pseudoPea:bounded(action.pseudoPea,0,20,0),pacingMechanical:false,
          perfusion:{...noFlow(),etco2:perfusion.etco2}});
      default:
        return null;
    }
  }
  function pauseResuscitation(raw){
    const state=cleanResuscitation(raw);
    if(!state)return null;
    return cleanResuscitation({...state,paused:true});
  }
  function resumeResuscitation(raw){
    const state=cleanResuscitation(raw);
    return state?{...state,paused:false}:null;
  }
  function approach(current,target,dt,tau){
    const next=current+(target-current)*-Math.expm1(-dt/tau);
    return target===0&&Math.abs(next)<zeroCutoff?0:next;
  }
  function compressionFraction(state){
    const {noFlow,lowFlow,compressions}=state?.time??{};
    const total=noFlow+lowFlow;
    return total>0?Math.min(1,compressions/total):0;
  }
  function interval(isPerfusing,isCompressing,seconds){
    return {noFlow:isPerfusing?0:seconds,lowFlow:isPerfusing?seconds:0,compressions:isCompressing?seconds:0};
  }
  function measureResuscitationInterval(raw,seconds,rawEffects){
    const state=cleanResuscitation(raw);
    if(!state||state.paused||state.phase==='rosc'||!Number.isFinite(seconds)||seconds<=0)return interval(false,false,0);
    const effects=cleanEffects(rawEffects);
    const cpr=compressionTargets(state,effects);
    return interval(cpr.compressionFlowFactor>0||myocardialTarget(state,effects)>0,cpr.isCompressing,Math.min(seconds,maxStep));
  }
  function recoveryPressure(baseline,fraction,toneFactor){
    const dia=baseline.dia*fraction*toneFactor;
    return {sys:dia+(baseline.sys-baseline.dia)*fraction,dia};
  }
  function volumeFilling(volume){
    return volume<=100?volume/100:1+(volume-100)*0.004;
  }
  function compressionTargets(state,effects,ventilatoryAtrialPressure,thoracicPressure=0){
    const {volume,obstruction,svr}=state.substrate;
    const effectiveVolume=bounded(volume+effects.volume,30,130,volume);
    const filling=volumeFilling(effectiveVolume);
    const passage=1-obstruction/100;
    const tone=bounded(svr+effects.arterialTone,25,220,100)/100;
    const afterload=1+0.35*(tone-1);
    const isCompressing=state.phase==='cpr'&&state.depth>0;
    const depth=isCompressing?Math.min(1,state.depth/referenceCompression.depth):0;
    const recoil=state.recoil/100;
    const cadence=Math.min(state.rate/defaults.rate,defaults.rate/state.rate);
    const compressionEffort=depth*cadence;
    const thoracicReturn=Math.max(0.25,1-0.045*thoracicPressure);
    const compressionFlowFactor=compressionEffort*(0.22+0.78*recoil)*filling*passage/afterload*thoracicReturn;
    const residualCapacity=0.85*filling*passage/afterload*thoracicReturn;
    const respiratoryLoad=ventilatoryAtrialPressure??0.025*Math.max(0,state.ventilation-100);
    const venousPressure=(3.5*filling+0.10*obstruction+13*(1-recoil)*compressionEffort+
      respiratoryLoad)*Math.min(1,compressionEffort*2);

    return {compressionFlowFactor,residualCapacity,venousPressure,tone,isCompressing,effectiveVolume,filling,
      pulsePressure:referenceCompression.pulsePressure*compressionEffort*(0.5+0.5*recoil)*Math.sqrt(filling*passage)};
  }
  function capnographyFactor(ventilation){
    const alveolar=ventilation/100;
    // At low ventilation fewer effective alveolar breaths reach the sampling site.
    // At higher ventilation more gas dilutes the same pulmonary CO2 delivery.
    return (1.12*alveolar/(alveolar+0.12))/(0.35+0.65*alveolar);
  }
  function myocardialTarget(state,effects){
    if(state.phase==='rosc')return bounded(state.roscFunction+effects.inotropy,5,150,100)/100;
    const residual=Math.max(state.pseudoPea,state.pacingMechanical?10:0);
    return residual>0?bounded(residual+effects.inotropy,0,20,0)/100:0;
  }
  function stepResuscitation(raw,dt,rawEffects,mechanics){
    const state=cleanResuscitation(raw);
    if(!state||state.paused||!Number.isFinite(dt)||dt<=0)return state;
    const step=Math.min(dt,maxStep);
    const {phase,baseline,perfusion,substrate}=state;
    const elapsed=Math.min(maxElapsed,state.elapsed+step);
    const effects=cleanEffects(rawEffects);
    // When the session has an actual ventilator, its filtered gas model owns
    // capnography and the normalized hand-ventilation proxy no longer loads RAP.
    const pleuralPressure=mechanics&&Number.isFinite(mechanics.pleuralPressure)
      ? bounded(mechanics.pleuralPressure*0.73556,0,30,0) : undefined;
    const cpr=compressionTargets(state,effects,pleuralPressure,
      bounded(mechanics?.lungInputs?.thoracicPressure,0,24,0));
    const recovering=phase==='rosc';
    const myocardialGoal=myocardialTarget(state,effects);
    const myocardial=approach(state.myocardial,myocardialGoal,step,recovering?roscTime:cprTime);
    const ratio=myocardial/(substrate.contractility/100);
    const recoveryRatio=effects.volume ? ratio*(cpr.filling/volumeFilling(substrate.volume)) : ratio;
    const residualFlow=cpr.residualCapacity*myocardial/0.20;
    const spontaneousTarget=recovering?baseline.co*recoveryRatio:residualFlow;
    const spontaneous=approach(perfusion.spontaneous,spontaneousTarget,step,recovering?cprTime:arrestPressureTime);
    const compressions=approach(perfusion.compressions,referenceCompression.flow*cpr.compressionFlowFactor,step,cprTime);
    const toneFactor=cpr.tone/(substrate.svr/100);
    const recovery=recoveryPressure(baseline,recoveryRatio,toneFactor);
    const diaTarget=recovering?recovery.dia:
      (referenceCompression.dia*cpr.compressionFlowFactor+10*residualFlow/0.85)*(0.35+0.65*cpr.tone);
    const sysTarget=recovering?recovery.sys:diaTarget+cpr.pulsePressure+12*residualFlow/0.85;
    const pressureTime=recovering||cpr.isCompressing||myocardialGoal>0?cprTime:arrestPressureTime;
    const sys=approach(perfusion.sys,Math.min(limits.sys[1],sysTarget),step,pressureTime);
    const dia=approach(perfusion.dia,Math.min(limits.dia[1],diaTarget),step,pressureTime);
    const atrialTarget=recovering
      ? 5*cpr.effectiveVolume/100+0.10*substrate.obstruction+(pleuralPressure??0)
      : cpr.venousPressure;
    const rightAtrial=approach(perfusion.rightAtrial,atrialTarget,step,pressureTime);
    const cpp=Math.max(0,dia-rightAtrial);
    const pulmonary=spontaneous+compressions;
    const delivery=recovering?(baseline.co>0?baseline.etco2*pulmonary/baseline.co:0)
      : referenceCompression.etco2*pulmonary/referenceCompression.flow;
    const etco2=mechanics ? perfusion.etco2
      : approach(perfusion.etco2,delivery*capnographyFactor(state.ventilation),step,capnographyTime);
    const isPerfusing=cpr.compressionFlowFactor>0||myocardialGoal>0;
    const coronaryFlow=pulmonary>0?Math.min(20,cpp/30*(1+effects.coronaryPerfusion/100)):0;
    const duration=recovering?interval(false,false,0):interval(isPerfusing,cpr.isCompressing,step);
    const time=Object.fromEntries(timeKeys.map(key=>[key,state.time[key]+duration[key]]));
    return cleanResuscitation({...state,elapsed,myocardial,time,
      perfusion:{spontaneous,compressions,sys,dia,etco2,rightAtrial,cpp,pulmonary,coronaryFlow}});
  }

  root.SimtactResuscitation=Object.freeze({
    initializeResuscitation,cleanResuscitation,applyResuscitation,
    stepResuscitation,pauseResuscitation,resumeResuscitation,compressionPreset,
    compressionFraction,measureResuscitationInterval,cleanEffects,modulateElectrical
  });
})(globalThis);
