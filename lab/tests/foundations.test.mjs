import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const manifest=JSON.parse(readFileSync(new URL('../baseline.json',import.meta.url)));
const config=JSON.parse(readFileSync(new URL('../../wrangler.lab.jsonc',import.meta.url)));
test('Lab hosting enables only its dedicated workers.dev endpoint, no Medical bindings or version preview',()=>{
  assert.equal(config.name,'simtact-lab');
  assert.equal(config.assets.directory,'./lab/dist');
  assert.equal(config.workers_dev,true);
  assert.equal(config.preview_urls,false);
  assert.deepEqual(Object.keys(config).sort(),['assets','compatibility_date','name','preview_urls','workers_dev']);
  assert.deepEqual(Object.keys(config.assets),['directory']);
});
test('A6.0 preserves all existing Medical source, tests and configs',()=>{
  const diff=execFileSync('git',['diff','--name-only',manifest.baselineCommit,'HEAD'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
  const permitted=p=>p.startsWith('lab/')||p.startsWith('docs/A6-')||p==='wrangler.lab.jsonc'||p==='.github/workflows/lab-foundations.yml';
  assert.deepEqual(diff.filter(p=>!permitted(p)),[]);
});
test('baseline records experimental revision and unavailable checks',()=>{
  assert.equal(manifest.defaultRevision,'A3');
  assert.equal(manifest.experimentalRevision,'A4');
  assert.equal(manifest.evidence.historicalUnavailable,5);
  assert.equal(manifest.evidence.rerunForA6,false);
});
