import '../public/event-core.js';

const core=globalThis.SimtactEvents;
const mutationFields={
  'log-add':['generation','event','observedAt'],
  'log-correct':['generation','target','expected','event','observedAt'],
  'log-link':['generation','target','expected','related']
};
const requestFields={'log-get':[],...mutationFields};
const categories=['medication','infusion','vascular','oxygen','ventilation','airway','cpr','rhythm','defibrillation',
  'assessment','diagnostics','procedure','help','crm','other'];
const actions=['start','stop','check','shock','rosc','administer','adjust','place','assess','perform','request',
  'remove','sample','result','call','note','other'];
const routes=['iv','io','im','sc','po','in','inh','et','sl','rectal','other'];
const textLimits={text:160,medication:80,unit:24};
const eventFields=[...Object.keys(textLimits),'category','action','dose','route','crmCategory','tone'];
const role=actor=>['observer','regia'].includes(actor?.role);
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(value);
const rowId=value=>typeof value==='string'&&/^[A-Za-z0-9._:/-]{1,128}$/.test(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const textValue=value=>typeof value==='string'
  ? value.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').trim() : '';
const selected=(category,action)=>({category,action});
const encoder=new TextEncoder();
const matchWindowMs=15_000;

export const isLogbookRequest=action=>typeof action?.type==='string'&&Object.hasOwn(requestFields,action.type);

export function validLogbookActor(actor){
  return role(actor)&&validId(actor.id);
}

export function validLogbookRequest(raw){
  if(!record(raw)||!isLogbookRequest(raw)||!validId(raw.id)||
    Object.keys(raw).some(key=>key!=='type'&&key!=='id'&&!requestFields[raw.type].includes(key)))return false;
  if(raw.type==='log-get')return true;
  if(!validId(raw.generation))return false;
  if(raw.type==='log-add')return true;
  if(!rowId(raw.target)||!rowId(raw.expected))return false;
  return raw.type!=='log-link'||raw.related===null||rowId(raw.related);
}

function cleanEvent(raw){
  if(!record(raw)||!categories.includes(raw.category)||Object.keys(raw).some(key=>!eventFields.includes(key)))return null;
  const {category,action,dose,route,crmCategory,tone}=raw;
  const fields={category};
  for(const [key,max] of Object.entries(textLimits)){
    if(!Object.hasOwn(raw,key))continue;
    const value=textValue(raw[key]);
    if(!value||[...value].length>max)return null;
    fields[key]=value;
  }
  if(action!==undefined){
    if(!actions.includes(action))return null;
    fields.action=action;
  }
  if(dose!==undefined){
    if(!Number.isFinite(dose)||dose<=0||dose>1e9||!fields.unit)return null;
    fields.dose=dose;
  }
  if(route!==undefined){
    if(!routes.includes(route))return null;
    fields.route=route;
  }
  if(crmCategory!==undefined){
    if(category!=='crm'||!core.crmCategories.includes(crmCategory))return null;
    fields.crmCategory=crmCategory;
  }
  if(tone!==undefined){
    if(category!=='crm'||!core.tones.includes(tone))return null;
    fields.tone=tone;
  }
  return fields;
}

const resuscitation={cpr:selected('cpr','start'),'stop-cpr':selected('cpr','stop'),
  analysis:selected('rhythm','check'),rhythm:selected('rhythm','adjust'),shock:selected('defibrillation','shock'),
  rosc:selected('assessment','rosc'),
  pace:selected('procedure','perform')};
const diagnostics={sample:selected('diagnostics','sample'),publish:selected('diagnostics','result'),
  ecg12:selected('diagnostics','perform'),spot:selected('diagnostics','check')};

function officialEvent(row){
  const {category,type,data,kind}=row;
  if(!['accepted','observed'].includes(kind))return null;
  if(category==='resuscitation')return Object.hasOwn(resuscitation,type)?resuscitation[type]:null;
  if(category==='diagnostics')return Object.hasOwn(diagnostics,type)?diagnostics[type]:null;
  if(category==='therapy'&&['dose','start','rate','stop'].includes(type)){
    return {...(type==='dose'?selected('medication','administer'):selected('infusion',type==='rate'?'adjust':type)),
      ...(typeof data.drug==='string'&&{medication:data.drug}),...(Number.isFinite(data.dose)&&{dose:data.dose}),
      ...(typeof data.unit==='string'&&{unit:data.unit}),...(typeof data.route==='string'&&{route:data.route})};
  }
  if(category==='respiration'){
    if(type==='ventilator')return selected('ventilation','adjust');
    if(type==='capnography')return selected('diagnostics',data.on?'start':'stop');
    if(type!=='airway')return null;
    const {settings}=data;
    if(typeof settings?.bagging==='boolean')return selected('ventilation',settings.bagging?'start':'stop');
    if(Number.isFinite(settings?.fio2))return selected('oxygen',settings.fio2===0.21?'stop':'adjust');
    if(typeof settings?.airwayObstructed==='boolean')return selected('airway','adjust');
  }
  return null;
}

function officialRow(row){
  const event=officialEvent(row);
  if(!event)return null;
  const {id,kind,role,source,registeredAt}=row;
  return {id,kind,role,source,registeredAt,observedAt:registeredAt,event};
}

const sameText=(a,b)=>a.normalize('NFKC').toLowerCase()===b.normalize('NFKC').toLowerCase();

function matches(observation,official){
  const a=observation.event,b=official.event;
  if(a.category!==b.category||!a.action||a.action!==b.action||
    Math.abs(observation.observedAt-official.observedAt)>matchWindowMs)return false;
  if(['medication','infusion'].includes(a.category)&&
    (!a.medication||!b.medication||!sameText(a.medication,b.medication)))return false;
  for(const field of ['unit','route'])if(a[field]&&b[field]&&!sameText(a[field],b[field]))return false;
  return a.dose===undefined||b.dose===undefined||a.dose===b.dose;
}

function editable(entry,actor){
  return actor.role==='regia'||entry.role===actor.role&&entry.actorId===actor.id;
}

const officials=run=>run.events.map(officialRow).filter(Boolean);

export function logbookView(id,run,now,actor){
  if(!run)return {id,type:'logbook',run:null,serverNow:now,events:[]};
  const {generation,startedAt,endedAt}=run;
  const {id:scenarioId,title,mode}=run.scenario;
  const official=officials(run);
  const observations=core.logbookGroups(run).map(({actorId,confirmed,...entry})=>{
    const candidates=official.filter(row=>matches(entry,row)).sort((a,b)=>
      Math.abs(entry.observedAt-a.observedAt)-Math.abs(entry.observedAt-b.observedAt)).slice(0,5).map(row=>row.id);
    return {...entry,canEdit:editable({...entry,actorId},actor),candidates,
      correlation:confirmed?'confirmed':candidates.length?'ambiguous':'none'};
  });
  const events=[...official,...observations].sort((a,b)=>b.observedAt-a.observedAt||b.registeredAt-a.registeredAt||
    Number(b.id.split(':').at(-1))-Number(a.id.split(':').at(-1)));
  return {id,type:'logbook',run:{generation,startedAt,endedAt,scenario:{id:scenarioId,title,mode}},serverNow:now,events};
}

export function appendLogbook(run,request,now,actor){
  const {id,type,target,expected,related}=request;
  if(run.events.some(row=>row.category==='logbook'&&row.data.actorId===actor.id&&
      row.role===actor.role&&row.data.requestId===id))return {run};
  const observations=type==='log-add'?null:core.logbookGroups(run);
  const existing=observations?.find(entry=>entry.id===target);
  if(type!=='log-add'){
    if(!existing)return {reason:'not-found'};
    if(!editable(existing,actor))return {reason:'forbidden'};
    if(expected!==existing.revision)return {reason:'logbook-conflict'};
  }
  const data={actorId:actor.id,requestId:id,...(existing&&{target,expected})};
  if(type==='log-link'){
    if(related!==null){
      const official=officialRow(run.events.find(row=>row.id===related)??{});
      if(!official||!matches(existing,official))return {reason:'not-related'};
      if(observations.some(entry=>entry.id!==target&&entry.related===related))return {reason:'logbook-conflict'};
    }
    data.related=related;
  }else{
    const event=cleanEvent(request.event);
    if(!event)return {reason:'invalid'};
    const latest=run.endedAt??now;
    const observedAt=request.observedAt===undefined?(existing?.observedAt??latest):request.observedAt;
    if(!Number.isSafeInteger(observedAt)||observedAt<run.startedAt||observedAt>latest)return {reason:'invalid-time'};
    Object.assign(data,{event,observedAt});
  }
  if(encoder.encode(JSON.stringify(data)).length>core.limits.maxEventDataBytes)return {reason:'invalid'};
  const appended=core.appendEvent(run,{registeredAt:now,simulatedAt:null,kind:'observed',category:'logbook',
    type:type==='log-add'?'observation':type==='log-correct'?'correction':'link',source:'logbook',role:actor.role,data});
  if(!appended.events.some(row=>row.sequence===run.nextSequence))return {reason:'history-capacity'};
  return {run:appended};
}
