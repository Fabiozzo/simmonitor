// Candidate evaluated only on the A2 synthetic fixture. No live session hooks.
import {pathToFileURL} from 'node:url';
import {healthy,trace} from './a2-baseline.mjs';
import {prepareRespiration} from '../src/session-cardiopulmonary.js';
import {scenarioVitals} from '../src/session-scenario.js';
import {advance} from './copd-response.mjs';
import {challenge} from './fluid-response.mjs';

export function resting(variability=false,options={}){
  const run=healthy(variability,options),s=run.state;
  if(!s||s.disease||s.therapy.journal.length||s.scenario.elapsed!==0)throw Error('Invalid A2 start');
  // Average breathing, independent of the phase of the first oscillation.
  const {mechanics}=prepareRespiration({...s,airwaySettings:{...s.airwaySettings,variability:false}},0);
  const context={mechanics,perfusion:s.cardioPulmonary.perfusion,temperature:s.temp10/10,weight:s.therapy.weight};
  const metabolism=globalThis.SimtactMetabolism.restingGasBalance(s.metabolism,context);
  if(!metabolism)throw Error('No resting gas solution');
  const {gas}=metabolism;
  return {...run,state:{...s,metabolism,spo2:Math.round(gas.sao2),rr:Math.round(gas.rr),
    etco2:gas.etco2,cardioPulmonary:{...s.cardioPulmonary,gas}}};
}

export function sensitivity(options){
  const run=resting(false,options),s=run.state;
  const m=prepareRespiration(s,0).mechanics;
  const end=advance(run,1200).state.metabolism.gas;
  return {drive:m.drive,shunt:100*m.shunt,va:m.alveolarVentilation,
    spo2:s.spo2,pao2:s.metabolism.gas.pao2*0.133322368,paco2:s.metabolism.gas.paco2*0.133322368,
    endO2:end.pao2*0.133322368,endCO2:end.paco2*0.133322368};
}

export function cardiovascular(variability){
  let run=advance(resting(variability),300);
  const ranges={};
  for(let i=0;i<1800;i++){
    run=advance(run,0.5);
    const s=run.state,v=scenarioVitals(s);
    for(const [key,x] of Object.entries({hr:s.hr,observedHr:v.hr,sys:s.sys,observedSys:v.sys,
        flow:s.cardioPulmonary.perfusion,va:s.cardioPulmonary.mechanics.alveolarVentilation,
        reflex:s.hemo.autonomic.responses.chronotropic})){
      const [lo,hi]=ranges[key]??[x,x];
      ranges[key]=[Math.min(lo,x),Math.max(hi,x)];
    }
  }
  return ranges;
}

export function renal(ml,reserve=100){
  const start=advance(resting(false,{reserve}),300);
  const after=ml?challenge(start,ml):advance(start,300);
  const {intake,urine,vascular,interstitial,gfr}=advance(after,3000).state.renal;
  return {ml,reserve,intake,urine,vascular,interstitial,gfr};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.table([{}, {shunt:2},{shunt:8},{drive:12},{drive:16}].map(sensitivity));
  for(const variability of [false,true]){
    console.log({variability},cardiovascular(variability));
    const {rows}=trace({variability,start:resting});
    console.table([0,1,5,20,60].map(i=>{
      const {min,pao2,paco2,spo2,ph}=rows[i];
      return {min,pao2,paco2,spo2,ph};
    }));
  }
  console.table([100,25,0].flatMap(r=>[0,250,500].map(ml=>renal(ml,r))));
}
