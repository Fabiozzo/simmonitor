// A2.6f: synthetic simulation challenges, never a clinical transfusion protocol.
import {issueDisease,issueTherapy} from '../src/session-physiology.js';
import {advance} from './copd-response.mjs';
const patient={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,rr:14,spo2:97,etco2:36,
  temp10:370,vlink:true,drive:14,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,trk:{}};
export function startHemorrhage({severity='moderate',progression=true,reserve=100,compensation='compensated',enhanced=true}={}){
  const config={profile:'hemorrhage',severity,progression,reserve,compensation,...(enhanced?{hemorrhageModel:2}:{})};
  const run=issueDisease(structuredClone(patient),null,{type:'start',config},'owner',0,'hemorrhage');
  if(!run.state||!run.clock)throw Error('Admission '+run.reason);
  return run;
}
export function action(run,action){
  const {state,clock}=run;
  const next=issueDisease(state,clock,{type:'intervene',run:clock.run,generation:state.disease.generation,action},'owner',clock.at);
  if(!next.state)throw Error('Intervention '+next.reason);
  return next;
}
export function crystalloid(run,ml=900){
  const next=issueTherapy(run.state,run.clock,{type:'dose',id:'fluid',drug:'crystalloid',dose:ml,unit:'mL',route:'iv',run:run.clock.run},'owner',run.clock.at);
  if(!next.state)throw Error('Fluid '+next.reason);
  return next;
}
const n=x=>Number.isFinite(x)?+x.toFixed(5):null;
export function sample(run,severity,branch,seconds){
  const s=run.state,l=s.disease.hemorrhage,o=s.metabolism.oxygen,c=s.cardioPulmonary.circulation;
  return {severity,branch,seconds,source:s.disease.source,hr:s.hr,map:n((s.sys+2*s.dia)/3),
    co:n(s.cardioPulmonary.perfusion),hb:n(o.hb),do2:n(o.do2),vo2:n(o.vo2),
    lactate:n(s.metabolism.lactate.arterial),ph:n(s.metabolism.acidBase.ph),be:n(s.metabolism.acidBase.baseExcess),
    bloodLoss:n(l.bloodLoss),redCellMass:n(l.redCellMass),retained:n(l.retainedCrystalloid),
    refill:n(l.refill??0),productVolume:n(l.productVolume??0),productHbMass:n(l.productHbMass??0),
    removedHbMass:n(l.removedHbMass),reserve:n(l.reserveFraction??1),
    volume:n(c.stressed+c.unstressed),ledgerVolume:n(1-l.bloodLoss+l.retainedCrystalloid+(l.refill??0)+(l.productVolume??0))};
}
export function hemorrhageMatrix(){
  const rows=[];
  for(const severity of ['mild','moderate','severe']){
    const common=advance(startHemorrhage({severity}),60);
    const controlled=action(common,{type:'control'});
    const arms={ongoing:common,controlled,crystalloid:crystalloid(common),
      controlledFluid:crystalloid(controlled),
      rbc:action(controlled,{type:'transfuse',product:'rbc',ml:600,id:'rbc'}),
      plasma:action(controlled,{type:'transfuse',product:'plasma',ml:600,id:'plasma'}),
      whole:action(controlled,{type:'transfuse',product:'whole-blood',ml:600,id:'whole'}),
      rebleed:advance(controlled,300)};
    for(const [branch,initial] of Object.entries(arms)){
      let run=branch==='rebleed'?action(initial,{type:'rebleed'}):initial,previous=0;
      for(const seconds of [5,60,300,900,1800]){
        run=advance(run,seconds-previous);
        rows.push(sample(run,severity,branch,seconds));previous=seconds;
      }
    }
    for(const [branch,opts] of [['legacy',{enhanced:false}],['lowReserve',{reserve:20}],['decompensated',{compensation:'decompensated'}]]){
      let run=advance(startHemorrhage({severity,...opts}),60),previous=0;
      for(const seconds of [5,60,300,900,1800]){
        run=advance(run,seconds-previous);rows.push(sample(run,severity,branch,seconds));previous=seconds;
      }
    }
  }
  return rows;
}
if(import.meta.main){
  const rows=hemorrhageMatrix();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.table(rows.filter(x=>x.seconds===900||x.seconds===1800));
}
