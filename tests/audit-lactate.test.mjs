import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/scenario-examples.js';
import {issueScenario} from '../src/session-scenario.js';
import {tickPhysiology} from '../src/session-physiology.js';

const adult={pz:'ADULTO',caseId:'',rhythm:'sinus',hr:75,sys:117,dia:75,drive:14,rr:14,spo2:97,etco2:36,vlink:true,trk:{}};
const cases=globalThis.SimtactScenarioExamples.cases('it');

for(const [id,duration,expected] of [
  ['sim-ex-hemorrhage',60,[2.4,1.96]],
  ['sim-ex-cardiogenic-left',20,[2.9,2.50]],
  ['sim-ex-cardiogenic-right',20,[2.6,2.10]],
]){
  test('audit R9 reproduces paired lactate and mass balance for '+id,t=>{
    const definition=cases.find(item=>item.id===id);
    let session=issueScenario(adult,null,{type:'start',id:'start-audit',caseId:id},'owner',400000,'audit-run',definition);
    assert.ok(session.clock,session.reason);
    const first=session.state.metabolism.lactate.arterial;
    for(let second=0;second<duration*60;second+=0.5){
      const before=session.state.metabolism.stores;
      session=tickPhysiology(session.state,session.clock,'owner',session.clock.at+500);
      const {stores,rates}=session.state.metabolism;
      const tissue=(rates.lactateProduction-rates.lactateWashout)/120;
      const arterial=(rates.lactateWashout-rates.lactateClearance)/120;
      assert.ok(Math.abs((stores.tissueLactate-before.tissueLactate)-tissue)<1e-8);
      assert.ok(Math.abs((stores.arterialLactate-before.arterialLactate)-arterial)<1e-8);
    }
    const {state}=session,{metabolism}=state;
    assert.equal(state.scenario.elapsed,duration*60);
    assert.equal(first,expected[0]);
    assert.ok(Math.abs(metabolism.lactate.arterial-expected[1])<0.08);
    t.diagnostic(JSON.stringify({minutes:duration,lactate:[first,metabolism.lactate.arterial],bp:[state.sys,state.dia],
      do2:metabolism.oxygen.do2,svo2:metabolism.oxygen.svo2,extraction:metabolism.oxygen.extraction,
      production:metabolism.rates.lactateProduction,transfer:metabolism.rates.lactateWashout,
      clearance:metabolism.rates.lactateClearance}));
  });
}
