import {pathToFileURL} from 'node:url';
import '../public/scenario-examples.js';
import {issueScenario} from '../src/session-scenario.js';
import {setIntegratedVentilator,validatedVentilator} from '../src/session-cardiopulmonary.js';
import {advance} from './copd-response.mjs';

export function startEdema(profile='pulmonary-edema'){
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-'+profile);
  return issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'test',caseId:doc.id},'owner',0,'first',doc);
}

export function support(run,peep=8,dps=8,fio2=21){
  const vent=validatedVentilator({mode:'NIV',on:peep!==null,peep:peep??0,dps,fio2,h:174,sex:'m'});
  return {...run,state:setIntegratedVentilator(run.state,vent)};
}
export function courses(profile){
  const initial=advance(startEdema(profile),60);
  const early=advance(support(initial),20);
  const niv=advance(early,280);
  return {initial,early,niv,unassisted:advance(initial,300),high:advance(support(initial,20),300),
    withdrawn:advance(support(niv,null),300),continued:advance(niv,300)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.table(Object.entries(courses()).map(([name,{state:s}])=>{
    const {mechanics:m,gas:g,circulation:c,perfusion}=s.cardioPulmonary;
    const n=x=>+x.toFixed(2);
    return {name,t:s.scenario.elapsed,fio2:m.fio2,peep:m.peep,rr:s.rr,vt:n(m.tidalVolume),
      distress:n(s.disease.distress),congestion:n(s.disease.congestion),C:n(m.compliance),
      pleural:n(m.pleuralPressure),lv:n(c.lvAfterload),co:n(perfusion),bp:s.sys+'/'+s.dia,
      O2:n(g.pao2*0.133322368),CO2:n(g.paco2*0.133322368),Sa:n(g.sao2)};
  }));
}
