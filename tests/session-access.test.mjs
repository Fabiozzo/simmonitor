import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {deviceState,liveEdit,monitorNotice} from '../src/session-access.js';

test('device projections expose only render inputs and the publication for that role',()=>{
  const state={rev:12,sys:12,dia:4,rhythm:'vf',therapy:{journal:[{note:'synthetic'}]},
    resus:{phase:'cpr',rate:110,perfusion:{compressions:2,spontaneous:0,pulmonary:2},myocardial:0},
    cardioPulmonary:{gas:{pao2:84},mechanics:{effectiveDrive:8,lungInputs:{lC:27},
      tidalTransmission:0.6},oxygenBoostRemaining:4},
    hemoRun:'private-clock',metabolism:{},disease:{},custom:'internal',
    show:{id:'m000000000000000000000001',to:'schermo',n:10,note:'internal'}};
  const monitor=deviceState(state,'monitor');
  assert.deepEqual(monitor.circulation,{source:'compressions',rate:110});
  assert.equal(monitor.show,null);
  assert.equal(monitor.modeledBreathing,true);
  for (const key of ['resus','cardioPulmonary','therapy','hemoRun','metabolism','disease','custom']) {
    assert.equal(Object.hasOwn(monitor,key),false,key);
  }
  assert.deepEqual(deviceState(state,'vent').deviceVentilation,
    {effectiveDrive:0,lungInputs:{lC:27},tidalTransmission:0.6,oxygenBoost:true});
  assert.deepEqual(deviceState(state,'screen'),{rev:12,show:{id:state.show.id,to:'schermo',n:10}});
});

test('live edits and instrument notices retain only recognized fields and preserve reset semantics',()=>{
  const edited=liveEdit({hr:120,trk:{hr:null,sys:10,name:6}, arbitrary:{note:'synthetic'},show:null});
  assert.deepEqual(edited,{hr:120,trk:{sys:10,hr:null},show:null});
  assert.equal(monitorNotice({id:'invalid',k:'alarm',msg:'synthetic'},17),null);
  assert.deepEqual(monitorNotice({id:'pace-1',k:'pace',kind:'start',mode:'dom',rate:90,ma:5,extra:'discard'},17),
    {id:'pace-1',k:'pace',at:17,kind:'start',mode:'dom',rate:90,ma:5});
  assert.deepEqual(monitorNotice({id:'limit-1',k:'lim',lim:{hrLo:40,spo2Lo:6,extra:3}},18).lim,{hrLo:40});
});

test('the offline service worker caches the application shell without caching administration, APIs or another origin',async()=>{
  const handlers={};
  const context={
    URL,self:{location:{origin:'https://demo.test'},addEventListener:(name,fn)=>handlers[name]=fn},
    fetch:()=>Promise.reject(new Error('offline')),
    caches:{match:async key=>({key})},Response,
  };
  runInNewContext(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),context);
  const offline=async url=>{
    let response;
    handlers.fetch({request:{method:'GET',mode:'navigate',url},respondWith:promise=>response=promise});
    return response;
  };
  assert.deepEqual(await offline('https://demo.test/?lang=de'),{key:'/'});
  for (const url of ['https://demo.test/admin.html','https://demo.test/api/me','https://demo.test/ws/1024',
    'https://other.test/']) assert.equal(await offline(url),undefined);
});
