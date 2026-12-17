import test from 'node:test';
import assert from 'node:assert/strict';
import {example,initialize,step,intervene,runExperiment,manifest} from '../runtime/experiment.mjs';
import {start,advance,assist,mask} from '../../scripts/copd-response.mjs';
import {issueAirwaySettings} from '../../src/session-airway.js';
import {issueScenario} from '../../src/session-scenario.js';
import {tickPhysiology} from '../../src/session-physiology.js';
const doc=()=>example('sim-ex-copd');
const input=()=>({document:doc(),duration:10,sampleEvery:2,events:[]});
test('shared COPD trajectory matches existing independent fixture',()=>{
  const document=doc();document.diseaseScenario.patient.respiration.variability=false;
  // Use the same language as historical fixture for whole-state comparison.
  const original=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd');
  original.diseaseScenario.patient.respiration.variability=false;
  const result=runExperiment({...input(),document:original});
  assert.deepEqual(result.final,advance(start(),10));
});
test('ventilator and mask use the same historical intervention path',()=>{
  const original=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-copd');
  original.diseaseScenario.patient.respiration.variability=false;
  const settings={mode:'NIV',on:true,peep:5,dps:10,fio2:30,h:174,sex:'m'};
  const result=runExperiment({...input(),document:original,events:[{time:0,kind:'ventilator',action:settings},{time:5,kind:'mask',action:{leak:true}}]});
  assert.deepEqual(result.final,advance(mask(advance(assist(start(),10),5),true),5));
  assert.equal(result.rows[0].observed.etco2_mmHg,null);
});
test('healthy and sepsis examples, independent direct session clock',()=>{
  for(const id of ['sim-ex-healthy','sim-ex-sepsis-v2-vasoplegic']){
    const document=example(id);
    let direct=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,{type:'start',id:'test',caseId:document.id},'owner',0,'first',document);
    for(let i=0;i<20;i++)direct=tickPhysiology(direct.state,direct.clock,'owner',direct.clock.at+500);
    assert.deepEqual(runExperiment({...input(),document}).final,direct);
  }
});
test('deterministic replay and snapshot continuation',()=>{
  const spec=input(), a=runExperiment(spec),b=runExperiment(spec);
  assert.deepEqual(a,b);
  let restored=JSON.parse(JSON.stringify(initialize(spec.document)));
  for(let i=0;i<20;i++)restored=step(restored);
  assert.deepEqual(JSON.parse(JSON.stringify(a.final)),JSON.parse(JSON.stringify(restored)));
  a.final.state.hr=-1;
  assert.notEqual(b.final.state.hr,-1);
});
test('boundary ordering, final sample and airway command parity',()=>{
  const spec={...input(),duration:2.5,sampleEvery:2,events:[{time:0,kind:'airway',action:{fio2:0.4}},{time:2.5,kind:'airway',action:{fio2:0.3}}]};
  let direct=initialize(spec.document);
  direct=issueAirwaySettings(direct.state,direct.clock,{settings:{fio2:0.4}});
  for(let i=0;i<5;i++)direct=step(direct);
  direct=issueAirwaySettings(direct.state,direct.clock,{settings:{fio2:0.3}});
  const result=runExperiment(spec);
  assert.deepEqual(result.rows.map(r=>r.time),[0,2,2.5]);
  assert.deepEqual(result.final,direct);
});
test('reject invalid grids, unordered events, invalid commands and stopped clock',()=>{
  assert.throws(()=>manifest({...input(),duration:0.1}));
  assert.throws(()=>manifest({...input(),sampleEvery:0}));
  assert.throws(()=>manifest({...input(),events:[{time:1,kind:'mask',action:{}},{time:0,kind:'mask',action:{}}]}));
  assert.throws(()=>runExperiment({...input(),events:[{time:0,kind:'airway',action:{fio2:9}}]}));
  assert.throws(()=>step({state:{},clock:null}));
});
test('A4 stays opt-in at admission',()=>{
  const a=initialize(example('sim-ex-copd','A3')),b=initialize(example('sim-ex-copd','A4'));
  assert.notEqual(a.state.disease.config.clinicalRefinement,1);
  assert.equal(b.state.disease.config.clinicalRefinement,1);
  assert.throws(()=>example('sim-ex-healthy','A4'));
});
