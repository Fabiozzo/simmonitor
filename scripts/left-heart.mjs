import {courses} from './edema-response.mjs';
const rows=[];
for(const profile of ['scape','hf-congestion','lv-shock']){
  for(const [stage,{state:s}] of Object.entries(courses(profile))){
    const {mechanics:m,gas:g,circulation:c,perfusion}=s.cardioPulmonary;
    const r=x=>+x.toFixed(2);
    rows.push({profile,stage,FR:s.rr,PA:s.sys+'/'+s.dia,CO:r(perfusion),LV:r(c.lvAfterload),
      volume:r(c.stressed+c.unstressed),stressed:r(c.stressed),congestion:r(s.disease.congestion),
      PaO2:r(g.pao2*0.133322368),lactate:r(s.metabolism.lactate.arterial)});
  }
}
console.table(rows);
