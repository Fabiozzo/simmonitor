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
  function preloadAt(volume){
    return Math.min(1.12,volume<=1?volume:1+(volume-1)*0.4);
  }
  function hemodynamics(input={}){
    return calculateHemodynamics(input,legacyFilling);
  }
  function calculateHemodynamics(input,fillingAt,circulation){
    const volume=bounded(input.volume,30,130,100)/100;
    const contractility=bounded(input.contractility,20,150,100)/100;
    const svr=16*bounded(input.svr,25,180,100)/100;
    const sinus=circulation?.sinus;
    const rate=bounded(input.hr,30,200,nominalHeartRate);
    const hr=sinus?bounded(rate+bounded(sinus.rate,-6,6,0),30,200,rate):rate;
    const obstruction=bounded(input.obstruction,0,85,0)/100;
    const compliance=bounded(input.compliance,0.7,3,1.65); // ml/mmHg
    // Saturating preload proxy, followed by the filling curve for this model version.
    const preload=preloadAt(volume);
    const filling=fillingAt(hr);
    const strokeFactor=circulation?bounded(circulation.strokeFactor,0,1.55,1):1;
    // Transient left stroke modulation must not accumulate in the next
    // step's slowly varying cardiopulmonary filling state.
    const sv=70*preload*contractility*(1-obstruction)*filling*strokeFactor*
      (sinus?bounded(sinus.stroke,0.97,1.03,1):1);
    const co=sv*hr/1000;
    const venousPressure=circulation?bounded(circulation.venousPressure,0,32,5):5;
    const map=venousPressure+co*svr;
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
  function pumpDrive(reflex){
    return reflex.drivers.contractility+reflexGains.inotropic*(reflex.responses?.inotropic??reflex.response);
  }
  function effectiveContractility(reflex,effects){
    return effective('contractility',pumpDrive(reflex),effects);
  }
  function deriveHemodynamics(inputs={},state,effects,circulation){
    const reflex=cleanAutonomicState(state);
    if(!reflex)return calculateHemodynamics(applyEffectorOffsets(inputs,effects),legacyFilling,circulation);
    const intrinsic=reflex.drivers;
    const responseFor=channel=>reflex.responses?.[channel]??reflex.response;
    const effective={...intrinsic,
      hr:intrinsic.hr+reflexGains.chronotropic*responseFor('chronotropic'),
      svr:intrinsic.svr+reflexGains.vasoconstrictor*responseFor('vasoconstrictor'),
      contractility:pumpDrive(reflex)};
    const result=calculateHemodynamics(applyEffectorOffsets(effective,effects),
      reflex.version===1?legacyFilling:ventricularFilling,circulation);
    // Limit pulse pressure when the legacy pressure split would clip DBP.
    const pp=Math.min(result.pp,3*result.map);
    const dia=result.map-pp/3;
    return {...result,pp,dia,sys:dia+pp};
  }
  function stepAutonomicState(state,dt,inputs,reserve=100,reserves,effects,circulation){
    const reflex=cleanAutonomicState(state);
    if(!reflex||!Number.isFinite(dt)||dt<=0)return reflex;
    const step=Math.min(dt,0.5);
    const drivers={...reflex.drivers};
    const targets=cleanInputs(inputs);
    const driverAlpha=-Math.expm1(-step/2);
    for(const key of Object.keys(drivers))drivers[key]+=(targets[key]-drivers[key])*driverAlpha;
    const {map}=deriveHemodynamics(inputs,{...reflex,drivers},effects,circulation);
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
    if(Array.isArray(raw.configured)){
      model.configured=Object.keys(bounds).filter(key=>raw.configured.includes(key));
    }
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
  function targetPatch(h,effects,circulation){
    const model=cleanHemodynamicState(h);if(!model)return null;
    const x=deriveHemodynamics(model.inputs,model.autonomic,effects,circulation);
    if(x.sys>260||x.dia>180||(!model.autonomic&&x.pp<3))return null;
    const dia=Math.round(x.dia);
    return {hr:Math.round(x.hr),sys:Math.max(dia+1,Math.round(x.sys)),dia};
  }
  const projectionEpsilon=1e-8;
  const effectChannels={hr:'chronotropy',volume:'volume',contractility:'inotropy',svr:'arterialTone'};
  function offset(effects,key){
    const channel=effectChannels[key];
    const value=channel&&effects?.[channel];
    return Number.isFinite(value)?value:0;
  }
  function effective(key,value,effects){
    return bounded(value+offset(effects,key),...bounds[key]);
  }
  function* fitRates(displayed,preferred,effectsAt,fullyConstrained){
    const rateAt=hr=>effective('hr',hr,effectsAt?.(hr));
    if(Math.round(rateAt(preferred))===displayed)yield preferred;
    const [min,max]=bounds.hr;
    const shifts=[0,-0.49,0.49];
    if(fullyConstrained){
      // When all pressure drivers are pinned, the two pressure rounding
      // intervals can restrict the rate to a fraction of its displayed bpm.
      for(let i=1;i<20;i++)shifts.push(-i/40,i/40);
    }
    const targets=new Set(shifts.map(shift=>bounded(displayed+shift,min,max,displayed)));
    if(!effectsAt){
      for(const target of targets)if(target!==preferred)yield target;
      return;
    }
    // Sample brackets to support non-monotone combined nodal and sinus effects.
    const samples=Array.from({length:35},(_,i)=>{
      const hr=min+(max-min)*i/34;
      return {hr,effective:rateAt(hr)};
    });
    for(const target of targets){
      for(const [i,left] of samples.entries()){
        if(Math.abs(left.effective-target)<projectionEpsilon&&left.hr!==preferred)yield left.hr;
        const right=samples[i+1];
        if(!right||(left.effective-target)*(right.effective-target)>=0)continue;
        let low=left.hr,high=right.hr;
        const below=left.effective<target;
        for(let iteration=0;iteration<28;iteration++){
          const middle=(low+high)/2;
          if((rateAt(middle)<target)===below)low=middle;
          else high=middle;
        }
        yield (low+high)/2;
      }
    }
  }
  function effectiveRange(inputs,configured,effects,key){
    const [min,max]=configured.has(key)?[inputs[key],inputs[key]]:bounds[key];
    return [effective(key,min,effects),effective(key,max,effects)];
  }
  function clipPressurePolygon(polygon,difference){
    const inside=[];
    for(const [i,point] of polygon.entries()){
      const next=polygon[(i+1)%polygon.length];
      const start=difference(point)-projectionEpsilon,end=difference(next)-projectionEpsilon;
      if(start<=0)inside.push(point);
      if((start<=0)!==(end<=0)){
        const mix=start/(start-end);
        inside.push(point.map((value,k)=>value+(next[k]-value)*mix));
      }
    }
    return inside;
  }
  function fitPressure({sys,dia},{lower,upper,flowProduct},fit,clipped){
    const sysMin=sys-0.5+projectionEpsilon,sysMax=Math.min(sys+0.5-projectionEpsilon,260);
    const diaMin=clipped?0:Math.max(dia-0.5+projectionEpsilon,0);
    const diaMax=clipped?0:Math.min(dia+0.5-projectionEpsilon,180);
    let polygon=[[sysMin,diaMin],[sysMax,diaMin],[sysMax,diaMax],[sysMin,diaMax]];
    // A pressure pair is feasible exactly when every lower stroke-volume
    // constraint is at or below every upper constraint. Each is affine in BP.
    for(const minimum of lower){
      for(const maximum of upper){
        polygon=clipPressurePolygon(polygon,point=>minimum(point)-maximum(point));
      }
    }
    if(!polygon.length)return null;
    const center=[0,1].map(k=>polygon.reduce((sum,point)=>sum+point[k],0)/polygon.length);
    for(const point of [[sys,dia],center,...polygon]){
      const low=Math.max(...lower.map(limit=>limit(point)));
      const high=Math.min(...upper.map(limit=>limit(point)));
      if(low>high+2*projectionEpsilon)continue;
      const result=fit(point,low,Math.max(low,high),flowProduct(point));
      if(result)return result;
    }
    return null;
  }
  function fitHemodynamicState(patient,profile={},options={}){
    const {hr,sys,dia}=patient??{};
    if(![hr,sys,dia].every(Number.isInteger)||hr<30||hr>200||dia<0||dia>180||sys<=dia||sys>260)return null;
    const model=cleanHemodynamicState({...profile,linked:true,autonomic:null,paused:null});
    const inputs=model.inputs;
    const named=options.configured??model.configured;
    const configured=new Set(Object.keys(bounds).filter(key=>named?named.includes(key):inputs[key]!==bounds[key][2]));
    const fullyConstrained=['volume','contractility','svr','compliance'].every(key=>configured.has(key));
    const matches=(drivers,effects)=>{
      const candidate={...model,configured:[...configured],inputs:{...drivers},
        autonomic:initializeAutonomicState(drivers)};
      if(configured.has('hr'))candidate.inputs.hr=inputs.hr;
      const targets=targetPatch(candidate,effects);
      return targets?.hr===hr&&targets.sys===sys&&targets.dia===dia?candidate:null;
    };
    for(const intrinsic of fitRates(hr,inputs.hr,options.effectsAt,fullyConstrained)){
      const effects=options.effectsAt?.(intrinsic);
      const drivers={...inputs,hr:intrinsic};
      const alreadyRepresented=matches(drivers,effects);
      if(alreadyRepresented)return alreadyRepresented;
      if(fullyConstrained)continue;

      const rate=effective('hr',intrinsic,effects);
      const factor=70*(1-inputs.obstruction/100)*ventricularFilling(rate);
      const [preloadMin,preloadMax]=effectiveRange(inputs,configured,effects,'volume').map(v=>preloadAt(v/100));
      const [inotropyMin,inotropyMax]=effectiveRange(inputs,configured,effects,'contractility');
      const [toneMin,toneMax]=effectiveRange(inputs,configured,effects,'svr');
      const [complianceMin,complianceMax]=effectiveRange(inputs,configured,effects,'compliance');
      const preferredPreload=preloadAt(effective('volume',inputs.volume,effects)/100);
      const preferredStroke=factor*preferredPreload*effective('contractility',inputs.contractility,effects)/100;
      const strokeMin=factor*preloadMin*inotropyMin/100;
      const strokeMax=factor*preloadMax*inotropyMax/100;
      const pulsePressure=([s,d])=>s-d;
      const flowProduct=([s,d])=>((s+2*d)/3-5)*1000/(0.16*rate);
      const lower=[()=>strokeMin,point=>pulsePressure(point)*complianceMin,point=>flowProduct(point)/toneMax];
      const upper=[()=>strokeMax,point=>flowProduct(point)/toneMin];
      for(const clipped of dia===0?[false,true]:[false]){
        const activeUpper=clipped?upper:[...upper,point=>pulsePressure(point)*complianceMax];
        const result=fitPressure({sys,dia},{lower,upper:activeUpper,flowProduct},(point,min,max,flow)=>{
          const pulse=pulsePressure(point);
          const stroke=bounded(preferredStroke,min,max,min);
          const preload=bounded(preferredPreload,
            Math.max(preloadMin,100*stroke/(factor*inotropyMax)),
            Math.min(preloadMax,100*stroke/(factor*inotropyMin)),preloadMin);
          const volume=preload<=1?preload*100:100+(preload-1)*250;
          const fitted={volume,contractility:100*stroke/(factor*preload),
            svr:flow/stroke,compliance:clipped?Math.min(inputs.compliance,stroke/pulse):stroke/pulse};
          for(const [key,value] of Object.entries(fitted)){
            drivers[key]=configured.has(key)?inputs[key]:bounded(value-offset(effects,key),...bounds[key]);
          }
          return matches(drivers,effects);
        },clipped);
        if(result)return result;
      }
    }
    return null;
  }
  // Explicit relative effective volume change, not a patient fluid-dose calculation.
  function volumeChange(h,delta){
    const model=cleanHemodynamicState(h);if(!model)return null;
    model.inputs.volume=bounded(model.inputs.volume+bounded(delta,-30,30,0),30,130,100);
    return model;
  }
  root.SimtactPhysiology=Object.freeze({effectiveContractility,pressureHeadroom,bilevelTiming,hemodynamics,cleanHemodynamicState,canLink,targetPatch,volumeChange,
    initializeAutonomicState,stepAutonomicState,deriveHemodynamics,ventricularFilling,fitHemodynamicState});
})(globalThis);
