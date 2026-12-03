import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/pharmacology-core.js';

const engine=globalThis.SimtactPharmacology;
const {initializeTherapy,applyTherapy,stepTherapy,deriveTherapy,therapySummary,convertAmount,cleanTherapy}=engine;
const dose=(id,drug,amount,unit='mcg',route='iv')=>({type:'dose',id,drug,dose:amount,unit,route});
const start=(id,drug,amount,unit='mcg/min',route='iv')=>({type:'start',id,drug,dose:amount,unit,route});
const advance=(state,seconds,perfusion=5.25,interval=0.5)=>{
  for(let time=0;time<seconds-1e-8;time+=interval){
    state=stepTherapy(state,Math.min(interval,seconds-time),{perfusion});
  }
  return state;
};
const find=(state,drug)=>therapySummary(state).active.find(entry=>entry.drug===drug);
const nearly=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`);

test('dimensional conversion separates mass, volume, body weight and hours',()=>{
  assert.equal(convertAmount('epinephrine',0.5,'mg',50),500);
  assert.equal(convertAmount('dobutamine',3,'mcg/kg/min',50,true),150);
  assert.equal(convertAmount('dobutamine',0.18,'mg/kg/h',50,true),150);
  assert.equal(convertAmount('crystalloid',1.2,'mL/kg',50),60);
  assert.equal(convertAmount('crystalloid',1200,'mL/h',50,true),20);
  assert.equal(convertAmount('crystalloid',8,'mg',70),null);
  assert.equal(convertAmount('epinephrine',10,'mL',70),null);
  assert.equal(convertAmount('epinephrine',10,'mcg',70,true),null);
  assert.equal(convertAmount('epinephrine',10,'mcg/min',70),null);
  assert.equal(convertAmount('epinephrine',4,'µg',70),null);
  assert.equal(convertAmount('epinephrine',1,'mg/kg',351),null);
  assert.equal(convertAmount('epinephrine',0,'mg',70),null);
  assert.equal(convertAmount('epinephrine',Number.POSITIVE_INFINITY,'mg',70),null);
  assert.equal(convertAmount('epinephrine',1e7,'mg',70),null);
});

test('empty state is exactly neutral and does not advance without authorized time',()=>{
  const baseline=initializeTherapy();
  const neutral={chronotropy:0,inotropy:0,arterialTone:0,coronaryPerfusion:0,conduction:0,volume:0};
  assert.deepEqual(deriveTherapy(null),neutral);
  assert.deepEqual(deriveTherapy(advance(baseline,30)),neutral);
  assert.strictEqual(stepTherapy(baseline,-1),baseline);
  assert.strictEqual(stepTherapy(baseline,Number.POSITIVE_INFINITY),baseline);
  assert.equal(stepTherapy(baseline,100).elapsed,0.5);
  const restored=JSON.parse(JSON.stringify(baseline));
  assert.deepEqual(cleanTherapy(restored),baseline);
  assert.equal(cleanTherapy({...baseline,elapsed:-1}),null);
  assert.equal(cleanTherapy({...baseline,version:2}),null);
});

test('registration, flow-dependent arrival and effect remain separate during arrest',()=>{
  const injected=applyTherapy(initializeTherapy(),dose('epi-1','epinephrine',500));
  assert.equal(injected.journal[0].at,0);
  assert.equal(injected.journal[0].canonicalAmount,500);
  assert.equal(find(injected,'epinephrine').intensity,0);
  assert.equal(find(injected,'epinephrine').pending,500/350);
  const noFlow=advance(injected,20,0);
  assert.equal(noFlow.compartments.epinephrine.central,0);
  assert.equal(noFlow.compartments.epinephrine.iv,500);
  assert.equal(deriveTherapy(noFlow).arterialTone,0);
  const lowFlow=advance(noFlow,16,1.3);
  const normalFlow=advance(noFlow,16);
  assert.equal(lowFlow.journal.length,1);
  assert.ok(lowFlow.compartments.epinephrine.iv>normalFlow.compartments.epinephrine.iv);
  assert.ok(find(lowFlow,'epinephrine').intensity>0);
  assert.ok(find(lowFlow,'epinephrine').intensity<find(normalFlow,'epinephrine').intensity);
  const io=applyTherapy(initializeTherapy(),dose('epi-io','epinephrine',500,'mcg','io'));
  assert.ok(find(advance(io,9),'epinephrine').intensity<find(advance(injected,9),'epinephrine').intensity);
});

test('boli accumulate with bounded saturation and normalize across routes and doses',()=>{
  let state=applyTherapy(initializeTherapy(),dose('a','epinephrine',350));
  state=advance(state,15);
  const single=advance(state,15);
  const repeated=advance(applyTherapy(state,dose('b','epinephrine',350)),15);
  assert.deepEqual(repeated.journal.map(entry=>entry.at),[0,15]);
  assert.ok(find(repeated,'epinephrine').exposure>find(single,'epinephrine').exposure);
  assert.ok(deriveTherapy(repeated).arterialTone>deriveTherapy(single).arterialTone);
  const large=advance(applyTherapy(state,dose('large','epinephrine',1e9)),15);
  const extreme=deriveTherapy(large);
  assert.ok(find(large,'epinephrine').intensity>0.99);
  assert.ok(extreme.arterialTone<70);
  assert.ok(extreme.chronotropy<38);
  assert.ok(extreme.conduction<0.12);
  for(const field of Object.values(extreme))assert.ok(Number.isFinite(field));
});

test('infusion start, titration and stop govern delivery independently of residual effect',()=>{
  let state=applyTherapy(initializeTherapy(50),start('pump','norepinephrine',1.2,'mcg/kg/h'));
  assert.equal(state.infusions[0].rate,1);
  state=advance(state,30);
  nearly(state.infusions[0].delivered,0.5);
  const atFirstRate=find(state,'norepinephrine').intensity;
  state=applyTherapy(state,{id:'higher',type:'rate',infusionId:'pump',dose:3,unit:'mcg/min'});
  state=advance(state,60);
  nearly(state.infusions[0].delivered,3.5);
  assert.ok(find(state,'norepinephrine').intensity>atFirstRate);
  state=applyTherapy(state,{id:'stop',type:'stop',infusionId:'pump'});
  assert.equal(state.infusions.length,0);
  assert.equal(therapySummary(state).last.id,'higher');
  const intensityAtStop=find(state,'norepinephrine').intensity;
  const washed=advance(state,160);
  assert.ok(intensityAtStop>find(washed,'norepinephrine').intensity);
  assert.ok(find(washed,'norepinephrine').intensity>0);
  assert.deepEqual(washed.journal.map(entry=>entry.at),[0,30,90]);
});

test('crystalloid administration in mL is independent of its effective preload offset',()=>{
  let state=applyTherapy(initializeTherapy(70),dose('fluid','crystalloid',6,'mL/kg'));
  assert.equal(therapySummary(state).fluidDelivered,420);
  assert.equal(therapySummary(state).effectiveVolume,0);
  const withoutFlow=advance(state,30,0);
  assert.equal(therapySummary(withoutFlow).fluidDelivered,420);
  assert.equal(therapySummary(withoutFlow).effectiveVolume,0);
  state=applyTherapy(state,start('fluids-pump','crystalloid',600,'mL/h'));
  state=advance(state,60);
  nearly(therapySummary(state).fluidDelivered,430);
  nearly(state.infusions[0].delivered,10);
  const offset=deriveTherapy(state).volume;
  assert.ok(offset>0&&offset<45);
  assert.equal(deriveTherapy(state).arterialTone,0);
  const cleared=applyTherapy(state,{type:'clear',id:'manual'});
  assert.equal(therapySummary(cleared).effectiveVolume,0);
  nearly(therapySummary(cleared).fluidDelivered,430);
  assert.equal(cleared.infusions.length,0);
});

test('atropine, amiodarone and adenosine distinguish sinus reserve, nodal conduction and ventricular rhythm',()=>{
  const atropine=advance(applyTherapy(initializeTherapy(),dose('a','atropine',500)),25);
  const slow=deriveTherapy(atropine,{rhythm:'sinus',intrinsicRate:45});
  const fast=deriveTherapy(atropine,{rhythm:'sinus',intrinsicRate:105});
  const infranodal=deriveTherapy(atropine,{rhythm:'bav2b',intrinsicRate:40});
  const vf=deriveTherapy(atropine,{rhythm:'vf',intrinsicRate:0});
  assert.ok(slow.chronotropy>0&&slow.conduction>0);
  assert.equal(fast.chronotropy,0);
  assert.equal(infranodal.conduction,0);
  assert.equal(vf.chronotropy,0);
  assert.equal(vf.conduction,0);

  const adenosine=applyTherapy(initializeTherapy(),dose('aden','adenosine',6600));
  const action=advance(adenosine,5);
  assert.ok(deriveTherapy(action,{rhythm:'svt'}).conduction<0);
  assert.equal(deriveTherapy(action,{rhythm:'svt'}).chronotropy,0);
  assert.ok(engine.deriveConventionalTherapy(action,75).chronotropy<0);
  assert.equal(engine.deriveConventionalTherapy(null,75),undefined);
  assert.equal(deriveTherapy(action,{rhythm:'vt'}).conduction,0);
  assert.equal(deriveTherapy(action,{rhythm:'sinus',paceElectrical:true}).conduction,0);
  const after=advance(action,80);
  assert.ok(Math.abs(deriveTherapy(after,{rhythm:'af'}).conduction)<0.001);
  const parked=advance(adenosine,20,0);
  assert.equal(find(parked,'adenosine').intensity,0);
  assert.ok(parked.compartments.adenosine.iv<6600);

  const amiodarone=advance(applyTherapy(initializeTherapy(),dose('amio','amiodarone',100000)),45);
  assert.ok(deriveTherapy(amiodarone,{rhythm:'af'}).conduction<0);
  assert.equal(deriveTherapy(amiodarone,{rhythm:'vf'}).conduction,0);
  const override=applyTherapy(amiodarone,{id:'no-auto',type:'controls',automaticConduction:false});
  assert.equal(deriveTherapy(override,{rhythm:'af'}).conduction,0);
  assert.deepEqual(override.compartments,amiodarone.compartments);
});

test('associations preserve separate channels and new domains reuse remaining exposure',()=>{
  let combined=applyTherapy(initializeTherapy(),dose('epi','epinephrine',1e9));
  combined=applyTherapy(combined,dose('nor','norepinephrine',1e9));
  combined=applyTherapy(combined,dose('dobut','dobutamine',1e9));
  const arrest=advance(combined,20,2.1);
  const vf=deriveTherapy(arrest,{rhythm:'vf'});
  assert.equal(vf.chronotropy,0);
  assert.equal(vf.arterialTone,100);
  assert.equal(vf.inotropy,100);
  const recovery=advance(arrest,12,4.2);
  assert.deepEqual(recovery.journal,arrest.journal);
  assert.equal(recovery.elapsed,32);
  assert.ok(deriveTherapy(recovery,{rhythm:'sinus'}).chronotropy>0);
});

test('stored IDs prevent replays across reconnect, and journal quota preserves stop and manual override',()=>{
  const original=applyTherapy(initializeTherapy(),dose('same','epinephrine',25));
  assert.strictEqual(applyTherapy(original,dose('same','epinephrine',35)),original);
  const restored=JSON.parse(JSON.stringify(original));
  assert.strictEqual(applyTherapy(restored,dose('same','epinephrine',25)),restored);
  assert.equal(applyTherapy(restored,{...dose('wrong','epinephrine',25),extra:true}),null);
  assert.equal(applyTherapy(restored,dose('wrong','epinephrine',25,'mcg','im')),null);
  assert.equal(applyTherapy(restored,dose('wrong','__proto__',25)),null);
  assert.equal(applyTherapy(restored,{id:'new-weight',type:'weight',weight:100}),null);
  assert.equal(therapySummary(restored).weightEditable,false);
  let full=applyTherapy(initializeTherapy(),start('pump','epinephrine',25));
  for(let i=0;i<engine.limits.maxJournal-3;i++){
    full=applyTherapy(full,{id:`control-${i}`,type:'controls',automaticConduction:false});
    assert.ok(full);
  }
  assert.equal(applyTherapy(full,dose('extra','epinephrine',25)),null);
  full=applyTherapy(full,{id:'stop',type:'stop',infusionId:'pump'});
  assert.equal(full.infusions.length,0);
  full=applyTherapy(full,{id:'clear',type:'clear'});
  assert.equal(full.journal.length,engine.limits.maxJournal);
  assert.ok(therapySummary(full).weightEditable);
});

test('small accepted timesteps reproduce equivalent exposure within simulation error',()=>{
  const startState=applyTherapy(initializeTherapy(),dose('step-comp','epinephrine',650));
  const slow=advance(startState,30,5.25,0.5);
  const fast=advance(startState,30,5.25,0.1);
  const slowEffect=find(slow,'epinephrine').intensity;
  const fastEffect=find(fast,'epinephrine').intensity;
  nearly(slowEffect,fastEffect,0.002);
  nearly(slow.compartments.epinephrine.iv,fast.compartments.epinephrine.iv,1e-8);
});
