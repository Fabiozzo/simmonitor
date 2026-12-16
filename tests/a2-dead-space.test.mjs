import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,mask,start} from '../scripts/copd-response.mjs';
import {cohort,support,oxygen} from '../scripts/a2-copd.mjs';
import {withMaskVolume,experiment} from '../scripts/a2-dead-space.mjs';
import {effectiveMetabolicMechanics} from '../src/session-metabolism.js';
import {deviceState} from '../src/session-access.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} vs ${b}`);
function check(m){
  const b=m.ventilationBudget;
  for(const v of Object.values(b))assert.ok(Number.isFinite(v)&&v>=0);
  near(b.inspired,b.anatomical+b.instrumental+b.alveolar+b.effective);
  near(b.effective,m.alveolarVentilation);
  near(b.alveolar,(b.alveolar+b.effective)*m.alveolarDeadSpace);
  return b;
}

test('A2.3b: inspired flows balance independently from exhaled leak measurements',()=>{
  const base=advance(start(),120);
  const assisted=advance(support(base,10),30);
  for(const run of [base,assisted,advance(mask(assisted,true),5),advance(oxygen(assisted),5)]){
    const m=run.state.cardioPulmonary.mechanics;
    const b=check(m);
    if(m.source==='spontaneous'){
      near(b.instrumental,0);
      near(b.inspired,m.minuteVentilation);
    }else{
      assert.ok(b.inspired>m.minuteVentilation);
      near(b.instrumental,0.03*m.rr);
      near(b.anatomical,m.rr*2.2*m.pbw/1000);
    }
    assert.ok(!('ventilationBudget' in effectiveMetabolicMechanics({metabolismSettings:{airwayObstructed:true}},m)));
  }
});

test('A2.3b: backup and assisted breaths clip separately, including apnea and large leaks',()=>{
  const engine=globalThis.SimtactRespiratory;
  const patient={lR:22,lC:60,lVd:45};
  const vent={on:true,mode:'NIV-ST',f:16,dps:8,peep:5,h:174,sex:'m'};
  function run(drive,vevt,nivMaskMl){
    const m=engine.mechanics({...patient,vevt},vent,{muscles:{reserve:1},drive,nivMaskMl});
    assert.equal(m.rr,Math.max(drive,16));
    return check(m);
  }
  for(const event of ['','perdita']){
    for(const ml of [0,30,150]){
      const backup=run(0,event,ml),mixed=run(8,event,ml);
      assert.ok(mixed.instrumental<=16*ml/1000+1e-10);
      if(ml===150)near(backup.effective,0);
    }
  }
  assert.deepEqual(run(8,'',NaN),run(8,'',30));
  assert.deepEqual(run(8,'',-1),run(8,'',0));
  assert.deepEqual(run(8,'',999),run(8,'',150));
});

test('A2.3b: identical initial gas, defaults, persistence and device isolation',()=>{
  const s=support(cohort(),12);
  assert.deepEqual(advance(s,30).state.cardioPulmonary.mechanics,
    advance(withMaskVolume(s,30),30).state.cardioPulmonary.mechanics);
  const high=withMaskVolume(s,60);
  assert.deepEqual(high.state.cardioPulmonary.gas,s.state.cardioPulmonary.gas);
  const restored=advance(JSON.parse(JSON.stringify(high)),30);
  assert.deepEqual(restored.state.cardioPulmonary,advance(high,30).state.cardioPulmonary);
  for(const role of ['monitor','vent']){
    const view=deviceState(restored.state,role);
    assert.equal(view.egaOnlyCO2,true);
    assert.doesNotMatch(JSON.stringify(view),/"(ventilationBudget|nivMaskMl|etco2)":/);
  }
});

test('A2.3b: both reference cases respond to the mask, default A2.3 outputs preserved',()=>{
  for(const secondary of [false,true]){
    const [low,base,high]=[0,30,60].map(ml=>experiment(45,ml,secondary));
    assert.equal(base.co2,secondary?7.471:7.563);
    assert.ok(low.co2<base.co2&&base.co2<high.co2);
    assert.ok(high.inspired>base.inspired&&high.effective<base.effective&&high.pH<base.pH);
  }
});
