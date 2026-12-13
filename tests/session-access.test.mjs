import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {deviceState,liveEdit,monitorNotice,presentationView} from '../src/session-access.js';
import '../public/event-core.js';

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

test('measurement edit flags are booleans and stay within the monitor projection',()=>{
  const toggles={nibpOff:true,respOff:true,tempOff:false};
  assert.deepEqual(liveEdit(toggles),toggles);
  assert.deepEqual(liveEdit({nibpOff:'true',respOff:0,tempOff:{enabled:false}}),{});
  assert.deepEqual(deviceState(toggles,'monitor'),{
    ...toggles,show:null,lim:{},trk:{},modeledBreathing:false
  });
  assert.deepEqual(deviceState(toggles,'screen'),{rev:undefined,show:null});
  for(const key of Object.keys(toggles)) assert.ok(!Object.hasOwn(deviceState(toggles,'vent'),key));
});

test('presentation projection retains confirmed links while omitting internal evidence',()=>{
  const {createRun,appendEvent,logbookGroups}=globalThis.SimtactEvents;
  const run=createRun({session:'internal-room',generation:'exercise',scenario:{id:'private-case',title:'Exercise'},startedAt:1});
  const official=appendEvent(run,{registeredAt:2,category:'respiration',type:'airway',kind:'accepted',role:'regia',source:'airway',
    eventKey:'internal-operation',data:{settings:{fio2:0.3,unshared:5},deviceId:'internal-device'}});
  const observed=appendEvent(official,{registeredAt:3,category:'logbook',type:'observation',kind:'observed',
    role:'observer',source:'logbook',data:{actorId:'internal-actor',requestId:'internal-request',observedAt:2,
      event:{category:'oxygen',action:'adjust'}}});
  const [applied,original]=observed.events;
  const linked=appendEvent(observed,{registeredAt:4,category:'logbook',type:'link',kind:'observed',role:'regia',
    source:'logbook',data:{target:original.id,expected:original.id,related:applied.id}});
  const projected=presentationView(linked);
  assert.equal(logbookGroups(projected)[0].confirmed,true);
  assert.equal(projected.events[0].data.settings.fio2,0.3);
  assert.doesNotMatch(JSON.stringify(projected),/internal|private-case|unshared/);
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

test('COPD during NIV exposes gas samples, not a continuous CO2 channel',async()=>{
  const {physiologyValues}=await import('../src/history-capture.js');
  for(const mode of ['NIV','NIV-ST']){
    const state={caseId:'b-resp',vent:{on:true,mode},co2On:true,etco2:68,rr:34,spo2:79,trk:{etco2:50}};
    for(const role of ['monitor','vent']){
      const shown=deviceState(state,role);
      assert.equal(shown.egaOnlyCO2,true);
      assert.equal(shown.co2On,false);
      assert.ok(!Object.hasOwn(shown,'etco2'));
      assert.equal(shown.rr,34);
      assert.equal(shown.spo2,79);
    }
    assert.equal(physiologyValues(state).etco2,undefined);
    assert.equal(state.etco2,68);
    for(const control of [{caseId:'other'},{vent:{mode,on:false}},{vent:{mode:'PCV+',on:true}}]){
      const normal=deviceState({...state,...control},'monitor');
      assert.equal(normal.etco2,68);
      assert.equal(normal.co2On,true);
    }
  }
});
