import test from 'node:test';
import assert from 'node:assert/strict';
import {start,advance,assist,mask} from '../scripts/copd-response.mjs';
import {issueScenario} from '../src/session-scenario.js';
import {deviceState} from '../src/session-access.js';
import {tickPhysiology} from '../src/session-physiology.js';

const cp=s=>s.state.cardioPulmonary;
const ph=s=>s.state.metabolism.acidBase.ph;
function command({state,clock},type,id){
  const {generation,phaseRevision}=state.scenario;
  const next=issueScenario(state,clock,{type,id,generation,phaseRevision},'owner',clock?.at??90000,id);
  assert.ok(next.state,next.reason);
  return next;
}

test('COPD: ventilation and muscle load separate outcomes at identical inspired oxygen',()=>{
  const base=advance(start(),120);
  const weak=advance(assist(base,4),1680),strong=advance(assist(base,10),1680);
  assert.equal(cp(weak).mechanics.fio2,cp(strong).mechanics.fio2);
  assert.ok(cp(weak).gas.sao2>cp(base).gas.sao2);
  assert.ok(ph(weak)<ph(base)&&ph(base)<ph(strong));
  assert.ok(cp(weak).gas.paco2>cp(base).gas.paco2&&cp(strong).gas.paco2<cp(base).gas.paco2);
  assert.ok(cp(strong).mechanics.alveolarVentilation>cp(weak).mechanics.alveolarVentilation);
  assert.ok(cp(strong).muscles.load<cp(weak).muscles.load);
  assert.ok(cp(strong).muscles.reserve>cp(base).muscles.reserve&&cp(weak).muscles.reserve<cp(base).muscles.reserve);
  assert.ok(weak.state.rr>strong.state.rr);
  assert.equal(weak.state.phaseIdx,0);
  assert.equal(strong.state.phaseIdx,0);
});

test('COPD: late leak and restoration change gas exchange through mechanics, without a phase change',()=>{
  const stable=advance(assist(advance(start(),120),10),480);
  const leaking=mask(stable,true);
  assert.deepEqual(cp(stable).gas,cp(leaking).gas);
  const impaired=advance(leaking,300);
  const corrected=advance(mask(impaired,false),300);
  assert.ok(cp(impaired).mechanics.tidalVolume<cp(stable).mechanics.tidalVolume);
  assert.ok(cp(impaired).muscles.load>cp(stable).muscles.load);
  assert.ok(ph(impaired)<ph(stable)&&ph(corrected)>ph(impaired));
  assert.ok(cp(corrected).muscles.reserve>cp(impaired).muscles.reserve);
  assert.equal(corrected.state.scenario.elapsed,1200);
});

test('COPD: pause, JSON persistence, resume, manual control and restart preserve the intended memory',()=>{
  const s=advance(assist(advance(start(),30),10,'NIV-ST'),30);
  const paused=command(s,'pause','p');
  assert.equal(paused.clock,null);
  assert.deepEqual(cp(paused).muscles,cp(s).muscles);
  assert.equal(tickPhysiology(paused.state,null,'owner',100000),null);
  const restored=command(JSON.parse(JSON.stringify(paused)),'resume','r');
  assert.deepEqual(cp(advance(restored,10)).muscles,cp(advance(s,10)).muscles);
  const manual=command(restored,'manual','m');
  const resumed=command(manual,'resume','a');
  assert.deepEqual(cp(resumed).muscles,cp(s).muscles);
  const again=command(resumed,'restart','fresh');
  assert.equal(again.state.scenario.elapsed,0);
  assert.equal(cp(again).muscles,undefined);
  assert.equal(cp(again).gas.paco2,64);
});

test('COPD: NIV and NIV-ST withhold capnography and internal variables from both devices',()=>{
  for(const mode of ['NIV','NIV-ST']){
    const s=advance(assist(start(),10,mode),2);
    for(const role of ['monitor','vent']){
      const projected=deviceState(s.state,role);
      assert.equal(projected.egaOnlyCO2,true);
      for(const key of ['etco2','metabolism','cardioPulmonary','muscles','disease'])assert.ok(!(key in projected));
    }
    const support=deviceState(s.state,'vent').deviceVentilation;
    assert.equal(support.lungInputs.lR,22);
    assert.equal(support.tidalTransmission,cp(s).mechanics.tidalTransmission);
  }
});
