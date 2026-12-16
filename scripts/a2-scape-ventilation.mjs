// A2.4c: diagnostic matrix only; no change to physiology or clinical dosing guidance.
// Compare pressure support at the same PEEP, FiO2 and pretreatment state.
// Node 24: node scripts/a2-scape-ventilation.mjs [--json]
import {initial,arm,read} from './a2-edema.mjs';
import {reference} from './a2-3cpo.mjs';
import {advance} from './copd-response.mjs';

const number = value => Number.isFinite(value) ? +value.toFixed(4) : null;
function sample(run, profile, branch, seconds, settings){
  const s=run.state;
  const cp=s.cardioPulmonary;
  const m=cp.mechanics;
  const g=s.metabolism.gas;
  return {
    profile,branch,seconds,peep:settings.peep,ps:settings.ps,fio2:settings.fio2,
    ...read(run),
    authoredDrive:number(cp.drive),mechanicalDrive:number(m.drive),
    effectiveDrive:number(m.effectiveDrive),chemo:number(cp.edemaEffort?.change),
    distress:number(s.disease.distress),edemaFluid:number(s.disease.edemaFluid??s.disease.congestion),
    compliance:number(m.compliance),shunt:number(m.shunt),lowVq:number(m.lowVq),
    vt:number(m.tidalVolume),
    ve:number(m.minuteVentilation),vdFraction:number(m.deadSpace),
    alveolarVd:number(m.alveolarDeadSpace),transmission:number(m.tidalTransmission??1),
    vco2Estimate:number(m.vco2),arterialCO2:number(g.paco2),
    muscleAssist:number(m.muscleAssist),sao2:number(g.sao2)
  };
}
export function ventilationMatrix(){
  const rows=[];
  for(const [profile,make] of [
    ['scape',()=>initial('scape')],
    ['3cpo',reference],
    ['lv-shock',()=>initial('lv-shock')]
  ]){
    const common=advance(make(),60);
    // Each arm starts from an independent copy of the exact same patient.
    for(const [branch,settings] of [
      ['oxygen',{peep:null,ps:0,fio2:40}],
      ['mask',{peep:0,ps:0,fio2:40}],
      ...[0,2,4,6,8,12].map(ps=>['ps'+ps,{peep:8,ps,fio2:40}])
    ]){
      let run=arm(structuredClone(common),settings);
      let previous=0;
      for(const seconds of [0,5,30,60,300,900,1800,3600]){
        if(seconds>previous)run=advance(run,seconds-previous);
        rows.push(sample(run,profile,branch,seconds,settings));
        previous=seconds;
      }
    }
  }
  return rows;
}
if(import.meta.main){
  const rows=ventilationMatrix();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.table(rows.filter(r=>[60,300,3600].includes(r.seconds)));
}
