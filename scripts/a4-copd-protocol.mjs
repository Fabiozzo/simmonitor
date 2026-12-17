// A4.1a: match reported admission and NIV pressures before modifying physiology.
// These are offline synthetic tests, NOT NIV settings recommended for patients.
import './copd-response.mjs';
import {advance} from './copd-response.mjs';
import {sample} from './a2-copd.mjs';
import {issueScenario} from '../src/session-scenario.js';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';
const kPa=0.133322368;
const round=x=>Number.isFinite(x)?+x.toFixed(5):null;
// Shaheen et al., Egypt J Bronchol 2018, table 14: group II (NIV).
// Outcome names label published aggregate comparisons, never engine inputs.
export const references=Object.freeze([
  {id:'published-success',n:19,rr:35.3,paco2:61.4,ph:7.31,endCO2:50.9,endSD:6.3,endPH:7.36},
  {id:'published-failure',n:6,rr:45,paco2:82.7,ph:7.25,endCO2:77,endSD:13.6,endPH:7.27}
]);
export const settings=Object.freeze([
  {id:'initial-pressure',ipap:10,epap:5,fio2:24},
  {id:'mean-pressure',ipap:14.2,epap:6.8,fio2:33.8},
  {id:'prior-bench-pressure',ipap:17,epap:5,fio2:22}
]);
export function admission(reference,{vd=45,reserve=0.85,strength=1,refined=false}={}){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd');
  const patient=doc.diseaseScenario.patient;
  if(refined)doc.diseaseScenario.initial.clinicalRefinement=1;
  Object.assign(patient.respiration,{variability:false,respiratoryReserve:reserve,inspiratoryStrength:strength});
  Object.assign(patient.metabolism,{paco2:reference.paco2,bicarbonate:0.0307*reference.paco2*10**(reference.ph-6.1)});
  // The device rate is integer; retain the published decimal in the report.
  Object.assign(doc.fasi[0].stato,{rr:Math.round(reference.rr),drive:Math.round(reference.rr),spo2:92,lVd:vd});
  const run=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'a4-copd',caseId:doc.id},'owner',0,'first',doc);
  if(!run.state||!run.clock)throw Error('Admission failed: '+run.reason);
  return run;
}
export function ventilate(run,p){
  const vent=validatedVentilator({mode:'NIV',on:true,peep:p.epap,dps:p.ipap-p.epap,fio2:p.fio2,h:174,sex:'m'});
  if(!vent)throw Error('Invalid bench settings');
  return {...run,state:setIntegratedVentilator(run.state,vent)};
}
export function protocolMatrix(refined=false){
  const rows=[];
  for(const reference of references)for(const vd of [35,45,50])
    for(const reserve of [0.35,0.85])for(const strength of [0.45,1]){
      const common=admission(reference,{vd,reserve,strength,refined});
      const initial=sample(common);
      for(const p of settings){
        let run=ventilate(structuredClone(common),p),previous=0;
        // Mechanics is initialized on the first actual session tick, not admission.
        for(const seconds of [0.5,60,300,900,1800,3600]){
          if(seconds>previous)run=advance(run,seconds-previous);
          const s=sample(run),cp=run.state.cardioPulmonary,m=cp.mechanics,b=m.ventilationBudget;
          rows.push({reference:reference.id,vd,initialReserve:reserve,strength,pressure:p.id,seconds,
            requestedRR:reference.rr,initialRR:initial.rr,initialCO2:initial.co2,initialPH:initial.pH,
            ipap:p.ipap,epap:p.epap,ps:round(p.ipap-p.epap),fio2:p.fio2,
            appliedPeep:run.state.vent?.peep,appliedPS:run.state.vent?.dps,...s,
            relativeLoad:round(cp.muscles?.relativeLoad),capacityScale:round(cp.muscles?.strengthScale),
            leak:round(m.leak),ve:round(m.minuteVentilation),
            anatomical:round(b?.anatomical),instrumental:round(b?.instrumental),alveolar:round(b?.alveolar),
            observedCO2:round(reference.endCO2*kPa),observedSD:round(reference.endSD*kPa),
            observedPH:reference.endPH,
            co2Error:seconds===3600?round(s.co2-reference.endCO2*kPa):null});
          previous=seconds;
        }
      }
    }
  return rows;
}
export function verify(rows){
  if(rows.length!==432)throw Error('Incomplete A4 matrix: '+rows.length);
  for(const r of rows){
    for(const key of ['rr','co2','pH','vt','va','peepi','reserve','load','initialCO2','initialPH','appliedPeep','appliedPS']){
      if(!Number.isFinite(r[key]))throw Error('Nonfinite '+key+' '+JSON.stringify(r));
    }
    if(r.reserve<0||r.reserve>1||r.va<0||r.peepi<0)throw Error('Out of bounds '+JSON.stringify(r));
    if(Math.abs(r.appliedPeep-r.epap)>1e-6||Math.abs(r.appliedPS-r.ps)>1e-6)throw Error('Pressure mismatch '+JSON.stringify(r));
  }
}
export function summarize(rows){
  const results=[];
  for(const ref of references)for(const p of settings){
    const all=rows.filter(x=>x.reference===ref.id&&x.pressure===p.id&&x.seconds===3600);
    const values=key=>all.map(x=>x[key]).sort((a,b)=>a-b);
    const range=key=>{const v=values(key);return [v[0],v.at(-1)]};
    results.push({reference:ref.id,pressure:p.id,n:all.length,observedCO2:round(ref.endCO2*kPa),
      simulatedCO2:range('co2'),simulatedPH:range('pH'),reserve:range('reserve'),rr:range('rr'),
      withinObservedSD:all.filter(x=>Math.abs(x.co2Error)<=x.observedSD).length,
      closestError:round(Math.min(...all.map(x=>Math.abs(x.co2Error))))});
  }
  return results;
}
if(import.meta.main){
  const rows=protocolMatrix();verify(rows);
  console.log(JSON.stringify({rows,summary:summarize(rows)}));
}
