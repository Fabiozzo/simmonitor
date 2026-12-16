import test from 'node:test';
import assert from 'node:assert/strict';
import {fit,groups,simulate} from '../scripts/a2-calibration.mjs';
import {start} from '../scripts/a2-resting-response.mjs';
import {drive,trial} from '../scripts/a2-apnea.mjs';
import {advance} from '../scripts/copd-response.mjs';
import {healthy} from '../scripts/a2-baseline.mjs';
import {issueScenario} from '../src/session-scenario.js';

test('Edmark group inputs yield the correct ordering, magnitude and oxygen wash-in',()=>{
  let last=0;
  for(const g of groups){
    const result=simulate(g);
    assert.ok(result.seconds>last);
    assert.ok(Math.abs(result.seconds-g.target)<g.sd);
    assert.ok(Math.abs(result.endOxygen-g.eto2)<0.025);
    assert.equal(result.seconds,simulate({...g,calibrated:false}).seconds);
    assert.ok(result.error<1e-7);
    last=result.seconds;
  }
});

test('CO2 transport matches independent parameter search at three starting EtCO2 values',()=>{
  const {increments}=fit();
  for(const etco2 of [20,30,40]){
    const {rise,error}=simulate({etco2});
    assert.ok(error<1e-7);
    assert.ok(Math.abs(rise[0]-9.8)<Math.abs(simulate({etco2,calibrated:false}).rise[0]-9.8));
    for(let i=0;i<4;i++){
      const delta=rise[i]-(rise[i-1]??0);
      assert.ok(Math.abs(delta-increments[i])<1e-7);
      if(i)assert.ok(delta>=3.4&&delta<=4.4);
      else assert.ok(Math.abs(delta-9.8)<1.9);
    }
  }
});

test('B with feedback preserves calibration after restore and during gas recovery',()=>{
  const {rows}=trial({pre:true,restore:true,variability:true});
  const increase=rows[120].paco2-rows[0].paco2;
  assert.ok(increase>1.1&&increase<1.5);
  assert.ok(rows.at(-1).paco2<rows[150].paco2);
  const resumed=advance(JSON.parse(JSON.stringify(drive(start(),0))),30);
  assert.equal(resumed.state.metabolism.co2Model,2);
  assert.equal(advance(drive(resumed,14),10).state.metabolism.co2Model,2);
});

test('a change of disease must not reinterpret previously initialized stores',()=>{
  const doc=globalThis.SimtactScenarioExamples.cases().find(c=>c.id==='sim-ex-healthy');
  doc.fasi[1].physiologyAction={type:'replace-disease',config:{profile:'sepsis',severity:'mild'}};
  const r=issueScenario({pz:'ADULTO',caseId:'',vlink:true,trk:{}},null,
    {type:'start',id:'begin',caseId:'copy'},'owner',0,'first',doc);
  const {state,clock}=advance(r,60);
  const {generation,phaseRevision}=state.scenario;
  const changed=issueScenario(state,clock,{type:'phase',index:1,id:'sick',generation,phaseRevision},
    'owner',clock.at,'sick');
  const m=advance(changed,0.5).state.metabolism;
  assert.equal(m.co2Model,2);
  assert.ok(Math.abs(m.gas.paco2-state.metabolism.gas.paco2)<0.2);
  const old=healthy();
  assert.equal(old.state.metabolism.co2Model,undefined);
  const restored=JSON.parse(JSON.stringify({...r,state:{...r.state,metabolism:old.state.metabolism}}));
  assert.equal(advance(restored,1).state.metabolism.co2Model,undefined);
});
