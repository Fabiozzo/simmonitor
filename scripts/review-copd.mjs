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
// Offline characterization only. Never edit the case, presets or coefficients.
runInContext(load('metabolism-core.js'),context);
const {SimtactRespiratory:R,SimtactMetabolism:M,LUNGS}=evaluate('({SimtactRespiratory,SimtactMetabolism,LUNGS})');
const scenario=CASES.find(c=>c.id==='b-resp');
const phase=i=>({...scenario.fasi[i].stato,...LUNGS.bpco,lung:'bpco',drive:scenario.fasi[i].stato.rr});
const niv=(fio2=21,dps=10)=>cleanVent({...VDEF,mode:'NIV',on:true,sex:'m',h:174,peep:5,dps,fio2});
const round=n=>Number(n.toFixed(2));
const rows=[];
for(const i of [0,1,2]){
  const p=phase(i);
  for(const v of [null,niv()]){
    const m=R.mechanics(p,v);
    rows.push({phase:i+1,niv:!!v,drive:p.drive,vt:round(m.tidalVolume),va:round(m.alveolarVentilation),auto:round(m.autoPeep)});
  }
  const r=Object.assign(Object.create(Regia),{s:clean({...DEF,vent:niv()}),push(){}});
  const copy={...scenario,fasi:scenario.fasi.map((f,j)=>({...f,stato:phase(j)}))};
  r.applyPhase(copy,i);
  assert.equal(r.s.spo2,p.spo2);
  assert.equal(r.s.etco2,p.etco2);
  r.onVentEvent({v:niv(21)});
  assert.equal(r.s.etco2,p.etco2);
  const model=[21,22].map(fi=>physio(r.s,niv(fi)));
  console.log('Legacy independent targets at 21 and 22',model.map(m=>[m.spo2,round(m.etco2)]));
  r.onVentEvent({v:niv(22)});
  console.log('Script -> target after +1 FiO2 point',i+1,p.spo2,p.etco2,r.s.spo2,r.s.etco2);
}
console.table(rows);
const original=Object.assign(Object.create(Regia),{s:clean({...DEF,vent:niv()}),push(){}});
original.applyPhase(scenario,1);
original.onVentEvent({v:niv(22)});
console.log('Original profile at 22',original.s.lung,original.s.spo2,original.s.etco2);

const sensitivity=[];
for(const lR of [22,25,26,30]){
  const m=R.mechanics({...phase(1),lR},null);
  sensitivity.push({lR,vt:round(m.tidalVolume),va:round(m.alveolarVentilation),auto:round(m.autoPeep)});
}
console.table(sensitivity);
const p=phase(1);
const env={perfusion:5.25,temperature:p.temp10/10,weight:70};
const control=R.mechanics(p,niv());
const profile=R.scriptedGas({caseId:'b-resp',phaseIdx:1});
const base=M.initializeMetabolism({...env,settings:{bicarbonate:profile.bicarbonate},
  gas:R.initializeGasExchange({...p,...profile}),mechanics:control,modelVersion:2});
assert.equal(base.gas.paco2,profile.paco2);
console.log('initial simulated gases',base.gas);
const samples=[];
for(const [fio2,dps] of [[21,10],[40,10],[21,14]]){
  const mechanics=R.mechanics(p,niv(fio2,dps));
  if(dps===10)assert.equal(mechanics.alveolarVentilation,control.alveolarVentilation);
  let s=structuredClone(base);
  for(let i=1;i<=600;i++){
    s=M.stepMetabolism(s,0.5,{...env,mechanics});
    if([10,120,600].includes(i)){
      const {pao2,paco2,sao2,etco2}=s.gas;
      assert.ok([pao2,paco2,sao2,etco2].every(Number.isFinite));
      samples.push({fio2,dps,t:i/2,va:round(mechanics.alveolarVentilation),PaO2_kPa:round(pao2*0.133322368),sao2:round(sao2),PaCO2_kPa:round(paco2*0.133322368),EtCO2_internal_kPa:round(etco2*0.133322368)});
    }
  }
}
console.table(samples);

// Isolate effective VA from the ventilator settings. These fixtures are not
// predicted pressure-support responses or a controller for the live patient.
const trajectories=[];
for(const va of [3.6,1.8]){
  const mechanics={...control,alveolarVentilation:va,fio2:0.3};
  let state=structuredClone(base);
  for(let step=1;step<=7200;step++){
    state=M.stepMetabolism(state,0.5,{...env,mechanics});
    if([600,1800,3600,7200].includes(step)){
      const {paco2,pao2,sao2}=state.gas;
      trajectories.push({va,min:step/120,PaCO2_kPa:round(paco2*0.133322368),
        PaO2_kPa:round(pao2*0.133322368),pH:round(state.acidBase.ph),SaO2:round(sao2)});
    }
  }
}
console.table(trajectories);
const [better,worse]=trajectories.filter(row=>row.min===30);
assert.ok(better.PaCO2_kPa<profile.paco2*0.133322368&&better.pH>base.acidBase.ph);
assert.ok(worse.PaCO2_kPa>profile.paco2*0.133322368&&worse.pH<base.acidBase.ph);
