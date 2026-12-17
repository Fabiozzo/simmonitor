// Synthetic experiments only. Shared session engine; no second solver.
import '../../public/scenario-examples.js';
import {issueScenario,scenarioVitals} from '../../src/session-scenario.js';
import {tickPhysiology,issueTherapy,issueDisease,applySessionEdit} from '../../src/session-physiology.js';
import {issueAirwaySettings} from '../../src/session-airway.js';
import {validatedVentilator,setIntegratedVentilator} from '../../src/session-cardiopulmonary.js';
export const STEP_MS=500;
const owner='owner', maxSeconds=86400;
const kinds=new Set(['airway','ventilator','therapy','disease','mask']);
const clone=structuredClone;
const grid=x=>Number.isFinite(x)&&x>=0&&x<=maxSeconds&&Number.isInteger(x*2);
const fail=message=>{throw new Error(message)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function example(id,revision='A3'){
  if(!['A3','A4'].includes(revision))fail('Unknown revision');
  const doc=globalThis.SimtactScenarioExamples.cases('en').find(c=>c.id===id);
  if(!doc)fail('Unknown example');
  if(revision==='A4'){
    const p=doc.diseaseScenario.initial.profile;
    if(!(p==='copd'||p==='sepsis'&&doc.diseaseScenario.initial.sepsisModel===2||['scape','hf-congestion','lv-shock','cardiogenic-left'].includes(p)))fail('A4 unsupported for example');
    doc.diseaseScenario.initial.clinicalRefinement=1;
  }
  return clone(doc);
}
export function initialize(document){
  if(!object(document)||typeof document.id!=='string')fail('Invalid scenario');
  const run=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'test',caseId:document.id},owner,0,'first',clone(document));
  if(!run?.state||!run.clock)fail('Admission: '+(run?.reason??'no clock'));
  return run;
}
export function step(run){
  if(!run?.clock||run.clock.owner!==owner)fail('Clock unavailable');
  const next=tickPhysiology(run.state,run.clock,owner,run.clock.at+STEP_MS);
  if(!next?.state||!next.clock||next.clock.at!==run.clock.at+STEP_MS)fail('Physiology stopped at '+run.clock.at);
  return next;
}
export function intervene(run,event){
  const {state,clock}=run;
  const a=clone(event.action);
  let next;
  switch(event.kind){
    case 'airway': next=issueAirwaySettings(state,clock,{settings:a});break;
    case 'ventilator': {
      const vent=validatedVentilator(a);
      if(!vent)fail('Invalid ventilator');
      next={state:setIntegratedVentilator(state,vent),clock};break;
    }
    case 'therapy': next=issueTherapy(state,clock,{...a,run:clock.run},owner,clock.at);break;
    case 'disease': next=issueDisease(state,clock,{type:'intervene',run:clock.run,generation:state.disease?.generation,action:a},owner,clock.at);break;
    case 'mask':
      if(typeof a.leak!=='boolean'||Object.keys(a).length!==1)fail('Invalid mask action');
      next=applySessionEdit(state,{vevt:a.leak?'perdita':''},clock);break;
    default: fail('Unsupported intervention');
  }
  if(!next?.state||!next.clock)fail('Intervention '+event.kind+': '+(next?.reason??(next?.duplicate?'duplicate':'unavailable')));
  return next;
}
export function manifest(input){
  if(!object(input)||!object(input.document)||!grid(input.duration)||!grid(input.sampleEvery)||input.sampleEvery===0)fail('Invalid experiment grid');
  const events=input.events??[];
  if(!Array.isArray(events)||events.length>10000)fail('Invalid events');
  let previous=-1;
  for(const e of events){
    if(!object(e)||!grid(e.time)||e.time>input.duration||e.time<previous||!kinds.has(e.kind)||!object(e.action))fail('Invalid or unordered event');
    previous=e.time;
  }
  return clone({schemaVersion:1,stepMs:STEP_MS,document:input.document,duration:input.duration,sampleEvery:input.sampleEvery,events});
}
export function sample(run,time){
  const s=run.state,v=scenarioVitals(s),m=s.metabolism,cp=s.cardioPulmonary;
  return clone({time,scenarioElapsed:s.scenario?.elapsed??null,
    internal:{hr:s.hr,sys:s.sys,dia:s.dia,co:cp?.perfusion??null,paco2_mmHg:m?.gas?.paco2??null,pao2_mmHg:m?.gas?.pao2??null,ph:m?.acidBase?.ph??null,lactate:m?.lactate?.arterial??null},
    observed:{hr:v.hr,sys:v.sys,dia:v.dia,rr:v.rr,spo2:v.spo2,etco2_mmHg:['NIV','NIV-ST'].includes(s.vent?.mode)&&s.vent?.on?null:v.etco2??null}});
}
// Boundary semantics: interventions in input order, then sample, then next tick.
// At t=0 and final time events are applied before sampling. No wall-clock input.
export function* trajectory(input){
  const m=manifest(input);
  let run=initialize(m.document),index=0;
  for(let i=0;i<=m.duration*2;i++){
    const time=i/2;
    while(index<m.events.length&&m.events[index].time===time)run=intervene(run,m.events[index++]);
    if(i%(m.sampleEvery*2)===0||i===m.duration*2)yield {row:sample(run,time),snapshot:clone(run)};
    if(i<m.duration*2)run=step(run);
  }
}
export function runExperiment(input){
  const rows=[];let final;
  for(const point of trajectory(input)){rows.push(point.row);final=point.snapshot;}
  return {manifest:manifest(input),rows,final};
}
