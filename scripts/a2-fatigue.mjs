// Paired dynamic runs and an isolated mechanical challenge with gases held fixed.
import {start,advance,assist} from './copd-response.mjs';
import {sample,cohort,support} from './a2-copd.mjs';

const engine=globalThis.SimtactRespiratory;
const round=n=>+n.toFixed(3);

export function paired(dps,variability=false){
  let run=assist(advance(start({variability}),120),dps);
  return [5,15,30,35,40,45,60].map(t=>{
    run=advance(run,t*60-run.state.scenario.elapsed);
    const {rr,co2,pH,va,reserve,signal}=sample(run);
    const {muscles:m}=run.state.cardioPulmonary;
    return {dps,t,demand:round(m.demand),sustainable:round(m.sustainable),rr,va,co2,pH,reserve,
      relativeLoad:round(m.relativeLoad),impairment:round(run.state.disease.response.impairment),
      consciousness:run.state.neurology.consciousness,signal};
  });
}

export function challenge(unload=false,dt=0.5){
  // Test bench only. No gas, neurological or circulatory feedback.
  const state={cardioPulmonary:{drive:32,gas:{paco2:64,sao2:86}},
    disease:{generation:1,burden:0.84},airwaySettings:{respiratoryReserve:0.32},
    metabolism:{acidBase:{ph:7.31},oxygen:{vo2:250,demand:250}}};
  const lung={lC:60,lR:22,lVd:25,lShunt:12,lVq:12,lRecl:10};
  const rows=[];
  for(let i=1;i<=1200/dt;i++){
    const m=engine.muscleResponse(state,dt);
    const vent=unload&&i*dt>600?{on:true,mode:'NIV',dps:12,peep:5,h:174,sex:'m'}:null;
    const b=engine.mechanics(lung,vent,{drive:m.rate,muscles:m});
    const next=engine.muscleBalance(m,b,dt);
    state.cardioPulmonary.muscles=next;
    if([1,5,10,15,20].includes(i*dt/60))rows.push({min:i*dt/60,demand:m.demand,
      sustainable:round(m.sustainable),rr:b.rr,vt:round(b.tidalVolume),va:round(b.alveolarVentilation),
      reserve:round(next.reserve),relativeLoad:round(next.relativeLoad)});
  }
  return rows;
}

if(import.meta.main){
  console.table([10,12].map(dps=>({dps,...sample(advance(support(cohort(45,82.7,7.25),dps),3600))})));
  for(const dps of [4,10])console.table(paired(dps));
  for(const unload of [false,true])console.table(challenge(unload));
}
