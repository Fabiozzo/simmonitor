import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../public/resuscitation-core.js';

const original = {};
const originalSource = readFileSync(0,'utf8');
if(!originalSource.trim())throw new Error('Provide the 2.21-dev source on stdin (git show d9e60ab:public/resuscitation-core.js).');
runInNewContext(originalSource,original);
const models = [original.SimtactResuscitation,globalThis.SimtactResuscitation];

const nominal = {sys:117,dia:75,hr:75,rr:14,etco2:36,co:5.25};
const hypovolemic = {sys:66,dia:35,hr:98,rr:20,etco2:28,co:2.5};
const obstructed = {sys:74,dia:45,hr:105,rr:22,etco2:26,co:2.65};
const normalCompression = {quality:100,rate:110,ventilating:true,ventilation:100};

function advance(model,state,seconds,step=0.25){
  for(let time=0;time<seconds-1e-8;time+=step){
    state=model.stepResuscitation(state,Math.min(step,seconds-time));
  }
  return state;
}

function arrest(model,baseline=nominal,substrate){
  return model.initializeResuscitation(baseline,substrate);
}

function compress(model,{baseline,substrate,settings}={}){
  return model.applyResuscitation(arrest(model,baseline,substrate),{type:'cpr',...normalCompression,...settings});
}

function recover(model,{fn=100,step=0.25}={}){
  const cpr=advance(model,compress(model),20,step);
  return model.applyResuscitation(cpr,{type:'rosc',roscFunction:fn});
}

function interrupt(model){
  return model.applyResuscitation(advance(model,compress(model),20),{type:'stop-cpr'});
}

const cases = [
  ['RCP, qualità 25%',model=>compress(model,{settings:{quality:25}}),[5,20]],
  ['RCP, qualità 75%',model=>compress(model,{settings:{quality:75}}),[20]],
  ['RCP, qualità 100%',model=>compress(model),[1,5,20]],
  ['RCP, recoil 40%',model=>compress(model,{settings:{recoil:40}}),[20]],
  ['RCP, volemia efficace 45%',model=>compress(model,{baseline:hypovolemic,substrate:{volume:45}}),[20]],
  ['RCP, ostruzione 60%',model=>compress(model,{baseline:obstructed,substrate:{obstruction:60}}),[20]],
  ['RCP, tono 45%',model=>compress(model,{substrate:{svr:45}}),[20]],
  ['RCP, tono 165%',model=>compress(model,{substrate:{svr:165}}),[20]],
  ['RCP, ventilazione 0%',model=>compress(model,{settings:{ventilating:false,ventilation:0}}),[20]],
  ['RCP, ventilazione 35%',model=>compress(model,{settings:{ventilation:35}}),[20]],
  ['RCP, ventilazione 180%',model=>compress(model,{settings:{ventilation:180}}),[20]],
  ['Interruzione dopo 20 s di RCP',interrupt,[0,1,3,10]],
  ['Ripresa dopo una pausa di 5 s',model=>model.applyResuscitation(advance(model,interrupt(model),5),{type:'cpr'}),[1,5]],
  ['Pseudo-PEA, attività residua 12%',model=>model.applyResuscitation(arrest(model),{type:'settings',pseudoPea:12,ventilating:true,ventilation:100}),[0,5,20]],
  ['ROSC, funzione 100%',model=>recover(model),[0,5,15,45]],
  ['ROSC, funzione 35%',model=>recover(model,{fn:35}),[0,5,15,45]],
  ['Nuovo arresto dopo ROSC a funzione ridotta',model=>model.applyResuscitation(advance(model,recover(model,{fn:35}),20),{type:'arrest'}),[0,5,15]]
];

const format=(value,digits=1)=>Number.isFinite(value)?value.toFixed(digits).replace('.',','):'—';
function perfusion(state){
  const {sys,dia,spontaneous,compressions,etco2}=state.perfusion;
  return [format(sys)+'/'+format(dia),format(spontaneous,2),format(compressions,2),format(etco2)].join(' · ');
}

console.log('| Traiettoria | t (s) | 2.21 · PA, GC, flusso RCP, EtCO₂ | 2.21.1 · PA, GC, flusso RCP, EtCO₂ | 2.21.1 · P. atriale destra / CPP |');
console.log('| --- | ---: | --- | --- | --- |');
for(const [name,start,times] of cases){
  for(const time of times){
    const [oldState,state]=models.map(model=>advance(model,start(model),time));
    const {rightAtrial,cpp}=state.perfusion;
    console.log(`| ${name} | ${time} | ${perfusion(oldState)} | ${perfusion(state)} | ${format(rightAtrial)} / ${format(cpp)} |`);
  }
}

const refined=models[1];
const interrupted=advance(refined,interrupt(refined),5);
const resumed=advance(refined,refined.applyResuscitation(interrupted,{type:'cpr'}),5);
const paused=advance(refined,refined.pauseResuscitation(resumed),10);
const pseudo=advance(refined,cases.find(([name])=>name.startsWith('Pseudo-PEA'))[1](refined),20);
console.log('\n| Campione 2.21.1 | No-flow (s) | Low-flow (s) | Comprimendo (s) | Frazione di compressione |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for(const [name,state] of [['20 s di RCP e 5 s di pausa',interrupted],['Ripresa per 5 s',resumed],
  ['Dopo perdita di autorità per 10 s',paused],['Pseudo-PEA a 20 s',pseudo]]){
  const {noFlow,lowFlow,compressions}=state.time;
  console.log(`| ${name} | ${format(noFlow)} | ${format(lowFlow)} | ${format(compressions)} | ${format(refined.compressionFraction(state)*100)}% |`);
}

console.log('\n| Passo 2.21.1 (s) | RCP a 10 s · PA / GC / flusso RCP / EtCO₂ | ROSC con funzione 35% a 10 s · PA / GC / flusso RCP / EtCO₂ |');
console.log('| ---: | --- | --- |');
for(const step of [0.1,0.25,0.5]){
  const cpr=advance(refined,compress(refined),10,step);
  const rosc=advance(refined,recover(refined,{fn:35,step}),10,step);
  console.log(`| ${format(step,2)} | ${perfusion(cpr)} | ${perfusion(rosc)} |`);
}
