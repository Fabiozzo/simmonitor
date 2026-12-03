import assert from 'node:assert/strict';
import '../public/physiology-core.js';

const model = globalThis.SimtactPhysiology;
const step = 0.5;
const times = [0, 5, 15, 45];
const cases = [
  {name:'Normovolemia', inputs:{}},
  {name:'Ipovolemia lieve', inputs:{volume:85}},
  {name:'Ipovolemia moderata', inputs:{volume:55}},
  {name:'Ipovolemia severa', inputs:{volume:30}},
  {name:'Vasoplegia simulata', inputs:{svr:40}},
  {name:'Contrattilità ridotta', inputs:{contractility:50}},
  {name:'Riserva ridotta', inputs:{volume:55}, reserve:20},
  {name:'Ripristino della volemia', inputs:{}, previous:{volume:55}},
  {name:'Stress combinato', inputs:{volume:30, contractility:20, svr:25}}
];

function run(state, inputs, {reserve = 100, reserves, dt = step, duration = times.at(-1)} = {}) {
  const samples = [];
  for (let i = 0; i <= Math.round(duration / dt); i++) {
    if (i > 0) state = model.stepAutonomicState(state, dt, inputs, reserve, reserves);
    samples.push({t:i*dt, state, ...model.deriveHemodynamics(inputs, state)});
  }
  return samples;
}

function simulate({inputs, previous, start}, {version = 1, ...options} = {}) {
  let state = model.initializeAutonomicState(start, version);
  if (previous) state = run(state, previous, options).at(-1).state;
  return run(state, inputs, options);
}

const format = (n, digits) => n.toFixed(digits).replace('.', ',');
const pair = (off, on, key, digits) => [off[key], on[key]].map(n => format(n,digits)).join(' → ');
function printBaseline(){
  const results = cases.map(test => ({
    ...test, off:simulate(test, {reserve:0}), on:simulate(test, {reserve:test.reserve})
  }));

  console.log('| Caso | t (s) | PAM (mmHg) | FC (bpm) | VS (mL) | GC (L/min) |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const {name, off, on} of results){
    for (const t of times) {
      const left = off[t / step], right = on[t / step];
      console.log(`| ${name} | ${t} | ${pair(left,right,'map',1)} | ${pair(left,right,'hr',1)} | ${pair(left,right,'sv',1)} | ${pair(left,right,'co',2)} |`);
    }
  }

  console.log('\n| Caso | Risposta r | ΔFC (bpm) | Δcontrattilità (pp) | ΔRVS (mmHg·min/L) | ΔPAM (mmHg) |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const {name,off,on} of results) {
    const base = off.at(-1), active = on.at(-1);
    const {drivers,response} = active.state;
    const nominal = model.hemodynamics({...drivers, hr:active.hr, contractility:100});
    const contractility = 100 * active.sv / nominal.sv;
    console.log(`| ${name} | ${format(response,3)} | ${format(active.hr-base.hr,1)} | ${format(contractility-drivers.contractility,1)} | ${format(active.svr-base.svr,2)} | ${format(active.map-base.map,1)} |`);
  }

  console.log('\nPAM minima in ipovolemia moderata e massima durante il ripristino');
  for (const name of ['Ipovolemia moderata','Ripristino della volemia']) {
    const {off,on} = results.find(item => item.name===name);
    const select = name==='Ipovolemia moderata' ? (a,b) => a.map<=b.map : (a,b) => a.map>=b.map;
    for (const [label,samples] of [['0% di riserva',off],['100% di riserva',on]]) {
      const peak = samples.reduce((a,b) => select(a,b) ? a : b);
      console.log(`- ${name}, ${label} – ${format(peak.map,1)} mmHg a ${format(peak.t,1)} s`);
    }
  }

  console.log('\n| FC (bpm) | Fattore di riempimento | VS (mL) | GC (L/min) |');
  console.log('| ---: | ---: | ---: | ---: |');
  for (const hr of [75,110,140,170]) {
    const {sv,co} = model.hemodynamics({hr});
    console.log(`| ${hr} | ${format(sv/70,3)} | ${format(sv,1)} | ${format(co,2)} |`);
  }
}

function printComparison(){
  const metrics = [['map',1],['hr',1],['sv',1],['co',2]];
  const results = cases.map(test => {
    const reserve = test.reserve ?? 100;
    return {
      ...test, off:simulate(test,{reserve:0}), old:simulate(test,{reserve}),
      modern:simulate(test,{version:2,reserve}), fine:simulate(test,{version:2,reserve,dt:0.25})
    };
  });

  console.log('| Caso | t (s) | PAM (mmHg) | FC (bpm) | VS (mL) | GC (L/min) |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
  for(const test of results){
    const modernOff = simulate(test,{version:2,reserve:0});
    for(const [index,sample] of test.off.entries()){
      for(const [key] of metrics) assert.ok(Math.abs(sample[key]-modernOff[index][key])<1e-9);
    }
    for(const t of times){
      const samples=[test.off[t/step],test.old[t/step],test.modern[t/step]];
      const cells=metrics.map(([key,digits])=>samples.map(sample=>format(sample[key],digits)).join(' / '));
      console.log('| '+[test.name,t,...cells].join(' | ')+' |');
    }
  }

  console.log('\n| Caso | ΔPAM max (mmHg) | ΔFC max (bpm) | ΔVS max (mL) | ΔGC max (L/min) |');
  console.log('| --- | ---: | ---: | ---: | ---: |');
  for(const {name,modern,fine} of results){
    const diffs=metrics.map(([key])=>Math.max(...modern.map((sample,i)=>Math.abs(sample[key]-fine[i*2][key]))));
    console.log('| '+[name,...diffs.map(n=>format(n,3))].join(' | ')+' |');
  }

  const moderate=results.find(test=>test.name==='Ipovolemia moderata');
  const recovery=results.find(test=>test.name==='Ripristino della volemia');
  const minimum=samples=>samples.reduce((a,b)=>a.map<=b.map?a:b);
  const maximum=samples=>samples.reduce((a,b)=>a.map>=b.map?a:b);
  console.log('\n| Estremo transitorio | 2.19 (v1) | 2.20.1 (v2) |');
  console.log('| --- | ---: | ---: |');
  for(const [label,test,select] of [
    ['PAM minima in ipovolemia moderata',moderate,minimum],['PAM massima al ripristino',recovery,maximum]
  ]){
    const values=[test.old,test.modern].map(samples=>select(samples))
      .map(({map,t})=>format(map,1)+' mmHg a '+format(t,1)+' s');
    console.log('| '+[label,...values].join(' | ')+' |');
  }

  console.log('\n| FC imposta (bpm) | Riempimento v2 | VS v1 / v2 (mL) | GC v1 / v2 (L/min) |');
  console.log('| ---: | ---: | ---: | ---: |');
  for(const hr of [75,110,125,140,170,200]){
    const nominal={hr};
    const old=model.deriveHemodynamics(nominal,model.initializeAutonomicState(nominal,1));
    const modern=model.deriveHemodynamics(nominal,model.initializeAutonomicState(nominal,2));
    console.log('| '+[hr,format(modern.sv/70,3),[old,modern].map(x=>format(x.sv,1)).join(' / '),
      [old,modern].map(x=>format(x.co,2)).join(' / ')].join(' | ')+' |');
  }

  console.log('\n| Ipovolemia moderata v2 a 45 s | PAM (mmHg) | FC (bpm) | VS (mL) | GC (L/min) | RVS (mmHg·min/L) |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
  for(const [label,reserves] of [
    ['Riserve integre',undefined],['Cronotropa a zero',{chronotropic:0}],
    ['Inotropa a zero',{inotropic:0}],['Vasocostrittrice a zero',{vasoconstrictor:0}]
  ]){
    const sample=simulate(moderate,{version:2,reserves}).at(-1);
    console.log('| '+[label,...metrics.map(([key,digits])=>format(sample[key],digits)),format(sample.svr,2)].join(' | ')+' |');
  }

  const pathological={volume:55};
  console.log('\n| Attivazione con volemia efficace già al 55% | Riferimento (mmHg) | PAM a 45 s (mmHg) | FC a 45 s (bpm) |');
  console.log('| --- | ---: | ---: | ---: |');
  for(const [label,version] of [['2.19 (v1)',1],['2.20.1 (v2)',2]]){
    const sample=simulate({start:pathological,inputs:pathological},{version}).at(-1);
    console.log('| '+[label,format(sample.state.referenceMap,1),format(sample.map,1),format(sample.hr,1)].join(' | ')+' |');
  }

  const preservedPressure=simulate({inputs:{volume:85,svr:150}},{version:2}).at(-1);
  console.log('\nVolemia efficace al 85% con tono intrinseco al 150%, a 45 s: PAM '+
    format(preservedPressure.map,1)+' mmHg, FC '+format(preservedPressure.hr,1)+' bpm.');

  const combined=results.find(test=>test.name==='Stress combinato').modern.at(-1);
  console.log('\nStress combinato a 45 s. Stati riflessi v2 cronotropo / inotropo / vasocostrittore: '+
    ['chronotropic','inotropic','vasoconstrictor'].map(key=>format(combined.state.responses[key],3)).join(' / ')+'.');

  const bounds={volume:[30,130],hr:[30,200],svr:[25,180],contractility:[20,150],
    obstruction:[0,85],compliance:[0.7,3]};
  let extrema=[{}];
  for(const [key,limits] of Object.entries(bounds)){
    extrema=extrema.flatMap(inputs=>limits.map(value=>({...inputs,[key]:value})));
  }
  let minimumMap=Infinity,maximumMap=-Infinity,rejected=0;
  for(const inputs of extrema){
    const samples=simulate({inputs},{version:2,duration:120});
    for(const sample of samples){
      for(const key of ['map','hr','sv','co','sys','dia','pp','svr']) assert.ok(Number.isFinite(sample[key]));
      assert.ok(sample.hr>=30&&sample.hr<=200&&sample.sys>=sample.dia&&sample.dia>=-1e-9&&sample.co>=0);
      assert.ok(Object.values(sample.state.responses).every(value=>Math.abs(value)<=1));
      minimumMap=Math.min(minimumMap,sample.map);
      maximumMap=Math.max(maximumMap,sample.map);
    }
    const autonomic=samples.at(-1).state;
    if(!model.targetPatch({linked:true,inputs,autonomic})) rejected++;
  }
  console.log('\nVerifiche ai limiti degli ingressi: '+extrema.length+' combinazioni, 120 s per combinazione. '+
    'PAM interne finite tra '+format(minimumMap,1)+' e '+format(maximumMap,1)+' mmHg. '+
    'Proiezioni finali oltre il campo pressorio del monitor: '+rejected+'.');
}

if(process.argv.includes('--compare')) printComparison();
else printBaseline();
