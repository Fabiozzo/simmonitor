// Group summaries for educational regression checks, not patient predictions.
import {pathToFileURL} from 'node:url';
import '../public/metabolism-core.js';
const engine=globalThis.SimtactMetabolism;
export const groups=[
  // Edmark et al. 2003, Tables 1 and 2. FRC supine, oxygen uptake at rest.
  {fio2:0.6,weight:70,hb:12.4,frc:1.9,vo2:241,duration:324,eto2:0.53,target:213,sd:69},
  {fio2:0.8,weight:69,hb:13.2,frc:1.9,vo2:263,duration:323,eto2:0.75,target:303,sd:59},
  {fio2:1,weight:67,hb:12.1,frc:1.8,vo2:250,duration:328,eto2:0.93,target:411,sd:84}
];
export function simulate({weight=70,hb=14,frc=2.5,vo2=245,duration=330,fio2=1,etco2=36,
  calibrated=true,shunt=0.05,blocked=false}={}){
  const settings={frc,hemoglobin:hb,metabolicDemand:vo2/(3.5*weight)*100};
  const mechanics={source:'spontaneous',fio2:0.21,rr:14,shunt,alveolarDeadSpace:0.05,
    alveolarVentilation:0.863*0.82*vo2/(etco2+3.3)};
  const context={settings,weight,perfusion:5.25,mechanics};
  let m=engine.initializeMetabolism({...context,modelVersion:2,co2Model:calibrated?2:undefined});
  m=engine.restingGasBalance(m,context);
  mechanics.fio2=fio2;
  for(let i=0;i<duration*2;i++)m=engine.stepMetabolism(m,0.5,context);
  const endOxygen=m.stores.lungO2/(826.3*frc);
  const start=m.gas.paco2,initial=m.stores;
  Object.assign(mechanics,{source:'apnea',fio2:0.21,rr:0,alveolarVentilation:0});
  context.airwayObstructed=blocked;
  const rise=[];
  let seconds=null,carbon=0,oxygen=0,error=0;
  for(let i=1;i<=1800;i++){
    m=engine.stepMetabolism(m,0.5,context);
    const r=m.rates,b=m.stores;
    carbon+=(r.co2Production-r.co2Elimination)/120;
    oxygen+=(r.oxygenApneic-r.oxygenConsumption)/120;
    error=Math.max(error,Math.abs(b.arterialCO2+b.tissueCO2-initial.arterialCO2-initial.tissueCO2-carbon),
      Math.abs(b.lungO2+b.bloodO2-initial.lungO2-initial.bloodO2-oxygen));
    if(i%120===0)rise.push(m.gas.paco2-start);
    if(Math.round(m.gas.sao2)<=90){seconds=i/2;break;}
  }
  return {seconds,endOxygen,rise,error};
}
// Independent fit to the two-pool difference equations at 70 kg. Constrain
// minutes 2–4 to the published interval, then minimize first-minute error.
export function fit(){
  const production=0.82*245;
  let best;
  for(let j=100;j<=1000;j++){
    const coefficient=j/100,conductance=5.25*coefficient;
    let arterial=0,tissue=production/conductance,last=0;
    const increments=[];
    for(let i=1;i<=480;i++){
      const flux=conductance*(tissue-arterial);
      arterial+=flux/(11*120);
      tissue+=(production-flux)/(42*120);
      if(i%120===0){increments.push(arterial-last);last=arterial;}
    }
    if(increments.slice(1).some(x=>x<3.4||x>4.4))continue;
    const loss=Math.abs(increments[0]-9.8);
    if(!best||loss<best.loss)best={coefficient,increments,loss};
  }
  return best;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log('fit',fit());
  console.log('prior',simulate({calibrated:false}));
  for(const g of groups)console.log(g.fio2,simulate(g),{secondsAtFrc25:simulate({...g,frc:2.5}).seconds});
  for(const etco2 of [20,30,40])console.log(etco2,simulate({etco2,calibrated:true}));
}
