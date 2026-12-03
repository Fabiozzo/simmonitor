import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/resuscitation-core.js';

const {
  initializeResuscitation, cleanResuscitation, applyResuscitation,
  stepResuscitation, pauseResuscitation, resumeResuscitation,
  compressionPreset, compressionFraction, measureResuscitationInterval,
  cleanEffects, modulateElectrical,
}=globalThis.SimtactResuscitation;

const healthy={sys:117,dia:75,hr:75,rr:14,etco2:36,co:5.25};
const pathological={sys:63,dia:38,hr:89,rr:24,etco2:27,co:2.6};
const noFlow={spontaneous:0,compressions:0,sys:0,dia:0,etco2:0,rightAtrial:0,cpp:0,pulmonary:0,coronaryFlow:0};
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
 const restored=cleanResuscitation({...earlierDraft,version:1});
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
 assert.equal(cleanResuscitation({...cpr,version:3}),null);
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

test('compression depth, recoil and cadence act independently with a fast reversible preset',()=>{
 const preset=applyResuscitation(initializeResuscitation(healthy),{type:'cpr',quality:100,ventilation:100});
 const separate=change=>applyResuscitation(preset,{type:'settings',...change});
 const p=advance(preset,30).perfusion;
 const shallow=advance(separate({depth:3}),30).perfusion;
 const unreleased=advance(separate({recoil:10}),30).perfusion;
 const slow=advance(separate({rate:75}),30).perfusion;
 const rapid=advance(separate({rate:140}),30).perfusion;
 assert.equal(compressionPreset(preset),100);
 assert.equal(compressionPreset(separate({depth:3})),null);
 assert.equal(compressionPreset(separate({rate:75})),100);
 for(const variant of [shallow,unreleased,slow,rapid]) assert.ok(variant.compressions<p.compressions);
 assert.ok(unreleased.rightAtrial>p.rightAtrial);
 assert.ok(unreleased.cpp<p.cpp);
 assert.equal(p.cpp,p.dia-p.rightAtrial);
 assert.ok(p.dia>=30&&p.etco2>=25);
 assert.equal(p.spontaneous,0);
});

test('volume loss and obstruction impair CPR flow; higher tone can increase pressure while reducing flow',()=>{
 const simulate=substrate=>advance(applyResuscitation(initializeResuscitation(healthy,substrate),
  {type:'cpr',quality:100,ventilation:100}),30).perfusion;
 const normal=simulate({});
 const dry=simulate({volume:45});
 const obstructed=simulate({obstruction:65});
 const constricted=simulate({svr:160});
 for(const variant of [dry,obstructed]){
  assert.ok(variant.compressions<normal.compressions&&variant.cpp<normal.cpp&&variant.etco2<normal.etco2);
 }
 assert.ok(obstructed.rightAtrial>normal.rightAtrial);
 assert.ok(constricted.compressions<normal.compressions);
 assert.ok(constricted.dia>normal.dia);
});

test('the capnography proxy distinguishes absent, low, nominal and high ventilation from pulmonary flow',()=>{
 const simulate=ventilation=>advance(applyResuscitation(initializeResuscitation(healthy),
  {type:'cpr',quality:100,ventilation}),30);
 const absent=simulate(0);
 const veryLow=simulate(2);
 const insufficient=simulate(25);
 const prescribed=simulate(100);
 const excess=simulate(200);
 assert.equal(absent.perfusion.etco2,0);
 assert.equal(absent.ventilating,false);
 assert.equal(veryLow.ventilating,true);
 assert.ok(veryLow.perfusion.etco2>0&&veryLow.perfusion.etco2<prescribed.perfusion.etco2);
 assert.ok(insufficient.perfusion.etco2>prescribed.perfusion.etco2);
 assert.ok(excess.perfusion.etco2>0&&excess.perfusion.etco2<prescribed.perfusion.etco2);
 for(const state of [absent,veryLow,insufficient,excess]){
  assert.equal(state.perfusion.pulmonary,prescribed.perfusion.pulmonary);
 }
 for(const state of [absent,excess]){
  assert.ok(state.phase==='cpr'&&state.perfusion.spontaneous===0);
 }
});

test('arrest durations follow the simulated clock, carry through rearrest and exclude ROSC',()=>{
 const arrest=advance(initializeResuscitation(healthy),5);
 const cpr=advance(applyResuscitation(arrest,{type:'cpr'}),8);
 const interrupted=advance(applyResuscitation(cpr,{type:'stop-cpr'}),3);
 assert.deepEqual(interrupted.time,{noFlow:8,lowFlow:8,compressions:8});
 assert.equal(compressionFraction(interrupted),0.5);
 assert.deepEqual(measureResuscitationInterval(cpr,0.2),{noFlow:0,lowFlow:0.2,compressions:0.2});
 const paused=pauseResuscitation(interrupted);
 assert.deepEqual(advance(paused,30).time,interrupted.time);
 assert.deepEqual(measureResuscitationInterval(paused,0.4),{noFlow:0,lowFlow:0,compressions:0});
 const rosc=advance(applyResuscitation(resumeResuscitation(paused),{type:'rosc'}),20);
 assert.deepEqual(rosc.time,interrupted.time);
 const rearrest=advance(applyResuscitation(rosc,{type:'arrest'}),1);
 assert.deepEqual(rearrest.time,{noFlow:9,lowFlow:8,compressions:8});
});

test('pseudo-PEA and pacing support residual mechanics without ROSC, and independent recovery strength allows shock',()=>{
 const start=initializeResuscitation(pathological,{contractility:65});
 const residual=advance(applyResuscitation(start,{type:'settings',pseudoPea:16,ventilation:80}),30);
 assert.equal(residual.phase,'arrest');
 assert.ok(Math.abs(residual.myocardial-0.16)<0.001);
 assert.ok(residual.perfusion.spontaneous>0&&residual.perfusion.spontaneous<0.85);
 assert.equal(residual.perfusion.compressions,0);
 assert.deepEqual(residual.time,{noFlow:0,lowFlow:30,compressions:0});
 const loss=applyResuscitation(residual,{type:'settings',pseudoPea:0});
 assert.equal(loss.perfusion.spontaneous,0);
 const withPacer=advance(applyResuscitation(loss,{type:'settings',pacingMechanical:true}),20);
 const offPacer=applyResuscitation(withPacer,{type:'settings',pacingMechanical:false});
 assert.ok(withPacer.perfusion.spontaneous>offPacer.perfusion.spontaneous);
 assert.equal(withPacer.phase,'arrest');
 const stable=advance(applyResuscitation(residual,{type:'rosc',roscFunction:90}),90);
 const shock=advance(applyResuscitation(residual,{type:'rosc',roscFunction:27}),90);
 assert.equal(stable.phase,'rosc');
 assert.equal(shock.phase,'rosc');
 assert.ok(Math.abs(stable.myocardial-0.9)<0.005);
 assert.ok(Math.abs(shock.myocardial-0.27)<0.005);
 assert.ok(stable.perfusion.sys>pathological.sys&&shock.perfusion.sys<pathological.sys);
 assert.equal(stable.substrate.contractility,65);
 const rearrest=applyResuscitation(stable,{type:'arrest'});
 assert.equal(rearrest.perfusion.spontaneous,0);
 assert.equal(rearrest.pseudoPea,0);
});

test('ROSC keeps existing residual arterial pressure and mechanics while a low recovery target develops',()=>{
 const state=initializeResuscitation(pathological);
 const pseudo=advance(applyResuscitation(state,{type:'settings',pseudoPea:20,ventilation:100}),45);
 const declared=applyResuscitation(pseudo,{type:'rosc',roscFunction:5});
 assert.equal(declared.myocardial,pseudo.myocardial);
 for(const key of ['spontaneous','sys','dia','etco2','rightAtrial','cpp']){
  assert.equal(declared.perfusion[key],pseudo.perfusion[key],key);
 }
 const developed=advance(declared,45);
 assert.ok(developed.myocardial<declared.myocardial);
 assert.ok(developed.perfusion.sys<declared.perfusion.sys);
 assert.ok(developed.perfusion.spontaneous<declared.perfusion.spontaneous);
 assert.equal(developed.phase,'rosc');
});

test('version 1 snapshots migrate without changing stored pressure or inferring old arrest totals',()=>{
 const legacy={
  version:1,phase:'cpr',paused:false,quality:100,rate:110,ventilating:true,elapsed:20,baseline:healthy,
  perfusion:{spontaneous:0,compressions:1.6,sys:65,dia:24,etco2:14},
 };
 const migrated=cleanResuscitation(legacy);
 assert.equal(migrated.version,2);
 assert.equal(migrated.depth,6);
 assert.equal(migrated.recoil,100);
 assert.equal(migrated.ventilation,100);
 assert.equal(migrated.perfusion.sys,65);
 assert.equal(migrated.perfusion.etco2,14);
 assert.deepEqual(migrated.time,{noFlow:0,lowFlow:0,compressions:0});
 assert.deepEqual(cleanResuscitation(JSON.parse(JSON.stringify(migrated))),migrated);
 assert.deepEqual(stepResuscitation(migrated,0.5).time,{noFlow:0,lowFlow:0.5,compressions:0.5});
});

test('future effect channels are bounded and act separately with a neutral default',()=>{
 const effects=cleanEffects({chronotropy:500,inotropy:NaN,conduction:-8});
 assert.deepEqual(effects,{chronotropy:120,inotropy:0,arterialTone:0,coronaryPerfusion:0,conduction:-1,volume:0});
 assert.deepEqual(modulateElectrical({rate:75},{chronotropy:20,conduction:-0.3}),{rate:95,conduction:0.7});
 const cpr=advance(applyResuscitation(initializeResuscitation(healthy),{type:'cpr',quality:100}),20);
 const normal=stepResuscitation(cpr,0.5);
 assert.deepEqual(stepResuscitation(cpr,0.5,{}),normal);
 const coronaryEffect=stepResuscitation(cpr,0.5,{coronaryPerfusion:25});
 assert.equal(coronaryEffect.perfusion.cpp,normal.perfusion.cpp);
 assert.ok(coronaryEffect.perfusion.coronaryFlow>normal.perfusion.coronaryFlow);
 const toneEffect=stepResuscitation(cpr,0.5,{arterialTone:30});
 assert.ok(toneEffect.perfusion.dia>normal.perfusion.dia);
 assert.ok(toneEffect.perfusion.compressions<normal.perfusion.compressions);
 const rosc=applyResuscitation(cpr,{type:'rosc'});
 assert.ok(stepResuscitation(rosc,0.5,{inotropy:20}).myocardial>stepResuscitation(rosc,0.5).myocardial);
});

test('effective fluid preload affects CPR and ROSC without mutating stored substrate',()=>{
 const state=initializeResuscitation(pathological,{volume:50});
 const cpr=advance(applyResuscitation(state,{type:'cpr'}),8);
 const rosc=applyResuscitation(cpr,{type:'rosc'});
 for(const [sample,metric] of [[cpr,'compressions'],[rosc,'spontaneous']]){
  assert.deepEqual(stepResuscitation(sample,0.5,{volume:0}),stepResuscitation(sample,0.5));
  const withFluid=stepResuscitation(sample,0.5,{volume:20});
  assert.ok(withFluid.perfusion[metric]>stepResuscitation(sample,0.5).perfusion[metric]);
  assert.deepEqual(withFluid.substrate,sample.substrate);
  assert.deepEqual(withFluid.baseline,sample.baseline);
 }
});
