import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/physiology-core.js';
import '../public/disease-core.js';
import '../public/metabolism-core.js';
import '../public/pharmacology-core.js';
import '../public/scenario-core.js';
import '../public/scenario-examples.js';

const scenario=globalThis.SimtactScenario;
const examples=globalThis.SimtactScenarioExamples;
const mediaId='m0123456789abcdef01234567';
const disease={profile:'hemorrhage',progression:true,priorMinutes:12};
const make=({mode='hybrid',initial=disease,patient,fasi=[{stato:{}},{stato:{}}]}={})=>({
  titolo:'Synthetic',monitor:'icu',fasi,diseaseScenario:{version:1,mode,initial,...(patient?{patient}:{})}
});

test('legacy documents retain their phase values, metadata and v2.25 compatibility',()=>{
  const legacy={id:'legacy',media:[mediaId],fasi:[{stato:{rhythm:'vf',hr:0},mostra:mediaId,
    dopo:[{fase:0,label:'Repeat',tipo:'ok',intervento:'defibrillazione'}]}]};
  assert.deepEqual(scenario.validateCase(legacy),{ok:true,mode:'legacy'});
  assert.equal(legacy.fasi[0].stato.hr,0);
  assert.equal(legacy.fasi[0].mostra,mediaId);
  const prior={...legacy,diseaseScenario:{version:1,mode:'hybrid',initial:disease},
    fasi:[{stato:{}},{diseaseAction:{type:'control'}}]};
  assert.deepEqual(scenario.validateCase(prior).phases[1].diseaseAction,{type:'control'});
  assert.equal(scenario.validateCase({...legacy,fasi:prior.fasi}).reason,'invalid-action');
});

test('the initial patient validates independent gas, buffer, haemoglobin, respiration and therapy inputs',()=>{
  const patient={metabolism:{hemoglobin:9.1,lactate:4.7,bicarbonate:17.2,paco2:30},
    respiration:{fio2:0.31,respiratoryReserve:0.65,bagging:false,airwayObstructed:false},weight:65,
    therapies:[{type:'start',drug:'norepinephrine',dose:3,unit:'mcg/min',route:'iv'},
      {type:'dose',drug:'crystalloid',dose:65,unit:'mL',route:'io'}]};
  const caseDoc=make({patient,fasi:[{stato:{hr:88,sys:112,dia:72,rr:21,etco2:34.2,lC:48,drive:18}}]});
  const validated=scenario.validateCase(caseDoc);
  assert.ok(validated.ok);
  assert.deepEqual(validated.specification.patient,patient);
  assert.equal(validated.initialState.drive,18);
  assert.equal(validated.initialState.pz,'ADULTO');
  assert.equal(validated.initialState.lC,48);
  assert.deepEqual(validated.phases[0].stato,caseDoc.fasi[0].stato);
  const therapy=scenario.initialTherapy(validated.specification.patient);
  assert.equal(therapy.elapsed,0);
  assert.equal(therapy.weight,65);
  assert.equal(therapy.infusions.length,1);
  assert.equal(therapy.fluidDelivered,65);
  validated.specification.patient.therapies[0].dose=7;
  assert.equal(patient.therapies[0].dose,3);
  assert.equal(scenario.initialTherapy({}),null);
});

test('baseline electrolytes and glucose survive case validation and JSON round trips',()=>{
  const metabolism={na:128,k:5.7,cl:112,ica:1.04,glucose:0,paco2:null};
  for(const mode of ['dynamic','hybrid']){
    const original=make({mode,patient:{metabolism}});
    const restored=JSON.parse(JSON.stringify(original));
    const validated=scenario.validateCase(restored);
    assert.ok(validated.ok);
    assert.deepEqual(validated.specification.patient.metabolism,metabolism);
    validated.specification.patient.metabolism.ica=1.2;
    assert.equal(restored.diseaseScenario.patient.metabolism.ica,1.04);
  }
  const earlier=make({patient:{metabolism:{hemoglobin:10}}});
  assert.deepEqual(scenario.validateCase(earlier).specification.patient.metabolism,{hemoglobin:10});
});

test('baseline electrolytes and glucose reject invalid levels alongside existing metabolic settings',()=>{
  for(const [key,value] of Object.entries({na:201,k:0.4,cl:49,ica:3.1,glucose:-1})){
    const patient={metabolism:{hemoglobin:10,[key]:value}};
    assert.deepEqual(scenario.validateCase(make({patient})),{ok:false,reason:'invalid-patient'});
  }
  for(const value of [null,'1.2',NaN]){
    assert.deepEqual(scenario.validatePatient({metabolism:{ica:value}}),null);
  }
});

test('the validator reports incompatible initial state or range errors without editing the saved case',()=>{
  const invalid=make({fasi:[{stato:{hr:25,sys:100,dia:40}},{stato:{}}]});
  assert.deepEqual(scenario.validateCase(invalid),{ok:false,reason:'unrepresentable',phase:0});
  assert.equal(invalid.fasi[0].stato.hr,25);
  for(const stato of [{rhythm:'af'},{pz:'PEDIATRICO'},{dia:141,sys:123},{hr:203}]){
    assert.equal(scenario.validateCase(make({fasi:[{stato}]})).reason,'unrepresentable');
  }
  for(const patient of [{metabolism:{lactate:100}},{metabolism:{ph:7.15}},{metabolism:{paco2:'30'}},
    {metabolism:{airwayObstructed:true},respiration:{airwayObstructed:false}},
    {weight:351},{respiration:{fio2:4}},{therapies:[{type:'stop',infusionId:'x'}]},
    {therapies:[{type:'dose',drug:'crystalloid',dose:1,unit:'mg',route:'iv'}]},
    {therapies:Array.from({length:7},()=>({type:'dose',drug:'crystalloid',dose:1,unit:'mL',route:'iv'}))}]){
    assert.equal(scenario.validateCase(make({patient})).reason,'invalid-patient');
  }
  assert.deepEqual(scenario.validateCase(make({fasi:[{stato:{spo2:101}}]})),
    {ok:false,reason:'invalid-phase',phase:0});
});

test('only sensor context and temperature are writable by an ordinary active phase',()=>{
  const phase={stato:{rhythm:'vf',hr:0,sys:0,dia:0,rr:0,spo2:42,etco2:0,pacerSpikes:true,drive:0,
    co2On:false,artOn:true,probeOff:true,temp10:389,isch:'inf',hemoRun:'forged',scenario:{}}};
  const validated=scenario.validateCase(make({mode:'dynamic',fasi:[{stato:{}},phase]}));
  assert.ok(validated.ok);
  assert.deepEqual(scenario.phaseContext(validated.phases[1].stato),
    {co2On:false,artOn:true,probeOff:true,temp10:389,isch:'inf'});
  assert.ok(!Object.hasOwn(validated.phases[1].stato,'hemoRun'));
  assert.deepEqual(scenario.phaseContext({}),{});
  assert.deepEqual(scenario.phaseContext({co2On:{invalid:true}}),{});
});

test('hybrid actions use typed bounded commands and preserve branches without scripts',()=>{
  const branch={fase:1,label:'Relief',tipo:'ok',intervento:'defibrillazione'};
  const validated=scenario.validateCase(make({fasi:[{stato:{},dopo:[branch],mostra:mediaId},
    {stato:{},physiologyAction:{type:'replace-disease',config:{profile:'pulmonary-embolism'}}},
    {stato:{},diseaseAction:{type:'relieve',remaining:0.25}},
    {stato:{},physiologyAction:{type:'override',values:{sys:170,etco2:23.1}}},
    {stato:{},physiologyAction:{type:'pause'}},
    {stato:{},physiologyAction:{type:'clear-disease'}}]}));
  assert.ok(validated.ok);
  assert.deepEqual(validated.phases[0].dopo,[branch]);
  assert.equal(validated.phases[0].mostra,mediaId);
  assert.equal(validated.phases[1].physiologyAction.config.profile,'pulmonary-embolism');
  assert.deepEqual(validated.phases[3].physiologyAction,{type:'override',seconds:30,values:{sys:170,etco2:23.1}});
  const invalidPhase=[
    {stato:{},diseaseAction:{type:'relieve',remaining:1}},
    {stato:{},diseaseAction:{type:'relieve',script:'for(;;){}'}},
    {stato:{},physiologyAction:{type:'override',values:{sys:30,dia:40}}},
    {stato:{},physiologyAction:{type:'override',values:{sys:80},seconds:301}},
    {stato:{},physiologyAction:{type:'override',values:{sys:80},seconds:null}},
    {stato:{},physiologyAction:{type:'override',values:{vent:{on:true}}}},
    {stato:{},physiologyAction:{type:'pause'},diseaseAction:{type:'control'}},
    {stato:{},dopo:[{fase:4}]}
  ];
  for(const phase of invalidPhase){
    assert.deepEqual(scenario.validateCase(make({fasi:[{stato:{}},phase]})),
      {ok:false,reason:'invalid-phase',phase:1});
  }
  assert.equal(scenario.validateCase(make({mode:'dynamic',fasi:[{stato:{},diseaseAction:{type:'control'}}]})).reason,'invalid-phase');
  assert.equal(scenario.validateCase(make({fasi:Array.from({length:31},()=>({stato:{}}))})).reason,'invalid-phases');
});

test('a causal action requires a compatible substrate somewhere in the hybrid case',()=>{
  const sepsis={profile:'sepsis'};
  const control={type:'control'};
  const stalled={profile:'hemorrhage',progression:true,bleedingRate:0};
  for(const initial of [sepsis,stalled,{profile:'hemorrhage'}]){
    const invalid=make({initial,fasi:[{stato:{}},{stato:{},diseaseAction:control}]});
    assert.deepEqual(scenario.validateCase(invalid),{ok:false,reason:'invalid-action',phase:1});
  }
  const replacement=make({initial:sepsis,fasi:[{stato:{}},{stato:{},diseaseAction:control},
    {stato:{},physiologyAction:{type:'replace-disease',config:disease}}]});
  // The branch can visit the replacement before the action despite its index.
  assert.ok(scenario.validateCase(replacement).ok);
});

test('all twenty-two synthetic scenarios validate, translate and can be copied without modifying the built-ins',()=>{
  const ids=new Set();
  for(const language of ['it','de','fr','en']){
    const localized=examples.cases(language);
    assert.equal(localized.length,22);
    for(const example of localized){
      ids.add(example.id);
      assert.equal(example.fasi.length,2);
      const validated=scenario.validateCase(example);
      assert.ok(validated.ok,example.id+' '+JSON.stringify(validated));
      assert.ok(example.descrizione.length>=25);
      assert.ok(example.fasi.every(phase=>phase.note.length>=35));
    }
  }
  assert.equal(ids.size,22);
  assert.notEqual(examples.cases('it')[0].titolo,examples.cases('de')[0].titolo);
  const copy=examples.cases('en')[0];
  copy.diseaseScenario.initial.reserve=10;
  copy.fasi[1].diseaseAction.type='relieve';
  assert.equal(examples.cases('en')[0].diseaseScenario.initial.reserve,75);
  assert.equal(examples.cases('en')[0].fasi[1].diseaseAction.type,'control');
});

test('the four localized healthy editors preserve blank gases and support later disease onset',async t=>{
  await import('../public/scenario-panel.js');
  const original=globalThis.document;
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  globalThis.document={documentElement:{},getElementById:()=>null,createElement:tag=>({
    tag,children:[],setAttribute(){},append(...items){this.children.push(...items);},
    replaceChildren(...items){this.children=items;}
  })};
  function field(node,id){
    if(node.id===id)return node;
    for(const child of node.children??[]){
      const result=field(child,id);
      if(result)return result;
    }
  }
  for(const [i,language] of ['it','de','fr','en'].entries()){
    document.documentElement.lang=language;
    const doc=examples.cases(language).find(item=>item.id==='sim-ex-healthy');
    const tr=(...strings)=>strings[i];
    const panel=globalThis.SimtactScenarioPanel;
    const editor=panel.prepareEditor(doc,tr);
    assert.ok(!field(editor,'edScenarioSeverity'));
    for(const key of ['Initial-spo2','Initial-etco2','Metabolism-paco2'])
      assert.equal(field(editor,'edScenario'+key).value,'');
    const phase=panel.phaseEditor(doc,1,tr);
    const action=field(phase,'edScenarioPhaseAction1');
    action.value='replace-disease';
    action.onchange();
    assert.equal(doc.fasi[1].physiologyAction.config.profile,'hemorrhage');
    assert.ok(scenario.validateCase(doc).ok);
  }
});

test('A2.8: four localized editors preserve valid mixed configurations and prevent duplicate pump profiles',async t=>{
  await import('../public/scenario-panel.js');
  const original=globalThis.document;
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  globalThis.document={documentElement:{},getElementById:()=>null,createElement:tag=>({
    tag,children:[],setAttribute(){},append(...items){this.children.push(...items);},
    replaceChildren(...items){this.children=items;}
  })};
  function field(node,id){
    if(node.id===id)return node;
    for(const child of node.children??[]){const result=field(child,id);if(result)return result;}
  }
  for(const [i,lang] of ['it','de','fr','en'].entries()){
    document.documentElement.lang=lang;
    const doc=examples.cases(lang).find(x=>x.id==='sim-ex-mixed-cardiogenic-left');
    const editor=globalThis.SimtactScenarioPanel.prepareEditor(doc,(...strings)=>strings[i]);
    const mix=field(editor,'edScenarioMixedWith'),sepsis=field(editor,'edScenarioSepsisModel');
    assert.equal(mix.value,'cardiogenic-left');
    sepsis.value='mixed';sepsis.onchange();
    assert.equal(doc.diseaseScenario.initial.mixedWith,undefined);
    assert.equal(mix.children.find(o=>o.value==='cardiogenic-left').disabled,true);
    assert.ok(scenario.validateCase(doc).ok);
    mix.value='hemorrhage';mix.onchange();
    assert.equal(doc.diseaseScenario.initial.mixedWith,'hemorrhage');
    assert.ok(scenario.validateCase(doc).ok);
  }
});
