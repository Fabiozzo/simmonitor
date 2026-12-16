// Cross-check the same patient through linked support, mask failure and recovery.
import assert from 'node:assert/strict';
import {advance,mask} from './copd-response.mjs';
import {support,sample} from './a2-copd.mjs';
import {variants} from './a2-phenotypes.mjs';
import {patient} from './a2-oxygen.mjs';
import {deviceState} from '../src/session-access.js';

export function checkLinked({state:s}){
  const {mechanics:m,gas,muscles}=s.cardioPulmonary;
  const b=m.ventilationBudget;
  assert.ok([gas.paco2,gas.pao2,s.metabolism.acidBase.ph,m.autoPeep,m.tidalVolume,
    b.effective,b.anatomical,b.instrumental,b.alveolar].every(n=>Number.isFinite(n)&&n>=0));
  assert.ok(muscles.reserve>=0&&muscles.reserve<=1);
  assert.ok(Math.abs(b.inspired-b.anatomical-b.instrumental-b.alveolar-b.effective)<1e-9);
  assert.equal(b.effective,m.alveolarVentilation);
  assert.equal(gas.paco2,s.metabolism.gas.paco2);
  const view=deviceState(s,'vent'),link=view.deviceVentilation;
  for(const device of [view,deviceState(s,'monitor')]){
    assert.ok(device.egaOnlyCO2&&!('etco2' in device));
  }
  const panel=globalThis.SimtactRespiratory.legacyPhysio({...view,...link.lungInputs,
    drive:link.effectiveDrive,cardioPulmonary:{version:1}},view.vent,{tidalTransmission:link.tidalTransmission});
  assert.equal(panel.vte,m.tidalVolume);
  assert.equal(panel.mv,m.minuteVentilation);
  assert.equal(panel.autoP,m.autoPeep);
  assert.equal(panel.fTot,m.rr);
}

export function sequence(variant,sensitivity,fio2,mode,dps,intervene=true){
  let run=support(advance(patient(sensitivity,variant),120),dps,fio2,mode);
  const rows=[];
  for(let minute=3;minute<=22;minute++){
    run=advance(run,60);
    checkLinked(run);
    rows.push(sample(run));
    if(minute===10)run=mask(run,true);
    if(minute===12&&intervene){
      run=mask(JSON.parse(JSON.stringify(run)),false);
      run=support(run,12,30,mode);
    }
  }
  return rows;
}

if(import.meta.main){
  const summary=[];
  for(const v of variants){
    const runs=[],control=[];
    for(const sensitivity of [0,0.25,1])for(const fio2 of [30,100])
      for(const mode of ['NIV','NIV-ST'])for(const dps of [6,10]){
        try{runs.push(sequence(v,sensitivity,fio2,mode,dps));control.push(sequence(v,sensitivity,fio2,mode,dps,false));}
        catch(error){console.error({v,sensitivity,fio2,mode,dps});throw error;}
      }
    summary.push({variant:v,runs:runs.length,checks:runs.flat().length,
      lowerVAat12:runs.filter(r=>r[9].va<r[7].va).length,
      lowerCO2at22:runs.filter(r=>r[19].co2<r[9].co2).length,
      lowerVsControl:runs.filter((r,i)=>r[19].co2<control[i][19].co2).length,
      controlLostSignal:control.filter(r=>r.some(x=>!x.signal)).length,
      lostSignal:runs.filter(r=>r.some(x=>!x.signal)).length});
  }
  console.table(summary);
}
