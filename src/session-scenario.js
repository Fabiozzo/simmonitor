import {prepareRespiration} from './session-cardiopulmonary.js';
import {upgradeSessionMetabolism} from './session-metabolism.js';
import {initializeRenal} from "./session-renal.js";
import '../public/scenario-core.js';
import {observedVitals} from './session-variability.js';
import '../public/disease-core.js';
import '../public/metabolism-core.js';
import {applyDiseaseCommand} from './session-disease.js';
import {clearPatient,managedScenario,scenarioControl} from './session-eligibility.js';
import {issueResuscitation,pausePhysiology,requestCompensation,stopCompensation} from './session-physiology.js';

const engine=globalThis.SimtactScenario;
const disease=globalThis.SimtactDisease;
const metabolism=globalThis.SimtactMetabolism;
const idPattern=/^[A-Za-z0-9_-]{1,64}$/;
const mediaPattern=/^m[0-9a-f]{24}$/;
const audiences=new Set(['monitor','schermo','tutti']);
const fields={start:['caseId','audience'],phase:['index','audience'],repeat:['audience'],restart:['audience'],
  pause:[],resume:[],manual:[],end:[],override:['values','seconds'],'clear-override':[]};
const text=(value,length)=>typeof value==='string'?value.slice(0,length):'';
const failure=reason=>({reason});

export function validScenarioCommand(action) {
  if (!action || typeof action.type!=='string' || !Object.hasOwn(fields,action.type) ||
      typeof action.id!=='string' || !idPattern.test(action.id)) return false;
  const allowed=action.type==='start' ? ['id','type',...fields.start] : ['id','type','generation','phaseRevision',...fields[action.type]];
  if (!Object.keys(action).every(key=>allowed.includes(key)) ||
      (action.audience!==undefined && !audiences.has(action.audience))) return false;
  if (action.type==='start') return typeof action.caseId==='string' && idPattern.test(action.caseId);
  if (action.type==='override' && !engine.validatePhysiologyAction({
    type:'override',values:action.values,seconds:action.seconds
  })) return false;
  return typeof action.generation==='string' && idPattern.test(action.generation) &&
    Number.isSafeInteger(action.phaseRevision) && action.phaseRevision>0 &&
    (action.type!=='phase'||Number.isInteger(action.index));
}

function visibleDefinition(document,caseId,parsed) {
  return {id:caseId,titolo:text(document.titolo,80),categoria:text(document.categoria,40),
    descrizione:text(document.descrizione,800),
    monitor:['defib','icu','spot'].includes(document.monitor)?document.monitor:'defib',
    media:(Array.isArray(document.media)?document.media:[]).filter(id=>typeof id==='string'&&mediaPattern.test(id)).slice(0,40),
    fasi:parsed.phases,diseaseScenario:parsed.specification};
}


function stagePatient(state,plan,run) {
  const {initial,patient}=plan.definition.diseaseScenario;
  const {airwayObstructed,...airwaySettings}=patient?.respiration??{};
  const metabolismSettings={...patient?.metabolism,
    ...(airwayObstructed===undefined?{}:{airwayObstructed})};
  const {hemoglobin}=metabolism.cleanSettings(metabolismSettings);
  const therapy=engine.initialTherapy(patient);
  return {...clearPatient(state),...plan.initialState,skin:plan.definition.monitor,
    caseId:plan.definition.id,phaseIdx:0,metabolismSettings,airwaySettings,
    therapy,renal:initializeRenal(patient?.renalReserve??(initial.sepsisModel===2?100:undefined),therapy),disease:initial.profile==='healthy'?null:{...disease.initialize(initial,{hemoglobin}),generation:run},
    scenario:{caseId:plan.definition.id,mode:plan.definition.diseaseScenario.mode,generation:run,
      phaseRevision:1,phaseIdx:0,status:'running',elapsed:0,phaseStartedAt:0,override:null,lastAction:null},
    scenarioPlan:{...plan,applied:[]}};
}

function applyPhaseAction(state,clock,phase,nonce) {
  const action=phase.physiologyAction ?? phase.diseaseAction;
  if (!action) return {state,clock,outcome:null};
  const finish=(patient,lease=clock,result='applied')=>({state:patient,clock:lease,outcome:{type:action.type,result}});
  switch (action.type) {
    case 'control':
    case 'rebleed':
    case 'control-infection':
    case 'transfuse':
    case 'relieve': {
      const applied=applyDiseaseCommand(state,clock,{type:'intervene',run:clock?.run,
        generation:state.disease?.generation,action});
      return applied.state ? finish(applied.state) : finish(state,clock,'unavailable');
    }
    case 'replace-disease': {
      const {hemoglobin}=metabolism.cleanSettings(state.metabolismSettings);
      return finish({...state,...(action.config.sepsisModel===2&&!state.renal?{renal:initializeRenal(100,state.therapy,true)}:{}),disease:{...disease.initialize(action.config,{hemoglobin}),generation:nonce},diseaseStatus:null});
    }
    case 'clear-disease':
      return finish({...state,disease:null,diseaseStatus:null});
    case 'pause':
      return finish(pausePhysiology(state),null);
    case 'override':
      return clock ? finish({...state,scenario:{...state.scenario,
        override:{values:action.values,expiresAt:state.scenario.elapsed+action.seconds}}})
        : finish(state,clock,'unavailable');
    default:
      return finish(state,clock,'unavailable');
  }
}

function enterPhase(state,clock,index,{now,nonce,audience,first=false}) {
  const {scenarioPlan,scenario}=state;
  const phase=scenarioPlan.definition.fasi[index];
  if (!phase) return failure('invalid-phase');
  const context=engine.phaseContext(phase.stato);
  const diagnostic=phase.mostra && scenarioPlan.definition.media.includes(phase.mostra)
    ? {id:phase.mostra,to:audience??'tutti',n:Math.max(now,(state.show?.n??0)+1),source:'scenario'}
    : null;
  const patient={...state,...context,phaseIdx:index,
    ...(phase.nibp?{nibpReq:(state.nibpReq??0)+1}:{}),
    ...(diagnostic?{show:diagnostic}:{})};
  const needsAction=!scenarioPlan.applied.includes(index);
  const applied=needsAction ? applyPhaseAction(patient,clock,phase,nonce) : {state:patient,clock,outcome:null};
  return {state:{...applied.state,
    scenarioPlan:{...scenarioPlan,applied:needsAction?[...scenarioPlan.applied,index]:scenarioPlan.applied},
    scenario:{...applied.state.scenario,phaseIdx:index,phaseRevision:scenario.phaseRevision+(first?0:1),
      phaseStartedAt:scenario.elapsed,lastAction:applied.outcome}},clock:applied.clock};
}

// Only at start/restart. A ventilator already running is an intervention
// from t=0, not part of the patient's preceding spontaneous equilibrium.
function restingStart(patient,plan){
  const s=upgradeSessionMetabolism(patient);
  const first=plan.definition.fasi[0],v=first.stato;
  if(first.physiologyAction||s.therapy?.journal.length||s.metabolismSettings?.paco2!=null||
      v.spo2!=null||v.etco2!=null||s.metabolismSettings?.airwayObstructed||
      s.airwaySettings?.bagging||s.cardioPulmonary.drive<=0||s.rr===0||s.vevt)return s;
  const {mechanics}=prepareRespiration({...s,vent:null,airwaySettings:{...s.airwaySettings,variability:false}},0);
  const balanced=metabolism.restingGasBalance(s.metabolism,{mechanics,perfusion:s.cardioPulmonary.perfusion,
    temperature:s.temp10/10,weight:s.therapy?.weight??mechanics.pbw});
  if(!balanced)return s;
  const {gas}=balanced;
  return {...s,metabolism:balanced,spo2:Math.round(gas.sao2),etco2:gas.etco2,rr:Math.round(gas.rr),
    cardioPulmonary:{...s.cardioPulmonary,gas}};
}

function beginScenario(state,plan,owner,now,nonce,audience) {
  const prepared=stagePatient(state,plan,nonce);
  const started=requestCompensation(prepared,{metabolism:true},null,owner,now,nonce);
  if (!started.state) return started;
  const patient=plan.definition.diseaseScenario.initial.profile==='healthy'?restingStart(started.state,plan):started.state;
  const initial=enterPhase(patient,started.clock,0,{now,nonce,audience,first:true});
  return {...initial,acquired:!!initial.clock};
}

function changeControl(state,clock,type,owner,now,nonce) {
  if (type==='pause') {
    return clock ? {state:pausePhysiology(state),clock:null} : failure('unavailable');
  }
  if (type==='manual') {
    if (state.scenario.status==='manual') return failure('unavailable');
    if (state.resus) return issueResuscitation(state,clock,{type:'manual',run:clock?.run},owner,now,nonce);
    return {state:scenarioControl(stopCompensation(state,'manual'),'manual',true),clock:null};
  }
  if (clock) return failure('active');
  const next=state.resus ? issueResuscitation(state,null,{type:'resume'},owner,now,nonce)
    : requestCompensation(state,{metabolism:true},null,owner,now,nonce);
  return next.state ? {state:scenarioControl(next.state,'running'),clock:next.clock,acquired:true} : next;
}

export function scenarioReplay(state,id) {
  return state?.scenarioReceipts?.includes(id)??false;
}

export function issueScenario(state,clock,action,owner,now,nonce,document) {
  if (!validScenarioCommand(action)) return failure('invalid');
  if (!state || !owner) return failure('unavailable');
  if (scenarioReplay(state,action.id)) return {duplicate:true};
  let next;
  if (action.type==='start') {
    if (managedScenario(state)) return failure('active');
    if (!document) return failure('not-found');
    const parsed=engine.validateCase(document);
    if (!parsed.ok) return failure(parsed.reason);
    if (parsed.mode==='legacy') return failure('invalid');
    const plan={definition:visibleDefinition(document,action.caseId,parsed),initialState:parsed.initialState};
    next=beginScenario(state,plan,owner,now,nonce,action.audience);
  } else {
    if (!managedScenario(state) || action.generation!==state.scenario.generation ||
        action.phaseRevision!==state.scenario.phaseRevision) return failure('stale');
    if (action.type==='end') next={state:{...clearPatient(state),caseId:'',phaseIdx:0},clock:null};
    else if (action.type==='restart') next=beginScenario(state,state.scenarioPlan,owner,now,nonce,action.audience);
    else if (action.type==='phase'||action.type==='repeat') {
      const index=action.type==='repeat'?state.scenario.phaseIdx:action.index;
      if (action.type==='phase' && index===state.scenario.phaseIdx) return failure('invalid-phase');
      next=enterPhase(state,clock,index,{now,nonce,audience:action.audience});
    } else if (action.type==='override'||action.type==='clear-override') {
      const {scenario}=state;
      if (action.type==='override' ? !clock||scenario.status!=='running'||scenario.mode!=='hybrid' : !scenario.override) {
        return failure('unavailable');
      }
      const override=action.type==='override'
        ? {values:action.values,expiresAt:scenario.elapsed+(action.seconds??30)}
        : null;
      next={state:{...state,scenario:{...scenario,override,phaseRevision:scenario.phaseRevision+1}},clock};
    } else next=changeControl(state,clock,action.type,owner,now,nonce);
  }
  if (!next.state) return next;
  const scenarioReceipts=[...(state.scenarioReceipts??[]).slice(-63),action.id];
  return {...next,state:{...next.state,scenarioReceipts}};
}

export function scenarioVitals(state) {
  state=observedVitals(state);
  const override=managedScenario(state) && state.scenario.override;
  if (!override) return state;
  const projected={...state,...override.values};
  // A single temporary pressure input can never invert systolic/diastolic.
  if (projected.dia>projected.sys) {
    if (Object.hasOwn(override.values,'sys')) projected.dia=projected.sys;
    else projected.sys=projected.dia;
  }
  return projected;
}
