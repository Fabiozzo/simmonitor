import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/physiology-core.js';
const {hemodynamics:h, pressureHeadroom:p, mandatoryInspiratoryTime:t}=globalThis.SimtactPhysiology;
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
test('APRV and DuoPAP retain configured high time rather than I:E',()=>{
 for(const mode of ['APRV','DuoPAP'])assert.equal(t({mode,frequency:12,totalFrequency:12,spontaneousFrequency:0,ie:2,highTime:3}),3);
 assert.equal(t({mode:'PCV+',frequency:12,totalFrequency:12,spontaneousFrequency:0,ie:2,highTime:3}),5/3);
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
function advance(state, inputs, seconds, dt=0.25, reserve=100){
 for(let i=0;i<Math.round(seconds/dt);i++) state=engine.stepAutonomicState(state,dt,inputs,reserve);
 return state;
}
test('autonomic initialization is neutral at the chosen baseline',()=>{
 const inputs={hr:68,svr:90};
 const state=engine.initializeAutonomicState(inputs);
 assert.equal(state.referenceMap,h(inputs).map);
 assert.deepEqual(advance(state,inputs,30),state);
 assert.equal(engine.cleanHemodynamicState({linked:true}).autonomic,undefined);
});
test('volume loss recruits bounded compensation and restoration relaxes it',()=>{
 const initial=engine.initializeAutonomicState();
 const inputs={volume:55};
 const early=advance(initial,inputs,1);
 const late=advance(initial,inputs,45);
 const weak=advance(initial,inputs,45,0.25,20);
 const effective=engine.deriveHemodynamics(inputs,late);
 assert.ok(early.response>0&&early.response<late.response);
 assert.ok(effective.hr>75&&effective.svr>16&&effective.map>h(inputs).map);
 assert.ok(late.response>weak.response);
 assert.ok(Math.abs(late.response-advance(initial,inputs,45,0.5).response)<0.02);
 assert.ok(Math.abs(advance(late,{},45).response)<0.01);
});
test('severe combined shock remains hypotensive and state round-trips',()=>{
 const inputs={volume:30,contractility:20,svr:25};
 const state=advance(engine.initializeAutonomicState(),inputs,120);
 const model=engine.cleanHemodynamicState({linked:true,inputs,autonomic:state});
 assert.ok(engine.deriveHemodynamics(inputs,state).map<45);
 assert.ok(engine.targetPatch(model).sys<45);
 assert.deepEqual(engine.cleanHemodynamicState(JSON.parse(JSON.stringify(model))),model);
 for(const dt of [-1,0,Infinity,NaN,'0.5']) assert.deepEqual(engine.stepAutonomicState(state,dt,inputs),state);
 assert.equal(engine.cleanHemodynamicState({linked:true,autonomic:{version:2}}).linked,false);
 for(const hr of [-Infinity,0,1e9,NaN]){
  const extreme={hr,volume:1e9,contractility:NaN,svr:-1e9};
  const stepped=advance(state,extreme,20);
  assert.ok(Math.abs(stepped.response)<=1);
  assert.ok(Object.values(engine.deriveHemodynamics(extreme,stepped)).every(Number.isFinite));
 }
});
