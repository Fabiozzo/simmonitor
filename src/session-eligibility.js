export function managedScenario(state) {
  return !!state?.scenario && state.scenario.caseId===state.caseId;
}

export function physiologyPatient(state) {
  return state?.pz==='ADULTO' && (!state.caseId || managedScenario(state));
}

export function scenarioControl(state,status,clearOverride=false) {
  if (!managedScenario(state) || state.scenario.status===status) return state;
  const {scenario}=state;
  return {...state,scenario:{...scenario,status,phaseRevision:scenario.phaseRevision+1,
    ...(clearOverride ? {override:null} : {})}};
}

export function clearPatient(state) {
  const {apneaRequested,...rest}=state;
  return {...rest,hemo:null,hemoRun:'',hemoReason:'',hemoHandoff:null,
    cardioPulmonary:null,metabolism:null,metabolismSettings:null,pulseOxUsable:null,
    renal:null,therapy:null,therapyElectrical:null,egaSamples:[],airwaySettings:null,neurology:null,
    resus:null,resusPacing:null,disease:null,diseaseResus:null,diseaseStatus:null,
    trend:0,trk:{},show:null,scenario:null,scenarioPlan:null};
}

// Scope experimental resting responses to the healthy starting profile.
// A later pathological phase uses its own substrate and response rules.
export function healthyPhase(state){
  return managedScenario(state)&&!state.disease&&!state.resus&&
    state.scenarioPlan?.definition?.diseaseScenario?.initial?.profile==='healthy';
}
