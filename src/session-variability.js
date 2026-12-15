import {healthyPhase,managedScenario} from './session-eligibility.js';
// Deterministic, simulation-clock only. Keep haemodynamic observations out
// of the baroreflex. Spontaneous breaths, in contrast, enter gas exchange.
const cycle=x=>Math.sin(2*Math.PI*x);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const fraction=x=>clamp(x,0,1);

export function breathingVariation(state,inputs,arrest){
  if(arrest||state.resus||!managedScenario(state)||!state.airwaySettings?.variability)return null;
  const prior=state.cardioPulmonary.variation;
  const index=prior?.breath??0;
  const stress=fraction(state.disease?.response?.distress??state.disease?.distress??0);
  const tone=(1-0.65*fraction(inputs.sedation??0))*(1-0.65*stress);
  // Bounded, non-repeating over a typical exercise, constant within a breath.
  const depth=0.68*cycle(index*0.217)+0.32*cycle(index*0.391);
  const timing=0.7*cycle(index*0.217+0.09)+0.3*cycle(index*0.127);
  return {rate:1-0.065*timing*tone,volume:1+0.055*depth*tone,tone};
}

export function advanceVariation(state,m,variation,seconds){
  const prev=state.cardioPulmonary.variation;
  const time=(prev?.time??0)+seconds;
  const breaths=(prev?.phase??0)+seconds*m.rr/60;
  const phase=m.rr>0?breaths%1:0;
  const breath=(prev?.breath??0)+Math.floor(breaths);
  const beats=(prev?.cardiacPhase??0)+seconds*(state.hr+(prev?.hr??0))/60;
  const cardiacPhase=beats%1;
  const beat=(prev?.beat??0)+Math.floor(beats);
  const clock={time,breath,phase,beat,cardiacPhase};
  if(state.rhythm!=='sinus'||state.hr<35||state.sys<35||state.sys-state.dia<6)return {...clock,hr:0,sys:0,dia:0};

  const depth=fraction(m.tidalVolume/(7*m.pbw));
  const assisted=m.source==='mechanical'||m.source==='manual';
  const effort=m.rr>0&&m.source!=='manual'?fraction(m.effectiveDrive/m.rr):0;
  // Use the elastic swing, excluding resistive peak pressure and trapped PEEP.
  const swing=(m.plateauAirwayPressure??m.peakAirwayPressure)-m.peep-(m.autoPeep??0);
  const support=assisted?fraction(swing/15):0;
  const inspiration=depth*cycle(phase+0.05);
  const slow=cycle(time/10.7)+0.35*cycle(time/23.9);
  const beatWave=cycle(beat*0.379);
  // In the healthy spontaneous case use one respiratory driver upstream
  // of filling and reflexes. Never add these oscillations again on display.
  if(healthyPhase(state)&&m.source==='spontaneous'&&effort>0){
    const respiratoryDrive=variation.tone*inspiration*effort;
    return {...clock,hr:0,sys:0,dia:0,history:[],sinus:{
      rate:3.2*respiratoryDrive+variation.tone*(0.8*slow+0.55*beatWave),
      stroke:1-0.03*respiratoryDrive
    }};
  }
  const rsa=4.5*inspiration*effort*(1-0.7*support);
  const hr=variation.tone*(rsa+0.8*slow+0.55*beatWave);
  const transmission=assisted?2*support-effort: -effort;
  const excursion=inspiration*transmission*fraction((state.sys-state.dia)/40);
  const vascular=(1.4*slow+0.55*beatWave)*variation.tone;
  // Sample actual insufflations so a settings change cannot retroactively
  // change the previous breaths. Interpolate in cardiac cycles, not wall time.
  const circulation=state.cardioPulmonary.circulation;
  const filling=circulation?clamp(9.1/Math.max(3,circulation.gradient),0.6,2):1;
  const susceptibility=clamp(0.7*filling+(circulation?.rvSensitivity??0.3),0,2.5);
  const at=beat+cardiacPhase, target=at-2.5;
  const controlled=m.source==='mechanical'&&m.effectiveDrive===0&&state.vent?.on&&
    !['NIV','NIV-ST'].includes(state.vent.mode)&&m.rr>0;
  // A congested LV transmits less of the change in filling into stroke
  // volume. Preserve RV afterload sensitivity as a separate contributor.
  const gain=controlled?clamp(0.7*filling*(1-0.85*fraction(state.disease?.congestion??0))+
    (circulation?.rvSensitivity??0.3),0,2.5):susceptibility;
  const history=[...(prev?.history??[]),{at,value:-inspiration*support*(1-effort)*gain}];
  // A clock step may span multiple beats. Evaluate every systole at its
  // fractional respiratory phase, then publish only the last arterial sample.
  if(prev?.indices)clock.indices=prev.indices;
  if(controlled){
    const start=(prev?.beat??0)+(prev?.cardiacPhase??0);
    const pulses=[];
    for(let n=(prev?.beat??0)+1;n<=beat;n++){
      const lag=n-2.5;
      while(history.length>2&&history[1].at<=lag)history.shift();
      const [a,b]=history;
      const delayed=b&&a.at<=lag&&b.at>a.at?a.value+(b.value-a.value)*fraction((lag-a.at)/(b.at-a.at)):0;
      const progress=fraction((n-start)/(at-start));
      const position=(prev?.phase??0)+progress*seconds*m.rr/60;
      const elastic=depth*support*cycle(position+0.05);
      // Direct thoracic pressure and delayed RV-to-LV transit coexist.
      // Only the stroke component scales ejection. A small vascular component
      // affects pulse pressure independently of stroke volume.
      const svScale=1+0.012*elastic+0.06*delayed;
      const pp=Math.min(80,state.sys-state.dia)*(svScale-1);
      const tone=(1.4*slow+0.55*cycle(n*0.379))*variation.tone;
      const common=3*elastic*fraction((state.sys-state.dia)/40);
      pulses.push({breath:(prev?.breath??0)+Math.floor(position),svScale,
        sys:common+tone+2*pp/3,dia:common+0.7*tone-pp/3});
    }
    const last=pulses.at(-1);
    return {...clock,history:history.slice(-24),pulses,hr:last?hr:prev?.hr??0,
      sys:last?.sys??prev?.sys??0,dia:last?.dia??prev?.dia??0};
  }
  while(history.length>2&&history[1].at<=target)history.shift();
  clock.history=history.slice(-24);
  if(prev&&!prev.sinus&&beat===prev.beat)return {...prev,...clock};
  const [a,b]=history;
  const delayed=b&&a.at<=target&&b.at>a.at?a.value+(b.value-a.value)*fraction((target-a.at)/(b.at-a.at)):0;
  // Redistribute pulse pressure around the same MAP.
  const pulse=0.045*Math.min(80,state.sys-state.dia)*delayed;
  return {...clock,hr,sys:vascular+4*excursion+2*pulse/3,dia:0.7*vascular+1.2*excursion-pulse/3};
}

export function observedVitals(state){
  const v=state?.cardioPulmonary?.variation;
  if(!v||state.resus||state.rhythm!=='sinus'||!managedScenario(state)||state.scenario.status==='manual')return state;
  const sys=clamp(Math.round(state.sys+v.sys),0,260);
  const dia=clamp(Math.round(state.dia+v.dia),0,Math.min(sys,180));
  return {...state,sys,dia,hr:clamp(Math.round(state.hr+v.hr),0,300),
    breathPhase:v.phase,variationTime:v.time};
}
