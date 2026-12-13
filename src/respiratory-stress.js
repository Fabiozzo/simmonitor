// Experimental adult COPD response. Inputs are the previous arterial pools
// and circulation, never displayed values, sensor availability or a phase timer.
const fraction=x=>Math.min(1,Math.max(0,x));
const approach=(a,b,dt,rise,fall)=>a+(b-a)*-Math.expm1(-dt/(b>a?rise:fall));

export function respiratoryStress(state,dt){
  const {disease,metabolism,cardioPulmonary:cp}=state;
  if(disease?.config.profile!=='copd'||!cp||!metabolism||dt<=0)return state;
  const previous=disease.response??{};
  const {gas,acidBase,oxygen}=metabolism;
  const initialCO2=metabolism.settings.paco2??40;
  const retention=fraction((gas.paco2-initialCO2)/36);
  const acidosis=fraction((7.31-acidBase.ph)/0.2);
  const hypoxia=fraction((86-gas.sao2)/36);
  const shortage=fraction(1-oxygen.vo2/Math.max(1,oxygen.demand));
  const map=state.diseaseStatus?.map??(state.sys+2*state.dia)/3;
  const lowFlow=fraction((60-map)/45);
  const load=fraction(((cp.muscles?.load??5.2)-5.2)/4);
  const distress=approach(previous.distress??0,
    fraction(0.6*hypoxia+0.35*load+0.4*retention+0.2*acidosis),dt,12,40);
  // Separate the reversible alarm response from sustained oxygen deprivation.
  const insult=fraction((70-gas.sao2)/42);
  // Low pulmonary flow can raise arterial saturation while tissue delivery
  // continues to fail. A pressure-dependent deficit prevents false recovery.
  const tissueStress=Math.max(fraction(insult+0.45*shortage),fraction(shortage*lowFlow/0.85));
  const failure=approach(previous.failure??0,tissueStress,dt,65,110);
  const narcosis=fraction(0.65*retention+0.55*acidosis);
  const impairment=approach(previous.impairment??0,
    fraction(narcosis+0.8*insult+lowFlow),dt,30,70);
  // Remove part of the initial tachycardia as muscle load and CO₂ fall.
  const relief=approach(previous.relief??0,
    fraction((initialCO2-gas.paco2)/16)*fraction((5.2-(cp.muscles?.load??5.2))/3),dt,60,12);
  const response={distress,failure,impairment,relief};
  return {...state,disease:{...disease,response}};
}

export function respiratoryDrivers(inputs,reserve,response){
  if(!response)return {inputs,reserve};
  const {distress,failure,relief}=response;
  const available=1-failure;
  const activation=distress*available*reserve/100;
  // Modify the autonomic targets. The existing baroreflex, treatment effects,
  // ventricular filling and pulmonary circulation still produce all vitals.
  return {inputs:{...inputs,
    hr:inputs.hr+36*activation-105*failure**2-Math.min(16,Math.max(0,inputs.hr-85))*relief,
    contractility:inputs.contractility+10*activation-100*failure,
    svr:inputs.svr+8*activation-40*failure**2},
    reserve:reserve*available};
}

export function collapseRisk(state){
  const response=state.disease?.response;
  return state.disease?.config.profile==='copd'&&response?.failure>0.85&&
    state.metabolism?.gas.sao2<45&&state.diseaseStatus?.map<30&&
    state.cardioPulmonary?.perfusion<1.2&&state.hr<55;
}
