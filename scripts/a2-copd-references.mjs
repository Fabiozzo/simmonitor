// Descriptive comparisons to aggregate data. No trial-specific retuning.
import {cohort,sample,support,oxygen} from './a2-copd.mjs';
import {advance} from './copd-response.mjs';
import {patient} from './a2-oxygen.mjs';

const kPa=0.133322368;
const round=x=>+x.toFixed(3);
const references=[
  ['Cortegiani NIV',72.2,7.29,120,62.7],
  ['Shaheen success',61.4,7.31,60,50.9],
  ['Shaheen failure',82.7,7.25,60,77]
];
if(import.meta.main){
  const rows=[];
  for(const vd of [25,35,40,45,50]){
    for(const [study,co2,ph,minutes,end] of references){
      const r=sample(advance(support(cohort(vd,co2,ph),12,22),minutes*60));
      rows.push({study,vd,minutes,observed:round(end*kPa),simulated:r.co2,
        error:round(r.co2-end*kPa),pH:r.pH,rr:r.rr,vt:r.vt,signal:r.signal});
    }
  }
  console.table(rows);
  // Within-run change and the between-arm contrast are distinct quantities.
  console.table([0,0.25,1].map(sensitivity=>{
    const start=patient(sensitivity);
    const at=percent=>sample(advance(oxygen(start,percent),1200)).co2;
    const high=at(100),control=at(30);
    return {sensitivity,high,control,change:round(high-sample(start).co2),contrast:round(high-control)};
  }));
}
