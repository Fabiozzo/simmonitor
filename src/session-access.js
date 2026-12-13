import "../public/ecg-report.js";
import "../public/respiratory-core.js";

// Only fields required for the participant instruments cross the role boundary.
const monitorFields = [
  "isch","skin","dlay","pz","bed","rhythm","hr","spo2","sys","dia","rr","etco2","co2u","temp10",
  "co2On","artOn","spo2Bad","nibpFail","nibpOff","respOff","tempOff","pacerSpikes","fxK","fxN","vtPulse","leadsOff","probeOff",
  "alarmAudio","trend","nibpReq","silenceReq","pulseOxUsable","rev",
];
const ventilatorFields = ["pz","bed","rhythm","vtPulse","hr","spo2","sys","dia","rr","etco2",
  "lung","lC","lR","lShunt","lRecl","lVd","lVq","drive","hypo","vevt","vlink","rev"];
const settingFields = ["on","mode","ped","sex","h","fio2","f","peep","dpc","dps","vt","ie","pHi","plim","trig",
  "pmv","ph","th","tl","hf","ets","ramp","apnea","o2","man"];
const limits = {hrLo:[0,300],hrHi:[0,300],spo2Lo:[50,100],sysLo:[30,250],sysHi:[30,280],
  rrLo:[0,150],rrHi:[0,150]};
const trendFields = ["hr","spo2","rr","etco2","sys","dia"];
const editableFields=[...new Set([...monitorFields,...ventilatorFields,"caseId","phaseIdx","paceAuto","paceThr"])]
  .filter(key=>key!=="rev"&&key!=="pulseOxUsable");
const mediaId = /^m[0-9a-f]{24}$/;
const eventId = /^[A-Za-z0-9_.:-]{1,100}$/;
export const demoCredential = /^[0-9a-f]{64}$/;
export const roomCode = /^\d{4}$/;
export const liveProtocol = "simtact.v1";
export const historyGeneration = /^[A-Za-z0-9_-]{1,64}$/;
export const privateGuestRole = role=>role==="observer"||role==="presentation";

export function socketCredential(header,prefix) {
  const protocols=(header??"").split(",").map(value=>value.trim());
  const offered=protocols.filter(value=>value.startsWith(prefix));
  if (!protocols.includes(liveProtocol)||offered.length!==1) return null;
  const key=offered[0].slice(prefix.length);
  return demoCredential.test(key) ? key : null;
}

export function observerInviteCommand(data) {
  return data&&typeof data.id==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(data.id)&&
    (data.type==="create"||data.type==="revoke")&&Object.keys(data).every(key=>key==="id"||key==="type");
}

export function presentationInviteCommand(data) {
  return data&&typeof data.id==="string"&&historyGeneration.test(data.id)&&
    typeof data.generation==="string"&&historyGeneration.test(data.generation)&&
    ["create","revoke","status"].includes(data.type)&&
    Object.keys(data).every(key=>key==="id"||key==="type"||key==="generation");
}
export function demoAddressBucket(address) {
  if (typeof address!=='string') return 'local';
  const ip=address.trim().toLowerCase();
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every(part=>Number(part)<=255)) {
    return ip.split('.').map(Number).join('.');
  }
  if (!ip.includes(':')||!/^[a-f0-9:.]+$/.test(ip)) return 'local';
  try {
    const canonical=new URL('http://['+ip+']/').hostname.slice(1,-1);
    const [left,right]=canonical.split('::');
    const before=left?left.split(':'):[];
    const after=right?right.split(':'):[];
    const blocks=right===undefined?before:[...before,...Array(8-before.length-after.length).fill('0'),...after];
    if (blocks.slice(0,5).every(block=>block==='0')&&blocks[5]==='ffff') {
      const first=parseInt(blocks[6],16),second=parseInt(blocks[7],16);
      return [first>>>8,first&255,second>>>8,second&255].join('.');
    }
    return blocks.slice(0,4).join(':')+'::/64';
  } catch {
    return 'local';
  }
}


const flags = (object,keys) => Object.fromEntries(keys.flatMap(key =>
  ["number","boolean","string"].includes(typeof object?.[key]) ? [[key,object[key]]] : []));

const presentationCategories=["scenario","resuscitation","therapy","respiration","diagnostics","disease","logbook","crm"];
const presentationFields=["phase","status","reason","drug","dose","unit","canonicalDose","canonicalUnit","route","initial",
  "profile","rhythm","rate","energyJ","sync","capture","from","to","on","result","observedAt","target","expected","related"];
const logbookFields=["category","action","text","medication","dose","unit","route","crmCategory","tone"];

export function presentationView(run) {
  const {version,generation,scenario,startedAt,endedAt,updatedAt,simulatedSeconds,resuscitation,totals,dropped,
    conclusion,objectives}=run;
  const events=run.events.filter(event=>presentationCategories.includes(event.category)).map(event=>{
    const {id,sequence,registeredAt,simulatedAt,category,type,kind,role,source,note}=event;
    const data=flags(event.data,presentationFields);
    if (category==="respiration"&&type==="airway"&&event.data?.settings) {
      data.settings=flags(event.data.settings,["bagging","fio2","airwayObstructed"]);
    }
    if (category==="logbook") {
      if (event.data.event) data.event=flags(event.data.event,logbookFields);
      if (event.data.related===null) data.related=null;
    }
    return {id,sequence,registeredAt,simulatedAt,category,type,kind,role,source,data,...(note&&{note})};
  });
  return {version,session:generation,generation,scenario:flags(scenario,["title","mode"]),
    startedAt,endedAt,updatedAt,simulatedSeconds,events,trends:[],trendBuckets:[],resuscitation,totals,dropped,
    conclusion,objectives};
}

export function publishedFor(show, role) {
  const audience = role==="monitor" ? "monitor" : role==="screen" ? "schermo" : null;
  return audience && (show?.to===audience || show?.to==="tutti") ? show : null;
}

export function liveEdit(input) {
  const patch=flags(input,editableFields);
  for (const key of ["nibpOff","respOff","tempOff"]) if (typeof patch[key]!=="boolean") delete patch[key];
  if (typeof patch.bed==="string") patch.bed=patch.bed.slice(0,16);
  if (typeof patch.caseId==="string"&&patch.caseId!==""&&!/^[A-Za-z0-9_-]{1,40}$/.test(patch.caseId)) delete patch.caseId;
  if(input.startPatient===true && patch.caseId && patch.phaseIdx===0)patch.startPatient=true;
  for (const [key,fields] of [["lim",Object.keys(limits)],["trk",trendFields],["vent",settingFields],
    ["vAppl",["act","dHr","dSys"]]]) {
    const value=input[key];
    if (value===null&&key==="vent") patch[key]=null;
    else if (value&&typeof value==="object"&&!Array.isArray(value)) {
      patch[key]=flags(value,fields);
      if (key==="trk") for (const field of fields) if (value[field]===null) patch[key][field]=null;
    }
  }
  if (input.hemo===null||input.hemo&&typeof input.hemo==="object"&&!Array.isArray(input.hemo)) patch.hemo=input.hemo;
  if (input.show===null) patch.show=null;
  else if (Object.hasOwn(input.show??{},"ecg")) {
    const show=globalThis.SimtactEcgReport.cleanPublication(input.show);
    if(show)patch.show=show;
  } else if (mediaId.test(input.show?.id??"")&&["monitor","schermo","tutti"].includes(input.show?.to)&&
      Number.isSafeInteger(input.show?.n)&&input.show.n>=0&&!Object.hasOwn(input.show,"report")) {
    patch.show=flags(input.show,["id","to","n"]);
  }
  return patch;
}

export function deviceState(state,role) {
  if (!state) return state;
  const publication=publishedFor(state.show,role);
  const show=publication?.report ? publication : publication?.ecg ? globalThis.SimtactEcgReport.cleanPublication(publication) :
    mediaId.test(publication?.id??"")
    ? flags(publication,["id","to","n","source"]) : null;
  if (role==="screen") return {rev:state.rev,show};
  if (role!=="monitor"&&role!=="vent") return null;
  const view=flags(state,role==="monitor" ? monitorFields : ventilatorFields);
  if(Number.isFinite(state.variationTime)){
    view.variationTime=state.variationTime;
    view.breathPhase=state.breathPhase;
  }
  if(globalThis.SimtactRespiratory.egaOnlyCO2(state)){
    view.egaOnlyCO2=true;
    view.co2On=false;
    delete view.etco2;
  }
  const resus=state.resus;
  if (resus) {
    const source=resus.perfusion.compressions>0 ? "compressions"
      : resus.perfusion.spontaneous>0 ? (resus.phase==="rosc" ? "spontaneous" : "residual") : "none";
    view.circulation={source,rate:source==="compressions" ? resus.rate : 0};
  } else if (state.hemoHandoff) view.circulation={source:"spontaneous",rate:0};
  if (role==="monitor") {
    const cp=state.cardioPulmonary, indices=cp?.variation?.indices;
    if(state.artOn&&state.airwaySettings?.variability&&state.rhythm==='sinus'&&!state.resus&&!state.scenario?.override&&
      state.scenario?.status==='running'&&(!cp?.plr||cp.plr.phase==='done')&&
      indices?.flags?.length===0&&Number.isFinite(indices.ppv))view.ppv=indices.ppv;
    if(state.renal)view.urineMl=Math.floor(state.renal.urine);
    if(state.patientRevision)view.patientRevision=state.patientRevision;
    view.show=show;
    view.lim=flags(state.lim,Object.keys(limits));
    view.trk=flags(state.trk,trendFields);
    if(view.egaOnlyCO2)delete view.trk.etco2;
    view.modeledBreathing=Boolean(resus||state.hemoHandoff||state.cardioPulmonary);
  } else {
    view.vent=state.vent ? flags(state.vent,settingFields) : null;
    const lung=state.cardioPulmonary;
    if (lung) {
      view.deviceVentilation={
        effectiveDrive:resus&&resus.phase!=="rosc" ? 0 : lung.mechanics?.effectiveDrive,
        lungInputs:flags(lung.mechanics?.lungInputs,ventilatorFields),
        tidalTransmission:lung.mechanics?.tidalTransmission,
        oxygenBoost:lung.oxygenBoostRemaining>0,
      };
    }
  }
  return view;
}

// Keep the legacy instructor notices while rejecting arbitrary messages and fields.
export function monitorNotice(raw,now) {
  if (!raw || typeof raw.id!=="string" || !eventId.test(raw.id)) return null;
  const {id,k}=raw;
  const base={id,k,at:now};
  const msg=typeof raw.msg==="string" ? raw.msg.slice(0,300) : "";
  switch (k) {
    case "shock": return Number.isInteger(raw.j)&&raw.j>0&&raw.j<=400&&typeof raw.sync==="boolean"
      ? {...base,j:raw.j,sync:raw.sync} : null;
    case "analisi": return ["shock","noshock"].includes(raw.esito) ? {...base,esito:raw.esito} : null;
    case "pace": return ["start","update","stop"].includes(raw.kind)&&["fix","dom"].includes(raw.mode)&&
      Number.isInteger(raw.rate)&&raw.rate>=0&&raw.rate<=300&&Number.isInteger(raw.ma)&&raw.ma>=0&&raw.ma<=250
      ? {...base,kind:raw.kind,mode:raw.mode,rate:raw.rate,ma:raw.ma} : null;
    case "co2": return typeof raw.on==="boolean" ? {...base,on:raw.on,msg} : null;
    case "spot":
    case "ecg12": return {...base,msg};
    case "lim": {
      if (!raw.lim||typeof raw.lim!=="object"||Array.isArray(raw.lim)) return null;
      const bounded=Object.entries(limits).filter(([key,[min,max]])=>
        Number.isFinite(raw.lim[key])&&raw.lim[key]>=min&&raw.lim[key]<=max).map(([key])=>[key,raw.lim[key]]);
      return {...base,lim:Object.fromEntries(bounded),msg};
    }
    default: return null;
  }
}
