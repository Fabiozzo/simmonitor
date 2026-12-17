// A2.5d: comparative synthetic challenge; not clinical treatment guidance.
import {startEmbolism,relieve,pressure,sample} from './a2-embolism.mjs';
import {advance} from './copd-response.mjs';
import {oxygen} from './a2-copd.mjs';
import {apply} from './nitrate-response.mjs';
const n=x=>Number.isFinite(x)?+x.toFixed(4):null;
export function obstructionMatrix(){
  const rows=[];
  for(const profile of ['pulmonary-embolism','cardiogenic-right','tension-pneumothorax']){
    const common=advance(startEmbolism('severe',profile),60);
    const arms={air:common,oxygen40:oxygen(common,40),cpap:pressure(common,8),
      highPressure:pressure(common,16,8),
      volume:apply(common,{type:'dose',id:'volume',drug:'crystalloid',dose:1000,unit:'mL',route:'iv'})};
    if(profile!=='cardiogenic-right'){
      arms.partial=relieve(common,0.25);arms.complete=relieve(common,0);
    }
    if(profile==='tension-pneumothorax'){
      const high=advance(pressure(common,16,8),60);
      arms.continuedHigh=high;arms.decompressedHigh=relieve(high,0);
    }
    for(const [branch,initial] of Object.entries(arms)){
      let run=initial,previous=0;
      for(const seconds of [5,30,60,300,900]){
        run=advance(run,seconds-previous);
        const s=run.state,c=s.cardioPulmonary.circulation,m=s.cardioPulmonary.mechanics;
        rows.push({...sample(run,profile,'severe',branch,seconds),
          rvVascularLoad:n(c.rvVascularLoad??0),rvTotalAfterload:n(c.rvTotalAfterload??c.rvAfterload),
          septalConstraint:n(c.septalConstraint??0),pleural:n(c.pleuralPressure),
          thoraxPressure:n(s.disease.thorax?.pressure??0),collapse:n(s.disease.thorax?.collapse??0),
          compliance:n(m.compliance),volume:n(c.stressed+c.unstressed),stressed:n(c.stressed),
          do2:n(s.metabolism.oxygen.do2)});
        previous=seconds;
      }
    }
  }
  return rows;
}
if(import.meta.main){
  const rows=obstructionMatrix();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.table(rows.filter(r=>r.seconds===900));
}
