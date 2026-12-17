import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parameters,verifyRegistry,perturb} from '../scripts/a3-parameters.mjs';
import {verifyRows,fixture} from '../scripts/a3-clinical.mjs';
test('A3 registry: unique source anchors and isolated numeric perturbations',()=>{
  assert.equal(verifyRegistry(),parameters.length);
  assert.equal(new Set(parameters.map(x=>x.id)).size,parameters.length);
  for(const p of parameters.filter(x=>x.fixture)){
    const original=readFileSync(p.file,'utf8');
    assert.equal(perturb(original,p,p.value),original);
    assert.notEqual(perturb(original,p,p.range[0]),original);
    assert.throws(()=>perturb(original,p,-1));
  }
});
test('A3 diagnostic rejects invalid flow/oxygen and samples a live session',()=>{
  const row=fixture('pe');verifyRows([row]);
  assert.throws(()=>verifyRows([{...row,vo2:row.do2+1}]));
  assert.throws(()=>verifyRows([{...row,paco2:NaN}]));
});
