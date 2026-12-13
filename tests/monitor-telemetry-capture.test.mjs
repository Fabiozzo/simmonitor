import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';
import '../public/device-telemetry.js';

const load = name => readFileSync(new URL('../public/'+name, import.meta.url), 'utf8');
const app = load('index.html').split('<script>\n')[1].split('\nAppShell.init();')[0];
const context = createContext({
  navigator:{language:'de'}, window:{addEventListener() {}}, performance:{now:()=>0},
  NodeFilter:{SHOW_TEXT:4},
  document:{documentElement:{},body:{querySelectorAll:()=>[]},createTreeWalker:()=>({nextNode:()=>null}),
    getElementById:()=>({addEventListener() {},classList:{toggle() {}}})}
});
runInContext(load('physiology-core.js'), context);
runInContext(load('resuscitation-core.js'), context);
runInContext(app, context);
const evaluate = source => runInContext(source, context);
const {Monitor, Sync, clean, DEF, SimtactResuscitation} = evaluate('({Monitor, Sync, clean, DEF, SimtactResuscitation})');
const {validateSnapshot} = globalThis.SimtactDeviceTelemetry;
const own = value => JSON.parse(JSON.stringify(value));
function device(state, displayed={}){
  return Object.assign(Object.create(Monitor),{
    s:clean({...DEF, ...state}),
    disp:Object.fromEntries(Monitor.DKEYS.map(key=>[key, displayed[key] ?? DEF[key]])),
    nibp:{phase:'idle',sys:null,dia:null,map:null,time:null,at:null,cuff:0},
    ms:{...Monitor.ms}, alarmList:[]
  });
}

test('capture follows interpolated display with unit conversion and masks disconnected sensors',()=>{
  const monitor=device({skin:'icu',hr:140,spo2:88,rr:30,etco2:40,temp10:390,co2On:true,co2u:'kPa',artOn:true},
    {hr:91.9,spo2:95.6,rr:20.8,etco2:36.4,temp10:373.9,sys:109.7,dia:65.9});
  assert.deepEqual(own(monitor.telemetrySnapshot().values),{hr:92,spo2:96,rr:21,etco2:4.9,temp:37.4});
  assert.deepEqual(own(monitor.telemetrySnapshot().art),{s:110,d:66,m:81,zeroing:false,zeroAt:null});
  monitor.s.leadsOff=monitor.s.probeOff=true;
  const snapshot=monitor.telemetrySnapshot();
  assert.ok(validateSnapshot(snapshot));
  assert.equal(snapshot.values.hr,null);
  assert.equal(snapshot.values.spo2,null);
  assert.equal(snapshot.config.leadsOff,true);
  assert.equal(snapshot.config.probeOff,true);
  assert.deepEqual(own(snapshot.config.traces),['ecg','pleth','art','resp','co2']);
});

test('metabolic low pulse-ox signal masks SpO2 without masking ECG or arterial pressure',()=>{
  const monitor=device({skin:'icu',artOn:true,pulseOxUsable:false},{sys:58,dia:50,spo2:99});
  const state=monitor.derived();
  assert.equal(state.pulse,true);
  assert.equal(state.pulseOx,false);
  assert.equal(monitor.telemetrySnapshot().values.spo2,null);
  assert.equal(monitor.telemetrySnapshot().values.hr,DEF.hr);
  assert.equal(state.art.s,58);
  assert.ok(monitor.computeAlarms().some(alarm=>alarm.code==='SpO2 polso non rilevato'));
  monitor.s.pulseOxUsable=true;
  assert.equal(monitor.telemetrySnapshot().values.spo2,99);
});

test('measurement switches hide readings without discarding pressure, breaths or temperature',()=>{
  const monitor=device({skin:'icu',artOn:true,co2On:true,isch:'inf'});
  monitor.finishNibp();
  const before=own(monitor.telemetrySnapshot());
  monitor.s.nibpOff=monitor.s.respOff=monitor.s.tempOff=true;
  const disabled=own(monitor.telemetrySnapshot());
  assert.ok(validateSnapshot(disabled));
  assert.deepEqual(disabled.values,{...before.values,rr:null,temp:null});
  assert.deepEqual(disabled.nibp,{phase:'idle',s:null,d:null,m:null,at:null,failed:false,cuff:null});
  assert.deepEqual(disabled.art,before.art);
  assert.equal(disabled.config.isch,'inf');
  assert.equal(disabled.config.capnographyRate,before.values.rr);
  monitor.s.nibpOff=monitor.s.respOff=monitor.s.tempOff=false;
  monitor.s.leadsOff=true;
  assert.equal(monitor.derived().rr,before.values.rr);
  monitor.s.co2On=false;
  assert.equal(monitor.derived().rr,null,'respiratory impedance requires ECG electrodes');
  monitor.s.leadsOff=false;
  const restored=own(monitor.telemetrySnapshot());
  assert.deepEqual(restored.nibp,before.nibp);
  assert.equal(restored.values.rr,before.values.rr);
  assert.equal(restored.values.temp,before.values.temp);
});

test('NIBP captures a measurement and its timestamp, tracks cuff and failure independently',()=>{
  const monitor=device({sys:123,dia:73});
  assert.deepEqual(own(monitor.telemetrySnapshot().nibp),{phase:'idle',s:null,d:null,m:null,at:null,failed:false,cuff:null});
  monitor.finishNibp();
  const result=monitor.telemetrySnapshot().nibp;
  assert.ok(result.at>0);
  assert.deepEqual(own(result),{phase:'idle',s:123,d:73,m:90,at:result.at,failed:false,cuff:null});
  monitor.nibp.phase='infl';
  monitor.nibp.cuff=55;
  assert.deepEqual(own(monitor.telemetrySnapshot().nibp),{...own(result),phase:'infl',cuff:55});
  monitor.nibp.phase='defl';
  assert.equal(monitor.telemetrySnapshot().nibp.phase,'defl');
  monitor.s.nibpFail=true;
  monitor.finishNibp();
  const failed=monitor.telemetrySnapshot().nibp;
  assert.ok(failed.at>=result.at);
  assert.deepEqual(own(failed),{phase:'idle',s:null,d:null,m:null,at:failed.at,failed:true,cuff:null});
});

test('invasive pressure mirrors zeroing and the local mean-only display',()=>{
  const monitor=device({skin:'icu',artOn:true},{sys:110,dia:65});
  monitor.ms.soloMedia=true;
  assert.deepEqual(own(monitor.telemetrySnapshot().art),{s:null,d:null,m:80,zeroing:false,zeroAt:null});
  monitor.ms.zeroUntil=5250;
  monitor.ms.zeroAtMs=1750;
  assert.deepEqual(own(monitor.telemetrySnapshot(monitor.derived(),2000).art),{s:null,d:null,m:0,zeroing:true,zeroAt:1750});
  assert.deepEqual(own(monitor.telemetrySnapshot(monitor.derived(),5300).art),{s:null,d:null,m:80,zeroing:false,zeroAt:1750});
  monitor.s.skin='defib';
  monitor.s.dlay='destra';
  const sideBar=monitor.telemetrySnapshot(monitor.derived(),2000);
  assert.equal(sideBar.config.soloMedia,false);
  assert.deepEqual(own(sideBar.art),{s:110,d:65,m:80,zeroing:true,zeroAt:1750});
});

test('alarm priorities and codes survive localization and report audio settings and lead',()=>{
  const monitor=device({skin:'icu',artOn:true,alarmAudio:true,leadsOff:true,spo2Bad:true},{sys:245,dia:120});
  const now=Date.now();
  monitor.leadIdx=2;
  monitor.ms.freeze=true;
  monitor.silencedUntil=now+120000;
  monitor.alarmList=monitor.computeAlarms();
  assert.ok(monitor.alarmList.some(alarm=>alarm.m==='Ableitung ab'));
  const sample=monitor.telemetrySnapshot(monitor.derived(),now);
  assert.ok(sample.alarms.some(alarm=>alarm.code==='Derivazione staccata'&&alarm.priority==='low'));
  assert.ok(sample.alarms.some(alarm=>alarm.code==='ART Media alta'&&alarm.priority==='hi'));
  assert.ok(validateSnapshot(sample));
  assert.deepEqual(own(sample.audio),{enabled:true,silencedUntil:now+120000,muted:true});
  assert.equal(sample.config.lead,'aVR');
  assert.equal(sample.config.freeze,true);
});

test('spot captures the visible pulse and local readings without identifiers or hidden values',()=>{
  const monitor=device({skin:'spot',artOn:true,co2On:true,leadsOff:true,bed:'private label'},
    {hr:105,spo2:99,rr:35,temp10:387});
  const spot={wave:true,rr:16,temp:{st:'idle',v:36.8},ann:{note:'private note'}};
  const snapshot=monitor.telemetrySnapshot({hr:105,spo2:99},Date.now(),spot);
  assert.ok(validateSnapshot(snapshot));
  assert.deepEqual(own(snapshot.values),{hr:105,spo2:99,rr:16,etco2:null,temp:36.8});
  assert.equal(snapshot.art,null);
  assert.deepEqual(own(snapshot.alarms),[]);
  assert.equal(snapshot.audio.enabled,false);
  assert.equal(snapshot.config.lead,null);
  assert.deepEqual(own(snapshot.config.traces),['pleth']);
  assert.doesNotMatch(JSON.stringify(snapshot),/private/);
});

test('changing the lead offers a fresh sample through the existing transport hook',()=>{
  const monitor=device({skin:'defib'});
  monitor.traces=[{lab:{}}];
  let sample;
  const prior=Sync.offerTelemetry;
  Sync.offerTelemetry=value=>{sample=value;};
  try{
    monitor.nextLead();
    assert.equal(sample.config.lead,'III');
    assert.equal(monitor.traces[0].lab.textContent,'III');
  } finally { Sync.offerTelemetry=prior; }
});


test('structured arrest keeps an electrical rate with zero arterial pressure and no pulse',()=>{
  const resus=SimtactResuscitation.initializeResuscitation({hr:75,sys:125,dia:78,rr:14,etco2:36,co:5});
  const monitor=device({skin:'icu',rhythm:'sinus',artOn:true,resus},{hr:75,sys:0,dia:0,rr:0,etco2:0});
  assert.equal(monitor.derived().pulse,false);
  assert.equal(monitor.derived().hr,75);
  assert.equal(monitor.artVal(0),0);
  assert.equal(monitor.artVal(0.35),0);
  monitor.finishNibp();
  const snapshot=monitor.telemetrySnapshot();
  assert.ok(validateSnapshot(snapshot));
  assert.deepEqual(own(snapshot.circulation),{source:'none',rate:0});
  assert.deepEqual(own(snapshot.art),{s:0,d:0,m:0,zeroing:false,zeroAt:null});
  assert.equal(snapshot.nibp.failed,true);
  assert.equal(snapshot.values.spo2,null);
});

test('arterial compression waveform and telemetry use compressions independently of a shockable rhythm',()=>{
  let resus=SimtactResuscitation.initializeResuscitation({hr:75,sys:125,dia:78,rr:14,etco2:36,co:5});
  resus=SimtactResuscitation.applyResuscitation(resus,{type:'cpr',quality:100,rate:120,ventilating:true});
  for(let i=0;i<20;i++)resus=SimtactResuscitation.stepResuscitation(resus,0.5);
  const {sys,dia,etco2}=resus.perfusion;
  const monitor=device({skin:'icu',rhythm:'vf',artOn:true,co2On:true,resus},{hr:0,sys,dia,rr:10,etco2});
  const snapshot=monitor.telemetrySnapshot();
  assert.ok(validateSnapshot(snapshot));
  assert.equal(snapshot.config.rhythm,'vf');
  assert.equal(snapshot.values.hr,null);
  assert.equal(snapshot.values.spo2,null);
  assert.ok(snapshot.values.etco2>0);
  assert.deepEqual(own(snapshot.circulation),{source:'compressions',rate:120});
  assert.equal(monitor.artVal(0),dia);
  assert.equal(monitor.artVal(0.25),sys);
  assert.equal(validateSnapshot({...snapshot,circulation:{source:'compressions',rate:400}}),false);
  assert.equal(validateSnapshot({...snapshot,circulation:{source:'compressions',rate:120,note:'text'}}),false);
});

test('capnography distinguishes apnea, missing sensor signal and low measurement',()=>{
  const resus=SimtactResuscitation.initializeResuscitation({hr:75,sys:125,dia:78,rr:14,etco2:36,co:5});
  const monitor=device({skin:'icu',resus,co2On:true,co2u:'mmHg'},{rr:0,etco2:8});
  const apnea=monitor.telemetrySnapshot();
  assert.equal(apnea.values.rr,0);
  assert.equal(apnea.values.etco2,null);
  assert.ok(apnea.config.traces.includes('co2'));
  monitor.disp.rr=14;
  monitor.s.co2On=false;
  const disconnected=monitor.telemetrySnapshot();
  assert.equal(disconnected.values.rr,14);
  assert.equal(disconnected.values.etco2,null);
  assert.equal(disconnected.config.traces.includes('co2'),false);
  monitor.s.co2On=true;
  monitor.disp.etco2=3.1;
  const measurable=monitor.telemetrySnapshot();
  assert.equal(measurable.values.etco2,3);
  assert.ok(validateSnapshot(apnea)&&validateSnapshot(disconnected)&&validateSnapshot(measurable));
});

test('pseudo-PEA and mechanical pacing give a residual arterial waveform without a detected pulse',()=>{
  const baseline={hr:75,sys:125,dia:78,rr:14,etco2:36,co:5};
  for(const settings of [{pseudoPea:12},{pacingMechanical:true}]){
    let resus=SimtactResuscitation.initializeResuscitation(baseline);
    resus=SimtactResuscitation.applyResuscitation(resus,{type:'settings',...settings});
    for(let i=0;i<20;i++)resus=SimtactResuscitation.stepResuscitation(resus,0.5);
    const rhythm=settings.pacingMechanical?'paced':'pea';
    const {sys,dia}=resus.perfusion;
    const monitor=device({skin:'icu',rhythm,resus,artOn:true},{hr:75,sys,dia});
    monitor.beats=[{t0:0,drop:false}];
    assert.ok(monitor.artVal(0.23)>monitor.artVal(0));
    const sample=monitor.telemetrySnapshot();
    assert.ok(validateSnapshot(sample));
    assert.deepEqual(own(sample.circulation),{source:'residual',rate:0});
    assert.equal(sample.values.spo2,null);
    monitor.finishNibp();
    assert.equal(monitor.nibp.failed,true);
  }
});

test('very low arterial values and apnea stay continuous during a haemodynamic handoff',()=>{
  const state={skin:'icu',rhythm:'sinus',artOn:true,co2On:true,
    hemo:{linked:true,inputs:{},transition:20},hemoHandoff:{co:0.1,elapsed:0}};
  const monitor=device(state,{hr:70,sys:2,dia:1,rr:0,etco2:3});
  const snapshot=monitor.telemetrySnapshot();
  assert.ok(validateSnapshot(snapshot));
  assert.deepEqual(own(snapshot.art),{s:2,d:1,m:1,zeroing:false,zeroAt:null});
  assert.deepEqual(own(snapshot.circulation),{source:'spontaneous',rate:0});
  assert.equal(snapshot.values.etco2,null);
});

test('NIBP counts each deflation sample once, rejects failed readings and preserves legacy mode',()=>{
  const m=device({sys:120,dia:70,variationTime:1,breathPhase:0.2});
  m.sampleNibp(); m.sampleNibp();
  Object.assign(m.s,{sys:130,dia:80,variationTime:2});
  m.sampleNibp(); m.finishNibp();
  assert.deepEqual([m.nibp.sys,m.nibp.dia,m.nibp.map],[125,75,92]);
  m.sampleNibp(); m.s.nibpFail=true; m.finishNibp();
  assert.equal(m.nibp.sys,null);
  const legacy=device({sys:120,dia:70});
  legacy.sampleNibp(); legacy.s.sys=140; legacy.finishNibp();
  assert.equal(legacy.nibp.sys,140);
});

test('monitor keeps measured urine including zero, never echoes renal data as instructor edits',()=>{
  for(const urineMl of [0,53]){
    const patient=clean({...DEF,urineMl});
    assert.equal(patient.urineMl,urineMl);
    const edit=Sync.editableState({...patient,renal:{reserve:22}});
    assert.ok(!('urineMl' in edit)&&!('renal' in edit));
  }
  assert.equal(clean({...DEF,urineMl:-1}).urineMl,null);
});

test('ICU PPV uses the qualified session value only, independent of systolic pressure',()=>{
  const s=clean({...DEF,artOn:true,ppv:16.8});
  const ms={abpLabel:'ART',zeroUntil:0,ppv:true};
  const display=(patient=s,settings=ms,pressure=90)=>Monitor.pulseVariation.call({s:patient,ms:settings},{art:{s:pressure},pulse:true},100);
  assert.equal(display(),'17');
  assert.equal(display(s,ms,145),'17');
  assert.equal(display({...s,ppv:0}),'0');
  for(const settings of [{ppv:false},{zeroUntil:500},{abpLabel:'UAP'}])assert.equal(display(s,{...ms,...settings}),'—');
  assert.equal(display(clean({...DEF,artOn:true})),'—');
  assert.ok(!('ppv' in Sync.editableState(s)));
});
