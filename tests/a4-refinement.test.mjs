import test from 'node:test';
import assert from 'node:assert/strict';
import {admission,ventilate,references,settings} from '../scripts/a4-copd-protocol.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {reference} from '../scripts/a2-3cpo.mjs';
import {arm} from '../scripts/a2-edema.mjs';
import {startSepsis,control} from '../scripts/a2-sepsis.mjs';
import {prepareRespiration} from '../src/session-cardiopulmonary.js';
import '../public/disease-core.js';
import '../public/metabolism-core.js';
const d=globalThis.SimtactDisease,m=globalThis.SimtactMetabolism;
test('A4 candidate is opt-in, profile scoped, and persisted by validation',()=>{
  assert.equal(d.validateSettings({profile:'hemorrhage',clinicalRefinement:1}),null);
  assert.equal(d.validateSettings({profile:'sepsis',clinicalRefinement:1}),null);
  assert.equal(d.validateSettings({profile:'copd',clinicalRefinement:2}),null);
  assert.equal(d.validateSettings({profile:'copd',clinicalRefinement:1}).clinicalRefinement,1);
  assert.equal(d.validateSettings({profile:'copd'}).clinicalRefinement,undefined);
});
test('A4 COPD: candidate effort remains finite, independent of outcome label, and respects apnea',()=>{
  const input=references[1],opts={refined:true,reserve:0.35,strength:0.45};
  const a=admission(input,opts),b=admission({...input,id:'x',endCO2:40},opts);
  assert.deepEqual(a,b);
  const run=advance(ventilate(a,settings[1]),60),s=run.state;
  assert.equal(s.cardioPulmonary.muscles.refinement,1);
  assert.ok(s.cardioPulmonary.muscles.depthStimulus>=0&&s.cardioPulmonary.muscles.depthStimulus<=0.25);
  assert.ok(Number.isFinite(s.cardioPulmonary.mechanics.copdWork.volume));
  const apnea=prepareRespiration({...s,cardioPulmonary:{...s.cardioPulmonary,drive:0}},0.5);
  assert.equal(apnea.mechanics.effectiveDrive,0);
  assert.equal(apnea.mechanics.copdWork.rate,0);
  assert.equal(apnea.muscles.load,0);
  assert.deepEqual(advance(JSON.parse(JSON.stringify(run)),5).state,advance(run,5).state);
});
test('A4 extraction: overlap only moderates joint penalty, not a single defect or oxygen conservation',()=>{
  const mechanics={source:'spontaneous',fio2:0.21,rr:14,alveolarVentilation:4.4};
  const run=(p,u,overlap)=>m.initializeMetabolism({gas:{pao2:90,paco2:40,sao2:97,rr:14},
    mechanics,perfusion:2,weight:70,modelVersion:2,effects:{tissuePerfusion:p,oxygenUtilization:u,extractionOverlap:overlap}});
  assert.equal(run(.4,1,false).oxygen.vo2,run(.4,1,true).oxygen.vo2);
  const base=run(.4,.7,false),candidate=run(.4,.7,true);
  assert.ok(candidate.oxygen.vo2>base.oxygen.vo2&&candidate.oxygen.vo2<=candidate.oxygen.do2);
  assert.ok(candidate.oxygen.svo2<base.oxygen.svo2);
  const runState=advance(startSepsis('mixed','severe',true,{clinicalRefinement:1}),60);
  const controlled=control(runState);
  assert.deepEqual(controlled.state.metabolism.stores,runState.state.metabolism.stores);
});
test('A4 edema: recruitment depth is bounded and serializable; no direct PaCO2 override',()=>{
  const base=reference({refined:true});
  const run=advance(arm(base,{ps:0}),60);
  assert.equal(run.state.disease.config.clinicalRefinement,1);
  const mechanics=run.state.cardioPulmonary.mechanics;
  assert.ok(mechanics.recruitment>0&&Number.isFinite(mechanics.alveolarVentilation));
  assert.deepEqual(advance(JSON.parse(JSON.stringify(run)),5).state,advance(run,5).state);
});
