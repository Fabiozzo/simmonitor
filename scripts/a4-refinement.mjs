// Paired comparison of opt-in hypotheses. Not a patient treatment protocol.
import {protocolMatrix,verify,summarize,admission,ventilate,references,settings} from './a4-copd-protocol.mjs';
import {advance,mask} from './copd-response.mjs';
import {reference} from './a2-3cpo.mjs';
import {initial,arm,read} from './a2-edema.mjs';
import {startSepsis,pressor,inotrope,fluid,control,sample as sepsisSample} from './a2-sepsis.mjs';
import {snapshot,verifyRows} from './a3-clinical.mjs';
import {sample as copdSample} from './a2-copd.mjs';
const n=x=>Number.isFinite(x)?+x.toFixed(5):null;
function candidate(run,refined){
  // Offline matched fixtures only; normal sessions validate at admission.
  return refined?{...run,state:{...run.state,disease:{...run.state.disease,
    config:{...run.state.disease.config,clinicalRefinement:1}}}}:run;
}
export function factorial(){
  const rows=[];
  function track(family,id,revision,arms,extra=()=>({})){
    for(const [branch,run] of Object.entries(arms)){
      let current=run,previous=0;
      for(const seconds of [60,300,900,3600]){
        current=advance(current,seconds-previous);previous=seconds;
        rows.push({family,id,revision,branch,seconds,...snapshot(current),...extra(current)});
      }
    }
  }
  for(const refined of [false,true]){
    const revision=refined?'A4':'A3';
    for(const r of references)for(const strength of [0.45,1]){
      const base=admission(r,{strength,reserve:0.6,vd:45,refined});
      const low=ventilate(base,settings[1]),high=ventilate(base,settings[2]);
      track('copd',r.id+'-'+strength,revision,{low,high,lowLeak:mask(low,true),highLeak:mask(high,true)},
        run=>({reserve:n(run.state.cardioPulmonary.muscles?.reserve),va:n(run.state.cardioPulmonary.mechanics?.alveolarVentilation),peepi:n(run.state.cardioPulmonary.mechanics?.autoPeep)}));
    }
    for(const phenotype of ['hyperdynamic','vasoplegic','mixed']){
      const base=advance(startSepsis(phenotype,'severe',true,refined?{clinicalRefinement:1}:{}),120);
      track('sepsis',phenotype,revision,{none:base,pressor:pressor(base),inotrope:inotrope(base),
        combined:inotrope(pressor(base)),fluid:fluid(base),full:control(inotrope(pressor(fluid(base))))},
        run=>{const s=sepsisSample(run,phenotype,'',0);return {svo2:s.svo2,extraction:s.extraction,micro:s.micro,
          utilization:s.utilization,demand:s.demand,clearance:s.clearance,gfr:s.gfr,source:s.source,
          fluidError:n(s.intake-s.urine-s.vascular-s.interstitial)};});
    }
    for(const profile of ['3cpo','scape','hf-congestion','lv-shock']){
      const base=profile==='3cpo'?reference({refined}):advance(candidate(initial(profile),refined),60);
      track('edema',profile,revision,{oxygen:arm(base,{peep:null}),cpap:arm(base,{ps:0}),bilevel:arm(base),
        cpapHigh:arm(base,{peep:16,ps:0}),bilevelHigh:arm(base,{peep:16,ps:8})},
        run=>{const r=read(run),m=run.state.cardioPulmonary.mechanics;return {va:r.va,recruit:r.recruit,congestion:r.congestion,
          muscleLoad:n(m.workProxy?.pressureTimeLoad),reserve:n(run.state.cardioPulmonary.edemaNeuro?.reserve)};});
    }
  }
  return rows;
}
export function summarizeFactorial(rows){
  const get=(family,id,revision,branch)=>rows.find(r=>r.family===family&&r.id===id&&r.revision===revision&&r.branch===branch&&r.seconds===3600);
  const out=[];
  for(const revision of ['A3','A4']){
    for(const phenotype of ['hyperdynamic','vasoplegic','mixed']){
      const b=['none','pressor','inotrope','combined','full'].map(branch=>get('sepsis',phenotype,revision,branch));
      out.push({family:'sepsis',id:phenotype,revision,arms:b.map(r=>({branch:r.branch,map:r.map,co:r.co,do2:r.do2,vo2:r.vo2,svo2:r.svo2,lactate:r.lactate,extraction:r.extraction})),
        interactionCO:n(b[3].co-b[1].co-b[2].co+b[0].co)});
    }
    for(const profile of ['3cpo','scape','hf-congestion','lv-shock']){
      const [o,c,b]=['oxygen','cpap','bilevel'].map(branch=>get('edema',profile,revision,branch));
      out.push({family:'edema',id:profile,revision,co2Benefit:n(o.paco2-(c.paco2+b.paco2)/2),
        phBenefit:n((c.ph+b.ph)/2-o.ph),hrBenefit:n(o.hr-(c.hr+b.hr)/2),
        arms:[o,c,b].map(r=>({branch:r.branch,paco2:r.paco2,pao2:r.pao2,ph:r.ph,co:r.co,va:r.va,muscleLoad:r.muscleLoad}))});
    }
    for(const r of references)for(const strength of [0.45,1]){
      const id=r.id+'-'+strength, [l,h,ll,hl]=['low','high','lowLeak','highLeak'].map(b=>get('copd',id,revision,b));
      out.push({family:'copd',id,revision,arms:[l,h,ll,hl].map(r=>({branch:r.branch,paco2:r.paco2,ph:r.ph,rr:r.rr,reserve:r.reserve})),
        interactionCO2:n(hl.paco2-h.paco2-ll.paco2+l.paco2)});
    }
  }
  return out;
}
export function checkFactorial(rows){
  if(rows.length!==432)throw Error('Incomplete paired factorial '+rows.length);
  verifyRows(rows);
  for(const r of rows){
    if(r.reserve!==undefined&&(!Number.isFinite(r.reserve)||r.reserve<0||r.reserve>1))throw Error('Invalid reserve '+JSON.stringify(r));
    if(r.family==='sepsis'&&(!Number.isFinite(r.extraction)||r.extraction<0||r.extraction>1||Math.abs(r.fluidError)>0.00005))throw Error('Sepsis balance '+JSON.stringify(r));
  }
}
if(import.meta.main){
  const copd=protocolMatrix(true);verify(copd);
  const rows=factorial();checkFactorial(rows);
  console.log(JSON.stringify({copd,rows,copdSummary:summarize(copd),summary:summarizeFactorial(rows)}));
}
