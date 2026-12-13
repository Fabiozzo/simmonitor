import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/disease-core.js';

const disease=globalThis.SimtactDisease;
const profiles=['hemorrhage','sepsis','cardiogenic-left','cardiogenic-right',
  'pulmonary-embolism','tension-pneumothorax'];
const severities=['mild','moderate','severe'];
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);
const make=(profile,options={})=>disease.initialize({profile,...options});

test('disease settings are additive, bounded and reject invalid profiles and inputs',()=>{
  assert.deepEqual(disease.validateSettings({profile:'hemorrhage'}),{
    profile:'hemorrhage',severity:'moderate',progression:false,compensation:'compensated',reserve:100,priorMinutes:0
  });
  const invalid=[null,[],{},{profile:'constructor'},{profile:{toString:0}},{profile:'PE'},
    {profile:'hemorrhage',severity:'extreme'},{profile:'hemorrhage',severity:{toString:0}},
    {profile:'sepsis',progression:1},{profile:'sepsis',priorMinutes:1441},
    {profile:'sepsis',reserve:-1},{profile:'sepsis',compensation:'late'},
    {profile:'sepsis',bleedingRate:0.02},{profile:'hemorrhage',bleedingRate:0.081},
    {profile:'sepsis',hr:110}];
  for(const settings of invalid){
    assert.equal(disease.validateSettings(settings),null);
    assert.equal(disease.initialize(settings),null);
  }
  assert.equal(disease.advance({version:1},0.5),null);
  assert.equal(disease.modifiers(null),null);
});

test('every profile scales with severity, selected history, progression and compensatory reserve',()=>{
  for(const profile of [...profiles,'copd','pulmonary-edema','scape','hf-congestion','lv-shock']){
    const levels=severities.map(severity=>make(profile,{severity}));
    assert.ok(levels[0].burden<levels[1].burden&&levels[1].burden<levels[2].burden,profile);
    const stable=make(profile,{priorMinutes:30});
    assert.equal(disease.advance(stable,1800).burden,stable.burden);
    const progressing=make(profile,{progression:true,priorMinutes:8});
    assert.ok(progressing.burden>stable.burden,profile);
    const after=disease.advance(progressing,120);
    assert.ok(after.burden>progressing.burden,profile);
    assert.equal(after.elapsed,120);
    assert.equal(progressing.elapsed,0);
    assert.equal(disease.modifiers(make(profile,{reserve:60})).reserve,60);
    assert.equal(disease.modifiers(make(profile,{reserve:60,compensation:'decompensated'})).reserve,15);
  }
});

test('acute whole-blood loss reduces native volume and red-cell mass while concentration is preserved',()=>{
  const initial=disease.initialize({profile:'hemorrhage',progression:true,bleedingRate:0.03},{hemoglobin:12});
  const after=disease.advance(initial,60);
  close(after.hemorrhage.bloodLoss-initial.hemorrhage.bloodLoss,0.03);
  close(initial.hemorrhage.redCellMass-after.hemorrhage.redCellMass,0.03);
  assert.ok(disease.modifiers(after).volume<disease.modifiers(initial).volume);
  close(disease.modifiers(after).hemoglobin,12);
  const extreme=disease.advance(after,1800);
  assert.ok(extreme.hemorrhage.bloodLoss<=0.76);
  assert.ok(extreme.hemorrhage.redCellMass>0);
  for(const output of Object.values(disease.modifiers(extreme)))assert.ok(output===null||Number.isFinite(output));
});

test('crystalloid dilutes circulating red cells without adding red cells or stopping the bleed',()=>{
  const initial=make('hemorrhage',{progression:true,bleedingRate:0.03});
  const warm=initial.hemorrhage;
  const onFluid=disease.advance(initial,60,{retainedCrystalloidFraction:0.20});
  const untreated=disease.advance(initial,60);
  assert.equal(onFluid.source,1);
  assert.equal(onFluid.hemorrhage.bloodLoss,untreated.hemorrhage.bloodLoss);
  close(disease.modifiers(onFluid).volume,disease.modifiers(untreated).volume);
  assert.ok(disease.modifiers(onFluid).hemoglobin<disease.modifiers(untreated).hemoglobin);
  close(warm.redCellMass-onFluid.hemorrhage.redCellMass,0.03*warm.redCellMass/(1-warm.bloodLoss+0.20));
  const controlled=disease.intervene(onFluid,{type:'control'});
  assert.ok(controlled);
  assert.equal(controlled.source,0);
  assert.deepEqual(controlled.hemorrhage,onFluid.hemorrhage);
  const after=disease.advance(controlled,60,{retainedCrystalloidFraction:0.1});
  close(after.hemorrhage.bloodLoss,onFluid.hemorrhage.bloodLoss);
  close(after.hemorrhage.redCellMass,onFluid.hemorrhage.redCellMass);
  assert.ok(disease.modifiers(after).hemoglobin>disease.modifiers(onFluid).hemoglobin);
  assert.deepEqual(disease.availableInterventions(controlled),[]);
});

test('zero perfusing flow suspends simulated blood loss without controlling its source',()=>{
  const initial=make('hemorrhage',{progression:true,bleedingRate:0.03});
  const noFlow=disease.advance(initial,60,{hemorrhageFlowFraction:0});
  assert.deepEqual(noFlow.hemorrhage,initial.hemorrhage);
  assert.equal(noFlow.elapsed,60);
  assert.deepEqual(disease.availableInterventions(noFlow),[{type:'control'}]);
  const lowFlow=disease.advance(noFlow,60,{hemorrhageFlowFraction:0.2});
  close(lowFlow.hemorrhage.bloodLoss-initial.hemorrhage.bloodLoss,0.006);
  close(initial.hemorrhage.redCellMass-lowFlow.hemorrhage.redCellMass,0.006);
  const recovered=disease.advance(lowFlow,60);
  close(recovered.hemorrhage.bloodLoss-lowFlow.hemorrhage.bloodLoss,0.03);
});

test('sepsis and distinct ventricular and obstructive substrates affect separate mechanisms',()=>{
  const [sepsis,left,right,embolism,thorax]=profiles.slice(1).map(profile=>disease.modifiers(make(profile,{severity:'severe'})));
  assert.ok(sepsis.svr<0&&sepsis.venousTone<0&&sepsis.contractility<0);
  assert.ok(sepsis.microcirculation<1&&sepsis.oxygenUse<1&&sepsis.demand>1&&sepsis.clearance<1&&sepsis.stress>0);
  assert.ok(left.contractility<0&&left.shunt>0);
  assert.equal(left.obstruction,0);
  assert.ok(right.obstruction>0&&right.rvFunction<100);
  assert.equal(right.contractility,0);
  assert.equal(right.alveolarDeadSpace,0);
  assert.ok(embolism.obstruction>0&&embolism.alveolarDeadSpace>0);
  assert.equal(embolism.rvFunction,100);
  assert.equal(embolism.thoracicPressure,0);
  assert.ok(thorax.thoracicPressure>0&&thorax.complianceMultiplier<1&&thorax.shunt>0&&thorax.alveolarDeadSpace>0);
  assert.equal(thorax.obstruction,0);
  for(const modifiers of [sepsis,left,right,embolism,thorax]){
    assert.equal(modifiers.hemoglobin,null);
    for(const vital of ['hr','sys','dia','rr','spo2','etco2'])assert.equal(Object.hasOwn(modifiers,vital),false);
  }
});

test('causal relief accepts explicit progress only in the proper obstructive profile',()=>{
  for(const profile of profiles.slice(-2)){
    const untreated=make(profile,{progression:true});
    assert.deepEqual(disease.availableInterventions(untreated),[{type:'relieve'}]);
    assert.equal(disease.intervene(untreated,{type:'control'}),null);
    assert.equal(disease.intervene(untreated,{type:'relieve',remaining:1}),null);
    assert.equal(disease.intervene(untreated,{type:'relieve',remaining:null}),null);
    const half=disease.intervene(untreated,{type:'relieve',remaining:0.5});
    close(disease.modifiers(half).alveolarDeadSpace,disease.modifiers(untreated).alveolarDeadSpace/2);
    assert.equal(disease.intervene(half,{type:'relieve',remaining:0.6}),null);
    const relieved=disease.intervene(half,{type:'relieve'});
    const after=disease.advance(relieved,1800);
    assert.equal(after.source,0);
    assert.equal(after.burden,relieved.burden);
    assert.equal(disease.modifiers(after).thoracicPressure,0);
    assert.equal(disease.modifiers(after).obstruction,0);
    assert.equal(disease.modifiers(after).complianceMultiplier,1);
    assert.equal(disease.modifiers(after).rvFunction,null);
  }
  assert.equal(disease.intervene(make('sepsis'),{type:'relieve'}),null);
  assert.equal(disease.intervene(make('hemorrhage'),{type:'control'}),null);
});

test('domain evolution is independent of serialization and uses simulated intervals',()=>{
  for(const profile of [...profiles,'copd','pulmonary-edema','scape','hf-congestion','lv-shock']){
    const untreated=make(profile,{progression:true,priorMinutes:5});
    const settings={retainedCrystalloidFraction:0.2};
    const split=disease.advance(disease.advance(untreated,120,settings),180,settings);
    const continuous=disease.advance(structuredClone(untreated),300,settings);
    assert.deepEqual(disease.advance(JSON.parse(JSON.stringify(untreated)),300,settings),continuous);
    close(split.burden,continuous.burden);
    assert.equal(split.elapsed,continuous.elapsed);
    if(split.hemorrhage)close(split.hemorrhage.redCellMass,continuous.hemorrhage.redCellMass);
    assert.equal(disease.advance(untreated,0),untreated);
    assert.equal(disease.advance(untreated,-1),untreated);
    assert.equal(disease.advance(untreated,Infinity),untreated);
  }
});
