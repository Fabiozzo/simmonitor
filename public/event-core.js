/* Bounded, transport-independent simulation history. The caller supplies authoritative timestamps. */
(function(root) {
  "use strict";

  const limits=Object.freeze({
    maxRuns:5,maxAgeMs:7*24*60*60*1000,maxEvents:180,maxTrends:240,maxBytes:90*1024,
    maxReceipts:180,maxEventDataBytes:1200,maxEpisodes:12,maxNoteLength:280,maxConclusionLength:600
  });
  const categories=Object.freeze([
    'scenario','resuscitation','therapy','respiration','disease','diagnostics','vitals','devices','alarms','crm','physiology'
  ]);
  const crmCategories=Object.freeze([
    'leadership','communication','closed-loop','task-distribution','situational-awareness','decision-making','resource-use','safety'
  ]);
  const tones=Object.freeze(['positive','discussion','neutral']);
  const streams=Object.freeze(['canonical','projection','device']);
  const units=Object.freeze({hr:'bpm',sys:'mmHg',dia:'mmHg',map:'mmHg',spo2:'%',rr:'/min',etco2:'mmHg',
    temp:'°C',co:'L/min',perfusion:'L/min',paco2:'mmHg',pao2:'mmHg',lactate:'mmol/L',ph:''});
  const bounds={hr:[0,300],sys:[-3,300],dia:[-3,300],map:[-3,300],spo2:[0,100],rr:[0,150],
    etco2:[0,130],temp:[25,45],co:[0,50],perfusion:[0,50],paco2:[0,300],pao2:[0,1000],lactate:[0,250],ph:[0,14]};
  const kinds=['accepted','observed','physiology','note'];
  const roles=['regia','monitor','vent','screen','system','server','participant'];
  const phases=['arrest','cpr','rosc'];
  const modes=['free','manual','traditional','legacy','dynamic','hybrid'];
  const clocks=['noFlow','lowFlow','compressions'];
  const encoder=new TextEncoder();
  const maxJsTime=8.64e15;
  const identifier=/^[A-Za-z0-9._:/-]{1,128}$/;
  const token=/^[a-zA-Z0-9_-]{1,48}$/;
  const dataKey=/^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
  const reservedKeys=new Set(['constructor','prototype','__proto__']);
  const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const isTime=value=>Number.isSafeInteger(value)&&value>=0&&value<=maxJsTime;
  const finiteSeconds=value=>Number.isFinite(value)&&value>=0;
  const simTime=value=>finiteSeconds(value)?value:null;
  const laterSimTime=(a,b)=>a===null?b:b===null?a:Math.max(a,b);
  const id=value=>typeof value==='string'&&identifier.test(value);
  const isRun=run=>run?.version===1&&id(run.generation)&&Array.isArray(run.events)&&Array.isArray(run.trends);
  const byteSize=value=>encoder.encode(JSON.stringify(value)).length;
  const trimmed=(value,length)=>typeof value==='string'
    ? [...value.trim()].slice(0,length).join('').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'')
    : '';
  const counters=()=>({noFlow:0,lowFlow:0,compressions:0,interruptions:0});

  function createRun({session,generation,scenario,startedAt}={}){
    if(!id(session)||!id(generation)||!isTime(startedAt))return null;
    return {version:1,session,generation,scenario:{id:id(scenario?.id)?scenario.id:null,
      title:trimmed(scenario?.title,120),mode:modes.includes(scenario?.mode)?scenario.mode:'free'},
      startedAt,updatedAt:startedAt,endedAt:null,simulatedSeconds:null,nextSequence:1,
      events:[],trends:[],receipts:[],dropped:{events:0,trends:0},
      totals:{acceptedShocks:0,observedShocks:0},
      resuscitation:{episodes:[],archived:counters(),droppedEpisodes:0,cursor:null}};
  }

  function prune(run){
    let removeEvents=Math.max(0,run.events.length-limits.maxEvents);
    let removeTrends=Math.max(0,run.trends.length-limits.maxTrends);
    function select(){
      return {...run,events:run.events.slice(removeEvents),trends:run.trends.slice(removeTrends),
        dropped:{events:run.dropped.events+removeEvents,trends:run.dropped.trends+removeTrends}};
    }
    let kept=removeEvents||removeTrends?select():run;
    while(byteSize(kept)>limits.maxBytes && (kept.events.length||kept.trends.length)){
      const eventAt=kept.events[0]?.registeredAt??Infinity;
      const trendAt=kept.trends[0]?.at??Infinity;
      if(trendAt<=eventAt)removeTrends+=Math.min(4,kept.trends.length);
      else removeEvents+=Math.min(4,kept.events.length);
      kept=select();
    }
    return kept;
  }

  function cleanNote(raw){
    if(!isRecord(raw)||!crmCategories.includes(raw.category)||!isTime(raw.observedAt)||
      (raw.tone!==undefined&&!tones.includes(raw.tone)))return null;
    const text=trimmed(raw.text,limits.maxNoteLength);
    if(!text)return null;
    return {text,category:raw.category,observedAt:raw.observedAt,...(raw.tone?{tone:raw.tone}:{})};
  }

  function dataValue(value,depth){
    if(value===null||typeof value==='boolean'||Number.isFinite(value))return value;
    if(typeof value==='string')return trimmed(value,160);
    if(depth>=4)return undefined;
    if(Array.isArray(value)){
      return value.slice(0,16).flatMap(entry=>{
        const cleaned=dataValue(entry,depth+1);
        return cleaned===undefined?[]:[cleaned];
      });
    }
    if(isRecord(value))return cleanData(value,depth+1);
    return undefined;
  }

  function cleanData(raw,depth=0){
    const cleaned={};
    if(!isRecord(raw))return cleaned;
    for(const [key,value] of Object.entries(raw).slice(0,24)){
      if(!dataKey.test(key)||reservedKeys.has(key))continue;
      const field=dataValue(value,depth);
      if(field===undefined)continue;
      cleaned[key]=field;
      if(!depth&&byteSize(cleaned)>limits.maxEventDataBytes)delete cleaned[key];
    }
    return cleaned;
  }

  function hasEventKey(run,eventKey){
    return id(eventKey)&&(run?.receipts??[]).includes(eventKey);
  }

  function appendEvent(run,raw){
    if(!isRun(run)||!raw||!isTime(raw.registeredAt)||raw.registeredAt<run.startedAt||
      !categories.includes(raw.category)||!kinds.includes(raw.kind)||!roles.includes(raw.role)||
      (run.endedAt!==null&&raw.kind!=='note')||
      typeof raw.type!=='string'||!token.test(raw.type)||typeof raw.source!=='string'||!token.test(raw.source)||
      (raw.eventKey!==undefined&&(!id(raw.eventKey)||hasEventKey(run,raw.eventKey))))return run;
    const note=raw.note===undefined?null:cleanNote(raw.note);
    if((raw.note!==undefined||raw.kind==='note')&&!note)return run;
    const {registeredAt,category,type,kind,source,role,eventKey}=raw;
    if(note&&(note.observedAt<run.startedAt||note.observedAt>Math.min(run.endedAt??registeredAt,registeredAt)))return run;
    const simulatedAt=simTime(raw.simulatedAt);
    const {session,generation,nextSequence:sequence}=run;
    const event={id:generation+':'+sequence,session,generation,sequence,
      registeredAt,simulatedAt,category,type,kind,source,role,data:cleanData(raw.data),...(note?{note}:{})};
    const shock=type==='shock'||type==='defibrillation';
    const totals={
      acceptedShocks:run.totals.acceptedShocks+Number(shock&&kind==='accepted'&&category==='resuscitation'),
      observedShocks:run.totals.observedShocks+Number(shock&&kind==='observed'&&(category==='devices'||category==='resuscitation'))
    };
    const receipts=eventKey?[...run.receipts.slice(1-limits.maxReceipts),eventKey]:run.receipts;
    return prune({...run,updatedAt:Math.max(run.updatedAt,registeredAt),nextSequence:sequence+1,
      simulatedSeconds:laterSimTime(run.simulatedSeconds,simulatedAt),events:[...run.events,event],receipts,totals});
  }

  function appendTrend(run,raw){
    if(!isRun(run)||run.endedAt!==null||!raw||!isTime(raw.at)||raw.at<run.startedAt||!streams.includes(raw.stream)||
      !isRecord(raw.values)||(raw.stream==='device'&&!id(raw.deviceId)))return run;
    const values={};
    for(const [key,[min,max]] of Object.entries(bounds)){
      const value=raw.values[key];
      if(value===null||(Number.isFinite(value)&&value>=min&&value<=max))values[key]=value;
    }
    if(!Object.keys(values).length)return run;
    const {at,stream,deviceId}=raw;
    const simulatedAt=simTime(raw.simulatedAt);
    const trend={at,simulatedAt,stream,...(stream==='device'?{deviceId}:{}),values};
    return prune({...run,updatedAt:Math.max(run.updatedAt,at),simulatedSeconds:laterSimTime(run.simulatedSeconds,simulatedAt),
      trends:[...run.trends,trend]});
  }

  function endRun(run,endedAt){
    if(!isRun(run)||run.endedAt!==null||!isTime(endedAt)||endedAt<run.startedAt)return run;
    const ended=setResuscitation(run,null,{registeredAt:endedAt});
    return prune({...ended,endedAt,updatedAt:Math.max(ended.updatedAt,endedAt)});
  }

  function setConclusion(run,raw,registeredAt){
    if(!isRun(run)||!isTime(registeredAt)||registeredAt<run.startedAt||typeof raw!=='string')return run;
    const text=trimmed(raw,limits.maxConclusionLength);
    const conclusion=text?{text,registeredAt}:null;
    return prune({...run,updatedAt:Math.max(run.updatedAt,registeredAt),conclusion});
  }

  function sumCounters(a,b){
    return {noFlow:a.noFlow+b.noFlow,lowFlow:a.lowFlow+b.lowFlow,compressions:a.compressions+b.compressions,
      interruptions:a.interruptions+b.interruptions};
  }

  function setResuscitation(run,raw,{registeredAt=run?.updatedAt,simulatedAt=null}={}){
    if(!isRun(run)||run.endedAt!==null||!isTime(registeredAt)||registeredAt<run.startedAt)return run;
    const model=run.resuscitation;
    let {episodes,cursor,archived,droppedEpisodes}=model;
    let last=episodes.at(-1);
    if(raw==null){
      if(!cursor||!last)return run;
      episodes=episodes.with(-1,{...last,endedAt:last.endedAt??registeredAt});
      return prune({...run,resuscitation:{...model,episodes,cursor:null}});
    }
    if(!phases.includes(raw?.phase)||!clocks.every(key=>finiteSeconds(raw.time?.[key])))return run;
    const {phase,time}=raw;
    const newEpisode=!cursor || (cursor.phase==='rosc'&&phase!=='rosc');
    const compressing=phase==='cpr'&&(raw.depth===undefined||raw.depth>0);
    if(newEpisode){
      if(phase==='rosc')return run;
      const baseline=Object.fromEntries(clocks.map(key=>[key,cursor?time[key]:0]));
      last={startedAt:registeredAt,simulatedAt:simTime(simulatedAt),endedAt:null,roscAt:null,...counters()};
      cursor={phase,compressing,baseline};
      episodes=[...episodes,last];
      if(episodes.length>limits.maxEpisodes){
        archived=sumCounters(archived,episodes[0]);
        droppedEpisodes++;
        episodes=episodes.slice(1);
      }
    }
    const next={...last,...Object.fromEntries(clocks.map(key=>[key,Math.max(0,time[key]-cursor.baseline[key])]))};
    if(phase==='rosc'){
      next.roscAt??=registeredAt;
      next.endedAt??=registeredAt;
    }else if(cursor.compressing&&!compressing)next.interruptions++;
    const same=!newEpisode&&cursor.phase===phase&&cursor.compressing===compressing&&
      Object.keys(next).every(key=>last[key]===next[key]);
    if(same)return run;
    episodes=episodes.with(-1,next);
    return prune({...run,resuscitation:{episodes,archived,droppedEpisodes,cursor:{...cursor,phase,compressing}}});
  }

  function summary(run){
    if(!isRun(run))return null;
    const {session,generation,scenario,startedAt,endedAt,updatedAt,simulatedSeconds,dropped}=run;
    return {session,generation,scenario,startedAt,endedAt,updatedAt,simulatedSeconds,
      durationSeconds:((endedAt??updatedAt)-startedAt)/1000,eventCount:run.events.length,trendCount:run.trends.length,dropped};
  }

  function measuredResuscitation(counts){
    const arrestSeconds=counts.noFlow+counts.lowFlow;
    return {...counts,arrestSeconds,compressionFraction:arrestSeconds>0
      ?Math.min(1,counts.compressions/arrestSeconds):null};
  }

  function therapyIntervals(events){
    const intervals=[],last=new Map();
    for(const event of events){
      const {category,kind,type,data}=event;
      if(category!=='therapy'||kind!=='accepted'||type!=='dose'||typeof data.drug!=='string')continue;
      const previous=last.get(data.drug);
      if(previous){
        const simulated=previous.simulatedAt!==null&&event.simulatedAt!==null;
        const seconds=simulated?event.simulatedAt-previous.simulatedAt:(event.registeredAt-previous.registeredAt)/1000;
        if(seconds>=0)intervals.push({drug:data.drug,from:previous.id,to:event.id,seconds,basis:simulated?'simulation':'wall'});
      }
      last.set(data.drug,event);
    }
    return intervals;
  }

  function metrics(run){
    if(!isRun(run))return null;
    const {episodes,archived,droppedEpisodes}=run.resuscitation;
    const measured=episodes.length>0;
    const totals=measured?measuredResuscitation(episodes.reduce(sumCounters,archived)):{
      noFlow:null,lowFlow:null,compressions:null,interruptions:null,arrestSeconds:null,compressionFraction:null
    };
    return {resuscitation:{source:'simulation',...totals,...run.totals,droppedEpisodes,
      episodes:episodes.map(episode=>{
        const row=measuredResuscitation(episode);
        return {...row,timeToRosc:row.roscAt!==null?row.arrestSeconds:null};
      })},therapyIntervals:therapyIntervals(run.events)};
  }

  function viewRun(run){
    if(!isRun(run))return null;
    const {receipts,resuscitation:{cursor,...resuscitation},...visible}=run;
    return {...visible,resuscitation};
  }

  function report(run){
    if(!isRun(run))return null;
    const {events,trends,conclusion}=run;
    return {version:1,kind:'simtact-simulation-report',purpose:'simulation',simulation:true,
      summary:summary(run),metrics:metrics(run),events,trends,
      interventions:events.filter(event=>['resuscitation','therapy','respiration','disease'].includes(event.category)),
      diagnostics:events.filter(event=>event.category==='diagnostics'),
      observations:events.filter(event=>event.kind==='note'),conclusion:conclusion??null};
  }

  function csvCell(value){
    if(value===null||value===undefined)return '""';
    let cell=String(value);
    if(typeof value==='string'&&(/^\s*[=+@-]/.test(cell)||/^[\r\n\t]/.test(cell)))cell="'"+cell;
    return '"'+cell.replace(/"/g,'""')+'"';
  }

  function eventsCsv(run){
    if(!isRun(run))return '';
    const fields=['document','version','session','generation','event_id','sequence','registered_at_utc',
      'simulated_seconds','category','type','kind','source','role','data_json','observation_at_utc','crm_category','tone','note'];
    const rows=run.events.map(event=>[
      'SIMTACT simulation',run.version,event.session,event.generation,event.id,event.sequence,
      new Date(event.registeredAt).toISOString(),event.simulatedAt,event.category,event.type,event.kind,event.source,event.role,
      JSON.stringify(event.data),event.note?new Date(event.note.observedAt).toISOString():null,
      event.note?.category,event.note?.tone,event.note?.text
    ].map(csvCell).join(','));
    return [fields.join(','),...rows].join('\r\n')+'\r\n';
  }

  root.SimtactEvents=Object.freeze({
    limits,categories,crmCategories,tones,streams,units,createRun,cleanNote,validNote:raw=>!!cleanNote(raw),
    hasEventKey,appendEvent,appendTrend,endRun,setConclusion,setResuscitation,summary,metrics,viewRun,report,eventsCsv
  });
})(globalThis);
