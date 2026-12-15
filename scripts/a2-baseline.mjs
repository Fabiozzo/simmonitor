// Synthetic inputs for offline regression only.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {issueScenario,scenarioVitals} from '../src/session-scenario.js';
import {tickPhysiology} from '../src/session-physiology.js';
import {issueAirwaySettings} from '../src/session-airway.js';
import {apply} from './nitrate-response.mjs';

export function healthy(variability=false,{shunt=5,drive=14,reserve=100}={}){
  // The scenario schema requires a profile. COPD has neutral circulatory drivers.
  // Clear it in phase zero, before the first calculation of lung mechanics.
  const doc={id:'a2-healthy',nome:'A2',monitor:'icu',
    diseaseScenario:{version:1,mode:'hybrid',initial:{profile:'copd',severity:'mild',progression:false},
      patient:{weight:70,renalReserve:reserve,respiration:{variability,fio2:0.21},
        metabolism:{hemoglobin:14,lactate:1,bicarbonate:24.4,paco2:40}}},
    fasi:[{nome:'Sano',stato:{rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,
      etco2:36,temp10:370,artOn:true,drive,lShunt:shunt},physiologyAction:{type:'clear-disease'},dopo:[]}]};
  return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'test',caseId:doc.id},'owner',0,'first',doc);
}

const kPa=0.133322368;
function sample(s){
  const v=scenarioVitals(s), m=s.metabolism, g=m.gas, r=s.renal;
  return {min:s.scenario.elapsed/60,hr:v.hr,sys:v.sys,dia:v.dia,map:(v.sys+2*v.dia)/3,
    co:s.cardioPulmonary.perfusion,rr:v.rr,spo2:v.spo2,sao2:g.sao2,
    pao2:g.pao2*kPa,paco2:g.paco2*kPa,etco2:g.etco2*kPa,ph:m.acidBase.ph,
    hco3:m.acidBase.bicarbonate,lactate:m.lactate.arterial,do2:m.oxygen.do2,vo2:m.oxygen.vo2,
    svo2:m.oxygen.svo2,debt:m.oxygen.debt,urine:r.urine,intake:r.intake,
    vascular:r.vascular,interstitial:r.interstitial};
}

// Integrate boundary flows from t=0, without resetting the error after each step.
export function fluxes(r){
  return {
    lungO2:(r.oxygenVentilation+r.oxygenApneic-r.oxygenLungTransfer)/120+r.lungVolumeOxygenChange,
    bloodO2:(r.oxygenLungTransfer-r.oxygenConsumption)/120+r.hemoglobinOxygenChange,
    arterialCO2:(r.co2Transport-r.co2Elimination)/120,
    tissueCO2:(r.co2Production-r.co2Transport)/120,
    arterialLactate:(r.lactateWashout-r.lactateClearance)/120,
    tissueLactate:(r.lactateProduction-r.lactateWashout)/120
  };
}
const drug={
  nor:{drug:'norepinephrine',dose:0.1,unit:'mcg/kg/min'},
  fluid:{drug:'crystalloid',dose:100,unit:'mL/min'}
};
function change(run,trial,on){
  if(trial==='oxygen')return issueAirwaySettings(run.state,run.clock,{settings:{fio2:on?0.4:0.21}});
  return apply(run,on?{...drug[trial],type:'start',route:'iv',id:trial}:
    {type:'stop',id:'stop',infusionId:trial});
}

export function trace({variability=false,trial=null,continued=false,restore=false,start=healthy}={}){
  let run=start(variability);
  const expected={...run.state.metabolism.stores},hash=createHash('sha256');
  const initial=run.state.metabolism.stores;
  const totals={};
  const rows=[],min={},max={},errors={},means=[];
  const check=(key,value)=>{errors[key]=Math.max(errors[key]??0,Math.abs(value))};
  for(let i=0;i<=7200;i++){
    if(i===601&&trial)run=change(run,trial,true);
    if(i===1201&&trial&&!continued)run=change(run,trial,false);
    if(i===3600&&restore)run=JSON.parse(JSON.stringify(run));
    if(i)run=tickPhysiology(run.state,run.clock,'owner',run.clock.at+500);
    const s=run.state,m=s.metabolism,x=sample(s);
    if(s.disease||s.scenario.override||s.scenario.elapsed!==i/2||m.elapsed!==i/2||s.therapy.elapsed!==i/2)
      throw Error('Unexpected session state at step '+i);
    if(i)for(const [key,value] of Object.entries(fluxes(m.rates))){
      expected[key]+=value;
      check(key,m.stores[key]-expected[key]);
    }
    const b=m.stores;
    for(const [key,value] of Object.entries(m.rates)){
      totals[key]=(totals[key]??0)+value/(key.endsWith('Change')?1:120);
    }
    // Separate gross integrals cancel internal transfers only at comparison time.
    check('oxygen',b.lungO2+b.bloodO2-initial.lungO2-initial.bloodO2
      -totals.oxygenVentilation-totals.oxygenApneic+totals.oxygenConsumption
      -totals.hemoglobinOxygenChange-totals.lungVolumeOxygenChange);
    check('carbon',b.arterialCO2+b.tissueCO2-initial.arterialCO2-initial.tissueCO2
      -totals.co2Production+totals.co2Elimination);
    check('lactate',b.arterialLactate+b.tissueLactate-initial.arterialLactate-initial.tissueLactate
      -totals.lactateProduction+totals.lactateClearance);
    check('fluid',x.vascular+x.interstitial+x.urine-x.intake);
    check('delivered',x.intake-(trial==='fluid'?Math.min(600,Math.max(0,i-600))*100/120:0));
    check('delivery',x.do2-10*x.co*m.oxygen.cao2);
    const window=Math.floor((i-1)/600);
    if(i)means[window]??={};
    for(const [key,value] of Object.entries(x)){
      if(!Number.isFinite(value))throw Error('Nonfinite '+key+' at step '+i);
      min[key]=Math.min(min[key]??Infinity,value);
      max[key]=Math.max(max[key]??-Infinity,value);
      if(i)means[window][key]=(means[window][key]??0)+value/600;
    }
    hash.update(JSON.stringify([x,m.stores,m.rates]));
    if(i%120===0)rows.push(x);
  }
  return {rows,min,max,means,errors,totals,digest:hash.digest('hex')};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify({fixed:trace(),variable:trace({variability:true}),
    nor:trace({trial:'nor'}),continued:trace({trial:'nor',continued:true}),
    oxygen:trace({trial:'oxygen'}),fluid:trace({trial:'fluid'})}));
}
