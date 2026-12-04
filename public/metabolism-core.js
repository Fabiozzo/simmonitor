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
  const limits=Object.freeze({
    hemoglobin:[2,25],metabolicDemand:[20,300],extractionLimit:[0.05,0.85],frc:[0.6,6],
    clearance:[0,1],bicarbonate:[5,55],paco2:[12,120],lactate:[0,35]
  });
  const defaultSettings=Object.freeze({hemoglobin:13,metabolicDemand:100,extractionLimit:0.65,frc:2.5,
    clearance:1,bicarbonate:referenceBicarbonate,paco2:null,lactate:1});

  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const bounded=(value,min,max,fallback)=>Number.isFinite(value)?clamp(value,min,max):fallback;
  const finiteFields=(value,keys)=>value&&keys.every(key=>Number.isFinite(value[key]));

  function cleanSettings(raw){
    return Object.fromEntries(Object.entries(limits).map(([field,[min,max]])=>
      [field,bounded(raw?.[field],min,max,defaultSettings[field])]));
  }

  function cleanEffects(raw){
    return {
      adrenergic:bounded(raw?.adrenergic,0,1,0),demandMultiplier:bounded(raw?.demandMultiplier,0.25,4,1),
      hemodilution:bounded(raw?.hemodilution,0,0.6,0),hemoglobinDelta:bounded(raw?.hemoglobinDelta,-10,10,0),
      bufferChange:bounded(raw?.bufferChange,-4,4,0)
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

  function conditions(settings,referenceWeight,context){
    const mechanics=context.mechanics;
    const flow=bounded(context.perfusion,0,25,0);
    const blocked=context.airwayObstructed===true;
    const va=blocked?0:bounded(mechanics?.alveolarVentilation,0,50,0);
    const weight=bounded(context.weight,25,220,referenceWeight);
    const temperature=bounded(context.temperature,25,45,37);
    const effects=cleanEffects(context.effects);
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

  function initializeMetabolism({gas={},settings:rawSettings,mechanics,perfusion=5.25,weight,temperature,effects}={}){
    const settings=cleanSettings(rawSettings);
    const referenceWeight=bounded(weight,25,220,bounded(mechanics?.pbw,25,220,70));
    const {hb,demand,flow,fio2,shunt}=conditions(settings,referenceWeight,{mechanics,perfusion,temperature,effects});
    const initialSaturation=bounded(gas.sao2,0,100,Number.isFinite(gas.pao2)?100*saturation(gas.pao2):97);
    const pao2=bounded(gas.pao2,0,dryPressure,inverseOxygen(initialSaturation/100,saturation));
    const paco2=settings.paco2??bounded(gas.paco2,1,200,40);
    const rr=bounded(gas.rr,0,80,14);
    const etco2=bounded(gas.etco2,0,paco2,Math.max(0,paco2-4));
    const initialArterial=oxygenContent(pao2,hb,initialSaturation/100);
    const baselineProduction=0.82*demand;
    const normalize=referenceWeight/70;
    const arterialCO2=11*normalize*paco2;
    const tissuePressure=paco2+baselineProduction/(5.25*6.7);
    const bloodVolume=24*normalize; // dL of effective rapidly exchanging blood
    const oxygen=transport(initialArterial,hb,demand,flow,settings.extractionLimit,0);
    const buffer=settings.bicarbonate+nonBicarbonateBuffer*(6.1+Math.log10(settings.bicarbonate/(co2Solubility*paco2))-7.4);
    const arterialLactate=settings.lactate*0.22*referenceWeight;
    const stores={frc:settings.frc,lungO2:settings.frc*stpdPerLitre*Math.min(fio2,(pao2+8+32*shunt)/dryPressure),
      bloodO2:bloodVolume*initialArterial,oxygenDebt:0,arterialCO2,tissueCO2:42*normalize*tissuePressure,
      arterialLactate,tissueLactate:lactateClearanceRate*arterialLactate/redistributionRate,buffer};
    return {version:1,elapsed:0,referenceWeight,settings,gas:{pao2,paco2,sao2:initialSaturation,etco2,rr},
      oxygen,acidBase:acidBase(paco2,buffer),lactate:{arterial:settings.lactate},stores,rates:emptyRates()};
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
    return {version:1,elapsed:raw.elapsed,referenceWeight:raw.referenceWeight,settings:cleanSettings(raw.settings),
      gas:{...raw.gas},oxygen:{...raw.oxygen},acidBase:{...raw.acidBase},lactate:{...raw.lactate},
      stores:{...raw.stores},rates:{...raw.rates}};
  }

  function advanceOxygen(previous,settings,env,minutes,bloodVolume){
    const {gas,stores}=previous;
    const {hb,flow,demand,va,fio2,blocked,apneicFio2,shunt,lowVq}=env;
    const capacity=settings.frc*stpdPerLitre;
    const startingContent=stores.bloodO2/bloodVolume;
    const rebase=(hb-previous.oxygen.hb)*boundOxygen*gas.sao2/100*bloodVolume;
    const available=Math.max(0,startingContent*bloodVolume+rebase);
    const o2=transport(available/bloodVolume,hb,demand,flow,settings.extractionLimit,stores.oxygenDebt);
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
      oxygen:transport(content,hb,demand,flow,settings.extractionLimit,oxygenDebt),
      rates:{oxygenVentilation:ventilatoryFlow,oxygenApneic:apneicFlow,oxygenLungTransfer:transfer,
        oxygenConsumption:lowerConsumption,hemoglobinOxygenChange:available-stores.bloodO2,
        lungVolumeOxygenChange:lungBefore-stores.lungO2}};
  }

  function advanceCarbonDioxide(stores,env,oxygenUsed,minutes,scale){
    const {flow,demand,va}=env;
    const arterialCapacity=11*scale;
    const tissueCapacity=42*scale;
    const arterialPressure=stores.arterialCO2/arterialCapacity;
    const tissuePressure=stores.tissueCO2/tissueCapacity;
    // A residual nonoxidative buffer source continues when oxidative demand
    // cannot be met. No CO2 crosses stagnant blood during complete no-flow.
    const production=0.82*oxygenUsed+0.30*Math.max(0,demand-oxygenUsed);
    const exchange=clamp(flow*6.7*(tissuePressure-arterialPressure),
      -stores.arterialCO2/minutes,stores.tissueCO2/minutes+production);
    const elimination=Math.min(stores.arterialCO2/minutes+exchange,
      va*arterialPressure/co2VentilationConstant*clamp(flow/0.6,0,1));
    const tissueCO2=stores.tissueCO2+minutes*(production-exchange);
    const arterialCO2=stores.arterialCO2+minutes*(exchange-elimination);
    return {arterialCO2,tissueCO2,paco2:arterialCO2/arterialCapacity,
      rates:{co2Production:production,co2Transport:exchange,co2Elimination:elimination}};
  }

  function advanceLactate(stores,settings,env,oxygenUsed,minutes,referenceWeight){
    const {demand,flow,effects,weight}=env;
    const distribution=0.22*referenceWeight;
    const baselineProduction=lactateClearanceRate*distribution;
    const stress=Math.max(0,demand/(3.5*weight)-1);
    const production=baselineProduction+0.015*Math.max(0,demand-oxygenUsed)+0.50*stress+0.90*effects.adrenergic;
    const relativeFlow=clamp(flow/5.25,0,1.8);
    const washout=Math.min(stores.tissueLactate/minutes+production,
      redistributionRate*relativeFlow*stores.tissueLactate);
    const clearance=Math.min(stores.arterialLactate/minutes+washout,
      lactateClearanceRate*settings.clearance*Math.pow(relativeFlow,0.75)*stores.arterialLactate);
    const tissueLactate=stores.tissueLactate+minutes*(production-washout);
    const arterialLactate=stores.arterialLactate+minutes*(washout-clearance);
    const buffer=clamp(stores.buffer+minutes*(effects.bufferChange-0.65*(washout-clearance)/distribution),-70,90);
    return {tissueLactate,arterialLactate,buffer,lactate:{arterial:arterialLactate/distribution},
      rates:{lactateProduction:production,lactateWashout:washout,lactateClearance:clearance}};
  }

  function endTidal(previous,paco2,env,seconds){
    if(env.flow<=0||env.rr<=0||env.va<=0.05)return 0;
    const target=Math.max(0,paco2-2-26*env.deadSpace)*Math.min(1,env.flow/3.5);
    return Math.min(paco2,previous+(target-previous)*-Math.expm1(-seconds/3));
  }

  function stepMetabolism(raw,seconds,context={}){
    const previous=cleanMetabolism(raw);
    if(!previous||!Number.isFinite(seconds)||seconds<0)return previous;
    const {referenceWeight}=previous;
    const settings=cleanSettings({...previous.settings,...context.settings});
    const env=conditions(settings,referenceWeight,context);
    const rr=context.mechanics||env.blocked?env.rr:previous.gas.rr;
    if(seconds===0){
      const {hb,cao2}=previous.oxygen;
      return {...previous,settings,gas:{...previous.gas,rr,
        etco2:env.flow<=0||env.blocked||(context.mechanics&&(env.rr<=0||env.va<=0.05))?0:previous.gas.etco2},
        oxygen:transport(cao2,hb,env.demand,env.flow,settings.extractionLimit,previous.stores.oxygenDebt)};
    }
    const dt=Math.min(maxStep,seconds);
    const minutes=dt/60;
    const scale=referenceWeight/70;
    const {pao2,sao2,oxygen,lungO2,bloodO2,oxygenDebt,rates:oxygenRates}=
      advanceOxygen(previous,settings,env,minutes,24*scale);
    const {paco2,arterialCO2,tissueCO2,rates:co2Rates}=
      advanceCarbonDioxide(previous.stores,env,oxygenRates.oxygenConsumption,minutes,scale);
    const {arterialLactate,tissueLactate,buffer,lactate,rates:lactateRates}=
      advanceLactate(previous.stores,settings,env,oxygenRates.oxygenConsumption,minutes,referenceWeight);
    return {version:1,elapsed:previous.elapsed+dt,referenceWeight,settings,
      gas:{pao2,paco2,sao2,rr,etco2:endTidal(previous.gas.etco2,paco2,env,dt)},
      oxygen,acidBase:acidBase(paco2,buffer),lactate,
      stores:{frc:settings.frc,lungO2,bloodO2,oxygenDebt,arterialCO2,tissueCO2,arterialLactate,tissueLactate,buffer},
      rates:{...oxygenRates,...co2Rates,...lactateRates}};
  }

  root.SimtactMetabolism=Object.freeze({defaultSettings,limits,cleanSettings,cleanEffects,
    initializeMetabolism,cleanMetabolism,stepMetabolism});
})(globalThis);
