import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/pharmacology-core.js';

const engine=globalThis.SimtactPharmacology;
const newAgents=['propofol','midazolam','ketamine','etomidate','fentanyl','rocuronium','succinylcholine','naloxone','sugammadex'];
const neutral={sedation:0,analgesia:0,respiratoryDepression:0,neuromuscularBlock:0};
const syringe=(id,drug,dose,unit='mg',route='iv')=>({type:'dose',id,drug,dose,unit,route});
function give(state,...actions){
  for(const action of actions){
    state=engine.applyTherapy(state,action);
    assert.ok(state,action.id);
  }
  return state;
}
function advance(state,seconds,perfusion=5.25){
  for(let elapsed=0;elapsed<seconds;elapsed+=0.5){
    state=engine.stepTherapy(state,Math.min(0.5,seconds-elapsed),{perfusion});
  }
  return state;
}
const observed=engine.deriveNeuroRespiratory;
const started=(...actions)=>give(engine.initializeTherapy(),...actions);

test('new agents reuse mass units and catalog mode limits',()=>{
  const bolusOnly=new Set(['etomidate','succinylcholine','sugammadex']);
  for(const drug of newAgents){
    assert.ok(engine.isNeuroRespiratoryDrug(drug));
    assert.ok(Object.isFrozen(engine.catalog[drug]));
    assert.equal(engine.convertAmount(drug,1,'mg/kg',70),70000);
    assert.equal(engine.convertAmount(drug,1,'mL',70),null);
    assert.equal(engine.convertAmount(drug,1,'mcg/kg/min',50,true),bolusOnly.has(drug)?null:50);
  }
  for(const drug of ['atropine','crystalloid','constructor',null])assert.equal(engine.isNeuroRespiratoryDrug(drug),false);
  assert.equal(engine.applyTherapy(engine.initializeTherapy(),
    {type:'start',id:'unsupported',drug:'etomidate',dose:1,unit:'mg/min',route:'iv'}),null);
});

test('2.24 state gains neutral pools only and preserves therapy and projection',()=>{
  const state=advance(started(syringe('old','epinephrine',500,'mcg')),20);
  const old=JSON.parse(JSON.stringify(state));
  for(const drug of newAgents)delete old.compartments[drug];
  const migrated=engine.cleanTherapy(old);
  assert.deepEqual(migrated,state);
  assert.deepEqual(engine.deriveTherapy(old),engine.deriveTherapy(state));
  assert.deepEqual(observed(old),neutral);
  assert.deepEqual(advance(old,5),advance(state,5));
  assert.equal(engine.applyTherapy(old,syringe('old','epinephrine',500,'mcg')),old);
  assert.deepEqual(give(old,syringe('new','propofol',60)).journal.map(entry=>entry.id),['old','new']);
  const incomplete=started(syringe('roc','rocuronium',60));
  delete incomplete.compartments.rocuronium;
  assert.equal(engine.cleanTherapy(incomplete),null);
});

test('single and repeated hypnotic administrations produce separate sedation and analgesia',()=>{
  const single=give(engine.initializeTherapy(),syringe('sed-1','midazolam',3));
  assert.deepEqual(observed(single),neutral);
  const early=advance(single,35);
  const subsequent=advance(early,35);
  const repeated=advance(give(early,syringe('sed-2','midazolam',3)),35);
  assert.ok(observed(early).sedation>0.4);
  assert.ok(observed(repeated).sedation>observed(subsequent).sedation);
  assert.deepEqual(repeated.journal.map(entry=>entry.at),[0,35]);
  const propofol=observed(advance(started(syringe('prop','propofol',120)),25));
  const etomidate=observed(advance(started(syringe('etomid','etomidate',22)),25));
  assert.ok(propofol.sedation>0.8&&etomidate.sedation>0.8);
  assert.equal(propofol.analgesia,0);
  assert.equal(etomidate.analgesia,0);
  assert.ok(propofol.respiratoryDepression>etomidate.respiratoryDepression);
  const ketamine=observed(advance(started(syringe('ket','ketamine',100)),30));
  assert.ok(ketamine.analgesia>0.6);
  assert.ok(ketamine.sedation>0.8);
  assert.ok(ketamine.respiratoryDepression<propofol.respiratoryDepression);
});

test('opioid and hypnotic together produce a greater respiratory effect with independent muscle function',()=>{
  const hypnotic=syringe('hyp','midazolam',3);
  const opioid=syringe('opioid','fentanyl',100,'mcg');
  const separate=[hypnotic,opioid].map(action=>observed(advance(started(action),45)).respiratoryDepression);
  const combined=observed(advance(started(hypnotic,opioid),45));
  assert.ok(combined.respiratoryDepression>separate[0]+separate[1]);
  assert.ok(combined.respiratoryDepression<=1);
  assert.equal(combined.neuromuscularBlock,0);
  assert.ok(combined.analgesia>0.5);
});

test('ketamine effectors depend on sympathetic reserve and stay separable from concurrent medication',()=>{
  const state=advance(started(syringe('ket','ketamine',100)),32);
  const preserved=engine.deriveConventionalTherapy(state,75,{sympatheticReserve:1});
  const depleted=engine.deriveConventionalTherapy(state,75,{sympatheticReserve:0.1});
  assert.ok(preserved.arterialTone>0&&preserved.inotropy>0&&preserved.chronotropy>0);
  assert.ok(depleted.arterialTone<0&&depleted.inotropy<0&&depleted.chronotropy<0);
  const mixed=advance(give(state,syringe('prop','propofol',100)),25);
  assert.ok(engine.deriveConventionalTherapy(mixed,75,{sympatheticReserve:1}).arterialTone<0);
  assert.equal(engine.deriveTherapy(state,{rhythm:'vf',sympatheticReserve:0.1}).chronotropy,0);
});

test('neuromuscular block can be complete with zero sedation, analgesia or central depression',()=>{
  const roc=advance(started(syringe('roc','rocuronium',60)),65);
  const sux=advance(started(syringe('sux','succinylcholine',85)),30);
  assert.deepEqual(observed(roc),{...neutral,neuromuscularBlock:1});
  assert.deepEqual(observed(sux),{...neutral,neuromuscularBlock:1});
  assert.ok(observed(advance(sux,280)).neuromuscularBlock<0.7);
  assert.ok(observed(advance(roc,280)).neuromuscularBlock>0.9);
});

test('naloxone selectively attenuates the opioid and permits recurrence without clearing it',()=>{
  const fentanyl=syringe('fent','fentanyl',150,'mcg');
  const baseline=advance(started(fentanyl),120);
  const reversal=syringe('nal','naloxone',0.30);
  const added=give(baseline,reversal);
  assert.deepEqual(added.compartments.fentanyl,baseline.compartments.fentanyl);
  assert.deepEqual(observed(added),observed(baseline));
  const reduced=advance(added,20);
  const untreated=advance(baseline,20);
  assert.ok(observed(reduced).respiratoryDepression<0.25*observed(untreated).respiratoryDepression);
  assert.ok(observed(advance(added,600)).respiratoryDepression>observed(reduced).respiratoryDepression);
  assert.deepEqual(reduced.compartments.fentanyl,untreated.compartments.fentanyl);
  const nonOpioid=advance(started(syringe('p','propofol',60),syringe('r','rocuronium',45)),60);
  assert.deepEqual(observed(advance(give(nonOpioid,reversal),45)),observed(advance(nonOpioid,45)));
});

test('sugammadex reverses rocuronium selectively and preserves other effects and stored exposure',()=>{
  const roc=syringe('roc','rocuronium',60);
  const sux=syringe('sux','succinylcholine',45);
  const reversal=syringe('sug','sugammadex',290);
  const base=advance(started(roc,syringe('p','propofol',60),syringe('f','fentanyl',100,'mcg')),90);
  const reversed=advance(give(base,reversal),50);
  const untreated=advance(base,50);
  const control=observed(untreated);
  assert.ok(control.neuromuscularBlock>0.95);
  assert.deepEqual(observed(reversed),{...control,neuromuscularBlock:0});
  assert.deepEqual(reversed.compartments.rocuronium,untreated.compartments.rocuronium);
  const succinylcholine=advance(started(sux),30);
  const treatedSux=observed(advance(give(succinylcholine,reversal),30));
  assert.deepEqual(treatedSux,observed(advance(succinylcholine,30)));
  const lowCapacity=advance(give(base,syringe('sug-small','sugammadex',30)),40);
  assert.ok(observed(lowCapacity).neuromuscularBlock>0.8);
});

test('continuous hypnosis uses the existing pump and perfusion-limited delivery and recovers after stop',()=>{
  const pump={type:'start',id:'pump',drug:'propofol',dose:5,unit:'mg/min',route:'iv'};
  const given=give(engine.initializeTherapy(),pump);
  const parked=advance(given,30,0);
  assert.deepEqual(observed(parked),neutral);
  assert.equal(parked.infusions[0].delivered,2500);
  const lowFlow=advance(parked,20,1.3);
  const recovered=advance(parked,20,5.25);
  assert.ok(observed(lowFlow).sedation>0);
  assert.ok(observed(recovered).sedation>observed(lowFlow).sedation);
  const maintained=advance(recovered,150);
  const stop={type:'stop',id:'stop',infusionId:'pump'};
  const stopped=advance(give(maintained,stop),180);
  assert.ok(observed(maintained).sedation>observed(stopped).sedation);
  assert.ok(observed(stopped).sedation>0);
  assert.deepEqual(engine.cleanTherapy(JSON.parse(JSON.stringify(stopped))),stopped);
});
