import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/resuscitation-core.js';

const {
  initializeResuscitation, cleanResuscitation, applyResuscitation,
  stepResuscitation, pauseResuscitation, resumeResuscitation,
}=globalThis.SimtactResuscitation;

const healthy={sys:117,dia:75,hr:75,rr:14,etco2:36,co:5.25};
const pathological={sys:63,dia:38,hr:89,rr:24,etco2:27,co:2.6};
const noFlow={spontaneous:0,compressions:0,sys:0,dia:0,etco2:0};
function advance(state,seconds,step=0.25){
 for(let i=0;i<Math.round(seconds/step);i++) state=stepResuscitation(state,step);
 return state;
}

test('the arrest has no imposed pulse, arterial pressure or EtCO2 floor',()=>{
 const state=initializeResuscitation(healthy);
 assert.equal(state.phase,'arrest');
 assert.deepEqual(state.perfusion,noFlow);
 assert.deepEqual(advance(state,60).perfusion,noFlow);
 assert.deepEqual(state.baseline,healthy);
});

test('compressions generate low pressure and external flow without a spontaneous component',()=>{
 const cpr=applyResuscitation(initializeResuscitation(healthy),{type:'cpr',quality:100,ventilating:true});
 const early=advance(cpr,0.5).perfusion;
 const established=advance(cpr,30).perfusion;
 assert.ok(early.compressions>0&&early.compressions<established.compressions);
 assert.equal(established.spontaneous,0);
 assert.ok(established.compressions<healthy.co);
 assert.ok(established.sys>established.dia&&established.dia>0&&established.sys<healthy.sys);
 assert.ok(established.etco2>early.etco2&&established.etco2<healthy.etco2);
});

test('weak or absent compressions and absent ventilation remain distinct',()=>{
 const cpr=applyResuscitation(initializeResuscitation(healthy),{type:'cpr',quality:85,ventilating:true});
 const dry=advance(applyResuscitation(cpr,{type:'settings',ventilating:false}),15).perfusion;
 const weak=advance(applyResuscitation(cpr,{type:'settings',quality:25}),15).perfusion;
 const strong=advance(cpr,15).perfusion;
 assert.equal(dry.etco2,0);
 assert.equal(dry.compressions,strong.compressions);
 assert.ok(weak.etco2<strong.etco2&&weak.sys<strong.sys&&weak.compressions<strong.compressions);
 assert.deepEqual(advance(applyResuscitation(cpr,{type:'settings',quality:0}),15).perfusion,noFlow);
});

test('an interruption ends external flow while residual pressure and capnography decay',()=>{
 const cpr=advance(applyResuscitation(initializeResuscitation(healthy),{type:'cpr',ventilating:true}),20);
 const ineffective=applyResuscitation(cpr,{type:'settings',quality:0});
 assert.equal(ineffective.phase,'cpr');
 assert.equal(ineffective.perfusion.compressions,0);
 assert.equal(ineffective.perfusion.sys,cpr.perfusion.sys);
 assert.ok(advance(ineffective,1).perfusion.sys<ineffective.perfusion.sys);
 const interrupted=applyResuscitation(cpr,{type:'stop-cpr'});
 assert.equal(interrupted.phase,'arrest');
 assert.equal(interrupted.perfusion.compressions,0);
 assert.equal(interrupted.perfusion.spontaneous,0);
 const fading=advance(interrupted,2).perfusion;
 assert.ok(fading.sys>0&&fading.sys<interrupted.perfusion.sys/2);
 assert.ok(fading.etco2<interrupted.perfusion.etco2);
 assert.deepEqual(advance(interrupted,60).perfusion,noFlow);
});

test('ROSC is explicit, recovers toward the pre-arrest pathology and can relapse',()=>{
 const state=initializeResuscitation(pathological);
 const cpr=advance(applyResuscitation(state,{type:'cpr',ventilating:true}),90);
 assert.equal(cpr.phase,'cpr');
 const resumed=applyResuscitation(cpr,{type:'rosc'});
 const steady=advance(resumed,90);
 assert.equal(resumed.phase,'rosc');
 assert.equal(resumed.perfusion.compressions,0);
 assert.ok(resumed.perfusion.spontaneous>0&&resumed.perfusion.spontaneous<steady.perfusion.spontaneous);
 assert.ok(Math.abs(steady.perfusion.sys-pathological.sys)<0.01);
 assert.ok(Math.abs(steady.perfusion.spontaneous-pathological.co)<0.01);
 assert.ok(Math.abs(steady.perfusion.etco2-pathological.etco2)<0.01);
 assert.deepEqual(steady.baseline,pathological);
 const relapse=applyResuscitation(steady,{type:'arrest'});
 assert.equal(relapse.phase,'arrest');
 assert.equal(relapse.perfusion.spontaneous,0);
 assert.equal(relapse.perfusion.sys,0);
});

test('myocardial activity is independent of CPR flow and does not normalize perfusion',()=>{
 const strong=advance(applyResuscitation(initializeResuscitation(healthy),{type:'cpr',quality:100}),10);
 assert.equal(strong.myocardial,0);
 assert.ok(strong.perfusion.compressions>0);
 const ordinary=applyResuscitation(strong,{type:'rosc'});
 const poor=applyResuscitation(initializeResuscitation(pathological),{type:'rosc'});
 assert.equal(ordinary.myocardial,0.2);
 assert.equal(poor.myocardial,ordinary.myocardial);
 assert.ok(poor.perfusion.spontaneous<ordinary.perfusion.spontaneous);
 const recovering=advance(poor,10);
 assert.ok(recovering.myocardial>poor.myocardial&&recovering.myocardial<1);
 assert.equal(pauseResuscitation(recovering).myocardial,recovering.myocardial);
 assert.equal(applyResuscitation(recovering,{type:'arrest'}).myocardial,0);

 const {myocardial,...earlierDraft}=recovering;
 const restored=cleanResuscitation(earlierDraft);
 assert.ok(Math.abs(restored.myocardial-myocardial)<1e-12);
 assert.equal(cleanResuscitation({...recovering,myocardial:NaN}),null);
});

test('authority loss clears compression force and resume adds no elapsed wall time',()=>{
 const cpr=advance(applyResuscitation(initializeResuscitation(healthy),{type:'cpr',ventilating:true,quality:61}),20);
 const frozen=pauseResuscitation(cpr);
 assert.equal(frozen.paused,true);
 assert.deepEqual(frozen.perfusion,noFlow);
 assert.deepEqual(advance(frozen,30),frozen);
 assert.equal(applyResuscitation(frozen,{type:'rosc'}),null);
 const resumed=resumeResuscitation(frozen);
 assert.equal(resumed.paused,false);
 assert.equal(resumed.elapsed,20);
 assert.equal(resumed.quality,61);
 assert.ok(advance(resumed,1).perfusion.compressions>0);
 const rosc=applyResuscitation(cpr,{type:'rosc'});
 assert.deepEqual(pauseResuscitation(rosc).perfusion,rosc.perfusion);
});

test('serialization, timestep independence and extreme values are bounded',()=>{
 const cpr=applyResuscitation(initializeResuscitation(healthy),{type:'cpr',ventilating:true});
 assert.deepEqual(cleanResuscitation(JSON.parse(JSON.stringify(cpr))),cpr);
 assert.deepEqual(stepResuscitation(cpr,90),stepResuscitation(cpr,0.5));
 for(const invalid of [-1,0,Infinity,NaN,'0.5']){
  assert.deepEqual(stepResuscitation(cpr,invalid),cpr);
 }
 assert.equal(cleanResuscitation({...cpr,version:2}),null);
 assert.equal(cleanResuscitation({...cpr,perfusion:{...cpr.perfusion,sys:NaN}}),null);
 assert.equal(applyResuscitation(cpr,{type:'shock'}),null);
 const finite=advance(applyResuscitation(initializeResuscitation({
  sys:-1,dia:10000,hr:500,rr:-8,etco2:Infinity,co:10000,
 }),{type:'rosc',ventilating:true}),50);
 assert.equal(finite.perfusion.sys,0);
 assert.equal(finite.perfusion.dia,0);
 assert.ok(Object.values(finite.perfusion).every(Number.isFinite));
 const small=advance(cpr,10,0.1).perfusion;
 const big=advance(cpr,10,0.5).perfusion;
 assert.ok(Math.abs(small.sys-big.sys)<0.001);
 assert.ok(Math.abs(small.etco2-big.etco2)<0.4);
});
