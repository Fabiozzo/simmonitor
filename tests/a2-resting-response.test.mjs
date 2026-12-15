import test from 'node:test';
import assert from 'node:assert/strict';
import {start,renal} from '../scripts/a2-resting-response.mjs';
import {trace} from '../scripts/a2-baseline.mjs';
import {advance,assist} from '../scripts/copd-response.mjs';
import {scenarioVitals,issueScenario} from '../src/session-scenario.js';
import {conventionalTherapyEffects} from '../src/session-therapy.js';
import {stepRenal} from '../src/session-renal.js';
import {challenge} from '../scripts/fluid-response.mjs';

test('B couples sinus variation to flow and reflexes without a second display offset',()=>{
  const engine=globalThis.SimtactPhysiology;
  let run=advance(start(),60),peak=0,reflexDelta=0;
  for(let i=0;i<120;i++){
    const prev=run.state;
    run=advance(run,0.5);
    const s=run.state,cp=s.cardioPulmonary,v=scenarioVitals(s);
    const {sinus,...mean}=cp.circulation;
    const h=s.hemo,e=conventionalTherapyEffects(s,h);
    assert.ok(sinus);
    assert.deepEqual([s.hr,s.sys,s.dia],[v.hr,v.sys,v.dia]);
    const actual=engine.deriveHemodynamics(h.inputs,h.autonomic,e,cp.circulation);
    assert.equal(actual.co,cp.perfusion);
    assert.equal(s.hr,Math.round(actual.hr));
    const uncoupled=engine.deriveHemodynamics(h.inputs,h.autonomic,e,mean);
    peak=Math.max(peak,Math.abs(actual.co-uncoupled.co));
    const without=engine.stepAutonomicState(prev.hemo.autonomic,0.5,h.inputs,h.reserve,h.reserves,e,mean);
    reflexDelta=Math.max(reflexDelta,Math.abs(h.autonomic.responses.chronotropic-without.responses.chronotropic));
  }
  assert.ok(peak>0.05&&reflexDelta>0.0001);
  assert.equal(advance(start(false),10).state.cardioPulmonary.circulation.sinus,undefined);
  const niv=advance(assist(run,8),2);
  assert.equal(niv.state.cardioPulmonary.circulation.sinus,undefined);
});

test('B hour stays balanced with and without fluid, including restoration after the infusion',()=>{
  for(const trial of [null,'fluid']){
    const options={start,variability:true,trial};
    const r=trace(options);
    assert.equal(trace({...options,restore:true}).digest,r.digest);
    assert.ok(r.min.hr>=65&&r.max.hr<=85&&r.max.hr-r.min.hr>=5);
    assert.ok(r.min.map>=80&&r.max.map<=100);
    assert.ok(Math.abs(r.means[11].map-r.means[1].map)<1);
    assert.ok(r.max.co-r.min.co>0.1);
    assert.equal(r.max.debt,0);
    for(const [key,error] of Object.entries(r.errors))assert.ok(error<1e-7,key);
  }
});

test('renal loading is graded, reversible and limited by renal reserve',()=>{
  const control=renal(0),small=renal(250),large=renal(500),reduced=renal(500,25),zero=renal(500,0);
  for(let i=0;i<large.length;i++){
    assert.ok(large[i].urine>small[i].urine&&small[i].urine>control[i].urine);
    assert.ok(large[i].urine>reduced[i].urine&&reduced[i].urine>0);
    assert.equal(zero[i].urine,0);
    for(const group of [control,small,large,reduced,zero])assert.ok(Math.abs(group[i].residual)<1e-7);
  }
  assert.ok(large.at(-1).rate<large[1].rate);
  assert.ok(large.at(-1).urine<500);
});

test('renal response ceases at no flow and new healthy mechanisms stop in pathological phases',()=>{
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-healthy');
  doc.fasi[1].physiologyAction={type:'replace-disease',config:{profile:'sepsis',severity:'mild'}};
  const initial=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'begin',caseId:'copy'},'owner',0,'first',doc);
  const {state:s,clock}=challenge(initial,500);
  const stopped=stepRenal(s,s.therapy,0.5,0);
  assert.equal(stopped.rate,0);
  assert.equal(stopped.urine,s.renal.urine);
  const {generation,phaseRevision}=s.scenario;
  const next=issueScenario(s,clock,{type:'phase',index:1,id:'sick',generation,phaseRevision},
    'owner',clock.at,'sick');
  assert.equal(next.state.disease.config.profile,'sepsis');
  assert.equal(advance(next,1).state.cardioPulmonary.circulation.sinus,undefined);
  assert.ok(stepRenal(next.state,s.therapy,0.5,5).rate<stepRenal(s,s.therapy,0.5,5).rate);
});
