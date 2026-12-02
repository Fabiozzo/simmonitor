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

function run(state, inputs, reserve) {
  const samples = [];
  for (let t = 0; t <= times.at(-1); t += step) {
    if (t > 0) state = model.stepAutonomicState(state, step, inputs, reserve);
    samples.push({t, state, ...model.deriveHemodynamics(inputs, state)});
  }
  return samples;
}

function simulate({inputs, previous}, reserve) {
  let state = model.initializeAutonomicState();
  if (previous) state = run(state, previous, reserve).at(-1).state;
  return run(state, inputs, reserve);
}

const format = (n, digits) => n.toFixed(digits).replace('.', ',');
const pair = (off, on, key, digits) => [off[key], on[key]].map(n => format(n,digits)).join(' → ');
const results = cases.map(test => ({
  ...test, off:simulate(test, 0), on:simulate(test, test.reserve ?? 100)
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
