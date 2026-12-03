import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/physiology-core.js';
import '../public/pharmacology-core.js';
const {hemodynamics:h, pressureHeadroom:p, bilevelTiming:t}=globalThis.SimtactPhysiology;
test('baseline finite, physiological teaching range',()=>{
 const x=h(); assert.ok(x.co>4&&x.co<7); assert.ok(x.map>70&&x.map<110); assert.ok(x.sys>x.dia);
});
test('haemodynamic causal directions',()=>{
 const x=h(); assert.ok(h({volume:50}).co<x.co); assert.ok(h({contractility:40}).co<x.co);
 assert.ok(h({svr:50}).map<x.map); assert.ok(h({obstruction:50}).co<x.co);
 assert.ok(h({hr:180}).sv<x.sv);
});
test('bounded and finite for extreme input',()=>{
 for(const value of [-1e8,0,1e8,NaN,Infinity]){
 const x=h({volume:value,contractility:value,svr:value,hr:value,obstruction:value,compliance:value});
 assert.ok(Object.values(x).every(Number.isFinite));assert.ok(x.sys>=x.dia&&x.dia>=0);
 }
});
test('pressure ceiling never invents headroom',()=>{
 assert.equal(p(20,20),0); assert.equal(p(15,20),0);assert.equal(p(25,10),15);
});
test('APRV and DuoPAP phase durations use mode-specific controls',()=>{
 assert.deepEqual(t({mode:'APRV',f:12,th:5,tl:0.2,ie:9}),{ti:5,te:0.2});
 assert.deepEqual(t({mode:'DuoPAP',f:6,th:8,tl:0.2,ie:9}),{ti:8,te:2});
 assert.equal(t({mode:'PCV+',f:12,ie:2}),null);
});

test('linked state round trip and relative volume changes',()=>{
 const e=globalThis.SimtactPhysiology;
 const x=e.cleanHemodynamicState({linked:true,inputs:{volume:70},transition:30});
 assert.deepEqual(e.cleanHemodynamicState(JSON.parse(JSON.stringify(x))),x);
 const y=e.volumeChange(x,10);
 assert.equal(y.inputs.volume,80);assert.equal(x.inputs.volume,70);
 assert.ok(e.targetPatch(y).sys>e.targetPatch(x).sys);
 assert.equal(e.volumeChange({inputs:{volume:125}},10).inputs.volume,130);
});
test('link restricted to free nonventilated adult sinus patient',()=>{
 const e=globalThis.SimtactPhysiology,base={rhythm:'sinus',hr:78,pz:'ADULTO',caseId:'',vent:null,vAppl:{act:false}};
 assert.equal(e.canLink(base),true);
 for(const patch of [{caseId:'x'},{pz:'PEDIATRICO'},{rhythm:'af'},{vent:{on:true}},{vAppl:{act:true}},{hr:0}])assert.equal(e.canLink({...base,...patch}),false);
});

const engine=globalThis.SimtactPhysiology;
const channels=['chronotropic','inotropic','vasoconstrictor'];
function advance(state, inputs, seconds, dt=0.25, reserve=100, reserves){
 for(let i=0;i<Math.round(seconds/dt);i++) state=engine.stepAutonomicState(state,dt,inputs,reserve,reserves);
 return state;
}
test('new autonomic setpoint is nominal even when activated with pathological drivers',()=>{
 const inputs={hr:68,volume:55,svr:90};
 const state=engine.initializeAutonomicState(inputs);
 assert.equal(state.version,2);
 assert.equal(state.referenceMap,h().map);
 assert.notEqual(state.referenceMap,h(inputs).map);
 assert.ok(advance(state,inputs,5).responses.chronotropic>0);
 const restored=engine.cleanHemodynamicState({linked:true,autonomic:{...state,referenceMap:60}});
 assert.equal(restored.autonomic.referenceMap,state.referenceMap);
 const nominal=engine.initializeAutonomicState();
 assert.deepEqual(advance(nominal,{},30),nominal);
 assert.equal(engine.cleanHemodynamicState({linked:true}).autonomic,undefined);
});
test('existing version 1 trajectories keep their acquired reference and exact step behavior',()=>{
 const intrinsic={hr:68,svr:90};
 const legacy=engine.initializeAutonomicState(intrinsic,1);
 assert.equal(legacy.referenceMap,h(intrinsic).map);
 assert.deepEqual(advance(legacy,intrinsic,30),legacy);
 const inputs={volume:55};
 const state=advance(engine.initializeAutonomicState({},1),inputs,45,0.5,
  100,{chronotropic:0,inotropic:0,vasoconstrictor:0});
 assert.equal(state.response,0.3414841914452175);
 assert.equal(engine.deriveHemodynamics({},state).map,73.80395318072645);
 const active=engine.cleanHemodynamicState({linked:true,autonomic:state});
 const paused=engine.cleanHemodynamicState({linked:false,paused:state});
 assert.deepEqual(active.autonomic,state);
 assert.deepEqual(paused.paused,state);
 assert.equal(Object.hasOwn(active,'reserves'),false);
});
test('volume loss recruits bounded compensation and restoration relaxes it',()=>{
 const initial=engine.initializeAutonomicState();
 const inputs={volume:55};
 const early=advance(initial,inputs,1);
 const late=advance(initial,inputs,45);
 const weak=advance(initial,inputs,45,0.25,20);
 const coarse=advance(initial,inputs,45,0.5);
 const recovered=advance(late,{},45);
 const effective=engine.deriveHemodynamics(inputs,late);
 for(const channel of channels){
  assert.ok(early.responses[channel]>0&&early.responses[channel]<late.responses[channel]);
  assert.ok(late.responses[channel]>weak.responses[channel]);
  assert.ok(Math.abs(late.responses[channel]-coarse.responses[channel])<0.02);
  assert.ok(Math.abs(recovered.responses[channel])<0.01);
 }
 assert.ok(effective.hr>75&&effective.svr>16);
 assert.ok(effective.map-h(inputs).map>20);
 assert.ok(effective.co<h().co-1.5);
});
test('individual reserve channels can act without a tachycardic response',()=>{
 const inputs={volume:55};
 const baseline=engine.initializeAutonomicState(inputs);
 const without=engine.deriveHemodynamics(inputs,baseline);
 const capacity={chronotropic:0,inotropic:0,vasoconstrictor:0};
 for(const channel of channels){
  const next=advance(baseline,inputs,45,0.5,100,{...capacity,[channel]:100});
  const result=engine.deriveHemodynamics(inputs,next);
  for(const other of channels){
   if(channel===other)assert.ok(next.responses[other]>0);
   else assert.equal(next.responses[other],0);
  }
  if(channel==='chronotropic')assert.ok(result.hr>without.hr);
  else assert.equal(result.hr,without.hr);
  if(channel==='inotropic')assert.ok(result.sv>without.sv);
  if(channel==='vasoconstrictor'){
   assert.equal(result.co,without.co);
   assert.ok(result.map>without.map);
  }
 }
 const off=advance(baseline,inputs,45,0.5,0);
 assert.deepEqual(off,baseline);
 const limited=advance(baseline,inputs,45,0.5,20,{vasoconstrictor:50});
 assert.ok(Math.abs(limited.responses.vasoconstrictor)<=0.1);
 const normotensiveLoss={volume:75,svr:100/0.75};
 const stable=advance(engine.initializeAutonomicState(normotensiveLoss),normotensiveLoss,30);
 assert.ok(Math.abs(stable.responses.chronotropic)<1e-12);
});
test('dynamic ventricular filling stays continuous and cardiac output no longer plateaus above 110 bpm',()=>{
 const result=hr=>engine.deriveHemodynamics({},engine.initializeAutonomicState({hr}));
 const nominal=result(75);
 assert.equal(nominal.sv,h().sv);
 assert.equal(nominal.map,h().map);
 assert.ok(Math.abs(result(109.99).sv-result(110.01).sv)<0.02);
 assert.ok(result(125).co>result(170).co);
 assert.ok(result(170).co>result(200).co);
 assert.ok(result(170).sv<result(110).sv);
 // Static one-shot and linked modes retain their previous circulation.
 assert.ok(Math.abs(h({hr:120}).co-h({hr:180}).co)<1e-12);
});
test('severe combined shock remains hypotensive and bounded channel state round-trips',()=>{
 const inputs={volume:30,contractility:20,svr:25};
 const state=advance(engine.initializeAutonomicState(),inputs,120);
 const model=engine.cleanHemodynamicState({linked:true,inputs,autonomic:state,
  reserves:{chronotropic:-20,inotropic:200,vasoconstrictor:40}});
 assert.deepEqual(model.reserves,{chronotropic:0,inotropic:100,vasoconstrictor:40});
 assert.ok(engine.deriveHemodynamics(inputs,state).map<25);
 assert.ok(engine.targetPatch(model).sys<45);
 assert.ok(channels.every(channel=>state.responses[channel]>0.99&&state.responses[channel]<=1));
 assert.deepEqual(engine.cleanHemodynamicState(JSON.parse(JSON.stringify(model))),model);
 for(const dt of [-1,0,Infinity,NaN,'0.5']) assert.deepEqual(engine.stepAutonomicState(state,dt,inputs),state);
 assert.equal(engine.cleanHemodynamicState({linked:true,autonomic:{version:2}}).linked,false);
 for(const hr of [-Infinity,0,1e9,NaN]){
  const extreme={hr,volume:1e9,contractility:NaN,svr:-1e9};
  const stepped=advance(state,extreme,20);
  assert.ok(channels.every(channel=>Math.abs(stepped.responses[channel])<=1));
  assert.ok(Object.values(engine.deriveHemodynamics(extreme,stepped)).every(Number.isFinite));
 }
});

test('zero pharmacological offsets leave conventional output and reflex history exactly unchanged',()=>{
 const zero={chronotropy:0,inotropy:0,arterialTone:0,volume:0,conduction:0,coronaryPerfusion:0};
 const initial={volume:55,hr:98,svr:60};
 const drivers={...initial,volume:82};
 for(const version of [1,2]){
  let baseline=engine.initializeAutonomicState(initial,version);
  let withEffects=engine.initializeAutonomicState(initial,version);
  for(let i=0;i<80;i++){
   baseline=engine.stepAutonomicState(baseline,0.5,drivers);
   withEffects=engine.stepAutonomicState(withEffects,0.5,drivers,100,undefined,zero);
   assert.deepEqual(withEffects,baseline);
   assert.deepEqual(engine.deriveHemodynamics(drivers,withEffects,zero),engine.deriveHemodynamics(drivers,baseline));
  }
 }
});

test('drug effectors modify circulation before the reflex senses pressure without changing its intrinsic drivers',()=>{
 const inputs={hr:75,volume:78,svr:87,contractility:83};
 const initial=engine.initializeAutonomicState(inputs);
 const observed=engine.deriveHemodynamics(inputs,initial);
 const raisedTone=engine.deriveHemodynamics(inputs,initial,{arterialTone:25});
 assert.equal(raisedTone.co,observed.co);
 assert.ok(raisedTone.map>observed.map);
 const normal=engine.stepAutonomicState(initial,0.5,inputs);
 const treated=engine.stepAutonomicState(initial,0.5,inputs,100,undefined,{arterialTone:25});
 assert.deepEqual(treated.drivers,normal.drivers);
 assert.ok(treated.responses.vasoconstrictor<normal.responses.vasoconstrictor);
 assert.ok(engine.deriveHemodynamics(inputs,initial,{volume:12,inotropy:15}).co>observed.co);
});

test('patient activation reproduces the first sample in bradycardia, tachycardia, hypotension and hypertension',()=>{
 for(const patient of [
  {hr:50,sys:125,dia:78},
  {hr:145,sys:135,dia:78},
  {hr:90,sys:78,dia:47},
  {hr:95,sys:178,dia:102},
  {hr:76,sys:40,dia:0}
 ]){
  const fitted=engine.fitHemodynamicState(patient);
  assert.ok(fitted,JSON.stringify(patient));
  assert.deepEqual(engine.targetPatch(fitted),patient);
  assert.equal(fitted.autonomic.referenceMap,89);
  assert.deepEqual(fitted.autonomic.responses,{chronotropic:0,inotropic:0,vasoconstrictor:0});
  assert.equal(fitted.inputs.obstruction,0);
  assert.deepEqual(fitted.configured,[]);
  assert.deepEqual(engine.cleanHemodynamicState(JSON.parse(JSON.stringify(fitted))),fitted);
 }
});

test('advanced inputs remain configured and a custom intrinsic HR approaches its target after activation',()=>{
 const patient={hr:50,sys:125,dia:78};
 const profile={inputs:{hr:60,volume:85,compliance:1.55,obstruction:10},transition:35,reserve:0,
  reserves:{chronotropic:18,inotropic:38,vasoconstrictor:58},configured:['hr','volume','compliance','obstruction']};
 const fitted=engine.fitHemodynamicState(patient,profile);
 assert.ok(fitted);
 assert.deepEqual(engine.targetPatch(fitted),patient);
 for(const key of ['volume','obstruction','compliance']){
  assert.equal(fitted.inputs[key],profile.inputs[key]);
  assert.equal(fitted.autonomic.drivers[key],profile.inputs[key]);
 }
 assert.equal(fitted.inputs.hr,60);
 assert.equal(fitted.autonomic.drivers.hr,50);
 assert.equal(fitted.transition,35);
 assert.equal(fitted.reserve,0);
 assert.deepEqual(fitted.reserves,profile.reserves);
 const next=engine.stepAutonomicState(fitted.autonomic,0.5,fitted.inputs,fitted.reserve,fitted.reserves);
 assert.ok(next.drivers.hr>50&&next.drivers.hr<60);
});

test('an incompatible locked profile or vital triplet remains manual',()=>{
 const patient={hr:50,sys:125,dia:78};
 const profile={inputs:{volume:54,contractility:54,svr:52,compliance:0.95}};
 const before=structuredClone(profile);
 assert.equal(engine.fitHemodynamicState(patient,profile),null);
 assert.deepEqual(profile,before);
 for(const invalid of [{...patient,hr:201},{...patient,sys:261},{...patient,dia:125},{hr:75,sys:7,dia:1}]){
  assert.equal(engine.fitHemodynamicState(invalid),null);
 }
 const adjustable=engine.fitHemodynamicState(patient,{...profile,configured:[]});
 assert.deepEqual(engine.targetPatch(adjustable),patient);
});

test('a fully constrained profile can fit pressure within the displayed one-bpm interval',()=>{
 const inputs={hr:75,volume:116.65,contractility:106.41,svr:165.18,obstruction:6.28,compliance:1.53};
 const patient={hr:60,sys:158,dia:108};
 const fitted=engine.fitHemodynamicState(patient,{inputs,configured:Object.keys(inputs)});
 assert.ok(fitted);
 assert.deepEqual(engine.targetPatch(fitted),patient);
 assert.deepEqual(fitted.inputs,inputs);
 assert.ok(fitted.autonomic.drivers.hr>59.5&&fitted.autonomic.drivers.hr<60);
});

test('initial fitting accounts once for ongoing atropine and concomitant norepinephrine',()=>{
 const pk=globalThis.SimtactPharmacology;
 let therapy=pk.initializeTherapy();
 therapy=pk.applyTherapy(therapy,{type:'dose',id:'a',drug:'atropine',dose:0.52,unit:'mg',route:'iv'});
 therapy=pk.applyTherapy(therapy,{type:'start',id:'b',drug:'norepinephrine',dose:6.25,unit:'mcg/min',route:'iv'});
 for(let i=0;i<45;i++)therapy=pk.stepTherapy(therapy,0.5,{perfusion:4});
 const effectsAt=rate=>pk.deriveConventionalTherapy(therapy,rate);
 const patient={hr:60,sys:122,dia:70};
 const fitted=engine.fitHemodynamicState(patient,{}, {effectsAt});
 assert.ok(fitted);
 const estimatedRate=fitted.autonomic.drivers.hr;
 assert.ok(estimatedRate<60);
 assert.deepEqual(engine.targetPatch(fitted,effectsAt(estimatedRate)),patient);
 assert.notEqual(engine.targetPatch(fitted).hr,patient.hr);
});
