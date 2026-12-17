import test from 'node:test';
import assert from 'node:assert/strict';
import {obstructionMatrix} from '../scripts/a2-obstruction.mjs';
test('A2.5d: comparative obstructive trajectories retain distinct causal and supportive responses',()=>{
  const rows=obstructionMatrix();
  assert.equal(rows.length,105);
  const r=(profile,branch,seconds=900)=>rows.find(x=>x.profile===profile&&x.branch===branch&&x.seconds===seconds);
  const pe='pulmonary-embolism',rv='cardiogenic-right',pnx='tension-pneumothorax';
  for(const row of rows){
    for(const key of ['co','pao2','paco2','etco2','gap','ph','vd','lowVq','rvTotalAfterload','septalConstraint','thoraxPressure','collapse','volume','do2']){
      assert.ok(Number.isFinite(row[key]),key+': '+JSON.stringify(row));
    }
    assert.ok(row.co>=0&&row.etco2<=row.paco2&&row.vd>=0&&row.vd<=0.8);
    assert.ok(row.septalConstraint>=0&&row.septalConstraint<=1&&row.collapse>=0&&row.collapse<=1);
  }
  assert.ok(r(pe,'air').rvVascularLoad>r(rv,'air').rvVascularLoad);
  assert.ok(r(pe,'air').gap>r(rv,'air').gap);
  assert.ok(r(pnx,'highPressure').thoraxPressure>r(pnx,'air').thoraxPressure);
  assert.ok(r(pnx,'decompressedHigh').co>r(pnx,'continuedHigh').co);
  assert.ok(r(pnx,'decompressedHigh',5).collapse>r(pnx,'decompressedHigh').collapse);
  assert.ok(r(pe,'complete').co>r(pe,'air').co);
  for(const profile of [pe,rv,pnx]){
    assert.equal(r(profile,'oxygen40').source,1);
    assert.equal(r(profile,'volume').source,1);
    assert.ok(r(profile,'volume',60).volume>r(profile,'air',60).volume);
  }
});
