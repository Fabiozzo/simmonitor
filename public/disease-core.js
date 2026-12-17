/* Experimental substrates for the existing simulated physiology.
 * Duration is simulated time. Volume and red-cell mass use their nominal
 * pre-insult amounts as denominators. No module output is a vital sign.
 */
(function(root){
  'use strict';

  const presets=Object.freeze({
    mild:{burden:0.28,bloodLoss:0.12,bleedingRate:0.006},
    moderate:{burden:0.56,bloodLoss:0.27,bleedingRate:0.013},
    severe:{burden:0.84,bloodLoss:0.50,bleedingRate:0.022}
  });
  // Illustrative relative gains and time constants (simulation seconds).
  const leftProfiles=Object.freeze({
    'pulmonary-edema':{pumpLoss:46,substrate:0.56,fill:95,drain:240},
    scape:{pumpLoss:23,substrate:0.23,fill:40,drain:135},
    'hf-congestion':{pumpLoss:48,substrate:0.56,fill:240,drain:600},
    'lv-shock':{pumpLoss:79,substrate:0.67,fill:105,drain:300}
  });
  const leftProfile=profile=>Object.hasOwn(leftProfiles,profile)?{...leftProfiles[profile]}:null;
  const progressionMinutes=Object.freeze({
    hemorrhage:null,scape:8,'hf-congestion':120,'lv-shock':22,'pulmonary-edema':28,copd:90,sepsis:32,'cardiogenic-left':28,'cardiogenic-right':28,
    'pulmonary-embolism':25,'tension-pneumothorax':9
  });
  const settingKeys=['profile','severity','progression','compensation','reserve','priorMinutes','bleedingRate','autoPea','hemorrhageModel','sepsisModel','sepsisPhenotype','mixedWith','mixedSeverity','clinicalRefinement'];
  const maxBloodLoss=0.76;
  const maxRetained=0.45;
  const maxPriorMinutes=1440;
  const maxStep=86400;
  const within=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
  const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const bounded=(value,min,max,fallback)=>Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;

  function validateSettings(raw){
    if(!isRecord(raw)||!Object.keys(raw).every(key=>settingKeys.includes(key)))return null;
    const {profile,severity='moderate',progression=false,compensation='compensated',
      reserve=100,priorMinutes=0,bleedingRate}=raw;
    if(typeof profile!=='string'||!Object.hasOwn(progressionMinutes,profile)||
       typeof severity!=='string'||!Object.hasOwn(presets,severity)||
       typeof progression!=='boolean'||!['compensated','decompensated'].includes(compensation)||
       !within(reserve,0,100)||!within(priorMinutes,0,maxPriorMinutes)||
       (raw.clinicalRefinement!==undefined&&(raw.clinicalRefinement!==1||
         !(profile==='copd'||leftProfile(profile)||(profile==='sepsis'&&raw.sepsisModel===2))))||
       (raw.autoPea!==undefined&&(profile!=='copd'||typeof raw.autoPea!=='boolean'))||
       (raw.mixedWith!==undefined&&(raw.sepsisModel!==2||!['hemorrhage','cardiogenic-left','pulmonary-embolism'].includes(raw.mixedWith)||(raw.mixedWith==='cardiogenic-left'&&raw.sepsisPhenotype==='mixed')))||
       (raw.mixedSeverity!==undefined&&(!raw.mixedWith||!Object.hasOwn(presets,raw.mixedSeverity)))||
       (raw.sepsisModel!==undefined&&(profile!=='sepsis'||raw.sepsisModel!==2))||
       (raw.sepsisPhenotype!==undefined&&(raw.sepsisModel!==2||!['hyperdynamic','vasoplegic','mixed'].includes(raw.sepsisPhenotype)))||
       (raw.hemorrhageModel!==undefined&&(profile!=='hemorrhage'||raw.hemorrhageModel!==2))||
       (bleedingRate!==undefined&&(profile!=='hemorrhage'||!within(bleedingRate,0,0.08))))return null;
    return {profile,severity,progression,compensation,reserve,priorMinutes,
      ...(raw.autoPea===true?{autoPea:true}:{}),
      ...(raw.clinicalRefinement===1?{clinicalRefinement:1}:{}),
      ...(raw.hemorrhageModel===2?{hemorrhageModel:2}:{}),
      ...(raw.sepsisModel===2?{sepsisModel:2,sepsisPhenotype:raw.sepsisPhenotype??'vasoplegic'}:{}),
      ...(raw.mixedWith?{mixedWith:raw.mixedWith,mixedSeverity:raw.mixedSeverity??'moderate'}:{}),
      ...(bleedingRate!==undefined?{bleedingRate}:{})};
  }

  function advanceBurden(burden,minutes,profile){
    return burden+(1-burden)*-Math.expm1(-minutes/progressionMinutes[profile]);
  }

  function hemorrhageBurden(bloodLoss){
    return Math.min(1,bloodLoss/maxBloodLoss);
  }

  function initialize(settings,{hemoglobin=13}={}){
    const config=validateSettings(settings);
    if(!config)return null;
    const {profile,severity,progression,priorMinutes}=config;
    const preset=presets[severity];
    const base={version:1,config,elapsed:0,burden:preset.burden,source:1};
    if(profile==='hemorrhage'){
      const bleedingRate=progression?(config.bleedingRate??preset.bleedingRate):0;
      const bloodLoss=Math.min(maxBloodLoss,preset.bloodLoss+bleedingRate*priorMinutes);
      // Before simulated treatment, whole-blood loss removes equal fractions of
      // blood and RBC mass. It does not itself dilute the remaining blood.
      return {...base,burden:hemorrhageBurden(bloodLoss),source:bleedingRate>0?1:0,
        hemorrhage:{bloodLoss,redCellMass:1-bloodLoss,retainedCrystalloid:0,
          initialHemoglobin:bounded(hemoglobin,2,25,13),bleedingRate,
          ...(config.hemorrhageModel===2?{refill:0,productVolume:0,productHbMass:0,removedHbMass:bloodLoss,
            reserveFraction:1,productJournal:[],rebleeds:0}: {})}};
    }
    if(config.sepsisModel===2){
      const burden=progression?advanceBurden(base.burden,priorMinutes,profile):base.burden;
      return {...base,burden,septic:{inflammation:burden,leak:0.08*burden,micro:1-0.42*burden,
        utilization:1-0.25*burden,clearance:1-0.45*burden,pump:burden,lungWater:0,renal:1-0.22*burden},
        ...(config.mixedWith?{secondary:initialize({profile:config.mixedWith,severity:config.mixedSeverity,progression:config.mixedWith==='hemorrhage',...(config.mixedWith==='hemorrhage'?{hemorrhageModel:2}:{})},{hemoglobin}),mixedReserve:1}:{})};
    }
    if(leftProfile(profile)){
      const burden=progression?advanceBurden(base.burden,priorMinutes,profile):base.burden;
      return {...base,burden,congestion:0.65*burden,distress:0.65*burden};
    }
    return progression?{...base,burden:advanceBurden(preset.burden,priorMinutes,profile)}:base;
  }

  function isDisease(state){
    if(state?.version!==1||!validateSettings(state.config)||!within(state.elapsed,0,Number.MAX_SAFE_INTEGER)||
       !within(state.burden,0,1)||!within(state.source,0,1))return false;
    if(leftProfile(state.config.profile))return within(state.congestion,0,1)&&within(state.distress,0,1);
    if(state.config.sepsisModel===2){
      const q=state.septic;
      return ['inflammation','micro','utilization','clearance','pump','renal','lungWater'].every(k=>within(q?.[k],0,1))&&within(q?.leak,0,0.3)&&
        (state.config.mixedWith?state.secondary?.config?.profile===state.config.mixedWith&&!state.secondary.config.mixedWith&&state.secondary.config.severity===state.config.mixedSeverity&&(state.config.mixedWith!=='hemorrhage'||state.secondary.config.hemorrhageModel===2)&&isDisease(state.secondary)&&within(state.mixedReserve,0,1):state.secondary===undefined);
    }
    if(state.config.profile!=='hemorrhage')return true;
    const ledger=state.hemorrhage;
    const enhanced=state.config.hemorrhageModel===2;
    return within(ledger?.bloodLoss,0,maxBloodLoss)&&within(ledger.redCellMass,0,enhanced?4:1)&&
      (!enhanced||(within(ledger.refill,0,0.25)&&within(ledger.productVolume,0,1.2)&&
        within(ledger.productHbMass,0,4)&&within(ledger.removedHbMass,0,4)&&within(ledger.reserveFraction,0,1)&&
        Array.isArray(ledger.productJournal)&&ledger.productJournal.length<=64&&within(ledger.rebleeds,0,64)))&&
      within(ledger.retainedCrystalloid,enhanced?-0.2:0,maxRetained)&&within(ledger.initialHemoglobin,2,25)&&
      within(ledger.bleedingRate,0,0.08);
  }

  function advance(state,seconds,{retainedCrystalloidFraction,hemorrhageFlowFraction,pressureFraction,oxygenSupply,sepsisContext,nativeVolumeOffset=0}={}){
    if(!isDisease(state))return null;
    if(!within(seconds,0,maxStep)||seconds===0)return state;
    const elapsed=Math.min(Number.MAX_SAFE_INTEGER,state.elapsed+seconds);
    const minutes=seconds/60;
    const {profile,progression}=state.config;
    if(state.config.sepsisModel===2){
      const q=state.septic;
      const relax=(x,target,tau)=>x+(target-x)*-Math.expm1(-seconds/tau);
      const burden=state.source>0&&progression?advanceBurden(state.burden,minutes,profile):state.burden;
      // Source control is not instantaneous immunological recovery.
      const inflammation=relax(q.inflammation,state.source>0?burden:0, state.source>0?240:7200);
      const map=bounded(sepsisContext?.map,0,200,75);
      const flow=bounded(sepsisContext?.flow,0,25,5.25);
      const fluid=bounded(sepsisContext?.fluid,0,0.45,0);
      const tone=bounded(sepsisContext?.pressor,0,1,0);
      const delivery=bounded(sepsisContext?.supply,0,1,1);
      const perfusion=bounded((map-35)/35,0,1,0)*bounded(flow/4.5,0,1,0);
      // Native plasma redistribution and infused fluid redistribution are separate.
      const leak=relax(q.leak,0.20*inflammation,inflammation>0.1?1800:7200);
      const edemaTarget=bounded(1.8*leak+2*fluid*inflammation-0.1,0,1,0);
      const lungWater=relax(q.lungWater,edemaTarget,edemaTarget>q.lungWater?900:3600);
      // Macro restoration permits, but cannot guarantee, capillary recruitment.
      const microTarget=bounded((1-0.45*inflammation)*(0.55+0.45*perfusion)-
        0.10*inflammation*Math.max(0,tone-0.6)/0.4-0.14*lungWater,0.12,1,1);
      const micro=relax(q.micro,microTarget, microTarget>q.micro?900:150);
      const utilization=relax(q.utilization,1-0.28*inflammation,2400);
      const clearance=relax(q.clearance,bounded((1-0.45*inflammation)*(0.55+0.45*perfusion),0.12,1,1),900);
      const pump=relax(q.pump,inflammation,1800);
      // Organ-specific susceptibility remains even with an adequate MAP.
      const renal=relax(q.renal,bounded((1-0.35*inflammation)*(0.5+0.5*perfusion)*(0.8+0.2*delivery),0.08,1,1),600);
      const secondary=state.secondary?advance(state.secondary,seconds,{retainedCrystalloidFraction,hemorrhageFlowFraction,pressureFraction,oxygenSupply:delivery,nativeVolumeOffset:-leak}):null;
      const loss=Math.max(0,0.85-delivery)/1500,gain=Math.max(0,delivery-0.90)/900,speed=loss+gain;
      const mixedReserve=secondary&&speed>0?relax(state.mixedReserve,gain/speed,1/speed):state.mixedReserve;
      return {...state,elapsed,burden,septic:{inflammation,leak,micro,utilization,clearance,pump,lungWater,renal},...(secondary?{secondary,mixedReserve}:{})};
    }
    if(profile!=='hemorrhage'){
      const burden=progression&&state.source>0?advanceBurden(state.burden,minutes,profile):state.burden;
      return {...state,elapsed,burden};
    }
    const ledger=state.hemorrhage;
    if(state.config.hemorrhageModel===2){
      const retained=bounded(retainedCrystalloidFraction,-0.2,maxRetained,ledger.retainedCrystalloid);
      const flow=bounded(hemorrhageFlowFraction,0,1,1);
      const pressure=bounded(pressureFraction,0,1.4,1);
      // Finite native-fluid redistribution, not an external infusion.
      const deficit=Math.max(0,ledger.bloodLoss-ledger.productVolume-retained);
      const refillTarget=Math.min(0.25,0.38*deficit);
      const refill=ledger.refill+(refillTarget-ledger.refill)*-Math.expm1(-seconds/1800);
      const total=Math.max(0.10,1-ledger.bloodLoss+retained+refill+ledger.productVolume+bounded(nativeVolumeOffset,-0.3,0,0));
      const removed=Math.max(0,Math.min(maxBloodLoss-ledger.bloodLoss,total-0.10,
        ledger.bleedingRate*state.source*flow*pressure*minutes));
      const removedHbMass=Math.min(ledger.redCellMass,removed*ledger.redCellMass/total);
      const bloodLoss=ledger.bloodLoss+removed;
      const supply=bounded(oxygenSupply,0,1,1);
      // Slow loss of recruitable compensation, separate from fast baroreflex.
      const stress=Math.max(0,(bloodLoss-refill-ledger.productVolume-retained-0.25)/0.5);
      const exhaustion=(0.6*stress+1.4*(1-supply))/1800;
      const recovery=state.source===0?Math.max(0,supply-0.85)/600:0;
      const speed=exhaustion+recovery;
      const reserveFraction=speed>0?ledger.reserveFraction+(recovery/speed-ledger.reserveFraction)*
        -Math.expm1(-speed*seconds):ledger.reserveFraction;
      return {...state,elapsed,burden:hemorrhageBurden(bloodLoss),
        hemorrhage:{...ledger,bloodLoss,redCellMass:ledger.redCellMass-removedHbMass,
          removedHbMass:ledger.removedHbMass+removedHbMass,retainedCrystalloid:retained,refill,reserveFraction}};
    }
    const retainedCrystalloid=bounded(retainedCrystalloidFraction,0,maxRetained,ledger.retainedCrystalloid);
    const flow=bounded(hemorrhageFlowFraction,0,1,1);
    const removed=Math.min(maxBloodLoss-ledger.bloodLoss,ledger.bleedingRate*state.source*flow*minutes);
    const bloodLoss=Math.min(maxBloodLoss,ledger.bloodLoss+removed);
    const priorTotal=1-ledger.bloodLoss+retainedCrystalloid;
    const redCellMass=ledger.redCellMass*(1-removed/priorTotal);
    return {...state,elapsed,burden:hemorrhageBurden(bloodLoss),
      hemorrhage:{...ledger,bloodLoss,redCellMass,retainedCrystalloid}};
  }

  function availableInterventions(state){
    if(!isDisease(state))return [];
    if(state.config.profile==='hemorrhage'&&state.config.hemorrhageModel===2){
      return [...(state.source>0?[{type:'control'}]:state.hemorrhage.bleedingRate>0?[{type:'rebleed'}]:[]),
        {type:'transfuse'}];
    }
    if(state.config.sepsisModel===2)return [...(state.source>0?[{type:'control-infection'}]:[]),...(state.secondary?availableInterventions(state.secondary):[])];
    if(state.source<=0)return [];
    if(state.config.profile==='hemorrhage')return [{type:'control'}];
    if(['pulmonary-embolism','tension-pneumothorax'].includes(state.config.profile))return [{type:'relieve'}];
    return [];
  }

  function intervene(state,action,{weight=70,hemoglobin}={}){
    if(!isRecord(action)||!availableInterventions(state).some(({type})=>type===action.type))return null;
    if(state.secondary&&action.type!=='control-infection'){
      const secondary=intervene(state.secondary,action,{weight,hemoglobin});
      return secondary?{...state,secondary}:null;
    }
    if(action.type==='transfuse'){
      const ledger=state.hemorrhage;
      const product=action.product;
      const concentration=product==='rbc'?20:product==='whole-blood'?13:product==='plasma'?0:null;
      if(concentration===null||!within(action.ml,1,1500)||!within(weight,20,250)||
        typeof action.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(action.id)||
        !Object.keys(action).every(key=>['type','product','ml','id'].includes(key))||
        ledger.productJournal.length>=64||ledger.productJournal.some(e=>e.id===action.id))return null;
      const volume=action.ml/(70*weight);
      const mass=volume*concentration/bounded(hemoglobin,2,25,ledger.initialHemoglobin);
      if(ledger.productVolume+volume>1.2||ledger.productHbMass+mass>4||ledger.redCellMass+mass>4)return null;
      return {...state,hemorrhage:{...ledger,productVolume:ledger.productVolume+volume,
        productHbMass:ledger.productHbMass+mass,redCellMass:ledger.redCellMass+mass,
        productJournal:[...ledger.productJournal,{id:action.id,product,ml:action.ml,at:state.elapsed}]}};
    }
    if(action.type==='rebleed'){
      if(Object.keys(action).length!==1||state.hemorrhage.rebleeds>=64)return null;
      return {...state,source:1,hemorrhage:{...state.hemorrhage,rebleeds:state.hemorrhage.rebleeds+1}};
    }
    if(action.type==='control'||action.type==='control-infection')return Object.keys(action).length===1?{...state,source:0}:null;
    if(!Object.keys(action).every(key=>key==='type'||key==='remaining'))return null;
    const remaining=action.remaining===undefined?0:action.remaining;
    return within(remaining,0,1)&&remaining<state.source?{...state,source:remaining}:null;
  }

  function combineMixed(primary,state,{hemoglobin}={}){
    const secondary=modifiers(state.secondary,{hemoglobin});
    // Shared circulation: compose residual pump function and unshunted fraction.
    const result={...primary,volume:primary.volume+secondary.volume,
      contractility:100*((1+primary.contractility/100)*(1+secondary.contractility/100)-1),
      svr:primary.svr+secondary.svr,venousTone:primary.venousTone+secondary.venousTone,
      obstruction:secondary.obstruction,rvFunction:secondary.rvFunction,
      ...(secondary.embolicLoad!==undefined?{embolicLoad:secondary.embolicLoad}:{}),
      complianceMultiplier:primary.complianceMultiplier*secondary.complianceMultiplier,
      shunt:100*(1-(1-primary.shunt/100)*(1-secondary.shunt/100)),
      alveolarDeadSpace:secondary.alveolarDeadSpace,lowVq:secondary.lowVq??0,
      stress:Math.min(1,primary.stress+secondary.stress),
      reserve:Math.min(primary.reserve,secondary.reserve,100*state.mixedReserve)};
    if(state.secondary.config.profile==='hemorrhage'){
      const l=state.secondary.hemorrhage;
      const total=Math.max(0.10,1-l.bloodLoss+l.retainedCrystalloid+l.refill+l.productVolume-state.septic.leak);
      result.hemoglobin=bounded(hemoglobin,2,25,l.initialHemoglobin)*l.redCellMass/total;
    }
    return result;
  }

  function modifiers(state,{hemoglobin}={}){
    if(!isDisease(state))return null;
    const {profile,compensation,reserve}=state.config;
    const neutral={volume:0,contractility:0,svr:0,obstruction:0,venousTone:0,rvFunction:null,lvFunction:null,
      alveolarDeadSpace:0,shunt:0,thoracicPressure:0,complianceMultiplier:1,microcirculation:1,oxygenUse:1,
      demand:1,clearance:1,stress:0,hemoglobin:null,reserve:reserve*(compensation==='decompensated'?0.25:1)};
    const burden=state.burden;
    if(profile==='hemorrhage'){
      const ledger=state.hemorrhage;
      const enhanced=state.config.hemorrhageModel===2;
      const internal=enhanced?ledger.refill+ledger.productVolume:0;
      const total=Math.max(0.10,1-ledger.bloodLoss+ledger.retainedCrystalloid+internal);
      const concentration=bounded(hemoglobin,2,25,ledger.initialHemoglobin)*ledger.redCellMass/total;
      // The volume effect from therapy is already applied in the session.
      return {...neutral,volume:100*(internal-ledger.bloodLoss),stress:0.2*burden,hemoglobin:concentration,
        ...(enhanced?{reserve:neutral.reserve*ledger.reserveFraction}:{})};
    }
    // COPD mechanics and muscle reserve are evaluated in the respiratory loop.
    if(profile==='copd')return neutral;
    if(profile==='sepsis'){
      if(state.config.sepsisModel===2){
        const q=state.septic,b=q.inflammation,phenotype=state.config.sepsisPhenotype;
        const vasoplegia=phenotype==='hyperdynamic'?0.70:1;
        const pumpLoss=phenotype==='mixed'?68:phenotype==='hyperdynamic'?8:24;
        const primary={...neutral,svr:-66*b*vasoplegia,venousTone:-68*b*vasoplegia,
          volume:-100*q.leak,contractility:-pumpLoss*q.pump,
          microcirculation:q.micro,oxygenUse:q.utilization,clearance:q.clearance,
          demand:1+0.30*b,stress:0.72*b,complianceMultiplier:1-0.32*q.lungWater,shunt:18*q.lungWater,
          reserve:neutral.reserve*(1-0.25*b)};
        return state.secondary?combineMixed(primary,state,{hemoglobin}):primary;
      }
      return {...neutral,svr:-68*burden,venousTone:-65*burden,contractility:-26*burden**2,
        microcirculation:1-0.63*burden,oxygenUse:1-0.34*burden,demand:1+0.45*burden,
        clearance:1-0.59*burden,stress:0.85*burden};
    }
    if(leftProfile(profile)){
      const {congestion,distress}=state;
      const loss=leftProfile(profile).pumpLoss*burden;
      const common={...neutral,contractility:-loss,lvFunction:100-loss,
        ...(profile==='pulmonary-edema'?{}:{leftCongestion:congestion}),
        svr:18*burden+16*distress,stress:0.45*distress,
        complianceMultiplier:1-0.56*congestion,shunt:32*congestion};
      if(profile==='scape'){
        // Venoconstriction redistributes the existing volume.
        const surge=burden*(0.30+0.70*distress);
        return {...common,venousTone:100*surge,svr:100*surge,stress:0.85*surge};
      }
      if(profile==='hf-congestion')return {...common,volume:24*burden,svr:14*burden+10*distress};
      if(profile==='lv-shock')return {...common,svr:45*burden+10*distress};
      return common;
    }
    if(profile==='cardiogenic-left'){
      return {...neutral,contractility:-82*burden,shunt:28*burden};
    }
    if(profile==='cardiogenic-right'){
      return {...neutral,obstruction:66*burden,rvFunction:100-64*burden};
    }
    const unrelieved=burden*state.source;
    if(unrelieved===0)return profile==='pulmonary-embolism'?{...neutral,embolicLoad:0}:neutral;
    if(profile==='pulmonary-embolism'){
      // Obstruction already limits forward flow. Use normal intrinsic RV
      // function so coupling does not infer a second impairment from it.
      // Redistribution into still-perfused regions produces low V/Q in
      // addition to wasted ventilation. lowVq is a pressure-deficit proxy
      // at room air, not a shunt fraction or a measured V/Q ratio.
      return {...neutral,obstruction:66*unrelieved,rvFunction:100,
        alveolarDeadSpace:39*unrelieved,lowVq:45*unrelieved,embolicLoad:unrelieved};
    }
    // Scale the existing pneumothorax mechanism. Downstream pleural pressure
    // drives reduced filling without a second offset on the forward flow.
    return {...neutral,thoracicPressure:12*unrelieved,shunt:20*unrelieved,
      alveolarDeadSpace:15*unrelieved,complianceMultiplier:1-0.50*unrelieved};
  }

  root.SimtactDisease=Object.freeze({leftProfile,validateSettings,initialize,advance,availableInterventions,intervene,modifiers});
})(globalThis);
