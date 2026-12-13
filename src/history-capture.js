// Select a compact record from accepted session state and validated device input.
// The session remains the sole authority for the values and the simulation clock.
import '../public/respiratory-core.js';
import {scenarioVitals} from './session-scenario.js';

const vitalKeys=['hr','sys','dia','spo2','rr','etco2','temp10'];
const ventilatorKeys=['on','mode','fio2','f','peep','dpc','dps','vt','ie','pHi','plim','trig','pmv',
  'ph','th','tl','hf','ets','ramp','apnea','o2','man'];
const diagnosticKeys=['ph','paco2','pao2','hco3','baseExcess','sao2','lactate','hb','hct','anionGap'];
const chemistryKeys=['na','k','cl','ica','glucose'];
const monitorChannels=['hr','spo2','rr','etco2','temp','sys','dia','map'];
const thermalDelta={hr:3,sys:4,dia:4,spo2:2,rr:2,etco2:2,temp10:3};
const mediaId=/^m[0-9a-f]{24}$/;
const keyPattern=/^[A-Za-z0-9_.:-]{1,100}$/;
const resultOf=(object,keys)=>Object.fromEntries(keys.flatMap(key=>
  Object.hasOwn(object??{},key) ? [[key,object[key]]] : []));
const numeric=(object,keys)=>Object.fromEntries(keys.flatMap(key=>
  Number.isFinite(object?.[key]) ? [[key,object[key]]] : []));
const changed=(before,after)=>JSON.stringify(before)!==JSON.stringify(after);

function entry(category,type,data={},options={}) {
  const {kind='accepted',source='regia',role='regia',eventKey,note}=options;
  return {category,type,kind,source,role,data,...(eventKey&&{eventKey}),...(note&&{note})};
}

export function simulatedTime(state) {
  const time=state?.scenario?.elapsed ?? state?.metabolism?.elapsed ?? state?.therapy?.elapsed;
  if (Number.isFinite(time)) return time;
  const resus=state?.resus;
  if (!resus?.time) return null;
  return resus.time.noFlow+resus.time.lowFlow+(resus.phase==='rosc'?resus.elapsed:0);
}

export function historyScenario(state) {
  const caseId=state?.caseId;
  const definition=state?.scenarioPlan?.definition;
  return {id:typeof caseId==='string' && keyPattern.test(caseId) ? caseId : '',
    title:typeof definition?.titolo==='string' ? definition.titolo.slice(0,80) : '',
    mode:state?.scenario?.mode ?? (caseId?'legacy':'manual')};
}

export function physiologyValues(state) {
  if (!state) return {};
  const values=numeric(state,vitalKeys.slice(0,-1));
  if(globalThis.SimtactRespiratory.egaOnlyCO2(state))delete values.etco2;
  if (Number.isFinite(state.temp10)) values.temp=state.temp10/10;
  if (Number.isFinite(values.sys)&&Number.isFinite(values.dia)) values.map=values.dia+(values.sys-values.dia)/3;
  if (state.cardioPulmonary) {
    Object.assign(values,numeric(state.cardioPulmonary.gas,['paco2','pao2']));
    if (Number.isFinite(state.metabolism?.lactate?.arterial)) values.lactate=state.metabolism.lactate.arterial;
    if (Number.isFinite(state.metabolism?.acidBase?.ph)) values.ph=state.metabolism.acidBase.ph;
  }
  const co=state.resus?.perfusion?.spontaneous ?? state.hemoHandoff?.co ?? state.diseaseStatus?.co
    ?? state.cardioPulmonary?.perfusion;
  const perfusion=state.resus?.perfusion?.pulmonary ?? state.cardioPulmonary?.perfusion;
  if (Number.isFinite(co)) values.co=co;
  if (Number.isFinite(perfusion)) values.perfusion=perfusion;
  return values;
}

export function projectionValues(state) {
  const override=state?.scenario?.override;
  if (!override) return null;
  const shown=scenarioVitals(state);
  const keys=Object.keys(override.values);
  if (keys.includes('sys')||keys.includes('dia')) keys.push('sys','dia');
  const values=numeric(shown,keys);
  if (Number.isFinite(values.sys)&&Number.isFinite(values.dia)) values.map=values.dia+(values.sys-values.dia)/3;
  return values;
}

export function monitorValues(snapshot) {
  const values=Object.fromEntries(monitorChannels.map(key=>[key,snapshot?.values[key]??null]));
  if (!snapshot) return values;
  if (Number.isFinite(values.etco2)&&snapshot.config.co2Unit==='kPa') values.etco2*=7.50062;
  const pressure=snapshot.art && !snapshot.art.zeroing && ['s','d','m'].some(key=>Number.isFinite(snapshot.art[key])) ? snapshot.art
    : snapshot.nibp.phase==='idle'&&!snapshot.nibp.failed ? snapshot.nibp : null;
  for (const [source,key] of [['s','sys'],['d','dia'],['m','map']]) {
    if (Number.isFinite(pressure?.[source])) values[key]=pressure[source];
  }
  return values;
}

function deviceEntry(role,type,data,eventKey,category='devices') {
  return entry(category,type,data,{kind:'observed',source:'device',role,eventKey});
}

export function connectionEvent(role,type,connection,deviceId) {
  return entry('devices',type,{...(deviceId&&{deviceId})},
    {kind:'observed',source:'connection',role,eventKey:connection && type+':'+connection});
}

export function alarmEvent(deviceId,before,after) {
  const previous=new Map(before.map(({code,priority})=>[code,priority]));
  const entered=after.filter(({code,priority})=>previous.get(code)!==priority);
  const active=new Set(after.map(({code})=>code));
  const cleared=before.filter(({code})=>!active.has(code));
  return entered.length||cleared.length ? deviceEntry('monitor','transition',{deviceId,entered,cleared},undefined,'alarms') : null;
}

export function ventilatorEvent(before,after,source) {
  const oldSettings=resultOf(before,ventilatorKeys);
  const settings=resultOf(after,ventilatorKeys);
  return changed(oldSettings,settings) ? deviceEntry('vent','ventilator',{settings,source},undefined,'respiration') : null;
}

export function observedDeviceEvent(role,raw,deviceId) {
  if (role!=='monitor' || typeof raw?.id!=='string' || !keyPattern.test(raw.id)) return null;
  const id='evt:'+(deviceId?deviceId+':':'')+raw.id.slice(0,80);
  const address=deviceId?{deviceId}:{};
  switch (raw.k) {
    case 'shock':
      return Number.isFinite(raw.j)&&raw.j>0&&raw.j<=400&&typeof raw.sync==='boolean'
        ? deviceEntry(role,'shock',{...address,energyJ:raw.j,sync:raw.sync},id,'resuscitation') : null;
    case 'analisi':
      return ['shock','noshock'].includes(raw.esito)
        ? deviceEntry(role,'analysis',{...address,result:raw.esito},id,'resuscitation') : null;
    case 'pace':
      return ['start','update','stop','on','off'].includes(raw.kind)&& Number.isFinite(raw.rate)&&raw.rate>=0&&raw.rate<=300 &&
        Number.isFinite(raw.ma)&&raw.ma>=0&&raw.ma<=250
        ? deviceEntry(role,'pace',{...address,action:raw.kind,rate:raw.rate,currentMa:raw.ma},id,'resuscitation') : null;
    case 'co2':
      return typeof raw.on==='boolean' ? deviceEntry(role,'capnography',{...address,on:raw.on},id,'respiration') : null;
    case 'ecg12':
    case 'spot':
      return deviceEntry(role,raw.k,address,id,'diagnostics');
    default:
      return null;
  }
}

function resuscitationEvent(command,state,eventKey) {
  const resus=state.resus;
  const data={phase:resus?.phase??null,rhythm:state.rhythm,hr:state.hr,
    ...numeric(resus,['rate','depth','recoil','ventilation']),
    compressionFlow:resus?.perfusion?.compressions??null,spontaneousFlow:resus?.perfusion?.spontaneous??null,
    time:resus?.time??null};
  if (command.type==='shock'||command.type==='pace'||command.type==='rhythm') {
    data.electrical={rhythm:state.rhythm,hr:state.hr,capture:state.resusPacing?.electrical??null};
    data.mechanical={phase:resus?.phase??null,capture:state.resusPacing?.mechanical??null,
      spontaneousFlow:data.spontaneousFlow};
  }
  return entry('resuscitation',command.type,data,{source:'resuscitation',eventKey});
}

function therapeuticEvents(before,after,command) {
  const previous=before?.therapy?.journal??[];
  const current=after.therapy?.journal??[];
  const entries=command?.id ? current.filter(item=>item.id===command.id&&!previous.some(old=>old.id===item.id))
    : current.filter(item=>!previous.some(old=>old.id===item.id)).slice(0,6);
  return entries.map(item=>entry('therapy',item.type,{
    ...resultOf(item,['drug','dose','unit','route','infusionId','canonicalUnit','weight','automaticConduction']),
    ...(Number.isFinite(item.canonicalAmount)&&{canonicalDose:item.canonicalAmount}),
    ...(command?.id?{}:{initial:true})
  },{source:'therapy',eventKey:'therapy:'+item.id}));
}

function labEvents(before,after,cause) {
  const records=[];
  if (cause.type==='ega' && ['sample','supplement'].includes(cause.command.type)) {
    const sample=after.egaSamples?.find(item=>item.id===cause.command.id);
    const old=before?.egaSamples?.find(item=>item.id===cause.command.id);
    if (sample&&(cause.command.type==='sample'||changed(old?.manual,sample.manual))) records.push(entry('diagnostics',cause.command.type,
      {sampleId:sample.id,...resultOf(sample,['sampledAt','availableAt','samplingQuality','manual','source']),
        ...(cause.command.type==='supplement'&&{results:numeric(sample.results,diagnosticKeys)})},
      {source:'diagnostics',eventKey:cause.eventKey??(cause.command.type==='sample'?'sample:'+sample.id:undefined)}));
  }
  const previous=before?.egaSamples??[];
  for (const sample of after.egaSamples??[]) {
    if (sample.issuedDate===null || !Number.isFinite(sample.issuedDate) ||
        previous.some(item=>item.id===sample.id&&item.issuedDate!==null)) continue;
    records.push(entry('diagnostics','ready',{sampleId:sample.id,...resultOf(sample,
      ['sampledAt','availableAt','sampledDate','issuedDate','samplingQuality','fio2','source','sources']),
    results:numeric(sample.results,diagnosticKeys),manual:numeric(sample.manual,chemistryKeys),
      ...(sample.baseline&&{baseline:numeric(sample.baseline,chemistryKeys)})},
    {kind:sample.source&&sample.source!=='physiological'?'observed':'physiology',role:'system',source:'diagnostics',eventKey:'ready:'+sample.id}));
  }
  if ((before?.show?.n??null)===(after.show?.n??null)&&
      before?.show?.id===after.show?.id&&before?.show?.to===after.show?.to) return records;
  if (cause.command?.type==='publish' && before?.show?.to===after.show?.to &&
    !changed(before?.show?.report,after.show?.report)) return records;
  if (!after.show && before?.show) {
    records.push(entry('diagnostics','hide',{}, {source:'diagnostics'}));
  } else if (after.show?.report) {
    const {report,to}=after.show;
    records.push(entry('diagnostics','publish',{sampleId:report.id,audience:to,report},{
      source:'diagnostics',eventKey:cause.eventKey??('publish:'+report.id+':'+after.show.n)
    }));
  } else if (after.show?.ecg) {
    const {id,ecg,to,n}=after.show;
    records.push(entry('diagnostics','ecg12-publish',{ecgId:id,ecg,audience:to},
      {source:'diagnostics',eventKey:'ecg12-publish:'+id+':'+n}));
  } else if (typeof after.show?.id==='string'&&mediaId.test(after.show.id)) {
    records.push(entry('diagnostics','show',{mediaId:after.show.id,audience:after.show.to,
      authored:after.show.source==='scenario'},{source:'diagnostics',eventKey:'show:'+after.show.id+':'+after.show.n}));
  }
  return records;
}

function circulation(state) {
  const flow=state?.resus?.perfusion;
  if (!flow) return null;
  if (flow.compressions>0.05) return 'compressions';
  return flow.spontaneous>0.05 ? (state.resus.phase==='rosc'?'spontaneous':'residual') : 'none';
}

export function captureSessionEvents(before,after,cause,run) {
  const records=[];
  const command=cause.command??{};
  if (cause.type==='scenario' && !['start','restart','end'].includes(command.type)) {
    records.push(entry('scenario',command.type,{phase:after.phaseIdx,status:after.scenario?.status,
      lastAction:after.scenario?.lastAction},{source:'scenario',eventKey:'scenario:'+command.id}));
    if (command.type==='phase'&&before?.scenario?.status==='running'&&after.scenario?.status==='paused') {
      records.push(entry('scenario','pause',{reason:'phase'},{kind:'physiology',source:'clock',role:'system'}));
    }
  } else if (before?.caseId && before.caseId===after.caseId && before.phaseIdx!==after.phaseIdx && !after.scenario) {
    records.push(entry('scenario','phase',{phase:after.phaseIdx},{source:'legacy'}));
  }
  if (cause.type==='disconnect'||cause.type==='timeout') {
    records.push(entry('scenario','pause',{reason:cause.type},{kind:'physiology',source:'clock',role:'system'}));
  } else if (cause.type==='hemo-pause') {
    records.push(entry('scenario','pause',{}, {source:'clock'}));
  } else if (cause.type==='hemo-start') {
    records.push(entry('physiology',before?.hemo?.paused||before?.resus?'resume':'start',{}, {source:'clock'}));
  }
  if (cause.type==='hemo-tick'&&!before?.resus&&after.resus?.phase==='arrest') {
    const event=resuscitationEvent({type:'arrest'},after);
    records.push({...event,kind:'physiology',role:'system',source:'respiration'});
  }
  if (cause.type==='resus') {
    records.push(resuscitationEvent(command,after,cause.eventKey));
    if (command.type==='manual'&&before?.hemoRun&&!after.hemoRun) {
      records.push(entry('scenario','manual',{}, {source:'resuscitation'}));
    }
  }
  if (cause.type==='therapy') records.push(...therapeuticEvents(before,after,command));
  const prior=before?.cardioPulmonary?.plr, test=after.cardioPulmonary?.plr;
  if(test&&prior?.phase!==test.phase){
    const type={raise:'plr-start',return:'plr-stop',done:'plr-done'}[test.phase];
    const automatic=cause.type!=='therapy';
    records.push(entry('therapy',type,{
      ...numeric(test.current,['co','sv']),
      ...(test.peak&&{plrPeak:test.peak.co,plrSv:test.peak.sv,plrTime:test.peak.at}),
      ...(test.changed&&{plrChanged:true})
    },{eventKey:type+':'+test.id,...(automatic?{kind:'physiology',source:'clock',role:'system'}:{source:'therapy'})}));
  }else if(!test&&prior&&prior.phase!=='done'){
    records.push(entry('therapy','plr-cancel',{},{
      kind:'physiology',source:'clock',role:'system',eventKey:'plr-cancel:'+prior.id}));
  }
  if (['start','restart'].includes(command.type)&&cause.type==='scenario') {
    records.push(...therapeuticEvents(null,after));
  }
  const beforeDisease=before?.disease, currentDisease=after.disease;
  if (cause.type==='disease'||cause.type==='scenario') {
    const diseaseType=cause.type==='disease' ? (command.action?.type??command.type) : after.scenario?.lastAction?.type;
    if (diseaseType && (beforeDisease?.generation!==currentDisease?.generation||beforeDisease?.source!==currentDisease?.source)) {
      records.push(entry('disease',diseaseType,{profile:currentDisease?.config?.profile??beforeDisease?.config?.profile,
        remaining:currentDisease?.source??null},{source:'disease'}));
    }
  }
  if (cause.type==='airway'&&(changed(before?.airwaySettings,after.airwaySettings)||
      before?.metabolismSettings?.airwayObstructed!==after.metabolismSettings?.airwayObstructed)) {
    records.push(entry('respiration','airway',{settings:command.settings},{source:'airway'}));
  }
  if (cause.type==='ventilator'&&cause.event) records.push(cause.event);
  const beforeVentilation=before?.cardioPulmonary?.mechanics?.source;
  const ventilation=after.cardioPulmonary?.mechanics?.source;
  if (ventilation && ventilation!==beforeVentilation) {
    records.push(entry('respiration','source',{from:beforeVentilation??null,to:ventilation},
      {kind:'physiology',source:'respiration',role:'system'}));
  }
  const temporary=after.scenario?.override;
  if (changed(before?.scenario?.override??null,temporary??null)) {
    records.push(entry('vitals',temporary?'override-start':'override-end',
      temporary?{values:temporary.values,expiresAt:temporary.expiresAt}:{},
      {kind:'physiology',source:'projection',role:'system'}));
  }
  if (['edit','state'].includes(cause.type)&&before?.caseId===after.caseId&&before?.phaseIdx===after.phaseIdx) {
    const last=run.events.findLast(event=>event.category==='vitals'&&event.type==='manual');
    const values={};
    for (const key of vitalKeys) {
      if(key==="etco2"&&globalThis.SimtactRespiratory.egaOnlyCO2(after))continue;
      const old=last?.data?.values?.[key]??before?.[key];
      if (Object.hasOwn(command,key)&&Number.isFinite(after[key])&&Math.abs(after[key]-old)>=thermalDelta[key]) values[key]=after[key];
    }
    if (Object.hasOwn(command,'rhythm')&&before?.rhythm!==after.rhythm) values.rhythm=after.rhythm;
    const manual=before?.hemoRun && !after.hemoRun;
    if (manual) records.push(entry('scenario','manual',{}, {source:'vitals'}));
    if (Object.keys(values).length) records.push(entry('vitals','manual',{values},{source:'vitals'}));
  }
  if (cause.type==='hemo-edit') {
    const settings=resultOf(after.hemo,['inputs','reserve','reserves']);
    if (changed(resultOf(before?.hemo,['inputs','reserve','reserves']),settings)) {
      records.push(entry('physiology','settings',settings,{source:'hemodynamics'}));
    }
  }
  const beforeCirculation=circulation(before), currentCirculation=circulation(after);
  if (currentCirculation!==beforeCirculation) {
    records.push(entry('physiology','circulation',{from:beforeCirculation,to:currentCirculation},
      {kind:'physiology',source:'resuscitation',role:'system'}));
  }
  return [...records,...labEvents(before,after,cause)];
}
