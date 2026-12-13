// Paired open-loop experiments. Freeze autonomic and disease drivers to
// isolate cardiorespiratory loading from later compensatory responses.
import '../public/physiology-core.js';
import '../public/cardiopulmonary-core.js';
import '../public/respiratory-core.js';
import {advanceVariation} from '../src/session-variability.js';
import {pathToFileURL} from 'node:url';

const {deriveHemodynamics}=globalThis.SimtactPhysiology;
const {stepCirculation}=globalThis.SimtactCardiopulmonary;
const {mechanics}=globalThis.SimtactRespiratory;

export function challenge({volume=100,rvFunction=100,resistance=10,frequency=14,high=14}={}){
  const baseline=deriveHemodynamics({volume});
  let c;
  function segment(peep,f,seconds){
    const m=mechanics({drive:0,lC:50,lR:resistance,lRecl:0},
      {on:true,mode:'(S)CMV+',f,vt:450,peep,ie:2,pHi:65,plim:65,fio2:40});
    for(let i=0;i<seconds*2;i++){
      c=stepCirculation(c,0.5,{baseline,volume,rvFunction,mechanics:m,transit:true});
    }
    const {co,map,pp}=deriveHemodynamics({volume},undefined,undefined,c);
    return {peep:m.peep,autoPeep:m.autoPeep,rvLoad:c.rvAfterload,returnFlow:c.venousReturn,co,map,pp,
      sensitivity:c.rvSensitivity};
  }
  return {before:segment(5,14,60),early:segment(high,frequency,2),
    sustained:segment(high,frequency,58),recovery:segment(5,14,60)};
}

// Isolate the pressure signal from the baseline pulse and autonomic changes.
export function pressureSwing(rvFunction){
  const baseline=deriveHemodynamics({});
  const m=mechanics({drive:0,lC:50,lR:10,lRecl:0},
    {on:true,mode:'(S)CMV+',f:14,vt:450,peep:14,ie:2,pHi:65,plim:65,fio2:40});
  const cp={};
  for(let i=0;i<120;i++)cp.circulation=stepCirculation(cp.circulation,0.5,
    {baseline,volume:100,rvFunction,mechanics:m,transit:true});
  const s={hr:75,sys:120,dia:80,rhythm:'sinus',cardioPulmonary:cp};
  const pulses=[];
  for(let i=0;i<80;i++){
    cp.variation=advanceVariation(s,m,{tone:0},0.5);
    if(i>=20)pulses.push(40+cp.variation.sys-cp.variation.dia);
  }
  return Math.max(...pulses)-Math.min(...pulses);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log('Pulse pressure range (mmHg), RV 100 / 50',pressureSwing(100),pressureSwing(50));
  for(const [name,options] of Object.entries({reference:{},lowVolume:{volume:65},
    weakRV:{rvFunction:50},trapping:{resistance:30,frequency:30,high:5}})){
    console.log(name);
    console.table(Object.fromEntries(Object.entries(challenge(options)).map(([key,row])=>
      [key,Object.fromEntries(Object.entries(row).map(([k,v])=>[k,+v.toFixed(2)]))])));
  }
}
