// Beat-domain observations only. Never feed these estimates into circulation.
// See docs/A1-INDICES.md for the window and its educational limitations.
export function spread(min,max){
  return min>0&&Number.isFinite(max)&&max>=min?200*(max-min)/(max+min):null;
}
function reasons(state,m){
  const vent=state.vent;
  if(state.resus||state.hemoHandoff||state.scenario?.override)return ['override'];
  if(state.rhythm!=='sinus')return ['rhythm'];
  if(!state.artOn)return ['arterial'];
  if(m.disconnected||!(m.rr>0)||!(m.tidalVolume>0)||!(m.pbw>0))return ['signal'];
  if(vent?.on&&state.vlink!==false&&['NIV','NIV-ST'].includes(vent.mode))return ['niv'];
  if(!vent?.on||state.vlink===false||m.source!=='mechanical'||m.effectiveDrive!==0)return ['effort'];
  if(vent.mode==='CPR'||vent.ped||!Number.isFinite(m.compliance)||!(state.sys-state.dia>=6)||state.hr<35||state.sys<35||
    !(state.cardioPulmonary.perfusion>0)||!(m.plateauAirwayPressure>m.peep+(m.autoPeep??0)))return ['signal'];
  const p=state.cardioPulmonary.plr;
  if(p&&p.phase!=='done')return ['plr'];
  return [];
}
function cautions(state,m){
  const flags=[];
  if(m.tidalVolume/m.pbw<8)flags.push('volume');
  if(m.compliance<=30)flags.push('compliance');
  if(state.hr/m.rr<=3.6)flags.push('ratio');
  if(['cardiogenic-right','pulmonary-embolism'].includes(state.disease?.config?.profile)||
    state.cardioPulmonary.circulation?.rvAfterload>1.5)flags.push('right');
  return flags;
}
const mean=(cycles,key)=>cycles.reduce((sum,c)=>sum+c[key],0)/cycles.length;
function finish(w){
  const x=w.range;
  if(w.partial)return;
  if(!x||x.n<3){w.cycles=[];w.sparse=true;return;}
  const ppv=spread(x.ppMin,x.ppMax),svv=spread(x.svMin,x.svMax);
  if(ppv===null||svv===null){w.cycles=[];w.sparse=true;return;}
  w.sparse=false;
  w.cycles=[...w.cycles.slice(-2),{ppv,svv}];
}
function roll(w,breath){
  if(w.breath===breath)return;
  if(breath===w.breath+1)finish(w);
  else w.cycles=[];
  w.breath=breath;
  w.range=null;
  w.partial=false;
}
export function indices(state,v,beats,sv){
  const m=state.cardioPulmonary.mechanics;
  const blocked=reasons(state,m);
  if(blocked.length)return {blocked};
  if(!(sv>0&&Number.isFinite(sv)))return {blocked:['signal']};
  const flags=cautions(state,m);
  const prev=v.indices;
  const key=[state.disease?.generation,state.vent.mode,m.rr,flags.join(',')].join('/');
  // The initial partial breath also flushes the delayed pulmonary signal.
  const w=prev?.key===key?{...prev.window}:{breath:v.breath,partial:true,cycles:[]};
  for(const b of beats){
    if(b.breath<w.breath)continue;
    roll(w,b.breath);
    const pp=state.sys-state.dia+b.sys-b.dia;
    const volume=sv*b.svScale;
    const x=w.range;
    w.range=x?{n:x.n+1,ppMin:Math.min(x.ppMin,pp),ppMax:Math.max(x.ppMax,pp),
      svMin:Math.min(x.svMin,volume),svMax:Math.max(x.svMax,volume)}:
      {n:1,ppMin:pp,ppMax:pp,svMin:volume,svMax:volume};
  }
  roll(w,v.breath);
  const result={key,window:w,flags};
  if(w.cycles.length===3){
    result.ppv=mean(w.cycles,'ppv');
    result.svv=mean(w.cycles,'svv');
  }
  return result;
}

export function measureIndices(state,sv){
  const cp=state.cardioPulmonary;
  if(!cp?.variation)return state;
  const {pulses=[],...v}=cp.variation;
  const measured=indices(state,v,pulses,sv);
  return {...state,cardioPulmonary:{...cp,variation:{...v,indices:measured}}};
}

export function resetIndices(state){
  const cp=state.cardioPulmonary;
  if(!cp?.variation?.indices)return state;
  const {indices,...variation}=cp.variation;
  return {...state,cardioPulmonary:{...cp,variation}};
}
