import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticBloodGas} from '../src/synthetic-blood-gas.js';

const normal={hr:78,sys:125,dia:78,rr:14,spo2:97,etco2:36,temp10:369,rhythm:'sinus',pz:'ADULTO'};
const sample=(patch={},fio2=0.21)=>syntheticBloodGas({...normal,...patch},fio2,'seed',0);

test('synthetic blood gas of a normal adult stays in the reference range',()=>{
  const r=sample();
  assert.ok(r.ph>7.36&&r.ph<7.44);
  assert.ok(r.paco2>36&&r.paco2<44);
  assert.ok(r.pao2>80&&r.pao2<105);
  assert.ok(r.lactate<1.6&&Math.abs(r.baseExcess)<2.5);
});

test('supplemental oxygen raises PaO₂ once SpO₂ is at the top of the curve',()=>{
  assert.ok(sample({spo2:100},1).pao2>400);
  assert.ok(sample({spo2:100},0.5).pao2>230);
  // A low SpO₂ on high FiO₂ is a shunt: PaO₂ follows the oximeter, not the alveolar gas.
  assert.ok(sample({spo2:88},1).pao2<70);
});

test('hypoperfusion produces lactic metabolic acidosis',()=>{
  const shock=sample({hr:140,sys:70,dia:40,rr:28,etco2:26,spo2:93});
  const severe=sample({hr:150,sys:50,dia:28,rr:32,etco2:20,spo2:88});
  assert.ok(shock.lactate>=4&&shock.baseExcess<=-3,JSON.stringify(shock));
  assert.ok(severe.lactate>shock.lactate&&severe.baseExcess<shock.baseExcess&&severe.ph<7.34,JSON.stringify(severe));
});

test('ventilation changes PaCO₂ and pH in the expected direction',()=>{
  const hypo=sample({rr:6,etco2:60});
  const hyper=sample({rr:32,etco2:24});
  assert.ok(hypo.paco2>55&&hypo.ph<7.3);
  assert.ok(hyper.paco2<32&&hyper.ph>7.48);
});

test('a chronic hypercapnic profile is the baseline and still follows ventilation',()=>{
  const metabolismSettings={paco2:60,bicarbonate:32};
  const baseline=sample({metabolismSettings});
  const hyperventilated=sample({metabolismSettings,rr:24,etco2:28});
  assert.ok(Math.abs(baseline.paco2-60)<3&&baseline.ph>7.3&&baseline.ph<7.42,JSON.stringify(baseline));
  assert.ok(hyperventilated.paco2<baseline.paco2-5&&hyperventilated.ph>baseline.ph);
});

test('cardiac arrest ignores the oximeter reading and gives a mixed acidosis',()=>{
  const ventilated=sample({rhythm:'vf',hr:0,sys:0,dia:0,rr:10,etco2:15,spo2:0},1);
  const apnoeic=sample({rhythm:'asys',hr:0,sys:0,dia:0,rr:0,etco2:0,spo2:0},0.21);
  assert.ok(ventilated.pao2>100&&ventilated.ph<7.3&&ventilated.lactate>6,JSON.stringify(ventilated));
  assert.ok(apnoeic.pao2<45&&apnoeic.paco2>55);
});

test('b-resp arterial samples are independent of the capnograph across all phases',()=>{
  for(const [phaseIdx,paco2,etco2] of [[0,64,54],[1,80,68],[2,55,47]]){
    const state={caseId:'b-resp',phaseIdx,vent:{on:true,mode:'NIV'}};
    assert.equal(globalThis.SimtactRespiratory.scriptedGas(state).etco2,etco2);
    const gas=sample(state);
    assert.ok(Math.abs(gas.paco2-paco2)<=0.41);
    for(const reading of [undefined,0,120])assert.deepEqual(sample({...state,etco2:reading}),gas);
  }
  assert.equal(sample({paco2:55,etco2:8}).paco2,sample({paco2:55,etco2:99}).paco2);
});
