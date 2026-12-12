import '../public/event-core.js';
import '../public/ecg-report.js';
import {captureSessionEvents,historyScenario,monitorValues,physiologyValues,projectionValues,
  simulatedTime} from './history-capture.js';
import {scenarioVitals} from './session-scenario.js';

import {historyIndexKey as indexKey,readHistoryRun,removeHistoryRun,storeHistoryRun,
  validateHistoryIndex,versionedHistoryIndex} from './history-storage.js';
import {appendLogbook,isLogbookRequest,logbookView,validLogbookActor,validLogbookRequest} from './observer-history.js';

const events=globalThis.SimtactEvents;

const {canonical:canonicalInterval,projection:projectionInterval,device:deviceInterval}=events.nativeIntervalsMs;
const idPattern=/^[A-Za-z0-9_-]{1,64}$/;
const validId=value=>typeof value==='string'&&idPattern.test(value);
const ecgIdPattern=/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const failure=reason=>({reason});

function lifecycle(type,state,reason) {
  return {category:'scenario',type,kind:'accepted',role:'regia',source:'session',
    data:{...historyScenario(state),phase:state?.phaseIdx??0,...(reason&&{reason})}};
}

function due(previous,now,interval) {
  return previous===null||now-previous>=interval;
}

export class SessionHistory {
  constructor(storage,session) {
    this.storage=storage;
    this.session=session;
    this.index=null;
    this.activeRun=null;
  }

  async loadIndex() {
    this.index??=validateHistoryIndex((await this.storage.get(indexKey))??{active:null,runs:[],receipts:[]});
    return this.index;
  }

  async loadStoredRun(generation) {
    if (this.activeRun?.run.generation===generation) return this.activeRun;
    const stored=await readHistoryRun(this.storage,generation);
    if (generation===this.index?.active) this.activeRun=stored;
    return stored;
  }

  async loadRun(generation) {
    return generation ? (await this.loadStoredRun(generation)).run : null;
  }

  async checkStorage() {
    if (this.storageChecked) return;
    const index=await this.loadIndex();
    for (const {generation} of index.runs) await this.loadStoredRun(generation);
    this.storageChecked=true;
  }

  async changes(now) {
    await this.checkStorage();
    const index=await this.loadIndex();
    const expired=index.runs.filter(run=>run.endedAt!==null&&now-run.endedAt>=events.limits.maxAgeMs);
    return {
      index:{...index,runs:index.runs.filter(run=>!expired.includes(run))},
      changed:expired.length>0,removed:expired.map(summary=>summary.generation),writes:new Map(),recent:false
    };
  }

  addRun(change,run) {
    change.writes.set(run.generation,run);
    const metadata=events.summary(run);
    const index=change.index.runs.findIndex(item=>item.generation===run.generation);
    if (index<0) change.index.runs.unshift(metadata);
    else change.index.runs[index]=metadata;
    change.changed=true;
  }

  updateRun(change,run,previous) {
    if (run===previous) return;
    this.addRun(change,run);
    change.recent ||= run.nextSequence!==previous?.nextSequence;
  }

  append(run,event,state,now) {
    return events.appendEvent(run,{...event,registeredAt:now,simulatedAt:simulatedTime(state)});
  }

  create(change,state,now,type,observed=false) {
    const generation=state.scenario?.generation??crypto.randomUUID();
    let run=events.createRun({session:this.session,generation,scenario:historyScenario(state),startedAt:now});
    const start=lifecycle(type,state);
    if (observed) Object.assign(start,{kind:'observed',role:'system',source:'telemetry'});
    run=this.append(run,start,state,now);
    change.index.active=generation;
    this.updateRun(change,run,null);
    return run;
  }

  close(change,run,state,now,reason) {
    const simulatedAt=simulatedTime(state);
    const values=physiologyValues(state);
    const sampled=events.appendTrend(run,{at:now,simulatedAt,stream:'canonical',values});
    const measured=state?.resus ? events.setResuscitation(sampled,state.resus,{registeredAt:now,simulatedAt}) : sampled;
    const ended=events.endRun(this.append(measured,lifecycle('end',state,reason),state,now),now);
    change.index.active=null;
    this.updateRun(change,ended,run);
  }

  async stateChange(before,after,cause,now) {
    const change=await this.changes(now);
    let run=await this.loadRun(change.index.active);
    const restart=!!after.caseId && after.caseId===before?.caseId &&
      after.patientRevision!==before?.patientRevision;
    const newCase=!!after.caseId && (restart || after.caseId!==before?.caseId ||
      after.scenario?.generation!==before?.scenario?.generation);
    const restarted=restart||cause.command?.type==='restart';
    const explicitEnd=cause.type==='scenario'&&cause.command.type==='end';
    const legacyEnd=!!before?.caseId&&!after.caseId;
    const end=explicitEnd||legacyEnd;
    if (!end && (newCase || !run && !['hemo-tick','timeout','disconnect','ventilator'].includes(cause.type)) &&
        change.index.runs.length>=events.limits.maxRuns) {
      throw Object.assign(new Error('history-capacity'),{code:'history-capacity'});
    }
    if (run&&(newCase||end)) {
      this.close(change,run,before,now,newCase ? restarted?'restart':'switch' : 'completed');
      run=null;
    }
    if (end) return change;
    if (!run) {
      if (['hemo-tick','timeout','disconnect','ventilator'].includes(cause.type)&&!newCase) return change;
      run=this.create(change,after,now,restarted?'restart':'start');
    }
    const previous=run;
    const captured=captureSessionEvents(restart ? null : before,after,cause,run);
    for (const event of captured) run=this.append(run,event,after,now);
    const elapsed=simulatedTime(after);
    const significant=captured.some(event=>['resuscitation','vitals','scenario','therapy','diagnostics','disease'].includes(event.category));
    const canonical=due(events.lastTrendAt(run,'canonical'),now,canonicalInterval);
    if (canonical||significant||newCase) {
      const values=physiologyValues(after);
      if (Object.keys(values).length) run=events.appendTrend(run,{at:now,simulatedAt:elapsed,stream:'canonical',values});
    }
    const projected=projectionValues(after);
    if (projected&&(significant||due(events.lastTrendAt(run,'projection'),now,projectionInterval))) {
      run=events.appendTrend(run,{at:now,simulatedAt:elapsed,stream:'projection',values:projected});
    } else if (!projected&&before?.scenario?.override) {
      const values=Object.fromEntries(Object.keys(projectionValues(before)??{}).map(key=>[key,null]));
      run=events.appendTrend(run,{at:now,simulatedAt:elapsed,stream:'projection',values,boundary:true});
    }
    if ((before?.resus||after.resus)&&(canonical||significant||cause.type==='resus'||cause.type==='disconnect')) {
      run=events.setResuscitation(run,after.resus,{registeredAt:now,simulatedAt:elapsed});
    }
    this.updateRun(change,run,previous);
    return change;
  }

  async observation(state,event,now,device) {
    const change=await this.changes(now);
    let run=await this.loadRun(change.index.active);
    const observations=Array.isArray(event)?event:[event];
    if (!run&&state&&change.index.runs.length===0&&(device||observations.some(item=>item&&item.source!=='connection'))) {
      run=this.create(change,state,now,'start',true);
    }
    if (!run) return change;
    const previous=run;
    for (const captured of observations) {
      if (!captured) continue;
      const appended=this.append(run,captured,state,now);
      const id=captured.data.deviceId;
      if (appended!==run && captured.type==='disconnected' && captured.role==='monitor' &&
          id && events.lastTrendAt(run,'device',id)!==null) {
        run=events.appendTrend(appended,{at:now,simulatedAt:simulatedTime(state),stream:'device',deviceId:id,
          values:monitorValues(null),boundary:true});
      } else run=appended;
    }
    if (device) {
      const {id,snapshot}=device;
      if (due(events.lastTrendAt(run,'device',id),now,deviceInterval)) {
        run=events.appendTrend(run,{at:now,simulatedAt:simulatedTime(state),stream:'device',deviceId:id,values:monitorValues(snapshot)});
      }
    }
    this.updateRun(change,run,previous);
    return change;
  }

  async commit(change,additional={}) {
    const values={...additional};
    const removed=[];
    const previousIds=new Set(this.index.runs.map(run=>run.generation));
    let active=this.activeRun?.run.generation===change.index.active ? this.activeRun : null;
    if (change.changed) {
      values[indexKey]=versionedHistoryIndex(change.index);
      for (const [generation,run] of change.writes) {
        const previous=previousIds.has(generation) ? await this.loadStoredRun(generation) : null;
        const saved=storeHistoryRun(values,removed,run,previous);
        if (generation===change.index.active) active=saved;
      }
      for (const generation of change.removed) {
        removeHistoryRun(removed,generation,await this.loadStoredRun(generation));
      }
    }
    if (removed.length) {
      await this.storage.transaction(async tx=>{
        // KV puts accept at most 128 entries per call. Keep all batches in one transaction.
        const entries=Object.entries(values);
        for (let start=0; start<entries.length; start+=128) {
          await tx.put(Object.fromEntries(entries.slice(start,start+128)));
        }
        for (let start=0; start<removed.length; start+=128) await tx.delete(removed.slice(start,start+128));
      });
    } else if (Object.keys(values).length) await this.storage.put(values);
    this.index=change.index;
    this.activeRun=active;
    if (!change.recent) return null;
    const current=await this.loadRun(change.index.active);
    return {active:change.index.active,events:(current?.events??[]).slice(-8)};
  }

  alarmAt(fallback) {
    return this.index?.runs.reduce((deadline,run)=>run.endedAt===null?deadline:
      Math.min(deadline,run.endedAt+events.limits.maxAgeMs),fallback)??fallback;
  }

  async expire(now) {
    await this.commit(await this.changes(now));
  }

  async hasOperation(eventKey) {
    const index=await this.loadIndex();
    return events.hasEventKey(await this.loadRun(index.active),eventKey);
  }

  async logbook(action,now,actor) {
    const id=validId(action?.id)?action.id:null;
    if(!validLogbookActor(actor))return {id,...failure('forbidden')};
    if(!validLogbookRequest(action))return {id,...failure('invalid')};
    const change=await this.changes(now);
    const generation=change.index.active??change.index.runs[0]?.generation;
    const run=await this.loadRun(generation);
    if(action.type==='log-get'){
      await this.commit(change);
      return logbookView(id,run,now,actor);
    }
    if(!run)return {id,...failure('not-found')};
    if(action.generation!==generation)return {id,...failure('stale')};
    // Keep retries separate from the receipts for regia and device commands.
    const receipt=[generation,actor.role,actor.id,id].join(':');
    const receipts=change.index.logbookReceipts??[];
    if(receipts.includes(receipt))return logbookView(id,run,now,actor);
    const mutation=appendLogbook(run,action,now,actor);
    if(mutation.reason)return {id,...mutation};
    if(mutation.run===run)return logbookView(id,run,now,actor);
    this.updateRun(change,mutation.run,run);
    change.index.logbookReceipts=[...receipts.slice(1-events.limits.maxReceipts),receipt];
    const recent=await this.commit(change);
    return {...logbookView(id,mutation.run,now,actor),recent,logbookChanged:true};
  }

  async examEcg(change,run,state,now,id) {
    if(run.endedAt!==null)return {id,...failure('not-found')};
    const eventKey='exam-ecg:'+id;
    const previous=run.events.find(event=>event.operationId===eventKey);
    const response={id,type:'exam-ecg',generation:run.generation};
    if(previous)return {...response,ecg:previous.data.ecg};
    if(events.hasEventKey(run,eventKey))return {id,...failure('not-found')};
    const patient=scenarioVitals(state);
    if(!patient||patient.leadsOff)return {id,...failure('unavailable')};
    const ecg=globalThis.SimtactEcgReport.cleanSample({rhythm:patient.rhythm,isch:patient.isch??'',
      hr:Math.round(patient.hr),pacerSpikes:patient.pacerSpikes===true,sampledDate:now});
    if(!ecg)return {id,...failure('unavailable')};
    const captured=this.append(run,{category:'diagnostics',type:'ecg12',kind:'accepted',role:'regia',source:'diagnostics',
      data:{ecgId:id,ecg},eventKey},state,now);
    if(!captured.events.some(event=>event.operationId===eventKey))return {id,...failure('history-capacity')};
    this.updateRun(change,captured,run);
    const recent=await this.commit(change);
    return {...response,ecg,recent};
  }

  async request(action,state,clock,now,actor) {
    const id=validId(action?.id)?action.id:null;
    if(isLogbookRequest(action))return this.logbook(action,now,actor);
    if(actor&&actor.role!=='regia')return {id,...failure('forbidden')};
    const type=action?.type;
    const allowed={list:[],get:['generation'],note:['generation','category','tone','text','observedAt'],
      conclusion:['generation','text'],objectives:['generation','text'],delete:['generation'],finish:['generation'],'exam-ecg':[]};
    if (typeof type!=='string'||!Object.hasOwn(allowed,type)||
      !Object.keys(action).every(key=>key==='type'||key==='id'||allowed[type].includes(key))||
      (action.id!==undefined&&!id)||(action.generation!==undefined&&!validId(action.generation))||
      (type==='exam-ecg'&&(!id||!ecgIdPattern.test(id)))) {
      return {id,...failure('invalid')};
    }
    const change=await this.changes(now);
    if (type==='list') {
      await this.commit(change);
      return {id,type:'list',active:change.index.active,runs:change.index.runs,capacity:events.limits.maxRuns};
    }
    const mutating=type!=='get';
    if (mutating&&!id) return {id,...failure('invalid')};
    const receipt=mutating&&type!=='exam-ecg'&&change.index.receipts.find(item=>item.id===id);
    if (receipt) return {id,type:'ack',generation:receipt.generation};
    const generation=action.generation??change.index.active;
    if (!change.index.runs.some(run=>run.generation===generation)) return {id,...failure('not-found')};
    const existing=await this.loadRun(generation);
    if (!existing) return {id,...failure('not-found')};
    if (type==='exam-ecg') return this.examEcg(change,existing,state,now,id);
    if (type==='get') {
      await this.commit(change);
      return {id,type:'run',run:events.viewRun(existing)};
    }
    let run=existing;
    if (type==='finish') {
      if (existing.endedAt!==null||existing.scenario.mode!=='manual'||clock) return {id,...failure('active')};
      this.close(change,run,state,now,'completed');
    } else if (type==='delete') {
      if (existing.endedAt===null) return {id,...failure('active')};
      change.index.runs=change.index.runs.filter(item=>item.generation!==generation);
      change.removed.push(generation);
    } else if (type==='conclusion'||type==='objectives') {
      const max=type==='objectives'?events.limits.maxObjectivesLength:events.limits.maxConclusionLength;
      if (typeof action.text!=='string'||[...action.text].length>max) return {id,...failure('invalid')};
      run=type==='objectives'?events.setObjectives(run,action.text,now):events.setConclusion(run,action.text,now);
    } else {
      const {category,tone,text}=action;
      if (typeof text!=='string'||[...text].length>events.limits.maxNoteLength) return {id,...failure('invalid')};
      const latest=existing.endedAt??now;
      const observedAt=action.observedAt??latest;
      if (!Number.isSafeInteger(observedAt)||observedAt<existing.startedAt||observedAt>latest) return {id,...failure('invalid-time')};
      const note=events.cleanNote({category,tone,text,observedAt});
      if (!note) return {id,...failure('invalid')};
      run=events.appendEvent(run,{registeredAt:now,simulatedAt:generation===change.index.active?simulatedTime(state):null,
        category:'crm',type:'observation',kind:'note',source:'regia',role:'regia',note,data:{},eventKey:'note:'+id});
    }
    this.updateRun(change,run,existing);
    change.index.receipts=[...change.index.receipts.slice(-95),{id,generation}];
    change.changed=true;
    const recent=await this.commit(change);
    return {id,type:'ack',generation,recent};
  }
}
