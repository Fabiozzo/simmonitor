/* Bounded, transport-independent simulation history. The caller supplies authoritative timestamps. */
(function(root) {
  "use strict";

  const limits=Object.freeze({
    maxRuns:15,maxAgeMs:7*24*60*60*1000,maxEvents:384,maxTrends:600,maxBuckets:360,maxDevices:3,
    maxEventBytes:112*1024,maxTrendBytes:192*1024,maxBytes:384*1024,maxReceipts:256,
    maxEventDataBytes:1200,maxEpisodes:12,maxNoteLength:280,maxConclusionLength:600,maxObjectivesLength:1200
  });
  const sampling=Object.freeze({rawWindowMs:300_000,fineWindowMs:1_800_000,
    fineResolutionMs:60_000,coarseResolutionMs:300_000,pressureResolutionMs:900_000,
    anchorWindowMs:15_000,repeatWindowMs:60_000});
  const nativeIntervalsMs=Object.freeze({canonical:5000,projection:5000,device:10000});
  const categories=Object.freeze([
    'scenario','resuscitation','therapy','respiration','disease','diagnostics','vitals','devices','alarms','crm','physiology','logbook'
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
  const roles=['regia','monitor','vent','screen','system','server','participant','observer'];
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
  const recordSize=value=>byteSize(value)+1;
  const totalSize=records=>records.reduce((bytes,record)=>bytes+recordSize(record),0);
  const trimmed=(value,length)=>typeof value==='string'
    ? [...value.trim()].slice(0,length).join('').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'')
    : '';
  const counters=()=>({noFlow:0,lowFlow:0,compressions:0,interruptions:0});
  const newLosses=()=>({events:0,priorityEvents:0,trends:0,buckets:0,foldedAnchors:0,foldedBoundaries:0});
  const freshAccounting=()=>({eventBytes:0,rawBytes:0,bucketBytes:0,trendAt:null,anchorAt:null,devices:[],lastBySeries:{}});
  const losses=run=>Object.hasOwn(run.dropped,'priorityEvents')?run.dropped:
    {...newLosses(),...run.dropped,legacyEvents:run.dropped.events,legacyTrends:run.dropped.trends};

  function createRun({session,generation,scenario,startedAt}={}){
    if(!id(session)||!id(generation)||!isTime(startedAt))return null;
    return {version:1,session,generation,scenario:{id:id(scenario?.id)?scenario.id:null,
      title:trimmed(scenario?.title,120),mode:modes.includes(scenario?.mode)?scenario.mode:'free'},
      startedAt,updatedAt:startedAt,endedAt:null,simulatedSeconds:null,nextSequence:1,
      events:[],trends:[],trendBuckets:[],receipts:[],dropped:newLosses(),accounting:freshAccounting(),
      totals:{acceptedShocks:0,observedShocks:0},
      resuscitation:{episodes:[],archived:counters(),droppedEpisodes:0,cursor:null}};
  }

  function prepare(run){
    if(run.accounting)return run;
    const trendBuckets=run.trendBuckets??[];
    const lastBySeries={};
    const deviceIds=new Set();
    for(const point of [...run.trends,...trendBuckets]){
      const key=seriesKey(point);
      lastBySeries[key]=Math.max(lastBySeries[key]??0,point.lastAt??point.at);
      if(point.stream==='device')deviceIds.add(point.deviceId);
    }
    const trendAt=Math.max(-1,...Object.values(lastBySeries));
    return {...run,trendBuckets,dropped:losses(run),accounting:{
      eventBytes:totalSize(run.events),rawBytes:totalSize(run.trends),bucketBytes:totalSize(trendBuckets),
      trendAt:trendAt<0?null:trendAt,anchorAt:null,devices:[...deviceIds],lastBySeries}};
  }

  function eventPriority({category,type,kind}){
    if(category==='scenario'&&['start','restart','end'].includes(type))return 3;
    if(kind==='note'||['scenario','therapy','disease','diagnostics','logbook'].includes(category)||
      (['resuscitation','devices'].includes(category)&&
      ['shock','defibrillation','arrest','cpr','stop-cpr','rosc','pace'].includes(type)))return 2;
    if(kind==='observed'&&(category==='alarms'||(category==='devices'&&['connected','disconnected'].includes(type))))return 0;
    return 1;
  }

  const seriesKey=point=>point.stream==='device'?'device:'+point.deviceId:point.stream;
  const sameSeries=(a,b)=>a.stream===b.stream&&a.deviceId===b.deviceId;
  const aligned=(run,at,width)=>run.startedAt+Math.floor((at-run.startedAt)/width)*width;

  function markAnchor(run,at){
    const seen=new Set();
    let rawBytes=run.accounting.rawBytes;
    // At most the preceding original sample from each series needs an anchor.
    const trends=run.trends.reduceRight((points,point,index)=>{
      if(point.at>at||at-point.at>sampling.anchorWindowMs||seen.has(seriesKey(point)))return points;
      seen.add(seriesKey(point));
      if(point.anchor)return points;
      const next={...point,anchor:true};
      rawBytes+=recordSize(next)-recordSize(point);
      points[index]=next;
      return points;
    },run.trends.slice());
    const anchorAt=Math.max(run.accounting.anchorAt??0,at);
    return {...run,trends,accounting:{...run.accounting,rawBytes,anchorAt}};
  }

  function retainEvent(run,event){
    const priority=eventPriority(event);
    let eventBytes=run.accounting.eventBytes;
    const events=run.events.slice();
    // Aggregate identical observations only within the same minute and role.
    if(priority===0&&(event.category==='alarms'||Object.hasOwn(event.data,'deviceId'))){
      const minute=aligned(run,event.registeredAt,sampling.repeatWindowMs);
      const signature=JSON.stringify(event.data);
      const index=events.findLastIndex(other=>other.registeredAt>=minute&&
        other.registeredAt<minute+sampling.repeatWindowMs&&other.category===event.category&&
        other.type===event.type&&other.source===event.source&&other.role===event.role&&other.kind===event.kind&&
        JSON.stringify(other.data)===signature);
      if(index>=0){
        const [earlier]=events.splice(index,1);
        eventBytes-=recordSize(earlier);
        event.aggregate={count:(earlier.aggregate?.count??1)+1,
          firstAt:earlier.aggregate?.firstAt??earlier.registeredAt,firstSequence:earlier.aggregate?.firstSequence??earlier.sequence};
      }
    }
    events.push(event);
    eventBytes+=recordSize(event);
    const dropped={...run.dropped};
    if (event.source==='connection'&&events.filter(item=>item.source==='connection').length>32) {
      const [removed]=events.splice(events.findIndex(item=>item.source==='connection'),1);
      eventBytes-=recordSize(removed);
      dropped.events+=removed.aggregate?.count??1;
    }
    while(events.length>limits.maxEvents||eventBytes>limits.maxEventBytes){
      const connection=events.findIndex(item=>item.source==='connection');
      let candidate=connection<0?0:connection;
      for(let index=1;index<events.length&&eventPriority(events[candidate])>0;index++){
        if(eventPriority(events[index])<eventPriority(events[candidate]))candidate=index;
      }
      const [removed]=events.splice(candidate,1);
      eventBytes-=recordSize(removed);
      dropped.events+=removed.aggregate?.count??1;
      if(eventPriority(removed)>=2)dropped.priorityEvents++;
      if(removed.category==='logbook'){
        const target=removed.data.target??removed.id;
        // Keep the original and its audit trail together under retention pressure.
        for(let index=events.length-1;index>=0;index--){
          const item=events[index];
          if(item.category!=='logbook'||(item.data.target??item.id)!==target)continue;
          events.splice(index,1);
          eventBytes-=recordSize(item);
          dropped.events++;
          dropped.priorityEvents++;
        }
      }
    }
    const next={...run,events,dropped,accounting:{...run.accounting,eventBytes}};
    if(priority<2||event.category==='logbook')return next;
    const marked=markAnchor(next,event.note?.observedAt??event.registeredAt);
    return marked.accounting.rawBytes+marked.accounting.bucketBytes>limits.maxTrendBytes ? compactTrends(marked) : marked;
  }

  function combineRanges(first,second){
    if(!first)return second;
    const [minA,minAtA,maxA,maxAtA,missingA]=first;
    const [minB,minAtB,maxB,maxAtB,missingB]=second;
    const useMinB=minA===null||(minB!==null&&(minB<minA||(minB===minA&&minAtB<minAtA)));
    const useMaxB=maxA===null||(maxB!==null&&(maxB>maxA||(maxB===maxA&&maxAtB<maxAtA)));
    return [useMinB?minB:minA,useMinB?minAtB:minAtA,useMaxB?maxB:maxA,useMaxB?maxAtB:maxAtA,missingA+missingB];
  }

  function sampleBucket(point,at,resolutionMs){
    const {stream,deviceId}=point;
    return {stream,...(deviceId&&{deviceId}),at,resolutionMs,firstAt:point.at,lastAt:point.at,count:1,
      boundaries:Number(!!point.boundary),ranges:Object.fromEntries(Object.entries(point.values).map(([field,value])=>
        [field,[value,value===null?null:point.at,value,value===null?null:point.at,Number(value===null)]]))};
  }

  function mergeBucket(buckets,incoming){
    const index=buckets.findIndex(bucket=>bucket.at===incoming.at&&bucket.resolutionMs===incoming.resolutionMs&&sameSeries(bucket,incoming));
    if(index<0){
      buckets.push(incoming);
      return recordSize(incoming);
    }
    const before=buckets[index];
    const ranges={...before.ranges};
    for(const [field,range] of Object.entries(incoming.ranges))ranges[field]=combineRanges(ranges[field],range);
    const next={...before,ranges,firstAt:Math.min(before.firstAt,incoming.firstAt),
      lastAt:Math.max(before.lastAt,incoming.lastAt),count:before.count+incoming.count,
      boundaries:before.boundaries+incoming.boundaries};
    buckets[index]=next;
    return recordSize(next)-recordSize(before);
  }

  function oldestMergeable(run,buckets,before,width){
    const cells=new Set();
    let oldest=null;
    for(const bucket of buckets){
      const start=aligned(run,bucket.at,width);
      if(bucket.resolutionMs>width||start+width>before)continue;
      const key=start+' '+seriesKey(bucket);
      if(cells.has(key))oldest=Math.min(oldest??Infinity,start);
      else cells.add(key);
    }
    return oldest;
  }

  function coarsenUnderPressure(run,buckets,before){
    const coarse=oldestMergeable(run,buckets,before,sampling.coarseResolutionMs);
    const wide=oldestMergeable(run,buckets,before,sampling.pressureResolutionMs);
    if(coarse===null&&wide===null)return null;
    const expand=wide!==null&&(coarse===null||wide<coarse);
    const oldest=expand?wide:coarse;
    const width=expand?sampling.pressureResolutionMs:sampling.coarseResolutionMs;
    let bytes=0;
    for(const bucket of buckets.filter(bucket=>bucket.resolutionMs<width&&aligned(run,bucket.at,width)===oldest)){
      buckets.splice(buckets.indexOf(bucket),1);
      bytes+=mergeBucket(buckets,{...bucket,at:oldest,resolutionMs:width})-recordSize(bucket);
    }
    return bytes;
  }

  function compactTrends(run){
    const {fineResolutionMs,coarseResolutionMs,pressureResolutionMs,rawWindowMs,fineWindowMs}=sampling;
    const {trendAt}=run.accounting;
    if(trendAt===null)return run;
    let {rawBytes,bucketBytes}=run.accounting;
    const dropped={...run.dropped};
    const coarseBefore=trendAt-fineWindowMs;
    const coarseEnough=bucket=>bucket.resolutionMs===fineResolutionMs&&
      aligned(run,bucket.at,coarseResolutionMs)+coarseResolutionMs<=coarseBefore;
    const buckets=run.trendBuckets.filter(bucket=>!coarseEnough(bucket));
    for(const bucket of run.trendBuckets){
      if(coarseEnough(bucket)){
        bucketBytes+=mergeBucket(buckets,{...bucket,at:aligned(run,bucket.at,coarseResolutionMs),
          resolutionMs:coarseResolutionMs})-recordSize(bucket);
      }
    }
    const fold=point=>{
      const coarseStart=aligned(run,point.at,coarseResolutionMs);
      const pressureStart=aligned(run,point.at,pressureResolutionMs);
      const pressure=buckets.some(bucket=>bucket.at===pressureStart&&bucket.resolutionMs===pressureResolutionMs);
      const coarse=coarseStart+coarseResolutionMs<=coarseBefore||
        buckets.some(bucket=>bucket.at===coarseStart&&bucket.resolutionMs===coarseResolutionMs);
      const width=pressure?pressureResolutionMs:coarse?coarseResolutionMs:fineResolutionMs;
      const at=aligned(run,point.at,width);
      bucketBytes+=mergeBucket(buckets,sampleBucket(point,at,width));
      rawBytes-=recordSize(point);
      if(point.anchor)dropped.foldedAnchors++;
      if(point.boundary)dropped.foldedBoundaries++;
    };
    const trends=run.trends.filter(point=>{
      if(point.at>=trendAt-rawWindowMs||point.anchor||point.boundary)return true;
      fold(point);
      return false;
    });
    const rawOverBudget=()=>trends.length>limits.maxTrends||rawBytes>limits.maxTrendBytes/2;
    while(rawOverBudget()){
      const agedAnchor=trends.findIndex(point=>point.at<trendAt-rawWindowMs&&!point.boundary);
      const agedBoundary=trends.findIndex(point=>point.at<trendAt-rawWindowMs);
      const unprotected=trends.findIndex(point=>!point.boundary&&!point.anchor);
      const index=[agedAnchor,agedBoundary,unprotected,0].find(candidate=>candidate>=0);
      fold(trends.splice(index,1)[0]);
    }
    while(buckets.length>limits.maxBuckets||rawBytes+bucketBytes>limits.maxTrendBytes){
      const reduction=coarsenUnderPressure(run,buckets,trendAt-rawWindowMs);
      if(reduction!==null){
        bucketBytes+=reduction;
        continue;
      }
      const oldest=buckets.reduce((index,bucket,i)=>bucket.at<buckets[index].at?i:index,0);
      const [removed]=buckets.splice(oldest,1);
      bucketBytes-=recordSize(removed);
      dropped.trends+=removed.count;
      dropped.buckets++;
    }
    return {...run,trends,trendBuckets:buckets,dropped,accounting:{...run.accounting,rawBytes,bucketBytes}};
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
    return id(eventKey)&&((run?.receipts??[]).includes(eventKey)||(run?.connectionReceipts??[]).includes(eventKey));
  }

  function appendEvent(run,raw){
    if(!isRun(run)||!raw||!isTime(raw.registeredAt)||raw.registeredAt<run.startedAt||
      !categories.includes(raw.category)||!kinds.includes(raw.kind)||!roles.includes(raw.role)||
      (run.endedAt!==null&&raw.kind!=='note'&&raw.category!=='logbook')||
      (raw.category==='logbook'&&(raw.kind!=='observed'||raw.source!=='logbook'||
        !['observer','regia'].includes(raw.role)||!['observation','correction','link'].includes(raw.type)))||
      typeof raw.type!=='string'||!token.test(raw.type)||typeof raw.source!=='string'||!token.test(raw.source)||
      (raw.eventKey!==undefined&&(!id(raw.eventKey)||hasEventKey(run,raw.eventKey))))return run;
    const note=raw.note===undefined?null:cleanNote(raw.note);
    if((raw.note!==undefined||raw.kind==='note')&&!note)return run;
    const {registeredAt,category,type,kind,source,role,eventKey}=raw;
    if(note&&(note.observedAt<run.startedAt||note.observedAt>Math.min(run.endedAt??registeredAt,registeredAt)))return run;
    const simulatedAt=simTime(raw.simulatedAt);
    run=prepare(run);
    const {session,generation,nextSequence:sequence}=run;
    const event={id:generation+':'+sequence,session,generation,sequence,
      registeredAt,simulatedAt,category,type,kind,source,role,data:cleanData(raw.data),
      ...(eventKey&&kind==='accepted'&&{operationId:eventKey}),...(note?{note}:{})};
    const shock=type==='shock'||type==='defibrillation';
    const totals={
      acceptedShocks:run.totals.acceptedShocks+Number(shock&&kind==='accepted'&&category==='resuscitation'),
      observedShocks:run.totals.observedShocks+Number(shock&&kind==='observed'&&(category==='devices'||category==='resuscitation'))
    };
    const connectionKey=eventKey&&source==='connection';
    const receipts=eventKey&&!connectionKey?[...run.receipts.slice(1-limits.maxReceipts),eventKey]:run.receipts;
    const connectionReceipts=connectionKey?[...(run.connectionReceipts??[]).slice(-31),eventKey]:run.connectionReceipts;
    return retainEvent({...run,updatedAt:Math.max(run.updatedAt,registeredAt),nextSequence:sequence+1,
      simulatedSeconds:laterSimTime(run.simulatedSeconds,simulatedAt),receipts,...(connectionReceipts&&{connectionReceipts}),totals},event);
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
    run=prepare(run);
    const {at,stream,deviceId}=raw;
    const {anchorAt}=run.accounting;
    let {devices,rawBytes}=run.accounting;
    if(stream==='device'&&!devices.includes(deviceId)){
      if(devices.length>=limits.maxDevices)return run;
      devices=[...devices,deviceId];
    }
    const simulatedAt=simTime(raw.simulatedAt);
    const trend={at,simulatedAt,stream,...(stream==='device'?{deviceId}:{}),values};
    const trends=run.trends.slice();
    const previousIndex=trends.findLastIndex(point=>sameSeries(point,trend));
    const previous=trends[previousIndex];
    if(anchorAt!==null&&at>=anchorAt&&at-anchorAt<=sampling.anchorWindowMs&&(!previous||previous.at<anchorAt))trend.anchor=true;
    if(raw.boundary===true||(previous&&Object.keys(bounds).some(field=>
      Number.isFinite(previous.values[field])!==Number.isFinite(values[field])))){
      trend.boundary=true;
      if(previous&&!previous.boundary){
        trends[previousIndex]={...previous,boundary:true};
        rawBytes+=recordSize(trends[previousIndex])-recordSize(previous);
      }
    }
    trends.push(trend);
    const series=seriesKey(trend);
    return compactTrends({...run,updatedAt:Math.max(run.updatedAt,at),
      simulatedSeconds:laterSimTime(run.simulatedSeconds,simulatedAt),trends,accounting:{...run.accounting,
        trendAt:Math.max(run.accounting.trendAt??0,at),devices,rawBytes:rawBytes+recordSize(trend),
        lastBySeries:{...run.accounting.lastBySeries,[series]:Math.max(lastTrendAt(run,stream,deviceId)??0,at)}}});
  }

  function lastTrendAt(run,stream,deviceId){
    if(run.accounting?.lastBySeries)return run.accounting.lastBySeries[seriesKey({stream,deviceId})]??null;
    const isStream=point=>point.stream===stream&&point.deviceId===deviceId;
    return (run.trendBuckets??[]).reduce((at,bucket)=>isStream(bucket)?Math.max(at??0,bucket.lastAt):at,
      run.trends.findLast(isStream)?.at??null);
  }

  function endRun(run,endedAt){
    if(!isRun(run)||run.endedAt!==null||!isTime(endedAt)||endedAt<run.startedAt)return run;
    const ended=setResuscitation(run,null,{registeredAt:endedAt});
    return {...ended,endedAt,updatedAt:Math.max(ended.updatedAt,endedAt)};
  }

  function setConclusion(run,raw,registeredAt){
    if(!isRun(run)||!isTime(registeredAt)||registeredAt<run.startedAt||typeof raw!=='string')return run;
    const text=trimmed(raw,limits.maxConclusionLength);
    const conclusion=text?{text,registeredAt}:null;
    return {...run,updatedAt:Math.max(run.updatedAt,registeredAt),conclusion};
  }

  function setObjectives(run,raw,registeredAt){
    if(!isRun(run)||!isTime(registeredAt)||registeredAt<run.startedAt||typeof raw!=='string')return run;
    const text=trimmed(raw,limits.maxObjectivesLength).trim();
    const objectives=text?{text,registeredAt}:null;
    return {...run,updatedAt:Math.max(run.updatedAt,registeredAt),objectives};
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
      return {...run,resuscitation:{...model,episodes,cursor:null}};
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
    return {...run,resuscitation:{episodes,archived,droppedEpisodes,cursor:{...cursor,phase,compressing}}};
  }

  function logbookGroups(run){
    if(!isRun(run))return [];
    const observations=new Map();
    const official=new Set();
    for(const row of run.events){
      const {id,category,type,kind,role,registeredAt,data}=row;
      if(category!=='logbook'){
        if(kind==='accepted'||kind==='observed')official.add(id);
        continue;
      }
      if(type==='observation'){
        const {event,observedAt,actorId}=data;
        if(event)observations.set(id,{id,revision:id,kind:'observed',source:'logbook',role,actorId,
          registeredAt,updatedAt:registeredAt,observedAt,event,original:{event,observedAt},trail:[],related:null});
        continue;
      }
      const entry=observations.get(data.target);
      if(!entry||entry.revision!==data.expected)continue;
      entry.revision=id;
      entry.updatedAt=registeredAt;
      if(type==='correction'){
        const {event,observedAt}=data;
        entry.event=event;
        entry.observedAt=observedAt;
        entry.related=null;
        entry.trail.push({id,type,role,registeredAt,event,observedAt});
      }else if(type==='link'){
        entry.related=data.related;
        entry.trail.push({id,type,role,registeredAt,related:data.related});
      }
    }
    return [...observations.values()].map(entry=>({...entry,confirmed:official.has(entry.related)}));
  }

  const actionEvent=(category,action)=>({category,action});
  const logbookResuscitation={cpr:actionEvent('cpr','start'),'stop-cpr':actionEvent('cpr','stop'),
    analysis:actionEvent('rhythm','check'),rhythm:actionEvent('rhythm','adjust'),shock:actionEvent('defibrillation','shock'),
    rosc:actionEvent('assessment','rosc'),pace:actionEvent('procedure','perform')};
  const logbookDiagnostics={sample:actionEvent('diagnostics','sample'),publish:actionEvent('diagnostics','result'),
    ecg12:actionEvent('diagnostics','perform'),spot:actionEvent('diagnostics','check')};

  function logbookEvent({category,type,data,kind}){
    if(!['accepted','observed'].includes(kind))return null;
    if(category==='resuscitation')return Object.hasOwn(logbookResuscitation,type)?logbookResuscitation[type]:null;
    if(category==='diagnostics')return Object.hasOwn(logbookDiagnostics,type)?logbookDiagnostics[type]:null;
    if(category==='therapy'&&['dose','start','rate','stop'].includes(type)){
      return {...(type==='dose'?actionEvent('medication','administer'):actionEvent('infusion',type==='rate'?'adjust':type)),
        ...(typeof data.drug==='string'&&{medication:data.drug}),...(Number.isFinite(data.dose)&&{dose:data.dose}),
        ...(typeof data.unit==='string'&&{unit:data.unit}),...(typeof data.route==='string'&&{route:data.route})};
    }
    if(category==='respiration'){
      if(type==='ventilator')return actionEvent('ventilation','adjust');
      if(type==='capnography')return actionEvent('diagnostics',data.on?'start':'stop');
      if(type!=='airway')return null;
      const {settings}=data;
      if(typeof settings?.bagging==='boolean')return actionEvent('ventilation',settings.bagging?'start':'stop');
      if(Number.isFinite(settings?.fio2))return actionEvent('oxygen',settings.fio2===0.21?'stop':'adjust');
      if(typeof settings?.airwayObstructed==='boolean')return actionEvent('airway','adjust');
    }
    return null;
  }

  function logbookSource(row){
    if(!row)return null;
    const event=logbookEvent(row);
    if(!event)return null;
    const {id,kind,role,source,registeredAt}=row;
    return {id,kind,role,source,registeredAt,observedAt:registeredAt,event:{...event}};
  }

  const sameText=(a,b)=>a.normalize('NFKC').toLowerCase()===b.normalize('NFKC').toLowerCase();
  const logbookMatchWindowMs=15_000;

  function logbookMatches(observation,official){
    const a=observation.event,b=official.event;
    if(a.category!==b.category||!a.action||a.action!==b.action||
      Math.abs(observation.observedAt-official.observedAt)>logbookMatchWindowMs)return false;
    if(['medication','infusion'].includes(a.category)&&
      (!a.medication||!b.medication||!sameText(a.medication,b.medication)))return false;
    for(const field of ['unit','route'])if(a[field]&&b[field]&&!sameText(a[field],b[field]))return false;
    return a.dose===undefined||b.dose===undefined||a.dose===b.dose;
  }

  function logbookCandidates(run,groups=logbookGroups(run),sources){
    if(!isRun(run))return new Map();
    const official=sources??run.events.map(logbookSource).filter(Boolean);
    return new Map(groups.map(entry=>[entry.id,official.filter(row=>logbookMatches(entry,row)).sort((a,b)=>
      Math.abs(entry.observedAt-a.observedAt)-Math.abs(entry.observedAt-b.observedAt)).slice(0,5).map(row=>row.id)]));
  }

  function summary(run){
    if(!isRun(run))return null;
    const {session,generation,scenario,startedAt,endedAt,updatedAt,simulatedSeconds}=run;
    const eventCount=run.events.filter(event=>event.category!=='logbook').length+
      logbookGroups(run).filter(entry=>!entry.confirmed).length;
    return {session,generation,scenario,startedAt,endedAt,updatedAt,simulatedSeconds,
      durationSeconds:((endedAt??updatedAt)-startedAt)/1000,eventCount,trendCount:run.trends.length,
      trendBucketCount:run.trendBuckets?.length??0,dropped:losses(run)};
  }

  function retention(run){
    if(!isRun(run))return null;
    const bins=run.trendBuckets??[];
    return {policyVersion:2,losses:losses(run),
      aggregatedEvents:run.events.reduce((sum,event)=>sum+(event.aggregate?.count??1)-1,0),
      rawTrendPoints:run.trends.length,compactedTrendPoints:bins.reduce((sum,bucket)=>sum+bucket.count,0),
      trendResolutionsMs:[...new Set(bins.map(bucket=>bucket.resolutionMs))].sort((a,b)=>a-b),nativeIntervalsMs};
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
    const {receipts,connectionReceipts,accounting,resuscitation:{cursor,...resuscitation},...visible}=run;
    return {...visible,resuscitation,dropped:losses(run),trendBuckets:run.trendBuckets??[],objectives:run.objectives??null};
  }

  function report(run){
    if(!isRun(run))return null;
    const {events,trends,conclusion,objectives}=run;
    return {version:1,kind:'simtact-simulation-report',purpose:'simulation',simulation:true,
      summary:summary(run),metrics:metrics(run),events,trends,trendBuckets:run.trendBuckets??[],retention:retention(run),
      interventions:events.filter(event=>['resuscitation','therapy','respiration','disease'].includes(event.category)),
      diagnostics:events.filter(event=>event.category==='diagnostics'),
      observations:events.filter(event=>event.kind==='note'||event.category==='logbook'),conclusion:conclusion??null,
      objectives:objectives??null};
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
      'simulated_seconds','category','type','kind','source','role','data_json','observation_at_utc','crm_category','tone','note',
      'aggregate_count','aggregate_first_at_utc','aggregate_first_sequence'];
    const encode=row=>row.map(csvCell).join(',');
    const rows=run.events.map(event=>[
      'SIMTACT simulation',run.version,event.session,event.generation,event.id,event.sequence,
      new Date(event.registeredAt).toISOString(),event.simulatedAt,event.category,event.type,event.kind,event.source,event.role,
      JSON.stringify(event.data),observationDate(event),
      event.note?.category??(event.category==='logbook'?event.data.event?.crmCategory:undefined),
      event.note?.tone??(event.category==='logbook'?event.data.event?.tone:undefined),
      event.note?.text??(event.category==='logbook'?event.data.event?.text:undefined),event.aggregate?.count,
      event.aggregate?new Date(event.aggregate.firstAt).toISOString():null,event.aggregate?.firstSequence
    ]);
    rows.push(['SIMTACT simulation',run.version,run.session,run.generation,null,null,null,null,
      'retention','coverage','report','server','system',JSON.stringify(retention(run)),...Array(7).fill(null)]);
    return [fields.join(','),...rows.map(encode)].join('\r\n')+'\r\n';
  }

  function observationDate(event){
    const at=event.note?.observedAt??(event.category==='logbook'?event.data.observedAt:undefined);
    return isTime(at)?new Date(at).toISOString():null;
  }

  root.SimtactEvents=Object.freeze({
    limits,sampling,nativeIntervalsMs,categories,crmCategories,tones,streams,units,createRun,cleanNote,validNote:raw=>!!cleanNote(raw),
    hasEventKey,appendEvent,appendTrend,lastTrendAt,endRun,setConclusion,setObjectives,setResuscitation,
    summary,retention,metrics,logbookGroups,logbookSource,logbookMatches,logbookCandidates,viewRun,report,eventsCsv
  });
})(globalThis);
