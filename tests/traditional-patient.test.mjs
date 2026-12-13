import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {liveEdit,deviceState} from '../src/session-access.js';
import {applySessionEdit} from '../src/session-physiology.js';

const load=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const context=createContext({structuredClone,navigator:{language:'it'},window:{addEventListener(){}},
  document:{documentElement:{},getElementById:()=>({addEventListener(){},classList:{toggle(){}}})}});
for(const file of ['physiology-core.js','respiratory-core.js'])runInContext(load(file),context);
runInContext(load('index.html').split('<script>\n')[1].split('\nAppShell.init();')[0],context);
const {Regia,Sync,clean,DEF,VDEF,CASES}=runInContext('({Regia,Sync,clean,DEF,VDEF,CASES})',context);
const cases=CASES.filter(c=>!c.diseaseScenario&&c.fasi.length);
const find=id=>cases.find(c=>c.id===id);
const vent={...VDEF,on:true,mode:'NIV',fio2:21,dps:10,peep:5};
function room(){
  const r=Object.create(Regia);
  r.s=clean({...DEF,vent:null});
  r.sentState=structuredClone(r.s);
  r.server=structuredClone(r.s);
  r.showTab=r.sync=()=>{};
  Sync.wsOk=true;
  Sync.send=(_,changes)=>{
    const patch=liveEdit(JSON.parse(JSON.stringify(changes)));
    r.server=applySessionEdit(r.server,patch,null).state;
  };
  return r;
}
const fields=['lung','lC','lR','lShunt','lRecl','lVd','lVq','vevt','drive','rr','spo2','etco2','sys','dia','hr'];
function snapshot(r){
  return [r.s,r.server,deviceState(r.server,'vent')].map(s=>fields.map(k=>s[k]));
}
test('traditional cases isolate all ordered pairs and restarts across Regia, Worker and ventilator',()=>{
  assert.equal(cases.length,19);
  const expected=cases.map(c=>{const r=room();r.startCase(c);return snapshot(r);});
  for(const mode of ['absent','standby','running'])for(const a of cases)for(const [i,b] of cases.entries()){
    const r=room();
    r.startCase(a);
    for(let j=1;j<a.fasi.length;j++)r.applyPhase(a,j);
    if(mode!=='absent')r.onVentEvent({v:vent});
    if(mode==='standby')r.onVentEvent({v:{...vent,on:false}});
    const settings=JSON.stringify(r.s.vent);
    r.startCase(b);
    const target=structuredClone(expected[i]);
    // Only the vent projection suppresses the scripted internal CO2 target.
    if(mode==='running'&&b.id==='b-resp')target[2][fields.indexOf('etco2')]=undefined;
    assert.deepEqual(snapshot(r),target,mode+' '+a.id+' -> '+b.id);
    for(const s of [r.s,r.server]){
      assert.equal(s.vAppl.act,false);
      assert.deepEqual(Object.keys(s.trk),[]);
      assert.equal(s.vent?.on,r.s.vent?.on);
    }
    assert.equal(JSON.stringify(r.s.vent),settings);
  }
});
test('active PNX is not inherited, navigation restores the authored lung without switching patients',()=>{
  const r=room();
  r.startCase(find('f-pnx'));
  assert.equal(r.s.vevt,'pnx');
  const c=find('f-anafilassi');
  r.startCase(c);
  assert.equal(r.server.vevt,'');
  r.applyPhase(c,3);
  assert.equal(r.s.lung,'asma');
  r.server.egaSamples=[{id:'sample'}];
  r.applyPhase(c,0);
  assert.equal(r.s.lung,'normale');
  assert.equal(r.server.egaSamples.length,1);
});
test('same case restart discards active clinical data and leaves no persistent command',()=>{
  const r=room(),c=find('b-resp');
  r.startCase(c);
  const keys=['therapy','therapyElectrical','metabolism','metabolismSettings','airwaySettings','neurology','show'];
  for(const s of [r.server,r.s]){
    for(const key of keys)s[key]={old:true};
    s.egaSamples=[{id:'old'}];
  }
  r.startCase(c);
  for(const s of [r.server,r.s]){
    for(const key of keys)assert.equal(s[key],null,key);
    assert.equal(s.egaSamples.length,0);
    assert.ok(!Object.hasOwn(s,'startPatient'));
  }
});
test('script wins until an actual settings change, including standby',()=>{
  const r=room(),c=find('b-resp');
  r.onVentEvent({v:vent});
  r.startCase(c);
  r.onVentEvent({v:vent});
  assert.deepEqual([r.server.spo2,r.server.etco2],[86,54]);
  r.onVentEvent({v:{...vent,fio2:40}});
  assert.notEqual(r.server.spo2,86);
  r.applyPhase(c,1);
  assert.deepEqual([r.server.spo2,r.server.etco2],[79,68]);
  r.onVentEvent({v:{...vent,on:false}});
  assert.equal(r.server.vAppl.act,true);
  assert.equal(r.server.etco2,68); // No change in the scripted arterial phase.
});

test('a small oxygen edit does not reset the deteriorating COPD patient',()=>{
  const r=room(),c=find('b-resp');
  r.onVentEvent({v:vent});
  r.startCase(c);
  r.applyPhase(c,1);
  for(const fio2 of [21,22,22,21]){
    r.onVentEvent({v:{...vent,fio2}});
    assert.ok(r.server.spo2>=79&&r.server.spo2<=82);
    assert.deepEqual([r.server.rr,r.server.hr,r.server.etco2],[34,128,68]);
  }
  assert.equal(r.server.spo2,79);
});
