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
runInContext(app, context);
const evaluate = source => runInContext(source, context);
const {Monitor, Sync, clean, DEF} = evaluate('({Monitor, Sync, clean, DEF})');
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
