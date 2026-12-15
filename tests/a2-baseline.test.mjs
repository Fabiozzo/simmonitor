import test from 'node:test';
import assert from 'node:assert/strict';
import {healthy,trace} from '../scripts/a2-baseline.mjs';

function checked(options){
  const run=trace(options);
  for(const [name,error] of Object.entries(run.errors))
    assert.ok(error<1e-7,name+' residual '+error);
  return run;
}

test('A2.1 starts without active disease, prior therapies or abnormal drivers',()=>{
  const s=healthy().state;
  assert.equal(s.disease,null);
  assert.equal(s.diseaseStatus,null);
  assert.deepEqual(s.therapy.journal,[]);
  assert.equal(s.cardioPulmonary.mechanics,null);
  assert.equal(s.lung,'normale');
  assert.deepEqual(s.hemo.inputs,{volume:100,contractility:100,svr:100,hr:75,obstruction:0,compliance:1.65});
});

for(const variability of [false,true]){
  test('A2.1 stable 60 min and identical replay across JSON restore, variability '+variability,()=>{
    const {digest,min,max,means,totals}=checked({variability});
    assert.equal(checked({variability,restore:true}).digest,digest);
    assert.equal(max.debt,0);
    assert.ok(Math.abs(totals.oxygenConsumption-14700)<1e-6);
    assert.ok(Math.abs(totals.co2Production-12054)<1e-6);
    // Engineering guardrails for this fixture, not clinical thresholds.
    for(const [key,lo,hi,drift] of [
      ['hr',65,85,1],['sys',108,126,1],['dia',70,80,1],['rr',12,16,0.5],
      ['map',83,95,1],['co',5,5.5,0.05],['pao2',10,13.3,0.1],['paco2',5.1,5.6,0.1],
      ['ph',7.38,7.42,0.01],['lactate',0.95,1.05,0.01],['spo2',95,99,1],['do2',900,1050,10]
    ]){
      assert.ok(min[key]>=lo&&max[key]<=hi,key+' envelope');
      for(const w of means.slice(2))assert.ok(Math.abs(w[key]-means[1][key])<drift,key+' drift');
    }
    for(const key of ['sys','dia','hr','rr'])assert.equal(max[key]>min[key],variability,key);
  });
}

test('A2.1 withdrawal of oxygen and norepinephrine versus matched controls',()=>{
  const base=checked().rows;
  const oxygen=checked({trial:'oxygen'}).rows;
  const nor=checked({trial:'nor'}).rows, ongoing=checked({trial:'nor',continued:true}).rows;
  assert.deepEqual(ongoing.slice(0,11),nor.slice(0,11));
  assert.ok(oxygen[10].pao2>base[10].pao2+5);
  assert.ok(oxygen[10].pao2>oxygen[11].pao2&&oxygen[11].pao2>oxygen[12].pao2);
  assert.ok(nor[10].map>base[10].map+3&&nor[11].map<nor[10].map);
  assert.ok(nor[12].map-base[12].map<=2);
  for(let i=15;i<=60;i++){
    assert.ok(Math.abs(oxygen[i].pao2-base[i].pao2)<0.1);
    assert.ok(Math.abs(nor[i].map-base[i].map)<=1);
    assert.ok(ongoing[i].map>nor[i].map+3);
  }
});

test('A2.1 stopping crystalloid preserves delivered volume and redistribution',()=>{
  const {rows}=checked({trial:'fluid'});
  for(const x of rows.slice(10))assert.ok(Math.abs(x.intake-500)<1e-7);
  assert.ok(rows[60].vascular>0&&rows[60].vascular<rows[10].vascular);
  assert.ok(rows[60].interstitial>rows[10].interstitial);
  assert.ok(rows[60].urine>rows[10].urine);
});
