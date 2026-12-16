// A2.4d.4: paired oxygen, pressure and withdrawal challenges.
// Synthetic simulation inputs only; never a clinical treatment protocol.
import {initial,arm,read} from './a2-edema.mjs';
import {reference} from './a2-3cpo.mjs';
import {advance} from './copd-response.mjs';

const round=x=>Number.isFinite(x)?+x.toFixed(4):null;
function sample(run,profile,branch,seconds){
  const s=run.state, cp=s.cardioPulmonary, m=cp.mechanics, c=cp.circulation;
  return {profile,branch,seconds,...read(run),
    fio2:m.fio2,peep:m.peep,recruitmentTarget:round(m.recruitmentTarget),
    residualFluid:round(s.disease.edemaFluid??s.disease.congestion),
    compliance:round(m.compliance),shunt:round(m.shunt),lowVq:round(m.lowVq),
    muscleLoad:round(m.muscleLoad),muscleSwing:round(m.muscleSwing),
    workProxy:m.workProxy??null,edemaNeuro:cp.edemaNeuro??null,
    ventilationBudget:m.ventilationBudget??null,minuteVentilation:round(m.minuteVentilation),
    totalVolumeIndex:round(c.stressed+c.unstressed),
    oxygenDebt:round(s.metabolism.stores.oxygenDebt),lactate:round(s.metabolism.lactate.arterial),
    urine:round(s.renal?.urine),netFluid:round(s.renal?s.renal.intake-s.renal.urine:null)};
}
export function edemaValidation(){
  const rows=[];
  for(const [profile,make] of [
    ...['scape','pulmonary-edema','hf-congestion','lv-shock'].map(p=>[p,()=>initial(p)]),
    ['3cpo',reference]
  ]){
    const baseline=advance(make(),60);
    rows.push(sample(baseline,profile,'baseline',0));
    const arms=[
      ['air',{peep:null,fio2:21}],['oxygen40',{peep:null,fio2:40}],
      ['oxygen80',{peep:null,fio2:80}],['cpap',{peep:8,ps:0,fio2:40}],
      ['niv',{peep:8,ps:8,fio2:40}],['high',{peep:20,ps:8,fio2:40}],
      ['niv-leak',{peep:8,ps:8,fio2:40}],['cpap-leak',{peep:8,ps:0,fio2:40}]
    ];
    let established;
    for(const [branch,settings] of arms){
      let run=arm(structuredClone(baseline),settings), previous=0;
      if(branch.endsWith('-leak'))run.state={...run.state,vevt:'perdita'};
      for(const seconds of [5,30,60,300,900,3600]){
        run=advance(run,seconds-previous);
        rows.push(sample(run,profile,branch,seconds));
        if(branch==='niv'&&seconds===300)established=structuredClone(run);
        previous=seconds;
      }
    }
    for(const [branch,run0] of [
      ['continued',structuredClone(established)],
      ['withdrawn',arm(structuredClone(established),{peep:null,fio2:40})]
    ]){
      let run=run0,previous=0;
      for(const seconds of [5,30,300,900]){
        run=advance(run,seconds-previous);
        rows.push(sample(run,profile,branch,seconds));
        previous=seconds;
      }
    }
  }
  return rows;
}
if(import.meta.main){
  const rows=edemaValidation();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.table(rows.filter(r=>r.seconds===3600||
    (['continued','withdrawn'].includes(r.branch)&&r.seconds===300)));
}
