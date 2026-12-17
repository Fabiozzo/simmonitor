// Read-only catalogue. No clinical reference ranges or model writes.
import {scenarioVitals} from '../../src/session-scenario.js';
const kPa=0.133322368;
const sources={hemo:'docs/CARDIOPULMONARY.md',resp:'docs/CARDIOPULMONARY.md',gas:'docs/METABOLISM.md',renal:'docs/A1-RENAL.md',disease:'docs/A4-CLINICAL-REFINEMENT.md'};
const entries=[];
function add(id,label,unit,path,group,kind='internal',bounds=null,notes='',factor=1){
  entries.push(Object.freeze({id,label,unit,path,group,kind,bounds:bounds&&Object.freeze(bounds),notes,factor,source:sources[group],writable:false}));
}
add('hr','Heart rate','/min','hr','hemo');
add('sbp','Systolic pressure','mmHg','sys','hemo');
add('dbp','Diastolic pressure','mmHg','dia','hemo');
add('co','Cardiac output','L/min','cardioPulmonary.perfusion','hemo','internal',[0,null]);
add('vr','Venous return','L/min','cardioPulmonary.circulation.venousReturn','hemo');
add('pmsf','Mean systemic filling pressure','mmHg','cardioPulmonary.circulation.pmsf','hemo');
add('pvr','Pulmonary vascular resistance','WU','cardioPulmonary.circulation.pulmonaryResistance','hemo');
for(const key of ['stressed','unstressed','rvAfterload','lvAfterload','septalConstraint'])add(key,key,'index','cardioPulmonary.circulation.'+key,'hemo','internal',null,'Effective model index, not a direct clinical measurement');
const mechanics='cardioPulmonary.mechanics.';
for(const [id,label,unit,key,bounds] of [
 ['vt','Tidal volume','mL','tidalVolume',[0,null]],['ve','Minute ventilation','L/min','minuteVentilation',[0,null]],['va','Alveolar ventilation','L/min','alveolarVentilation',[0,null]],
 ['compliance','Compliance','mL/cmH2O','compliance',null],['resistance','Resistance','cmH2O/(L/s)','resistance',null],['peepi','Intrinsic PEEP','cmH2O','autoPeep',[0,null]],['pleural','Mean pleural pressure','cmH2O','pleuralPressure',null],
 ['fio2','Inspired oxygen fraction','fraction','fio2',[0,1]],['shunt','Shunt fraction','fraction','shunt',[0,1]],['vd','Dead space fraction','fraction','deadSpace',[0,1]],['recruitment','Recruitment index','fraction','recruitment',[0,1]],['overdistension','Overdistension index','fraction','overdistension',[0,1]],['work','Edema pressure-time proxy','cmH2O','workProxy.pressureTimeLoad',[0,null]]
])add(id,label,unit,mechanics+key,'resp','internal',bounds,id==='work'?'Cycle-averaged pressure-time proxy; not work in joules':'');
for(const [id,key,unit,bounds] of [['reserve','reserve','fraction',[0,1]],['strength','strengthScale','fraction',[0,1]],['relativeLoad','relativeLoad','ratio',[0,null]],['muscleSupply','supply','fraction',[0,1]],['depthStimulus','depthStimulus','fraction',[0,0.25]]])add(id,id,unit,'cardioPulmonary.muscles.'+key,'resp','internal',bounds,'COPD-specific; absent outside applicable model');
add('edemaReserve','Edema respiratory reserve','fraction','cardioPulmonary.edemaNeuro.reserve','resp','internal',[0,1]);
for(const key of ['paco2','pao2','etco2'])add(key,key.toUpperCase()+' internal','kPa','metabolism.gas.'+key,'gas','internal',[0,null],'Internal modeled gas, not device telemetry',kPa);
add('sao2','Arterial oxygen saturation','%','metabolism.gas.sao2','gas','internal',[0,100]);
for(const [id,label,unit,key,bounds] of [
 ['hb','Hemoglobin','g/dL','hb',[0,null]],['cao2','Arterial oxygen content','mL O2/dL','cao2',[0,null]],['do2','Oxygen delivery','mL O2/min','do2',[0,null]],['vo2','Oxygen consumption','mL O2/min','vo2',[0,null]],['demand','Oxygen demand','mL O2/min','demand',[0,null]],['svo2','Mixed venous saturation','%','svo2',[0,100]],['extraction','Oxygen extraction','fraction','extraction',[0,1]],['debt','Oxygen debt','mL O2','debt',[0,null]]
])add(id,label,unit,'metabolism.oxygen.'+key,'gas','internal',bounds);
for(const [id,label,unit,path] of [['ph','Arterial pH','1','acidBase.ph'],['hco3','Bicarbonate','mmol/L','acidBase.bicarbonate'],['be','Base excess','mmol/L','acidBase.baseExcess'],['lactate','Arterial lactate','mmol/L','lactate.arterial']])add(id,label,unit,'metabolism.'+path,'gas');
for(const [id,unit] of [['gfr','mL/min'],['urine','mL'],['intake','mL'],['vascular','mL'],['interstitial','mL'],['rate','mL/h']])add('renal.'+id,id,unit,'renal.'+id,'renal','internal',null,'Effective renal/fluid model; compartment changes relative to baseline');
for(const key of ['micro','utilization','clearance','inflammation','lungWater','renal'])add('sepsis.'+key,key,'fraction','disease.septic.'+key,'disease','internal',[0,1],'Sepsis V2 model index');
add('edema.congestion','Congestion','fraction','disease.congestion','disease','internal',[0,1]);
for(const [id,label,unit,key,factor,bounds] of [['obs.hr','Projected HR','/min','hr',1,null],['obs.sbp','Projected SBP','mmHg','sys',1,null],['obs.dbp','Projected DBP','mmHg','dia',1,null],['obs.rr','Projected respiratory rate','/min','rr',1,null],['obs.spo2','Projected SpO2','%','spo2',1,[0,100]],['obs.etco2','Projected EtCO2','kPa','etco2',kPa,[0,null]]])add(id,label,unit,key,'gas','projected',bounds,'Session projection, not actual remote device telemetry',factor);
export const variables=Object.freeze(entries);
const read=(obj,path)=>path.split('.').reduce((v,k)=>v?.[k],obj);
export function inspect(run,{gasUnit='kPa'}={}){
  if(!run?.state||!['kPa','mmHg'].includes(gasUnit))throw Error('Invalid inspection request');
  const s=run.state,v=scenarioVitals(s);
  return variables.map(meta=>{
    const suppressed=meta.id==='obs.etco2'&&s.vent?.on&&['NIV','NIV-ST'].includes(s.vent.mode)||meta.id==='obs.spo2'&&s.pulseOxUsable===false;
    const raw=suppressed?null:read(meta.kind==='projected'?v:s,meta.path);
    const factor=meta.unit==='kPa'&&gasUnit==='mmHg'?1:meta.factor;
    const unit=meta.unit==='kPa'?gasUnit:meta.unit;
    const status=suppressed?'suppressed':raw==null?'unavailable':typeof raw!=='number'||!Number.isFinite(raw)||!Number.isFinite(raw*factor)?'invalid':'ok';
    return {id:meta.id,unit,value:status==='ok'?raw*factor:null,status};
  });
}
export function diagnose(run,options){
  const values=inspect(run,options),byId=new Map(values.map(v=>[v.id,v])),issues=[];
  for(const [i,meta] of variables.entries()){
    const v=values[i];
    if(v.status==='invalid')issues.push({id:meta.id,code:'nonfinite-or-invalid'});
    if(v.status==='ok'&&meta.bounds){
      const [lo,hi]=meta.bounds.map(n=>n===null?null:n*(meta.unit==='kPa'&&v.unit==='mmHg'?1/kPa:1));
      if(lo!==null&&v.value<lo-1e-8||hi!==null&&v.value>hi+1e-8)issues.push({id:meta.id,code:'outside-model-bound'});
    }
  }
  const val=id=>byId.get(id)?.value;
  if(val('vo2')!==null&&val('do2')!==null&&val('vo2')>val('do2')+1e-6)issues.push({id:'vo2',code:'consumption-exceeds-delivery'});
  return issues;
}
