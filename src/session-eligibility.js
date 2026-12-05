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
