// Synthetic matched trajectories. Durations are test inputs only.
import {pathToFileURL} from 'node:url';
import {start} from './a2-resting-response.mjs';
import {advance} from './copd-response.mjs';
import {applySessionEdit} from '../src/session-physiology.js';
import {issueAirwaySettings} from '../src/session-airway.js';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';
import {fluxes} from './a2-baseline.mjs';

export const drive=(r,value)=>applySessionEdit(r.state,{drive:value},r.clock);
const airway=(r,settings)=>issueAirwaySettings(r.state,r.clock,{settings});
const ventilate=(r,vent)=>({...r,state:setIntegratedVentilator(r.state,vent)});
const kPa=0.133322368;
export function trial({pre=false,blocked=false,oxygen=false,recovery='spontaneous',restore=false,variability=false}={}){
  let run=start(variability);
  if(pre)run=airway(run,{fio2:1});
  run=advance(run,180);
  const expected={...run.state.metabolism.stores};
  let residual=0;
  const rows=[];
  function snapshot(seconds){
    const s=run.state,m=s.metabolism,g=m.gas;
    return {seconds,source:s.cardioPulmonary.mechanics.source,rr:s.rr,spo2:s.spo2,sao2:g.sao2,
      pao2:g.pao2*kPa,paco2:g.paco2*kPa,etco2:g.etco2*kPa,ph:m.acidBase.ph,
      elimination:m.rates.co2Elimination,inflow:m.rates.oxygenApneic,debt:m.oxygen.debt};
  }
  rows.push(snapshot(0));
  run=drive(airway(run,{fio2:oxygen?1:0.21,airwayObstructed:blocked}),0);
  for(let i=1;i<=750;i++){
    if(i===151){
      run=airway(run,{airwayObstructed:false,fio2:0.21,bagging:recovery==='manual'});
      if(recovery==='spontaneous')run=drive(run,14);
      if(recovery==='controlled')run=ventilate(run,validatedVentilator({
        on:true,mode:'(S)CMV',h:174,sex:'m',f:14,vt:500,peep:5,fio2:21,plim:45}));
    }
    if(restore&&[89,201].includes(i))run=JSON.parse(JSON.stringify(run));
    run=advance(run,0.5);
    const m=run.state.metabolism;
    for(const [key,delta] of Object.entries(fluxes(m.rates))){
      expected[key]+=delta;
      residual=Math.max(residual,Math.abs(m.stores[key]-expected[key]));
    }
    rows.push(snapshot(i/2));
  }
  return {rows,residual};
}

// Use the displayed rounded saturation for a reproducible endpoint.
// In both arms the supplied gas reverts to room air at apnea onset.
export function desaturation(fio2,airwayObstructed){
  let run=advance(airway(start(false),{fio2}),180);
  run=drive(airway(run,{fio2:0.21,airwayObstructed}),0);
  let passive=0;
  for(let i=1;i<=1800;i++){
    run=advance(run,0.5);
    passive+=run.state.metabolism.rates.oxygenApneic/120;
    if(run.state.spo2<=90)return {seconds:i/2,passive};
  }
  throw Error('No crossing within 15 simulated minutes');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const fio2 of [0.21,0.6,0.8,1]){
    console.log({fio2,open:desaturation(fio2,false),blocked:desaturation(fio2,true)});
  }
  for(const options of [{},{pre:true},{oxygen:true},{blocked:true,oxygen:true},{recovery:'manual'},{recovery:'controlled'}]){
    const {rows,residual}=trial(options);
    console.log(options,residual);
    for(const t of [0,30,60,75,76,90,135,375]){
      const x=rows[2*t];
      console.log(t,x.source,x.rr,x.spo2,...['pao2','paco2','ph','etco2','debt'].map(key=>x[key].toFixed(3)));
    }
  }
}
