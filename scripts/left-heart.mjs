import {courses,startEdema,support} from './edema-response.mjs';
import {advance} from "./copd-response.mjs";
const rows=[];
for(const profile of ['scape','hf-congestion','lv-shock']){
  for(const [stage,{state:s}] of Object.entries(courses(profile))){
    const {oxygen:o,rates:r0,stores:t}=s.metabolism;
    const {gas:g,circulation:c,perfusion}=s.cardioPulmonary;
    const r=x=>+x.toFixed(2);
    rows.push({profile,stage,FR:s.rr,PA:s.sys+'/'+s.dia,PP:s.sys-s.dia,CO:r(perfusion),LV:r(c.lvAfterload),
      volume:r(c.stressed+c.unstressed),stressed:r(c.stressed),congestion:r(s.disease.congestion),
      PaO2:r(g.pao2*0.133322368),DO2:r(o.do2),VO2:r(o.vo2),demand:r(o.demand),debt:r(o.debt),
      production:r(r0.lactateProduction),washout:r(r0.lactateWashout),clearance:r(r0.lactateClearance),
      tissue:r(t.tissueLactate),lactate:r(s.metabolism.lactate.arterial)});
  }
}
console.table(rows);

if(process.argv.includes('--sweep')){
  const pressures=[4,6,8,10,12,16,20];
  console.table(['scape','hf-congestion','lv-shock'].map(profile=>{
    const initial=advance(startEdema(profile),60);
    return {profile,...Object.fromEntries(pressures.map(peep=>{
      const sample=advance(support(initial,peep),300);
      return ['PEEP '+peep,+sample.state.cardioPulmonary.perfusion.toFixed(2)];
    }))};
  }));
}
