import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,start} from '../scripts/copd-response.mjs';
import {scenarioVitals} from '../src/session-scenario.js';
import {advanceVariation,breathingVariation} from '../src/session-variability.js';
import {deviceState} from '../src/session-access.js';

const patient={scenario:{caseId:'demo'},caseId:'demo',airwaySettings:{variability:true},
  rhythm:'sinus',hr:60,sys:120,dia:75,cardioPulmonary:{}};
const breath={source:'spontaneous',rr:15,effectiveDrive:15,tidalVolume:490,pbw:70};
test('respiratory modulation follows effort, pressure support and autonomic tone',()=>{
  const signal=(m,tone=1)=>advanceVariation(patient,m,{tone},1);
  const spontaneous=signal(breath);
  const apnea=signal({...breath,rr:0,tidalVolume:0,effectiveDrive:0});
  const passive=signal({...breath,source:'mechanical',peakAirwayPressure:20,peep:5,effectiveDrive:0});
  assert.ok(spontaneous.hr>apnea.hr+3);
  assert.equal(passive.hr,apnea.hr);
  assert.ok(spontaneous.sys<apnea.sys&&apnea.sys<passive.sys);
  const sedated=breathingVariation(patient,{sedation:1},false);
  const stressed=breathingVariation({...patient,disease:{response:{distress:1}}},{},false);
  for(const v of [sedated,stressed])assert.ok(signal(breath,v.tone).hr<spontaneous.hr);
  assert.equal(breathingVariation(patient,{},true),null);
  assert.equal(breathingVariation({...patient,caseId:'other'},{},false),null);
});

test('respiratory variability changes gas exchange and survives serialization',()=>{
  const run=advance(start({variability:true}),20);
  const resumed=advance(JSON.parse(JSON.stringify(run)),40).state;
  const direct=advance(start({variability:true}),60).state;
  assert.deepEqual(resumed.cardioPulmonary.variation,direct.cardioPulmonary.variation);
  assert.deepEqual(resumed.cardioPulmonary.gas,direct.cardioPulmonary.gas);
  const fixed=advance(start(),60).state;
  assert.equal(scenarioVitals(fixed),fixed);
  assert.notEqual(fixed.cardioPulmonary.gas.paco2,direct.cardioPulmonary.gas.paco2);
});

test('shared observations preserve baseline, instructor override and participant boundaries',()=>{
  const state=advance(start({variability:true}),15).state;
  const baseline=structuredClone(state);
  const view=scenarioVitals(state);
  assert.deepEqual(state,baseline);
  for(const role of ['vent','monitor']){
    const device=deviceState(view,role);
    assert.equal(device.variationTime,15);
    assert.equal(device.breathPhase,view.breathPhase);
    assert.equal(device.cardioPulmonary?.variation,undefined);
  }
  assert.equal(deviceState(view,'screen').variationTime,undefined);
  state.scenario.override={values:{hr:81,sys:100}};
  assert.equal(scenarioVitals(state).hr,81);
  assert.equal(scenarioVitals(state).sys,100);
  state.scenario.override=null;
  state.scenario.status='manual';
  assert.equal(scenarioVitals(state),state);
});

test('delayed pulse variation follows prior breaths and RV sensitivity at fixed filling pressure',()=>{
  const passive={...breath,source:'mechanical',effectiveDrive:0,peakAirwayPressure:30,
    plateauAirwayPressure:22,peep:5,autoPeep:2};
  function trace(gradient,rvSensitivity,m=passive){
    const s={...patient,cardioPulmonary:{circulation:{gradient,rvSensitivity}}};
    return Array.from({length:24},()=>{
      const v=advanceVariation(s,m,{tone:0},0.5);
      s.cardioPulmonary.variation=v;
      return v.sys-v.dia;
    });
  }
  const base=trace(9,0.3);
  assert.deepEqual(base,trace(9,0.3,{...passive,peakAirwayPressure:60}));
  for(const series of [trace(4,0.3),trace(9,0.7)]){
    assert.deepEqual(series.slice(0,5),base.slice(0,5));
    assert.ok(Math.max(...series)>Math.max(...base));
  }
  assert.ok(trace(4,0.7,{...passive,plateauAirwayPressure:7}).every(p=>p===0));
});
