import '../public/metabolism-core.js';

const metabolism=globalThis.SimtactMetabolism;
const co2Solubility=0.0307;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const number=(value,fallback)=>Number.isFinite(value)?value:fallback;
const round=(value,places=1)=>Number(value.toFixed(places));
const pressureUnits={mmhg:1,kpa:7.50062};
const aliases={
  ph:'ph',paco2:'paco2',pco2:'paco2',pao2:'pao2',po2:'pao2',hco3:'hco3',bicarbonate:'hco3',
  be:'baseExcess',baseexcess:'baseExcess',sao2:'sao2',lactate:'lactate',laktat:'lactate',lattato:'lactate',lattati:'lactate',
  hb:'hb',hemoglobin:'hb',hemoglobine:'hb',emoglobina:'hb',hamoglobin:'hb',
  na:'na',sodium:'na',sodio:'na',natrium:'na',k:'k',potassio:'k',potassium:'k',kalium:'k',
  cl:'cl',chloride:'cl',chlore:'cl',cloro:'cl',chlorid:'cl',ca2:'ica',ica:'ica',caionise:'ica',
  calcioionizzato:'ica',ionizedcalcium:'ica',ionisiertescalcium:'ica',calciumionise:'ica',
  glucose:'glucose',glucosio:'glucose',glukose:'glucose',glycemie:'glucose',glicemia:'glucose',fio2:'fio2'
};
const limits={ph:[6,8.2],paco2:[2,250],pao2:[0,713],hco3:[1,100],baseExcess:[-100,100],sao2:[0,100],
  lactate:[0,50],hb:metabolism.limits.hemoglobin,fio2:[0.21,1],...metabolism.bloodChemistryLimits};
const gasFields=['ph','paco2','pao2','sao2','hco3','baseExcess'];
const normalized=text=>String(text??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^a-z0-9]/g,'');

function seededUnit(text){
  let hash=2166136261;
  for(const char of text)hash=Math.imul(hash^char.codePointAt(0),16777619);
  return (hash>>>0)/4294967296;
}

function saturation(tension){
  const scaled=tension*(tension*tension+150);
  return 100*scaled/(scaled+23400);
}

function oxygenPressure(percent){
  let low=0,high=713;
  for(let turn=0;turn<20;turn++){
    const midpoint=(low+high)/2;
    if(saturation(midpoint)<percent)low=midpoint;
    else high=midpoint;
  }
  return (low+high)/2;
}

const phFrom=(paco2,hco3)=>6.1+Math.log10(hco3/(co2Solubility*paco2));
const bicarbonateFrom=(ph,paco2)=>co2Solubility*paco2*10**(ph-6.1);
const baseExcessFrom=(ph,hco3)=>0.9287*(hco3-24.4+14.83*(ph-7.4));

export function syntheticBloodGas(state,fio2,seed,elapsed){
  const variation=field=>2*seededUnit(`${seed}:${field}`)-1;
  // The profile is exercise-stable. Only small, smoothly changing measurement variation is added.
  const drift=Math.sin(elapsed/90+variation('drift')*Math.PI);
  const settings=state.metabolismSettings??{};
  const rr=number(state.rr,14),etco2=number(state.etco2,0),spo2=clamp(number(state.spo2,97),0,100);
  const map=(number(state.sys,117)+2*number(state.dia,75))/3;
  const pulse=state.rhythm==='vt'?state.vtPulse===true:!['vf','asys','pea','tdp'].includes(state.rhythm);
  const perfusionRisk=!pulse||state.hr===0?1:clamp((70-map)/65,0,1);
  const oxygenRisk=clamp((92-spo2)/75,0,1);
  const co2Gap=4+variation('co2-gap')+7*perfusionRisk;
  const inferredCO2=rr<1?Math.max(58,etco2+co2Gap+12):etco2>0?etco2+co2Gap:
    40+2*variation('co2')+clamp((14-rr)*1.3,-10,18);
  const paco2=round(clamp(number(settings.paco2,inferredCO2)+0.4*drift,12,135));
  const lactate=round(clamp(number(settings.lactate,1.1+0.25*variation('lactate'))+
    4.1*perfusionRisk+2*oxygenRisk+0.09*drift,0.3,35));
  const hco3=round(clamp(number(settings.bicarbonate,24.4+0.6*variation('bicarbonate'))-
    (2.9*perfusionRisk+1.6*oxygenRisk)+0.10*(paco2-40)+0.15*drift,5,55));
  const ph=phFrom(paco2,hco3);
  const roomOxygen=Math.max(15,713*fio2-paco2/0.8);
  const observedOxygen=oxygenPressure(clamp(spo2+0.18*drift,1,99));
  const pao2=round(clamp(observedOxygen,5,roomOxygen));
  const nominalHb=state.pz==='NEONATO'?16.3:state.pz==='PEDIATRICO'?12.7:13.7;
  const hb=round(clamp(number(settings.hemoglobin,nominalHb+0.65*variation('hemoglobin')),...metabolism.limits.hemoglobin));
  return {ph,paco2,pao2,hco3,baseExcess:baseExcessFrom(ph,hco3),sao2:round(saturation(pao2)),lactate,hb};
}

export function programmedBloodGas(data){
  if(!Array.isArray(data?.rows))return null;
  const label=normalized(data.sample);
  if(/ven(ous|os|eu|o|os)/.test(label))return null;
  const values={};
  for(const row of data.rows.slice(0,80)){
    const assay=normalized(row?.test);
    const field=Object.hasOwn(aliases,assay)?aliases[assay]:null;
    const raw=String(row?.value??'').trim();
    if(!field||!/^-?\d+(?:[.,]\d+)?$/.test(raw))continue;
    let value=Number(raw.replace(',','.'));
    const unit=normalized(row?.unit);
    if(field==='paco2'||field==='pao2'){
      if(unit&&!Object.hasOwn(pressureUnits,unit))continue;
      value*=pressureUnits[unit]??1;
    }
    if(field==='hb'&&unit==='gl')value/=10;
    if(field==='glucose'&&unit==='mgdl')value/=18.018;
    if(field==='sao2'&&['ll','fraction'].includes(unit))value*=100;
    if(field==='fio2'&&value>1)value/=100;
    const [min,max]=limits[field];
    if(value>=min&&value<=max)values[field]=value;
  }
  const gases=gasFields.filter(field=>Object.hasOwn(values,field));
  return gases.length>=2||(gases.length===1&&label.includes('arter'))?values:null;
}

export function combineProgrammedBloodGas(synthetic,baseline,programmed){
  const results={...synthetic};
  const sources={};
  const chemistry={...baseline};
  for(const [field,value] of Object.entries(programmed)){
    if(Object.hasOwn(results,field))results[field]=value;
    if(Object.hasOwn(chemistry,field))chemistry[field]=value;
    sources[field]='programmed';
  }
  const derive=(field,value)=>{results[field]=value;sources[field]='derived';};
  if(sources.ph){
    if(sources.hco3&&!sources.paco2)derive('paco2',results.hco3/(co2Solubility*10**(results.ph-6.1)));
    else if(!sources.hco3||Math.abs(phFrom(results.paco2,results.hco3)-results.ph)>0.025)
      derive('hco3',bicarbonateFrom(results.ph,results.paco2));
  }else if(sources.hco3||sources.paco2)derive('ph',phFrom(results.paco2,results.hco3));
  if(!sources.baseExcess)derive('baseExcess',baseExcessFrom(results.ph,results.hco3));
  if(sources.pao2){
    if(!sources.sao2||Math.abs(saturation(results.pao2)-results.sao2)>5)derive('sao2',round(saturation(results.pao2)));
  }else if(sources.sao2)derive('pao2',round(oxygenPressure(results.sao2)));
  for(const [field,value] of Object.entries(results)){
    const [min,max]=limits[field];
    if(!Number.isFinite(value)||value<min||value>max)return null;
    sources[field]??='synthetic';
  }
  return {results,baseline:chemistry,sources};
}
