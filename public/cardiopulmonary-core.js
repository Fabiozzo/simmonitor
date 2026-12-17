/* Experimental heart–lung coupling. All pressures are cycle means.
 * The session supplies the respiratory and unmodified cardiovascular samples.
 */
(function(root){
  "use strict";

  const mmHgPerCmH2O=0.735559;
  const simulationStep=0.5;
  const nominalPulmonaryResistance=2; // mmHg·min/L
  const restingPleuralPressure=-4.3; // cmH2O, the nominal spontaneous-breathing estimate
  const nominalVolume=100; // percentage points of the existing volume proxy
  const nominalStressed=30;
  const fields={
    strokeFactor:[0,1.55,1],venousPressure:[0,32,5],
    pleuralPressure:[-12,32,restingPleuralPressure],pmsf:[3,42,14.1],gradient:[0,42,9.1],
    venousReturn:[0,30,5.25],stressed:[0,130,nominalStressed],unstressed:[0,130,70],
    pulmonaryResistance:[1,6,nominalPulmonaryResistance],
    rvAfterload:[0.5,3,1],lvAfterload:[0.25,2.4,1]
  };

  function bounded(value,min,max,fallback){
    return Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
  }
  function initializeCirculation(){
    return {version:1,...Object.fromEntries(Object.entries(fields).map(([key,[,,rest]])=>[key,rest]))};
  }
  function cleanCirculation(raw){
    if(raw?.version!==1||!Object.keys(fields).every(key=>Number.isFinite(raw[key])))return null;
    return {version:1,...(raw.recruited>0?{recruited:bounded(raw.recruited,0,6,0)}:{}),
      ...(Number.isFinite(raw.pulmonaryLoad)?{
      pulmonaryLoad:bounded(raw.pulmonaryLoad,0,1,0)
    }:{}),...(Number.isFinite(raw.rvVascularLoad)?{
      rvVascularLoad:bounded(raw.rvVascularLoad,0,1,0),
      rvTotalAfterload:bounded(raw.rvTotalAfterload,0.5,9,1),
      septalConstraint:bounded(raw.septalConstraint,0,1,0)
    }:{}),...(Number.isFinite(raw.rightFactor)?{
      rightFactor:bounded(raw.rightFactor,...fields.strokeFactor),
      rvSensitivity:bounded(raw.rvSensitivity,0,2,0)
    }:{}),
      ...Object.fromEntries(Object.entries(fields).map(([key,range])=>[key,bounded(raw[key],...range)]))};
  }
  function approach(current,target,dt,tau){
    return current+(target-current)*-Math.expm1(-dt/tau);
  }

  function pulmonaryResistance(mechanics){
    const collapse=bounded(((mechanics?.shunt??0.05)-0.05)/0.55,0,1,0);
    const recruited=bounded(mechanics?.recruitment,0,1,0);
    const distended=bounded(mechanics?.overdistension,0,1,0);
    const trapped=bounded(mechanics?.autoPeep,0,35,0);
    return bounded(nominalPulmonaryResistance*(1+0.45*collapse-0.49*recruited+
      0.90*distended+0.025*trapped),...fields.pulmonaryResistance);
  }

  // Added vascular volume is already in total. Only its incremental conversion
  // to forward flow and filling pressure changes here. See docs/A1-FLUID.md.
  function fluidLoad(context,total,rightFunction,leftFunction){
    const added=bounded(context.loading,0,45,0);
    const deficit=Math.max(0,nominalVolume-bounded(context.volume,30,130,100));
    const surplus=Math.max(0,added-deficit);
    const full=bounded((total-100)/25,0,1,0);
    const right=bounded((100-rightFunction)/70,0,1,0);
    const left=bounded((100-leftFunction)/65,0,1,0);
    const wet=bounded(context.leftCongestion,0,1,0);
    // A weak pump can be intolerant even on the rising limb of the curve.
    const exposed=surplus+(added-surplus)*bounded((total-60)/40,0,1,0);
    const systemic=Math.max(right,0.48*left,0.4*full);
    const pulmonary=Math.max(wet,left*0.75);
    const limited=Math.max(right,left,wet,full*0.75);
    return {
      // Flatten the existing rising preload curve without adding a second gain.
      plateau:1/(1+0.006*limited*surplus),
      pressure:Math.min(14,0.43*systemic*exposed),
      lung:Math.min(1,0.032*pulmonary*exposed)
    };
  }

  function stepCirculation(raw,dt,context={}){
    const previous=cleanCirculation(raw)??initializeCirculation();
    if(!Number.isFinite(dt)||dt<=0)return previous;
    const step=Math.min(simulationStep,dt);
    const {mechanics,baseline,volume,fluid,contractility,obstruction,venousTone,rvFunction,lvFunction}=context;
    // Both drives share the old percentage-point preload proxy. The fluid
    // quantity in the therapy log is separate and is not converted here.
    const total=bounded(bounded(volume,30,130,nominalVolume)+bounded(fluid,0,45,0),30,130,nominalVolume);
    const rightFunction=bounded(rvFunction,20,150,100-0.65*bounded(obstruction,0,85,0));
    const leftFunction=bounded(lvFunction,20,150,bounded(contractility,20,150,100));
    const redistribution=0.12*bounded(venousTone,-100,100,0);
    const restingStressed=bounded(nominalStressed+0.52*(total-nominalVolume),3,total,nominalStressed);
    // PLR recruits unstressed volume without increasing total blood volume.
    const lift=bounded(context.legRaise,0,6,0);
    const stressedTarget=bounded(restingStressed+redistribution+lift,3,total,restingStressed);
    const stressed=bounded(approach(previous.stressed,stressedTarget,step,2.4),3,total,stressedTarget);
    const unstressed=total-stressed;
    const added=fluidLoad(context,total,rightFunction,leftFunction);
    // Reduced capacitance raises systemic and atrial pressure together.
    // Preserve the reference gradient so pressure alone cannot create flow.
    const pmsf=3+0.37*stressed+added.pressure; // illustrative venous capacitance slope
    const pleuralPressure=approach(previous.pleuralPressure,
      bounded(mechanics?.pleuralPressure,...fields.pleuralPressure),step,3);
    const pleural=(pleuralPressure-restingPleuralPressure)*mmHgPerCmH2O;
    // The embolic obstruction already reduces uncoupled stroke volume.
    // Keep the absolute vascular load diagnostic separate from the incremental
    // mechanical afterload used by the relative flow model.
    const rvProfile=Number.isFinite(context.embolicLoad)||context.rightDisease===true;
    const vascular=rvProfile?approach(previous.rvVascularLoad??0,
      bounded(context.embolicLoad,0,1,0),step,4.5):0;
    const restingAtrial=5+0.047*(total-nominalVolume)+0.04*(100-rightFunction)+3*vascular;
    const referenceGradient=Math.max(0.25,3+0.37*restingStressed-restingAtrial);
    const resistance=approach(previous.pulmonaryResistance,pulmonaryResistance(mechanics),step,4.5);
    const rvAfterload=resistance/nominalPulmonaryResistance;
    const lvAfterload=bounded(bounded(baseline?.svr,4,28.8,16)/16-pleural/84,...fields.lvAfterload);
    const rightResponse=load=>bounded(1/Math.max(0.1,1+0.60*(100/rightFunction)*(1+0.5*vascular)*(load-1)),0.4,1.35,1);
    // Septal/pericardial constraint is an incremental penalty from excess
    // filling in a vulnerable RV, not a second resting embolic obstruction.
    const vulnerability=Math.max(vascular,bounded((100-rightFunction)/80,0,1,0));
    const excessFilling=bounded((total-100)/25,0,1,0);
    const septal=rvProfile?approach(previous.septalConstraint??0,
      vulnerability*excessFilling,step,8):0;
    const fillingFactor=1-0.25*septal;
    // A congested ventricle is less able to translate extra filling into
    // forward flow. Increased transmural pressure still opposes ejection.
    const congestion=bounded(context.leftCongestion,0,1,0);
    const sensitivity=0.18+0.50*congestion;
    const load=sensitivity*(100/leftFunction)*(lvAfterload-1);
    // Approach the lower bound smoothly so a weak ventricle retains
    // sensitivity to changes in afterload even in the low-output range.
    const knee=0.6, atKnee=1/(1+knee), span=atKnee-0.45;
    const lvFactor=Number.isFinite(context.leftCongestion)&&load>knee?
      0.45+span/(1+(load-knee)*atKnee**2/span):
      bounded(1/Math.max(0.1,1+load),0.45,1.45,1.45);
    // Intersect a linear venous-return curve with a linear filling response.
    // At nominal loads and pleural pressure, both curves meet the original flow.
    // Relative loads change the slope of that response once. The existing model
    // remains responsible for the original influence of volume and inotropy.
    const fillingRange=7; // mmHg from the response intercept to its reference point
    // High filling or impaired ventricular reserve directs more of the extra
    // pressure into the venous compartment and less into forward flow.
    const limitation=bounded(Math.max((total-75)/40,(100-rightFunction)/65,
      (100-leftFunction)/65,congestion),0,1,0);
    // Match the delay of the stressed pool also during early lowering.
    const recruited=approach(previous.recruited??0,lift,step,2.4);
    const backPressure=0.37*recruited*0.95*limitation;
    const zeroFlowAtrial=restingAtrial+added.pressure+pleural-fillingRange+backPressure;
    const potential=pmsf-zeroFlowAtrial;
    const excess=Math.max(0,potential-referenceGradient-fillingRange);
    const drive=Math.max(0,potential-0.8*congestion*excess);
    const atLoad=load=>bounded(added.plateau*drive/(referenceGradient+fillingRange/(rightResponse(load)*lvFactor*fillingFactor)),
      ...fields.strokeFactor);
    const target=atLoad(rvAfterload);
    const capacity=(pmsf-added.pressure)/referenceGradient; // atmospheric outflow floor avoids negative atrial suction
    // Optional transit of the relative loading signal. Preserve the same
    // equilibrium and do not apply preload or ventricular gains twice.
    const transit=context.transit===true;
    // Local fractional decline in target per unit of relative RV load.
    // Probe the same curve without changing the patient's mean flow.
    const rvSensitivity=transit&&target>0.01?(1-atLoad(rvAfterload+0.05)/target)/0.05:0;
    const rightStart=transit?(previous.rightFactor??previous.strokeFactor):previous.strokeFactor;
    const rightFactor=Math.min(capacity,approach(rightStart,Math.min(capacity,target),step,2.5));
    const transitSeconds=150/bounded(baseline?.hr,40,160,75);
    const strokeFactor=transit?approach(previous.strokeFactor,rightFactor,step,transitSeconds):rightFactor;
    const gradient=rightFactor*referenceGradient;
    const venousPressure=Math.max(0,pmsf-gradient);
    const uncoupledFlow=bounded(baseline?.co,0,30,5.25);
    const venousReturn=bounded(uncoupledFlow*rightFactor,...fields.venousReturn);
    return cleanCirculation({version:1,...(recruited>1e-6?{recruited}:{}),...(added.lung>0?{pulmonaryLoad:added.lung}:{}),...(transit?{rightFactor,rvSensitivity}:{}),...(rvProfile?{rvVascularLoad:vascular,
      rvTotalAfterload:rvAfterload*(1+2*vascular),septalConstraint:septal}:{}),strokeFactor,venousPressure,pleuralPressure,pmsf,gradient,
      venousReturn,stressed,unstressed,pulmonaryResistance:resistance,rvAfterload,lvAfterload});
  }

  root.SimtactCardiopulmonary=Object.freeze({initializeCirculation,cleanCirculation,stepCirculation});
})(globalThis);
