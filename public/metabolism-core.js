/* Effective adult oxygen, carbon dioxide, and lactate stores. Integrate only
 * on the caller's simulated clock. Gas volumes and rates are STPD. */
(function(root){
  "use strict";

  const maxStep=0.5;
  const dryPressure=713; // mmHg at sea level, saturated airway at 37 °C
  const stpdPerLitre=826.3; // mL STPD in one litre BTPS
  const boundOxygen=1.34; // mL O2 / g Hb
  const dissolvedOxygen=0.0031; // mL O2 / dL / mmHg
  const co2VentilationConstant=0.863;
  const co2Solubility=0.0307; // mmol CO2 / L / mmHg
  const nonBicarbonateBuffer=14.83; // mmol / L per pH unit
  const referenceBicarbonate=24.4; // mmol / L
  const redistributionRate=0.36; // min^-1, lactate tissue-to-blood at 5.25 L/min
  const lactateClearanceRate=0.045; // min^-1, full clearance at 5.25 L/min
  const mmolOxygenPerMl=0.0446; // mmol O2 per mL STPD
  const acidTransferRate=0.30; // min^-1, exchangeable acid equivalents at nominal perfusion
  const acidClearanceRate=0.035; // min^-1, net recovery of the effective buffer pool
  const limits=Object.freeze({
    hemoglobin:[2,25],metabolicDemand:[20,300],extractionLimit:[0.05,0.85],frc:[0.6,6],
    clearance:[0,1],bicarbonate:[5,55],paco2:[12,120],lactate:[0,35]
  });
  const defaultSettings=Object.freeze({hemoglobin:13,metabolicDemand:100,extractionLimit:0.65,frc:2.5,
    clearance:1,bicarbonate:referenceBicarbonate,paco2:null,lactate:1});

  // Sampled patient baselines in mmol/L. The metabolic integrator only reads limits above.
  const bloodChemistryDefaults=Object.freeze({na:140,k:4,cl:104,ica:1.2,glucose:5});
  const bloodChemistryLimits=Object.freeze({
    na:Object.freeze([80,200]),k:Object.freeze([0.5,20]),cl:Object.freeze([50,160]),
    ica:Object.freeze([0.3,3]),glucose:Object.freeze([0,80])
  });

  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const bounded=(value,min,max,fallback)=>Number.isFinite(value)?clamp(value,min,max):fallback;
  const finiteFields=(value,keys)=>value&&keys.every(key=>Number.isFinite(value[key]));

  function cleanSettings(raw){
    return Object.fromEntries(Object.entries(limits).map(([field,[min,max]])=>
      [field,bounded(raw?.[field],min,max,defaultSettings[field])]));
  }

  function validBloodChemistry(field,value){
    if(!Object.hasOwn(bloodChemistryLimits,field)||!Number.isFinite(value))return false;
    const [min,max]=bloodChemistryLimits[field];
    return value>=min&&value<=max;
  }

  function cleanBloodChemistry(raw){
    return Object.fromEntries(Object.entries(bloodChemistryDefaults).map(([field,defaultValue])=>{
      const value=raw?.[field];
      return [field,validBloodChemistry(field,value)?value:defaultValue];
    }));
  }

  function cleanEffects(raw,refined=false){
    const hemoglobinRange=refined?limits.hemoglobin[1]-limits.hemoglobin[0]:10;
    return {
      adrenergic:bounded(raw?.adrenergic,0,1,0),demandMultiplier:bounded(raw?.demandMultiplier,0.25,4,1),
      hemodilution:bounded(raw?.hemodilution,0,0.6,0),
      hemoglobinDelta:bounded(raw?.hemoglobinDelta,-hemoglobinRange,hemoglobinRange,0),
      bufferChange:bounded(raw?.bufferChange,-4,4,0)
    };
  }

  function tissueEffects(raw){
    return {
      tissuePerfusion:bounded(raw?.tissuePerfusion,0,1,1),
      oxygenUtilization:bounded(raw?.oxygenUtilization,0,1,1),
      ...(raw?.extractionOverlap===true?{extractionOverlap:true}:{}),
      clearanceMultiplier:bounded(raw?.clearanceMultiplier,0,1,1),
      lactateStress:bounded(raw?.lactateStress,0,1,0)
    };
  }

  function saturation(pressure){
    const tension=Math.max(0,pressure);
    const x=tension*(tension*tension+150);
    return x/(x+23400);
  }

  function oxygenContent(pressure,hb,filled=saturation(pressure)){
    return boundOxygen*hb*filled+dissolvedOxygen*pressure;
  }

  function inverseOxygen(target,read){
    let low=0,high=dryPressure;
    for(let i=0;i<32;i++){
      const mid=(low+high)*0.5;
      if(read(mid)<target)low=mid;
      else high=mid;
    }
    return (low+high)*0.5;
  }

  function acidBase(paco2,buffer){
    const dissolvedCO2=co2Solubility*Math.max(1e-6,paco2);
    const pH=bicarbonate=>6.1+Math.log10(bicarbonate/dissolvedCO2);
    let low=1e-8,high=200;
    for(let i=0;i<34;i++){
      const mid=(low+high)*0.5;
      if(mid+nonBicarbonateBuffer*(pH(mid)-7.4)<buffer)low=mid;
      else high=mid;
    }
    const bicarbonate=(low+high)*0.5;
    const metabolic=buffer-referenceBicarbonate;
    return {ph:pH(bicarbonate),bicarbonate,baseExcess:0.9287*metabolic,metabolic,
      respiratory:paco2-40};
  }

  function conditions(settings,referenceWeight,context,refined=false){
    const mechanics=context.mechanics;
    const flow=bounded(context.perfusion,0,25,0);
    const blocked=context.airwayObstructed===true;
    const va=blocked?0:bounded(mechanics?.alveolarVentilation,0,50,0);
    const weight=bounded(context.weight,25,220,referenceWeight);
    const temperature=bounded(context.temperature,25,45,37);
    const effects={...cleanEffects(context.effects,refined),...(refined?tissueEffects(context.effects):{})};
    const hb=clamp(settings.hemoglobin*(1-effects.hemodilution)+effects.hemoglobinDelta,...limits.hemoglobin);
    const demand=3.5*weight*settings.metabolicDemand/100*Math.pow(2,(temperature-37)/10)*effects.demandMultiplier;
    const fio2=bounded(mechanics?.fio2,0.21,1,0.21);
    return {flow,va,blocked,weight,temperature,effects,hb,demand,fio2,
      apneicFio2:bounded(context.apneicFio2,0.21,1,fio2),
      rr:blocked?0:bounded(mechanics?.rr,0,80,va>0?14:0),
      shunt:bounded(mechanics?.shunt,0,0.8,0.08),
      lowVq:bounded(mechanics?.lowVq,0,60,0),deadSpace:bounded(mechanics?.alveolarDeadSpace,0,0.8,0.05)};
  }

  function transport(arterial,hb,demand,flow,extractionLimit,debt){
    const do2=10*flow*arterial;
    const vo2=Math.min(demand,do2*extractionLimit);
    const cvo2=flow>0?Math.max(0,arterial-vo2/(10*flow)):null;
    const svo2=cvo2===null?null:100*saturation(inverseOxygen(cvo2,pressure=>oxygenContent(pressure,hb)));
    return {hb,cao2:arterial,cvo2,do2,demand,vo2,extraction:do2>0?vo2/do2:0,svo2,debt};
  }

  const emptyRates=()=>({oxygenVentilation:0,oxygenApneic:0,oxygenLungTransfer:0,oxygenConsumption:0,
    hemoglobinOxygenChange:0,lungVolumeOxygenChange:0,co2Production:0,co2Transport:0,co2Elimination:0,
    lactateProduction:0,lactateWashout:0,lactateClearance:0});
  const emptyAcidRates=()=>({acidProduction:0,acidWashout:0,acidClearance:0});

  function samplingQuality(flow){
    if(flow===0)return 'stagnant';
    return flow<1.5?'low-flow':'perfused';
  }

  function extractionLimit(settings,env){
    const p=env.effects.tissuePerfusion??1,u=env.effects.oxygenUtilization??1;
    // Partial overlap hypothesis: retain both limitations, but do not assume
    // that all impaired extraction mechanisms are statistically independent.
    return env.effects.extractionOverlap?settings.extractionLimit*Math.min(p,u)*(0.5+0.5*Math.max(p,u)):
      settings.extractionLimit*p*u;
  }

  // Effective tissue-to-arterial conductance per L/min of flow.
  // Keep the same value for the entire life of the stores (A2.2b).
  const carbonConductance=model=>model===2?3.71:6.7;

  function initializeMetabolism({gas={},settings:rawSettings,mechanics,perfusion=5.25,weight,temperature,effects,modelVersion,co2Model}={}){
    const settings=cleanSettings(rawSettings);
    const referenceWeight=bounded(weight,25,220,bounded(mechanics?.pbw,25,220,70));
    const env=conditions(settings,referenceWeight,{mechanics,perfusion,temperature,effects},modelVersion===2);
    const {hb,demand,flow,fio2,shunt}=env;
    const initialSaturation=bounded(gas.sao2,0,100,Number.isFinite(gas.pao2)?100*saturation(gas.pao2):97);
    const pao2=bounded(gas.pao2,0,dryPressure,inverseOxygen(initialSaturation/100,saturation));
    const paco2=settings.paco2??bounded(gas.paco2,1,200,40);
    const rr=bounded(gas.rr,0,80,14);
    const etco2=bounded(gas.etco2,0,paco2,Math.max(0,paco2-4));
    const initialArterial=oxygenContent(pao2,hb,initialSaturation/100);
    const baselineProduction=0.82*demand;
    const normalize=referenceWeight/70;
    const arterialCO2=11*normalize*paco2;
    const tissuePressure=paco2+baselineProduction/(5.25*carbonConductance(co2Model));
    const bloodVolume=24*normalize; // dL of effective rapidly exchanging blood
    const oxygen=transport(initialArterial,hb,demand,flow,extractionLimit(settings,env),0);
    const buffer=settings.bicarbonate+nonBicarbonateBuffer*(6.1+Math.log10(settings.bicarbonate/(co2Solubility*paco2))-7.4);
    const arterialLactate=settings.lactate*0.22*referenceWeight;
    const stores={frc:settings.frc,lungO2:settings.frc*stpdPerLitre*Math.min(fio2,(pao2+8+32*shunt)/dryPressure),
      bloodO2:bloodVolume*initialArterial,oxygenDebt:0,arterialCO2,tissueCO2:42*normalize*tissuePressure,
      arterialLactate,tissueLactate:lactateClearanceRate*arterialLactate/redistributionRate,buffer};
    const state={version:1,...(co2Model===2?{co2Model}:{}),elapsed:0,referenceWeight,settings,gas:{pao2,paco2,sao2:initialSaturation,etco2,rr},
      oxygen,acidBase:acidBase(paco2,buffer),lactate:{arterial:settings.lactate},stores,rates:emptyRates()};
    return modelVersion===2?withAcidStores(state,samplingQuality(flow)):state;
  }

  // Explicit gas balance for a resting adult. Never called by the
  // ordinary initializer: scenarios may intentionally start away from balance.
  function restingGasBalance(raw,context){
    const m=cleanMetabolism(raw);
    if(!m||m.elapsed!==0||m.stores.oxygenDebt||context?.mechanics?.source!=='spontaneous')return null;
    const {settings,referenceWeight}=m;
    const env=conditions(settings,referenceWeight,context,m.modelVersion===2);
    const {va,flow,hb,demand,fio2,lowVq,shunt,rr}=env;
    if(va<=0.05||flow<3.5||rr<=0||hb!==m.oxygen.hb)return null;
    // Solve ventilation = transfer = consumption, including recirculating
    // shunted blood. Require a fully aerobic solution, never clamp a deficit.
    const fraction=fio2-demand/(stpdPerLitre*va);
    const endCapillary=dryPressure*fraction-lowVq*0.21/fio2;
    if(endCapillary<=0)return null;
    const cao2=oxygenContent(endCapillary,hb)-demand*shunt/(10*flow*(1-shunt));
    const oxygen=transport(cao2,hb,demand,flow,extractionLimit(settings,env),0);
    if(oxygen.vo2!==demand)return null;
    const pao2=inverseOxygen(cao2,p=>oxygenContent(p,hb));
    const production=0.82*demand;
    const paco2=co2VentilationConstant*production/va;
    if(paco2<limits.paco2[0]||paco2>limits.paco2[1])return null;
    const scale=referenceWeight/70;
    const gas={pao2,sao2:100*saturation(pao2),paco2,rr,etco2:endTidalTarget(paco2,env)};
    const stores={...m.stores,lungO2:settings.frc*stpdPerLitre*fraction,bloodO2:24*scale*cao2,
      arterialCO2:11*scale*paco2,tissueCO2:42*scale*(paco2+production/(flow*carbonConductance(m.co2Model)))};
    return {...m,gas,oxygen,stores,acidBase:acidBase(paco2,stores.buffer)};
  }

  function withAcidStores(state,quality){
    return {...state,modelVersion:2,samplingQuality:quality,
      stores:{...state.stores,tissueAcid:0,arterialAcid:0},rates:{...state.rates,...emptyAcidRates()}};
  }

  function cleanMetabolism(raw){
    if(raw?.version!==1||!Number.isFinite(raw.elapsed)||raw.elapsed<0||
      !Number.isFinite(raw.referenceWeight)||raw.referenceWeight<25||raw.referenceWeight>220||
      !finiteFields(raw.gas,['pao2','paco2','sao2','etco2','rr'])||
      !finiteFields(raw.stores,['frc','lungO2','bloodO2','oxygenDebt','arterialCO2','tissueCO2','arterialLactate','tissueLactate','buffer'])||
      raw.stores.frc<limits.frc[0]||raw.stores.frc>limits.frc[1]||
      Object.entries(raw.stores).some(([name,value])=>name!=='buffer'&&value<0)||
      !finiteFields(raw.oxygen,['hb','cao2','do2','demand','vo2','extraction','debt'])||
      !finiteFields(raw.acidBase,['ph','bicarbonate','baseExcess','metabolic','respiratory'])||
      !finiteFields(raw.lactate,['arterial'])||!finiteFields(raw.rates,Object.keys(emptyRates())))return null;
    if(raw.stores.haldane!==undefined&&(!Number.isFinite(raw.stores.haldane)||raw.stores.haldane>0.06))return null;
    if(raw.co2Model!==undefined&&raw.co2Model!==2)return null;
    if(raw.modelVersion!==undefined&&raw.modelVersion!==2)return null;
    if(raw.modelVersion===2&&(!['stagnant','low-flow','perfused'].includes(raw.samplingQuality)||
      !finiteFields(raw.stores,['tissueAcid','arterialAcid'])||
      !finiteFields(raw.rates,Object.keys(emptyAcidRates()))))return null;
    return {version:1,...(raw.co2Model===2?{co2Model:2}:{}),elapsed:raw.elapsed,referenceWeight:raw.referenceWeight,settings:cleanSettings(raw.settings),
      ...(raw.modelVersion===2?{modelVersion:2,samplingQuality:raw.samplingQuality}:{}),
      gas:{...raw.gas},oxygen:{...raw.oxygen},acidBase:{...raw.acidBase},lactate:{...raw.lactate},
      stores:{...raw.stores},rates:{...raw.rates}};
  }

  function upgradeMetabolism(raw){
    const state=cleanMetabolism(raw);
    if(!state||state.modelVersion===2)return state;
    const {cao2,do2}=state.oxygen;
    const flow=cao2>0?do2/(10*cao2):0;
    return withAcidStores(state,samplingQuality(flow));
  }

  function advanceOxygen(previous,settings,env,minutes,bloodVolume){
    const {gas,stores}=previous;
    const {hb,flow,demand,va,fio2,blocked,apneicFio2,shunt,lowVq}=env;
    const capacity=settings.frc*stpdPerLitre;
    const startingContent=stores.bloodO2/bloodVolume;
    const rebase=(hb-previous.oxygen.hb)*boundOxygen*gas.sao2/100*bloodVolume;
    const available=Math.max(0,startingContent*bloodVolume+rebase);
    const limit=extractionLimit(settings,env);
    const o2=transport(available/bloodVolume,hb,demand,flow,limit,stores.oxygenDebt);
    // A lower configured FRC expels gas at the previous composition. A larger
    // volume dilutes the reservoir until replenished by the airway source.
    const lungBefore=stores.lungO2*Math.min(1,settings.frc/stores.frc);
    const fraction=clamp(lungBefore/capacity,0,1);
    const endCapillaryPressure=Math.max(0,dryPressure*fraction-lowVq*0.21/fio2);
    const endCapillaryContent=oxygenContent(endCapillaryPressure,hb);
    const ventilatoryFlow=stpdPerLitre*va*(fio2-fraction);
    const lowerConsumption=Math.min(o2.vo2,available/minutes);
    const venousContent=flow>0?Math.max(0,o2.cao2-lowerConsumption/(10*flow)):o2.cao2;
    const transfer=clamp(10*flow*(1-shunt)*(endCapillaryContent-venousContent),
      -(available/minutes-lowerConsumption),Math.max(0,lungBefore/minutes+ventilatoryFlow));
    // Uptake causes passive inflow through a patent airway during apnea. The
    // entrained gas contributes O2 but provides no alveolar CO2 ventilation.
    const apneicFlow=!blocked&&va===0?0.92*apneicFio2*Math.max(0,transfer):0;
    const lungO2=Math.max(0,lungBefore+minutes*(ventilatoryFlow+apneicFlow-transfer));
    const bloodO2=Math.max(0,available+minutes*(transfer-lowerConsumption));
    const oxygenDebt=stores.oxygenDebt+minutes*(demand-lowerConsumption);
    const content=bloodO2/bloodVolume;
    const pao2=inverseOxygen(content,pressure=>oxygenContent(pressure,hb));
    return {pao2,sao2:100*saturation(pao2),lungO2,bloodO2,oxygenDebt,
      oxygen:transport(content,hb,demand,flow,limit,oxygenDebt),
      rates:{oxygenVentilation:ventilatoryFlow,oxygenApneic:apneicFlow,oxygenLungTransfer:transfer,
        oxygenConsumption:lowerConsumption,hemoglobinOxygenChange:available-stores.bloodO2,
        lungVolumeOxygenChange:lungBefore-stores.lungO2}};
  }

  function advanceCarbonDioxide(stores,env,oxygenUsed,minutes,scale,co2Model,haldane){
    // Oxyhaemoglobin carries less CO2 at a given pressure. Change capacity,
    // never inject or subtract CO2 mass. Fluxes use the previous pressure.
    const {flow,demand,va}=env;
    const arterialCapacity=11*scale;
    const tissueCapacity=42*scale;
    const arterialPressure=stores.arterialCO2/(arterialCapacity*(1-(stores.haldane??0)));
    const tissuePressure=stores.tissueCO2/tissueCapacity;
    // A residual nonoxidative buffer source continues when oxidative demand
    // cannot be met. No CO2 crosses stagnant blood during complete no-flow.
    const production=0.82*oxygenUsed+0.30*Math.max(0,demand-oxygenUsed);
    const exchange=clamp(flow*carbonConductance(co2Model)*(tissuePressure-arterialPressure),
      -stores.arterialCO2/minutes,stores.tissueCO2/minutes+production);
    const elimination=Math.min(stores.arterialCO2/minutes+exchange,
      va*arterialPressure/co2VentilationConstant*clamp(flow/0.6,0,1));
    const tissueCO2=stores.tissueCO2+minutes*(production-exchange);
    const arterialCO2=stores.arterialCO2+minutes*(exchange-elimination);
    return {arterialCO2,tissueCO2,paco2:arterialCO2/(arterialCapacity*(1-haldane)),
      rates:{co2Production:production,co2Transport:exchange,co2Elimination:elimination}};
  }

  function advanceLactate(stores,settings,env,oxygenUsed,minutes,referenceWeight,refined){
    const {demand,flow,effects,weight}=env;
    const distribution=0.22*referenceWeight;
    const baselineProduction=lactateClearanceRate*distribution;
    const stress=Math.max(0,demand/(3.5*weight)-1);
    const deficit=Math.max(0,demand-oxygenUsed);
    const production=baselineProduction+0.015*deficit+0.50*stress+0.90*effects.adrenergic+
      (refined?0.015*deficit*(deficit/demand)+0.90*effects.lactateStress:0);
    const relativeFlow=clamp(flow/5.25,0,1.8);
    const tissueFlow=relativeFlow*(effects.tissuePerfusion??1);
    const washout=Math.min(stores.tissueLactate/minutes+production,
      redistributionRate*tissueFlow*stores.tissueLactate);
    const clearance=Math.min(stores.arterialLactate/minutes+washout,
      lactateClearanceRate*settings.clearance*Math.pow(relativeFlow,0.75)*stores.arterialLactate*
      (effects.clearanceMultiplier??1));
    const tissueLactate=stores.tissueLactate+minutes*(production-washout);
    const arterialLactate=stores.arterialLactate+minutes*(washout-clearance);
    const buffer=refined?stores.buffer:
      clamp(stores.buffer+minutes*(effects.bufferChange-0.65*(washout-clearance)/distribution),-70,90);
    return {tissueLactate,arterialLactate,buffer,lactate:{arterial:arterialLactate/distribution},
      rates:{lactateProduction:production,lactateWashout:washout,lactateClearance:clearance}};
  }

  function advanceAcid(stores,settings,env,oxygenUsed,minutes,referenceWeight){
    const {demand,flow,effects}=env;
    const deficit=Math.max(0,demand-oxygenUsed);
    // The nonlinear yield is illustrative. Track non-volatile proton equivalents
    // separately so adrenergic lactate is not counted again as a buffer loss.
    const production=mmolOxygenPerMl*deficit*(0.30+0.70*deficit/demand);
    const relativeFlow=clamp(flow/5.25,0,1.8);
    const washout=Math.min(stores.tissueAcid/minutes+production,
      acidTransferRate*relativeFlow*effects.tissuePerfusion*stores.tissueAcid);
    const clearance=Math.min(stores.arterialAcid/minutes+washout,
      acidClearanceRate*settings.clearance*effects.clearanceMultiplier*Math.pow(relativeFlow,0.75)*stores.arterialAcid);
    const tissueAcid=stores.tissueAcid+minutes*(production-washout);
    const arterialAcid=stores.arterialAcid+minutes*(washout-clearance);
    const buffer=stores.buffer+minutes*(effects.bufferChange-(washout-clearance)/(0.22*referenceWeight));
    return {buffer,stores:{tissueAcid,arterialAcid},
      rates:{acidProduction:production,acidWashout:washout,acidClearance:clearance}};
  }

  function endTidalTarget(paco2,env){
    return Math.max(0,paco2-2-26*env.deadSpace)*Math.min(1,env.flow/3.5);
  }

  function endTidal(previous,paco2,env,seconds){
    if(env.flow<=0||env.rr<=0||env.va<=0.05)return 0;
    const target=endTidalTarget(paco2,env);
    return Math.min(paco2,previous+(target-previous)*-Math.expm1(-seconds/3));
  }

  function stepMetabolism(raw,seconds,context={}){
    const previous=cleanMetabolism(raw);
    if(!previous||!Number.isFinite(seconds)||seconds<0)return previous;
    const {referenceWeight}=previous;
    const settings=cleanSettings({...previous.settings,...context.settings});
    const refined=previous.modelVersion===2;
    const env=conditions(settings,referenceWeight,context,refined);
    const versioned=refined?{modelVersion:2,samplingQuality:samplingQuality(env.flow)}:{};
    if(previous.co2Model===2)versioned.co2Model=2;
    const rr=context.mechanics||env.blocked?env.rr:previous.gas.rr;
    if(seconds===0){
      const {hb,cao2}=previous.oxygen;
      return {...previous,...versioned,settings,gas:{...previous.gas,rr,
        etco2:env.flow<=0||env.blocked||(context.mechanics&&(env.rr<=0||env.va<=0.05))?0:previous.gas.etco2},
        oxygen:transport(cao2,hb,env.demand,env.flow,extractionLimit(settings,env),previous.stores.oxygenDebt)};
    }
    const dt=Math.min(maxStep,seconds);
    const minutes=dt/60;
    const scale=referenceWeight/70;
    const {pao2,sao2,oxygen,lungO2,bloodO2,oxygenDebt,rates:oxygenRates}=
      advanceOxygen(previous,settings,env,minutes,24*scale);
    const ref=context.mechanics?.haldaneReference;
    const last=previous.stores.haldane??0;
    const shift=Number.isFinite(ref)?clamp((sao2-ref)*0.0025*env.hb/14*bounded(context.mechanics.oxygenSensitivity,0,1,0),0,0.06):0;
    const haldane=last+(shift-last)*-Math.expm1(-dt*clamp(env.flow/5,0,1)/15);
    const {paco2,arterialCO2,tissueCO2,rates:co2Rates}=
      advanceCarbonDioxide(previous.stores,env,oxygenRates.oxygenConsumption,minutes,scale,previous.co2Model,haldane);
    const {arterialLactate,tissueLactate,buffer,lactate,rates:lactateRates}=
      advanceLactate(previous.stores,settings,env,oxygenRates.oxygenConsumption,minutes,referenceWeight,refined);
    const acid=refined?advanceAcid(previous.stores,settings,env,oxygenRates.oxygenConsumption,minutes,referenceWeight):null;
    return {version:1,...versioned,elapsed:previous.elapsed+dt,referenceWeight,settings,
      gas:{pao2,paco2,sao2,rr,etco2:endTidal(previous.gas.etco2,paco2,env,dt)},
      oxygen,acidBase:acidBase(paco2,acid?.buffer??buffer),lactate,
      stores:{...(haldane>0?{haldane}:{}),frc:settings.frc,lungO2,bloodO2,oxygenDebt,arterialCO2,tissueCO2,arterialLactate,tissueLactate,
        buffer:acid?.buffer??buffer,...acid?.stores},
      rates:{...oxygenRates,...co2Rates,...lactateRates,...acid?.rates}};
  }

  root.SimtactMetabolism=Object.freeze({defaultSettings,limits,cleanSettings,cleanEffects,
    bloodChemistryDefaults,bloodChemistryLimits,validBloodChemistry,cleanBloodChemistry,
    initializeMetabolism,cleanMetabolism,stepMetabolism,upgradeMetabolism,restingGasBalance});
})(globalThis);
