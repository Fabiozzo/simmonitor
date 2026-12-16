import test from 'node:test';
import assert from 'node:assert/strict';
import {patient} from '../scripts/a2-oxygen.mjs';
import {support} from '../scripts/a2-copd.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {sequence} from '../scripts/a2-copd-audit.mjs';
import {issueResuscitation} from '../src/session-physiology.js';

function command({state,clock},action){
  const result=issueResuscitation(state,clock,{run:clock.run,...action},clock.owner,clock.at,'next');
  assert.ok(result.state,result.reason);
  return result;
}

test('A2.3f: the NIV-ST cycle follows the configured rate across mixed breathing',()=>{
  const e=globalThis.SimtactRespiratory;
  for(const f of [12,20,30])for(const ie of [1,2,3])for(let drive=1;drive<f;drive++){
    const vent=e.cleanVentilator({on:true,mode:'NIV-ST',f,ie,peep:5,dps:10});
    const s={lC:70,lR:25,lVd:25,lShunt:12,lRecl:10,lVq:12,drive,cardioPulmonary:{version:1}};
    const panel=e.legacyPhysio(s,vent);
    const mechanics=e.mechanics(s,vent);
    assert.equal(panel.fM,f-drive);
    assert.equal(panel.ti,60/f/(1+ie));
    assert.ok(Math.abs(panel.ti+panel.te-60/f)<1e-10);
    assert.equal(panel.autoP,mechanics.autoPeep);
    assert.equal(panel.vte,mechanics.tidalVolume);
    const te=60/f-(panel.fM*panel.ti+drive*panel.tiS)/f;
    const expected=panel.vti/70/Math.expm1(te/1.75);
    assert.ok(Math.abs(expected-panel.autoP)<1e-9);
  }
});

test('A2.3f: arrest, CPR and ROSC retain oxygen history within the same patient',()=>{
  const initial=advance(support(patient(1),10,100),360);
  const prior=initial.state.cardioPulmonary.muscles;
  assert.ok(prior.oxygenMismatch>0.9);
  const arrest=command(initial,{type:'arrest',rhythm:'pea',hr:60,ventilation:0});
  const cpr=command(advance(arrest,5),{type:'cpr'});
  const rosc=command(advance(JSON.parse(JSON.stringify(cpr)),5),{type:'rosc',rhythm:'sinus',hr:80});
  for(const run of [arrest,cpr,rosc]){
    const cp=run.state.cardioPulmonary;
    assert.equal(cp.muscles.referenceSat,prior.referenceSat);
    assert.equal(cp.muscles.oxygenMismatch,prior.oxygenMismatch);
    assert.equal(cp.mechanics.lungInputs.lVd,initial.state.cardioPulmonary.mechanics.lungInputs.lVd);
  }
  assert.ok(advance(rosc,5).state.cardioPulmonary.muscles.oxygenMismatch>prior.oxygenMismatch);
});

test('A2.3f: manual resuscitation does not report a stale spontaneous flow budget',()=>{
  const s=advance(patient(1),10);
  assert.ok(s.state.cardioPulmonary.mechanics.ventilationBudget);
  const r=command(s,{type:'arrest',rhythm:'pea',hr:60,ventilation:60});
  const m=r.state.cardioPulmonary.mechanics;
  assert.equal(m.source,'manual');
  assert.ok(!('ventilationBudget' in m));
  assert.ok(Math.abs(m.deadSpace-(1-m.alveolarVentilation/m.minuteVentilation))<1e-10);
});

test('A2.3f: identical trajectories until leak correction and support change',()=>{
  for(const mode of ['NIV','NIV-ST']){
    const args=['weakness',1,100,mode,6];
    const a=sequence(...args),b=sequence(...args,false);
    assert.deepEqual(a.slice(0,10),b.slice(0,10));
    assert.ok(a[9].va<a[7].va&&a[19].co2<a[9].co2);
    assert.ok(a[19].va>b[19].va&&a[19].pH>b[19].pH);
  }
});
