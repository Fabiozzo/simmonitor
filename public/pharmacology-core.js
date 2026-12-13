/* SIMTACT educational pharmacology. Amounts are canonical µg or mL; effect-site
 * exposure is relative to an experimental scale, with no plasma concentration.
 * The session calls the pure model on its authoritative physiology clock.
 */
(function(root){
  "use strict";

  const nominalWeight=70;
  const nominalFlow=5.25;
  const maxAmount=1e9;
  const maxPool=1e12;
  const maxElapsed=86400;
  const maxStep=0.5;
  const maxJournal=192;
  const maxInfusions=12;
  const weightRange=Object.freeze([2,350]);
  const routes=Object.freeze(['iv','io']);
  const phases=['iv','io','central','effect'];
  const neuroDrugs={
    propofol:{scale:34000,arrival:4,effect:5,halfLife:130,
      sedation:1.45,respiratoryDepression:1.30,chronotropy:-10,inotropy:-25,arterialTone:-46},
    midazolam:{scale:2700,arrival:7,effect:14,halfLife:720,
      sedation:1.13,respiratoryDepression:0.56,inotropy:-8,arterialTone:-18},
    ketamine:{scale:40000,arrival:5,effect:7,halfLife:310,
      sedation:1.32,analgesia:1.13,respiratoryDepression:0.28},
    etomidate:{scale:6500,arrival:4,effect:6,halfLife:100,bolusOnly:true,
      sedation:1.47,respiratoryDepression:0.86,inotropy:-5,arterialTone:-7},
    fentanyl:{scale:55,arrival:6,effect:12,halfLife:620,
      sedation:0.26,analgesia:1.18,respiratoryDepression:0.93,chronotropy:-15,arterialTone:-8},
    rocuronium:{scale:11000,arrival:8,effect:12,halfLife:1200,neuromuscularBlock:1.45},
    succinylcholine:{scale:11000,arrival:4,effect:6,halfLife:95,bolusOnly:true,neuromuscularBlock:1.48},
    naloxone:{scale:100,arrival:3,effect:3,halfLife:245},
    sugammadex:{scale:55000,arrival:3,effect:5,halfLife:1600,bolusOnly:true}
  };
  const drugs={
    epinephrine:{scale:350, arrival:5, effect:9, halfLife:65,
      chronotropy:38,inotropy:34,arterialTone:70,coronaryPerfusion:20,conduction:0.12},
    // Simulation scale only. Arrival and clearance use the common flow model.
    furosemide:{scale:30000,arrival:45,effect:270,halfLife:1800},
    nitroglycerin:{scale:160, arrival:5, effect:12, halfLife:180},
    norepinephrine:{scale:30, arrival:5, effect:10, halfLife:40,
      chronotropy:5,inotropy:13,arterialTone:95,venousTone:63},
    dobutamine:{scale:180, arrival:6, effect:12, halfLife:75,
      chronotropy:26,inotropy:70,arterialTone:-22,venousTone:-10,conduction:0.10},
    atropine:{scale:450, arrival:5, effect:12, halfLife:220,
      chronotropy:45,conduction:0.32},
    amiodarone:{scale:100000, arrival:7, effect:16, halfLife:600,
      inotropy:-9,arterialTone:-11,conduction:-0.36},
    adenosine:{scale:2200, arrival:1, effect:1.2, halfLife:4, depotHalfLife:14,
      arterialTone:-14,coronaryPerfusion:16,conduction:-0.82},
    crystalloid:{arrival:12, effect:18, halfLife:900},
    ...neuroDrugs
  };
  const ids=Object.keys(drugs);
  const neutral=Object.freeze({
    chronotropy:0,inotropy:0,arterialTone:0,coronaryPerfusion:0,conduction:0,volume:0
  });
  const neuroNeutral=Object.freeze({sedation:0,analgesia:0,respiratoryDepression:0,neuromuscularBlock:0});
  const hypnotics=['propofol','midazolam','ketamine','etomidate'];
  const sinusRhythms=new Set(['sinus','bav1','bav2a']);
  const avDependent=new Set([...sinusRhythms,'af','svt']);
  const effectBounds={
    chronotropy:[-120,120],inotropy:[-100,100],arterialTone:[-100,100],
    coronaryPerfusion:[-100,100],conduction:[-1,1]
  };
  const commands={
    dose:['drug','dose','unit','route'],start:['drug','dose','unit','route'],
    rate:['infusionId','dose','unit'],stop:['infusionId'],weight:['weight'],
    clear:[],controls:['automaticConduction']
  };

  function makeCatalog(drug){
    if(drug==='furosemide')return Object.freeze({bolusUnits:Object.freeze(['mg']),
      rateUnits:Object.freeze(['mg/h']),routes:Object.freeze(['iv'])});
    if(drug==='nitroglycerin')return Object.freeze({bolusUnits:Object.freeze([]),
      rateUnits:Object.freeze(['mcg/min','mg/h']),routes:Object.freeze(['iv'])});
    const bolusUnits=Object.freeze(drug==='crystalloid'?['mL','mL/kg']:['mcg','mg','mcg/kg','mg/kg']);
    const rateUnits=Object.freeze(drugs[drug].bolusOnly?[]:bolusUnits.flatMap(unit=>[unit+'/min',unit+'/h']));
    return Object.freeze({bolusUnits,rateUnits,routes});
  }
  const catalog=Object.freeze(Object.fromEntries(ids.map(drug=>[drug,makeCatalog(drug)])));
  const limits=Object.freeze({weightRange,maxAmount,maxJournal,maxInfusions,maxStep,maxElapsed});

  const range=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(value);
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const hasDrug=value=>typeof value==='string'&&Object.hasOwn(drugs,value);
  const isNeuroRespiratoryDrug=value=>typeof value==='string'&&Object.hasOwn(neuroDrugs,value);
  const hasCommand=value=>typeof value==='string'&&Object.hasOwn(commands,value);

  function convertAmount(drug,dose,unit,weight,infusion=false){
    if(!hasDrug(drug)||!range(weight,...weightRange)||!Number.isFinite(dose)||dose<=0)return null;
    const units=infusion?catalog[drug].rateUnits:catalog[drug].bolusUnits;
    if(!units.includes(unit))return null;
    const mass=unit.startsWith('mg')?dose*1000:dose;
    const resolved=unit.includes('/kg')?mass*weight:mass;
    const amount=unit.endsWith('/h')?resolved/60:resolved;
    return Number.isFinite(amount)&&amount>0&&amount<=maxAmount?amount:null;
  }

  function emptyCompartments(selected=ids){
    return Object.fromEntries(selected.map(drug=>[drug,{iv:0,io:0,central:0,effect:0}]));
  }
  function initializeTherapy(weight=nominalWeight){
    return {version:1,elapsed:0,weight:range(weight,...weightRange)?weight:nominalWeight,automaticConduction:true,
      infusions:[],journal:[],compartments:emptyCompartments(),fluidDelivered:0};
  }
  function validInfusion(entry,state){
    return object(entry)&&validId(entry.id)&&hasDrug(entry.drug)&&catalog[entry.drug].routes.includes(entry.route)&&
      catalog[entry.drug].rateUnits.includes(entry.unit)&&Number.isFinite(entry.dose)&&entry.dose>0&&
      range(entry.rate,0,maxAmount)&&entry.rate>0&&range(entry.started,0,state.elapsed)&&
      range(entry.updated,entry.started,state.elapsed)&&range(entry.delivered,0,maxPool);
  }
  function validJournal(entry,state){
    if(!object(entry)||!validId(entry.id)||!hasCommand(entry.type)||!range(entry.at,0,state.elapsed))return false;
    if(entry.type==='weight')return range(entry.weight,...weightRange);
    if(entry.type==='controls')return typeof entry.automaticConduction==='boolean';
    if(entry.type==='clear')return true;
    if(!hasDrug(entry.drug)||!catalog[entry.drug].routes.includes(entry.route))return false;
    if(entry.type==='stop')return validId(entry.infusionId);
    const units=entry.type==='dose'?catalog[entry.drug].bolusUnits:catalog[entry.drug].rateUnits;
    return units.includes(entry.unit)&&Number.isFinite(entry.dose)&&entry.dose>0&&
      range(entry.canonicalAmount,0,maxAmount)&&entry.canonicalAmount>0&&
      (entry.type==='dose'||validId(entry.infusionId));
  }
  function cleanTherapy(raw){
    if(!object(raw)||raw.version!==1||!range(raw.elapsed,0,maxElapsed)||!range(raw.weight,...weightRange)||
      typeof raw.automaticConduction!=='boolean'||!range(raw.fluidDelivered,0,maxPool)||
      !Array.isArray(raw.infusions)||raw.infusions.length>maxInfusions||
      !Array.isArray(raw.journal)||raw.journal.length>maxJournal||
      !object(raw.compartments))return null;
    const missing=ids.filter(drug=>!Object.hasOwn(raw.compartments,drug));
    if(missing.some(drug=>(drug!=='nitroglycerin'&&drug!=='furosemide'&&!isNeuroRespiratoryDrug(drug))||raw.infusions.some(entry=>entry?.drug===drug)||
        raw.journal.some(entry=>entry?.drug===drug)))return null;
    if(!ids.every(drug=>missing.includes(drug)||object(raw.compartments[drug])&&
        phases.every(key=>range(raw.compartments[drug][key],0,maxPool))))return null;
    if(!raw.infusions.every(entry=>validInfusion(entry,raw))||
      new Set(raw.infusions.map(entry=>entry.id)).size!==raw.infusions.length)return null;
    if(!raw.journal.every((entry,index)=>validJournal(entry,raw)&&(!index||entry.at>=raw.journal[index-1].at))||
      new Set(raw.journal.map(entry=>entry.id)).size!==raw.journal.length)return null;
    // Backfill only unreferenced compartments absent from older sessions.
    return missing.length?{...raw,compartments:{...raw.compartments,...emptyCompartments(missing)}}:raw;
  }

  function hasTherapyActivity(state){
    return !!state&&(state.infusions.length>0||ids.some(drug=>phases.some(key=>state.compartments[drug]?.[key]>0)));
  }
  function validAction(action){
    return object(action)&&validId(action.id)&&hasCommand(action.type)&&
      Object.keys(action).every(key=>key==='type'||key==='id'||commands[action.type].includes(key));
  }
  function canAppend(state,type){
    if(type==='clear'||type==='stop')return state.journal.length<maxJournal;
    const reservedStops=state.infusions.length+(type==='start'?1:0);
    // Keep room for every active infusion to stop and for explicit manual suppression.
    return state.journal.length+reservedStops+1<maxJournal;
  }
  function record(state,entry,changes){
    return {...state,...changes,journal:[...state.journal,entry]};
  }
  function applyTherapy(raw,action){
    const state=cleanTherapy(raw);
    if(!state||!validAction(action))return null;
    if(state.journal.some(entry=>entry.id===action.id))return raw;
    const {id,type}=action;
    if(!canAppend(state,type))return null;
    const entry={id,type,at:state.elapsed};
    if(type==='clear')return record(state,entry,{compartments:emptyCompartments(),infusions:[]});
    if(type==='weight'){
      const {weight}=action;
      return range(weight,...weightRange)&&!hasTherapyActivity(state)?record(state,{...entry,weight},{weight}):null;
    }
    if(type==='controls'){
      const {automaticConduction}=action;
      return typeof automaticConduction==='boolean'
        ?record(state,{...entry,automaticConduction},{automaticConduction}):null;
    }
    const managed=type==='rate'||type==='stop';
    const existing=managed?state.infusions.find(infusion=>infusion.id===action.infusionId):null;
    if(managed&&!existing)return null;
    const drug=existing?.drug??action.drug;
    const route=existing?.route??action.route;
    if(!hasDrug(drug)||!catalog[drug].routes.includes(route))return null;
    Object.assign(entry,{drug,route});
    if(type==='stop')return record(state,{...entry,infusionId:existing.id},{
      infusions:state.infusions.filter(infusion=>infusion.id!==existing.id)
    });

    const {dose,unit}=action;
    const amount=convertAmount(drug,dose,unit,state.weight,type!=='dose');
    if(amount===null)return null;
    Object.assign(entry,{dose,unit,canonicalAmount:amount,
      canonicalUnit:(drug==='crystalloid'?'mL':'mcg')+(type==='dose'?'':'/min')});
    if(type==='dose'){
      const compartment=state.compartments[drug];
      return record(state,entry,{
        compartments:{...state.compartments,[drug]:{...compartment,[route]:Math.min(maxPool,compartment[route]+amount)}},
        fluidDelivered:drug==='crystalloid'?Math.min(maxPool,state.fluidDelivered+amount):state.fluidDelivered
      });
    }
    if(type==='rate'){
      const updated={...existing,dose,unit,rate:amount,updated:state.elapsed};
      return record(state,{...entry,infusionId:existing.id},{
        infusions:state.infusions.map(infusion=>infusion.id===existing.id?updated:infusion)
      });
    }
    if(state.infusions.length>=maxInfusions)return null;
    const infusion={id,drug,route,dose,unit,rate:amount,started:state.elapsed,updated:state.elapsed,delivered:0};
    return record(state,{...entry,infusionId:id},{infusions:[...state.infusions,infusion]});
  }

  function boundedPool(value){
    return value<1e-8?0:Math.min(maxPool,value);
  }
  function distribute(stored,input,dt,arrival,localLoss){
    const exit=arrival+localLoss;
    if(exit===0)return {remaining:boundedPool(stored+input*dt),arrived:0};
    const fraction=-Math.expm1(-exit*dt);
    const removed=stored*fraction+input*Math.max(0,dt-fraction/exit);
    return {remaining:boundedPool(stored+input*dt-removed),arrived:removed*arrival/exit};
  }
  function progressCompartments(state,inputs,seconds,flowFactor){
    const next={};
    const clearanceFactor=0.2+0.8*flowFactor;
    for(const drug of ids){
      const model=drugs[drug];
      const pool=state.compartments[drug];
      const arrival=flowFactor/model.arrival;
      const localLoss=model.depotHalfLife?Math.LN2/model.depotHalfLife:0;
      const iv=distribute(pool.iv,inputs[drug].iv,seconds,arrival,localLoss);
      const io=distribute(pool.io,inputs[drug].io,seconds,arrival/2.6,localLoss);
      const removal=Math.LN2/model.halfLife*clearanceFactor;
      const uptake=-Math.expm1(-removal*seconds);
      const central=boundedPool(pool.central*(1-uptake)+(iv.arrived+io.arrived)*uptake/(removal*seconds));
      const response=-Math.expm1(-seconds/model.effect);
      const effect=boundedPool(pool.effect+(0.5*(pool.central+central)-pool.effect)*response);
      next[drug]={iv:iv.remaining,io:io.remaining,central,effect};
    }
    return next;
  }
  function stepTherapy(raw,dt,context={}){
    const state=cleanTherapy(raw);
    if(!state||!Number.isFinite(dt)||dt<=0||state.elapsed>=maxElapsed)return state;
    const seconds=Math.min(maxStep,dt,maxElapsed-state.elapsed);
    const perfusion=context?.perfusion===undefined?nominalFlow:context.perfusion;
    const flowFactor=Number.isFinite(perfusion)?clamp(perfusion/nominalFlow,0,1.3):0;
    const inputs=Object.fromEntries(ids.map(drug=>[drug,{iv:0,io:0}]));
    let fluidDelivered=state.fluidDelivered;
    const infusions=state.infusions.map(infusion=>{
      const perSecond=infusion.rate/60;
      const delivered=perSecond*seconds;
      inputs[infusion.drug][infusion.route]+=perSecond;
      if(infusion.drug==='crystalloid')fluidDelivered=Math.min(maxPool,fluidDelivered+delivered);
      return {...infusion,delivered:Math.min(maxPool,infusion.delivered+delivered)};
    });
    const compartments=progressCompartments(state,inputs,seconds,flowFactor);
    return {...state,elapsed:state.elapsed+seconds,infusions,compartments,fluidDelivered};
  }

  function normalized(state,drug){
    const pool=state.compartments[drug];
    const fluid=drug==='crystalloid';
    const scale=fluid?7*state.weight:drugs[drug].scale*state.weight/nominalWeight;
    const exposure=pool.effect*(fluid?0.30:1)/scale;
    const pending=(pool.iv+pool.io)/scale;
    return {drug,exposure,pending,intensity:exposure/(1+exposure)};
  }

  function opioidAction(state){
    const agonist=normalized(state,'fentanyl').exposure;
    const antagonist=normalized(state,'naloxone').exposure;
    // Competition modifies the current response. The fentanyl pool persists.
    return agonist/(1+agonist+6*antagonist);
  }

  function rocuroniumAction(state){
    const blocker=normalized(state,'rocuronium').exposure;
    const bindingCapacity=normalized(state,'sugammadex').exposure;
    const unbound=Math.max(0,blocker-bindingCapacity);
    return unbound/(1+unbound);
  }

  function deriveNeuroRespiratory(raw){
    const state=cleanTherapy(raw);
    if(!state)return {...neuroNeutral};
    const independent=(first,second)=>1-(1-first)*(1-second);
    const hypnoticExposures=hypnotics.map(drug=>[drugs[drug],normalized(state,drug).intensity]);
    const hypnoticAction=field=>hypnoticExposures.reduce((total,[profile,intensity])=>
      independent(total,clamp((profile[field]??0)*intensity,0,1)),0);
    const fentanyl=opioidAction(state);
    const hypnoticDepression=hypnoticAction('respiratoryDepression');
    const opioidDepression=fentanyl*drugs.fentanyl.respiratoryDepression;
    const opioidSedation=fentanyl*drugs.fentanyl.sedation;
    const opioidAnalgesia=clamp(fentanyl*drugs.fentanyl.analgesia,0,1);
    const rocuronium=clamp(rocuroniumAction(state)*drugs.rocuronium.neuromuscularBlock,0,1);
    const succinylcholine=clamp(normalized(state,'succinylcholine').intensity*drugs.succinylcholine.neuromuscularBlock,0,1);
    return {sedation:independent(hypnoticAction('sedation'),opioidSedation),
      analgesia:independent(hypnoticAction('analgesia'),opioidAnalgesia),
      respiratoryDepression:clamp(independent(hypnoticDepression,opioidDepression)+
        1.15*hypnoticDepression*opioidDepression,0,1),
      neuromuscularBlock:independent(rocuronium,succinylcholine)};
  }

  function deriveTherapy(raw,{rhythm='sinus',intrinsicRate=75,paceElectrical=false,sympatheticReserve=1,pumpFunction=100,withoutSupport=false}={}){
    const state=cleanTherapy(raw);
    if(!state||!hasTherapyActivity(state))return {...neutral};
    const sinus=!paceElectrical&&sinusRhythms.has(rhythm);
    const av=state.automaticConduction&&!paceElectrical&&avDependent.has(rhythm);
    const rate=Number.isFinite(intrinsicRate)?intrinsicRate:75;
    const sympathetic=Number.isFinite(sympatheticReserve)?clamp(sympatheticReserve,0,1):1;
    // Bound the recruitable inotropic response using pre-drug pump function.
    // This is a simulation proxy, independent of the autonomic reflex.
    const recruitment=Number.isFinite(pumpFunction)?clamp(pumpFunction/100,0.2,1):1;
    const effects={...neutral};
    for(const drug of ids){
      if(withoutSupport&&(drug==='norepinephrine'||drug==='dobutamine'))continue;
      const intensity=drug==='fentanyl'?opioidAction(state):normalized(state,drug).intensity;
      if(drug==='crystalloid'){
        effects.volume=45*intensity;
        continue;
      }
      if(drug==='nitroglycerin'){
        // Redistribute volume without removing it. The arterial component
        // grows more slowly at low relative exposures.
        if(intensity>0){
          effects.venousTone=(effects.venousTone??0)-78*intensity;
          effects.arterialTone-=75*intensity*intensity;
        }
        continue;
      }
      if(drug==='ketamine'){
        // Sympathetic excitation can outweigh direct myocardial depression.
        effects.inotropy+=(-30+40*sympathetic)*intensity;
        effects.arterialTone+=(-14+36*sympathetic)*intensity;
        if(sinus)effects.chronotropy+=(-6+30*sympathetic)*intensity;
        continue;
      }
      const profile=drugs[drug];
      if(profile.venousTone&&intensity>0){
        effects.venousTone=(effects.venousTone??0)+profile.venousTone*intensity;
      }
      // At higher exposure, rate acceleration becomes more prominent than
      // further inotropy. The baroreflex remains in the circulation model.
      const rateEffect=drug==='dobutamine'?intensity*(0.35+0.65*intensity):intensity;
      for(const field of ['inotropy','arterialTone','coronaryPerfusion']){
        const gain=field==='inotropy'&&drug==='dobutamine'?0.25+0.60*recruitment:1;
        effects[field]+=(profile[field]??0)*intensity*gain;
      }
      const reserve=drug==='atropine'?clamp((100-rate)/55,0,1):1;
      if(sinus)effects.chronotropy+=(profile.chronotropy??0)*rateEffect*reserve;
      if(av&&(drug!=='atropine'||sinus))effects.conduction+=(profile.conduction??0)*intensity*reserve;
    }
    for(const [field,bounds] of Object.entries(effectBounds))effects[field]=clamp(effects[field],...bounds);
    return effects;
  }

  function deriveConventionalTherapy(state,intrinsicRate,{sympatheticReserve,pumpFunction,withoutSupport}={}){
    if(!state)return undefined;
    const rate=Number.isFinite(intrinsicRate)?clamp(intrinsicRate,0,300):75;
    const effects=deriveTherapy(state,{rhythm:'sinus',intrinsicRate:rate,sympatheticReserve,pumpFunction,withoutSupport});
    // The conventional model has a ventricular rate input and no AV state.
    // Use a reversible rate projection only for impaired conduction.
    return {...effects,chronotropy:effects.chronotropy+rate*Math.min(0,effects.conduction)};
  }

  function therapySummary(raw,context){
    const state=cleanTherapy(raw)??initializeTherapy();
    const {elapsed,weight,infusions,journal,fluidDelivered,automaticConduction}=state;
    const active=ids.filter(drug=>phases.some(key=>state.compartments[drug][key]>0)||
      infusions.some(infusion=>infusion.drug===drug)).map(drug=>normalized(state,drug));
    const last=journal.findLast(entry=>['dose','start','rate'].includes(entry.type))??null;
    return {elapsed,weight,weightEditable:!hasTherapyActivity(state),automaticConduction,infusions,journal,last,
      active,fluidDelivered,effectiveVolume:deriveTherapy(state,context).volume};
  }

  root.SimtactPharmacology=Object.freeze({catalog,limits,convertAmount,initializeTherapy,cleanTherapy,
    hasTherapyActivity,isNeuroRespiratoryDrug,canAppend,applyTherapy,stepTherapy,deriveTherapy,deriveConventionalTherapy,
    diureticIntensity:state=>normalized(state,"furosemide").intensity,
    deriveNeuroRespiratory,therapySummary});
})(globalThis);
