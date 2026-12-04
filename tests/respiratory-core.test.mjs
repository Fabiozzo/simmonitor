import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import '../public/physiology-core.js';
import '../public/respiratory-core.js';

const engine=globalThis.SimtactRespiratory;
const patient={rr:14,etco2:36,spo2:97,lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,temp10:370};
const modes=['(S)CMV+','(S)CMV','SIMV+','PCV+','PSIMV+','SPONT','DuoPAP','APRV',
  'ASV','NIV','NIV-ST','HiFlowO2','CPR'];
const baselineFixtures=[
  ['',0,true,35,0,80],
  ['',19,true,55,60000,130],
  ['broncospasmo',31,true,62,0,100],
  ['ostruzione',2,true,90,60000,70],
  ['disconnessione',18,true,35,0,80],
  ['pnx',13,true,62,0,75],
  ['perdita',24,true,97,60000,195],
  ['selettiva',20,false,60,0,25]
];

function advance(initial,breaths,q,seconds){
  let value=initial;
  for(let n=0;n<seconds*2;n++)value=engine.stepGasExchange(value,breaths,q,0.5);
  return value;
}

test('legacy respiratory outputs match all 104 published baseline scenarios exactly',()=>{
  const outputs=[];
  for(const mode of modes){
    for(const [vevt,drive,pulse,fio2,o2,sys] of baselineFixtures){
      const settings=Object.freeze(engine.cleanVentilator({on:true,mode,fio2,o2,peep:12}));
      const state=Object.freeze({...patient,sys,drive,vevt,temp10:369,lC:42,lR:16,
        lShunt:19,lRecl:44,lVd:9,lVq:13,hypo:sys<90});
      const {asv,...data}=engine.legacyPhysio(state,settings,{now:30000,pulse});
      outputs.push({data,asv});
    }
  }
  // Generated from the unextracted index.html at c8de6cd with Date.now() === 30000.
  const expected='99b9c3dddff552ffb2ed62db4cf9a531d4177f4f1b3937ea6f9e8133e0ad0bfd';
  assert.equal(createHash('sha256').update(JSON.stringify(outputs)).digest('hex'),expected);
});

test('ventilator normalization preserves mode limits and the existing explicit-time oxygen boost',()=>{
  const raw={on:true,mode:'(S)CMV',pHi:90,peep:40,plim:4,ets:92,h:176.6,vt:420,o2:100};
  const s={...patient,sys:125,drive:0};
  const vent=Object.freeze(engine.cleanVentilator(raw));
  assert.equal(vent.peep,35);
  assert.equal(vent.pHi,70);
  assert.equal(vent.plim,5);
  assert.equal(vent.ets,80);
  assert.equal(vent.h,177);
  assert.equal(engine.legacyPhysio(s,vent,{now:99}).fio2,1);
  assert.equal(engine.legacyPhysio(s,vent,{now:100}).fio2,0.5);
  const integrated=engine.mechanics(s,vent);
  assert.equal(integrated.fio2,0.5);
  assert.equal(engine.mechanics(s,vent,{oxygenBoost:true}).fio2,1);
  assert.equal(engine.legacyPhysio(s,{...vent,on:false},{now:0}),null);
});

test('malformed structured ventilator fields default without coercing objects',()=>{
  const invalid=JSON.parse('{"toString":0,"valueOf":0}');
  const vent=engine.cleanVentilator({on:true,h:invalid,f:invalid,vt:'420',o2:invalid,man:invalid});
  assert.equal(vent.h,174);
  assert.equal(vent.f,12);
  assert.equal(vent.vt,420);
  assert.equal(vent.o2,0);
  assert.equal(vent.man,0);
});

test('spontaneous room-air breathing and apnea have separate airflow and continuous blood gases',()=>{
  const breathing=engine.mechanics(patient,null);
  assert.equal(breathing.source,'spontaneous');
  assert.equal(breathing.rr,14);
  assert.equal(breathing.fio2,0.21);
  assert.equal(breathing.meanAirwayPressure,0);
  assert.ok(breathing.pleuralPressure<0);
  assert.ok(breathing.alveolarVentilation>3&&breathing.alveolarVentilation<breathing.minuteVentilation);
  const initial=engine.initializeGasExchange(patient);
  assert.equal(initial.sao2,97);
  assert.equal(initial.etco2,36);
  const nominal=advance(initial,breathing,5.25,120);
  assert.ok(nominal.paco2>35&&nominal.paco2<45);
  assert.ok(nominal.etco2<nominal.paco2);

  const apnea=engine.mechanics(patient,null,{drive:0});
  assert.equal(apnea.source,'apnea');
  assert.equal(apnea.alveolarVentilation,0);
  const first=engine.stepGasExchange(initial,apnea,5.25,0.5);
  assert.equal(first.etco2,0);
  assert.ok(first.paco2>40&&first.paco2<42);
  assert.ok(first.sao2>96&&first.sao2<97);
  const late=advance(initial,apnea,5.25,60);
  assert.ok(late.paco2>first.paco2);
  assert.ok(late.sao2<80);
});

test('FiO2 and minute ventilation vary independently and low perfusion widens the arterial/end-tidal gradient',()=>{
  const vent={on:true,mode:'(S)CMV+',f:10,vt:520,fio2:35,peep:5};
  const s={...patient,drive:0};
  const low=engine.mechanics(s,vent);
  const oxygen=engine.mechanics(s,{...vent,fio2:70});
  const hyper=engine.mechanics(s,{...vent,f:20});
  const initial=engine.initializeGasExchange(patient);
  const a=advance(initial,low,5.25,160);
  const b=advance(initial,oxygen,5.25,160);
  const c=advance(initial,hyper,5.25,160);
  assert.equal(low.alveolarVentilation,oxygen.alveolarVentilation);
  assert.equal(a.paco2,b.paco2);
  assert.ok(b.pao2>a.pao2);
  assert.ok(c.paco2<a.paco2);
  const lowFlow=advance(initial,low,1.1,120);
  assert.ok(lowFlow.paco2-lowFlow.etco2>a.paco2-a.etco2);
  const noFlow=engine.stepGasExchange(initial,low,0,0.5);
  assert.equal(noFlow.etco2,0);
  assert.ok(noFlow.paco2>initial.paco2);
});

test('the simplified capnographic model bounds end-tidal CO2 during rapid washout',()=>{
  const breaths=engine.mechanics({...patient,drive:0},
    {on:true,mode:'(S)CMV+',f:30,vt:900,plim:60});
  const initial=engine.initializeGasExchange({...patient,paco2:90,etco2:100});
  assert.equal(initial.etco2,100);
  assert.equal(initial.paco2,100);
  const first=engine.stepGasExchange(initial,breaths,5.25,0.5);
  assert.ok(first.paco2<initial.paco2);
  assert.ok(first.etco2>0&&first.etco2<=first.paco2);
  assert.equal(engine.cleanGasExchange({...first,etco2:120}).etco2,first.paco2);
  const recovery=advance(first,breaths,5.25,120);
  assert.ok(recovery.etco2<recovery.paco2);
});

test('pressure transmission separates airway, alveolar and pleural pressure and shows recruitment and hyperinflation',()=>{
  const s={...patient,drive:0,lShunt:25,lRecl:70};
  const vent={on:true,mode:'PCV+',f:14,peep:5,dpc:15};
  const reference=engine.mechanics(s,vent);
  const recruited=engine.mechanics(s,{...vent,peep:11});
  const high=engine.mechanics(s,{...vent,peep:21,plim:55,pHi:65});
  assert.ok(recruited.recruitment>reference.recruitment);
  assert.ok(recruited.shunt<reference.shunt);
  assert.ok(high.overdistension>reference.overdistension);
  assert.ok(high.pleuralPressure>recruited.pleuralPressure);
  assert.ok(recruited.peakAirwayPressure>recruited.alveolarPressure);
  assert.equal(recruited.transpulmonaryPressure,recruited.alveolarPressure-recruited.pleuralPressure);

  const trapped=engine.mechanics({...s,vevt:'broncospasmo',lR:25}, {...vent,f:30});
  assert.ok(trapped.autoPeep>reference.autoPeep);
  const tension=engine.mechanics({...s,vevt:'pnx'},vent);
  assert.ok(tension.pleuralPressure>reference.pleuralPressure+7);
});

test('disconnect recovers room-air spontaneous breathing while absent drive produces apnea',()=>{
  const vent={on:true,mode:'PCV+',f:15,fio2:85,peep:14};
  const spontaneous=engine.mechanics({...patient,vevt:'disconnessione'},vent);
  assert.equal(spontaneous.disconnected,true);
  assert.equal(spontaneous.source,'spontaneous');
  assert.equal(spontaneous.fio2,0.21);
  assert.equal(spontaneous.peep,0);
  const absent=engine.mechanics({...patient,vevt:'disconnessione'},vent,{drive:0});
  assert.equal(absent.source,'apnea');
  assert.equal(absent.minuteVentilation,0);
  assert.equal(engine.mechanics(patient,{...vent,mode:'HiFlowO2'},{drive:0}).source,'apnea');
});

test('sedation, analgesia and neuromuscular inputs are neutral by default and distinguish effective from neural drive',()=>{
  assert.deepEqual(engine.mechanics(patient,null),engine.mechanics(patient,null,{respiratoryEffects:{}}));
  const opts={painDrive:8,respiratoryEffects:{sedation:0.5,analgesia:0.5,neuromuscularBlock:1}};
  const blocked=engine.mechanics(patient,null,opts);
  assert.equal(blocked.drive,9);
  assert.equal(blocked.effectiveDrive,0);
  assert.equal(blocked.source,'apnea');
  const supported=engine.mechanics(patient,{on:true,mode:'PCV+',f:15},opts);
  assert.equal(supported.rr,15);
  assert.equal(supported.source,'mechanical');
});

test('gas exchange is inert without an accepted simulation step and remains finite under adverse settings',()=>{
  const initial=engine.initializeGasExchange(patient);
  const state=JSON.parse(JSON.stringify(initial));
  assert.deepEqual(engine.cleanGasExchange(state),initial);
  assert.equal(engine.cleanGasExchange({paco2:NaN}),null);
  for(const mode of modes){
    const breaths=engine.mechanics({drive:60,lC:5,lR:80,lVd:70,lShunt:70,vevt:'pnx'},
      {on:true,mode,peep:35,f:80,fio2:100,ph:60,plim:5});
    for(const value of Object.values(breaths))if(typeof value==='number')assert.ok(Number.isFinite(value),mode);
    assert.deepEqual(engine.stepGasExchange(state,breaths,1,0),initial);
    assert.deepEqual(engine.stepGasExchange(state,breaths,1,30),engine.stepGasExchange(state,breaths,1,0.5));
    for(const value of Object.values(advance(state,breaths,0.5,120)))assert.ok(Number.isFinite(value),mode);
  }
});
