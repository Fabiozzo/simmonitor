import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';

const load = name => readFileSync(new URL('../public/'+name, import.meta.url), 'utf8');
const app = load('index.html').split('<script>\n')[1].split('\nAppShell.init();')[0];
const context = createContext({
  navigator:{language:'it'}, window:{addEventListener() {}}, performance:{now:()=>0},
  document:{documentElement:{},getElementById:()=>({addEventListener() {},classList:{toggle() {}}})}
});
runInContext(load('physiology-core.js'), context);
runInContext(load('respiratory-core.js'), context);
runInContext(app, context);
const evaluate = source => runInContext(source, context);
const {Vent, VentEM, Regia, clean, cleanVent, physio, DEF, VDEF, CASES, EM_MODES} =
  evaluate('({Vent, VentEM, Regia, clean, cleanVent, physio, DEF, VDEF, CASES, EM_MODES})');

function simulate(device, settings, patient = {}) {
  const v = cleanVent({...VDEF, ...settings, on:true});
  const s = clean({...DEF,...patient,vent:v});
  return Object.assign(Object.create(device),{s,v,P:physio(s,v),sim:{...device.sim}});
}
function closeTo(actual, expected) {
  assert.ok(Math.abs(actual-expected)<1e-10, `${actual} ≠ ${expected}`);
}

test('transport APRV honours both configured durations even with spontaneous breathing', () => {
  const device = simulate(Vent,{mode:'APRV', th:5, tl:0.2, ie:9},{drive:20});
  closeTo(device.P.ti,5);
  closeTo(device.P.te,0.2);
  closeTo(device.P.fM,60/5.2);
  assert.equal(device.baseHigh(4.99),true);
  assert.equal(device.baseHigh(5.1),false);
  assert.equal(device.baseHigh(5.25),true);
});

test('transport DuoPAP uses mandatory period with a positive low phase for conflicting settings', () => {
  const device = simulate(Vent,{mode:'DuoPAP', f:6, th:8, ie:9},{drive:24});
  closeTo(device.P.ti,8);
  closeTo(device.P.te,2);
  assert.equal(device.baseHigh(7.99),true);
  assert.equal(device.baseHigh(8.1),false);
  assert.equal(device.baseHigh(10.1),true);
  const conflict = simulate(Vent,{mode:'DuoPAP', f:20, th:8});
  closeTo(conflict.P.ti+conflict.P.te,3);
  assert.ok(conflict.P.te>=0.1);
  assert.equal(conflict.baseHigh(2.99),false);
});

test('transport pressure ceiling preserves the set PEEP and caps overlapping pressure support', () => {
  const noHeadroom = simulate(Vent,{mode:'APRV', ph:28, peep:20, plim:15, pHi:25});
  assert.equal(noHeadroom.P.dPm,0);
  assert.equal(noHeadroom.P.ppeak,20);
  assert.equal(noHeadroom.step(0.01).paw,20);
  assert.ok(noHeadroom.P.A.some(a=>a.m==='Controllare LimiteP'));
  const aboveLimit = simulate(Vent,{mode:'DuoPAP', ph:35, peep:5, plim:30, pHi:40});
  Object.assign(aboveLimit.sim,{ph:'insp',bt0:-0.5,ti:1,dp:aboveLimit.P.dSup});
  assert.equal(aboveLimit.P.ppeak,30);
  assert.equal(aboveLimit.step(0.01).paw,30);
});

test('emergency ventilator retains ASV pressure headroom and the (S)CMV high alarm ceiling', () => {
  assert.ok(!EM_MODES.includes('APRV') && !EM_MODES.includes('DuoPAP'));
  const asv = simulate(VentEM,{mode:'ASV',peep:20,plim:15,pHi:25});
  assert.equal(asv.P.dPm,0);
  assert.equal(asv.P.vtM,0);
  assert.equal(asv.P.ppeak,20);
  const vc = simulate(VentEM,{mode:'(S)CMV',peep:5,plim:20,pHi:30,vt:1200});
  assert.ok(vc.P.ppeak<=30 && vc.P.ppeak>20);
  closeTo(vc.P.ti,60/VDEF.f/(1+VDEF.ie));
  assert.ok(vc.P.vtM<1200 && vc.P.vtM>0);
  assert.ok(vc.P.A.some(a=>a.m==='Pressione alta'));
  for(let i=0;i<500;i++)assert.ok(vc.step(0.01).paw<=30+1e-10);
  const assisted = simulate(VentEM,{mode:'(S)CMV',peep:5,plim:20,pHi:30,vt:1200},{drive:30});
  Object.assign(assisted.sim,{ph:'insp',ty:'M',ti:1,bt0:0,vcq:500,V:1100});
  assert.ok(assisted.step(0.01).paw<=30);
  assert.equal(assisted.sim.ph,'exp');
});

test('existing COPD scenario retains scripted and linked NIV phase behaviour', () => {
  const scenario = CASES.find(c=>c.id==='b-resp');
  const regia = Object.assign(Object.create(Regia),{s:clean(DEF),push(){}});
  regia.applyPhase(scenario,0);
  assert.equal(regia.s.rr,30);
  assert.equal(regia.s.spo2,86);
  assert.equal(regia.s.vent,null);
  regia.onVentEvent({v:{...VDEF,mode:'NIV',dps:10,on:true,fio2:21}});
  regia.applyPhase(scenario,2);
  assert.equal(regia.s.phaseIdx,2);
  assert.equal(regia.s.vent.mode,'NIV');
  assert.equal(regia.s.vent.dps,10);
  assert.equal(regia.s.drive,22);
  assert.equal(regia.s.rr,22);
  assert.equal(regia.s.sys,138);
  // An authored phase has priority over an already connected device.
  assert.equal(regia.s.spo2,91);
  assert.equal(regia.s.etco2,47);
  assert.deepEqual(Object.keys(regia.s.trk),[]);
  regia.onVentEvent({v:{...regia.s.vent,fio2:65}});
  assert.equal(regia.s.trk.spo2,35);
  assert.equal(regia.s.etco2,47);
  assert.equal(regia.s.trk.etco2,undefined);
});
