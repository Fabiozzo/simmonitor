import '../public/resuscitation-core.js';

const {
  initializeResuscitation, applyResuscitation, stepResuscitation,
  pauseResuscitation, resumeResuscitation
}=globalThis.SimtactResuscitation;
const nominal={sys:117,dia:75,hr:75,rr:14,etco2:36,co:5.25};
const hypotensive={sys:63,dia:38,hr:89,rr:24,etco2:27,co:2.6};
const extreme={sys:12,dia:8,hr:92,rr:12,etco2:8,co:0.45};

function advance(state,seconds,step=0.25){
  for(let i=0;i<Math.round(seconds/step);i++)state=stepResuscitation(state,step);
  return state;
}
function startCpr(baseline,quality=100,ventilating=true){
  return applyResuscitation(initializeResuscitation(baseline),{type:'cpr',quality,ventilating});
}
function startRosc(baseline){
  const cpr=advance(startCpr(baseline),20);
  return applyResuscitation(cpr,{type:'rosc'});
}

const completeCpr=advance(startCpr(nominal),20);
const interrupted=applyResuscitation(completeCpr,{type:'stop-cpr'});
const restarted=applyResuscitation(advance(interrupted,5),{type:'cpr'});
const paused=pauseResuscitation(completeCpr);
const relapse=applyResuscitation(advance(startRosc(hypotensive),20),{type:'arrest'});

const cases=[
  {name:'FV o PEA, assenza di flusso',start:initializeResuscitation(nominal),times:[0,20]},
  {name:'RCP, qualità 25%',start:startCpr(nominal,25),times:[1,5,20]},
  {name:'RCP, qualità 100%',start:startCpr(nominal),times:[1,5,20]},
  {name:'RCP, ventilazione assente',start:startCpr(nominal,100,false),times:[20]},
  {name:'Interruzione della RCP',start:interrupted,times:[0,1,3,10]},
  {name:'Ripresa delle compressioni',start:restarted,times:[0,1,5]},
  {name:'ROSC, riferimento nominale',start:startRosc(nominal),times:[0,5,15,45]},
  {name:'ROSC, ipotensione preesistente',start:startRosc(hypotensive),times:[0,5,15,45]},
  {name:'ROSC, ipoperfusione estrema preesistente',start:startRosc(extreme),times:[0,5,15,45]},
  {name:'Nuovo arresto dopo ROSC con ipotensione',start:relapse,times:[0,5,15]},
  {name:'RCP, autorità sospesa',start:paused,times:[0,10]},
  {name:'RCP, autorità ripristinata',start:resumeResuscitation(paused),times:[0,1,5]}
];

const format=(value,digits=1)=>value.toFixed(digits).replace('.',',');
function columns(state){
  const {sys,dia,spontaneous,compressions,etco2}=state.perfusion;
  const map=dia+(sys-dia)/3;
  return [format(state.myocardial*100),format(spontaneous,2),format(compressions,2),
    format(sys)+'/'+format(dia),format(map),format(etco2)].join(' | ');
}

console.log('| Traiettoria | t (s) | Attività miocardica (%) | GC spontanea (L/min) | Flusso da RCP (L/min) | PAS/PAD (mmHg) | PAM (mmHg) | EtCO₂ (mmHg) |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for(const {name,start,times} of cases){
  for(const time of times)console.log(`| ${name} | ${time} | ${columns(advance(start,time))} |`);
}
console.log('\n| Passo (s) | Campione | Attività miocardica (%) | GC spontanea (L/min) | Flusso da RCP (L/min) | PAS/PAD (mmHg) | PAM (mmHg) | EtCO₂ (mmHg) |');
console.log('| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
for(const step of [0.1,0.25,0.5]){
  const cpr=advance(startCpr(hypotensive),10,step);
  const rosc=advance(applyResuscitation(cpr,{type:'rosc'}),10,step);
  console.log(`| ${format(step,2)} | RCP a 10 s | ${columns(cpr)} |`);
  console.log(`| ${format(step,2)} | ROSC con ipotensione a 10 s | ${columns(rosc)} |`);
}
