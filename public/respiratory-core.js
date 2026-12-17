/* SIMTACT respiratory model. Ventilator timing and alarms preserve the legacy
 * device equations. Session gas exchange advances only from an explicit dt.
 */
(function(root){
  "use strict";

  function modeFlags(mode){
    return {vc:mode==='(S)CMV',apnea:mode==='SPONT'||mode==='NIV',
      niv:mode==='NIV'||mode==='NIV-ST',hf:mode==='HiFlowO2'};
  }

  function pbw(sex,h){
    return h>=152.4 ? (sex==='f'?45.5:50)+0.91*(h-152.4) : 2.396*Math.exp(0.01863*h);
  }

  function oSat(p){
    p=Math.max(0.1,p);
    return 1/(23400/(p*p*p+150*p)+1);
  }

  function lungProperties(s){
    let C=s.lC,R=s.lR,shunt=s.lShunt/100,recl=s.lRecl/100,vdA=s.lVd/100;
    const ev=s.vevt;
    if(ev==='broncospasmo')R*=3;
    if(ev==='ostruzione')R*=6;
    if(ev==='pnx'){ C*=0.5; shunt+=0.2; vdA+=0.15; }
    if(ev==='selettiva'){ C*=0.6; shunt+=0.15; }
    return {C,R,shunt,recl,vdA,vq:s.lVq};
  }

  const anatomicalMl=kg=>2.2*kg;
  const defaultMaskMl=30;

  function ventilatedBreaths(s,v,oxygenBoost,tidalTransmission=1,integrated=false){
    const SimtactPhysiology=root.SimtactPhysiology;
    const M=modeFlags(v.mode), kg=Math.max(3,pbw(v.sex,v.h)), ev=s.vevt||'';
    const {C,R,shunt,recl,vdA,vq}=lungProperties(s);
    const disc = ev==='disconnessione';
    const leak = ev==='perdita' ? 0.45 : M.niv ? 0.12 : 0;
    const tau = R*C/1000;                                  // s
    const drive = Math.max(0, s.drive|0);                  // patient's own breathing rate (0 = sedated / apnoeic)
    // the patient's own tidal volume (shallower when tachypnoeic, stiff or obstructed lungs)
    const own = drive>0 ? kg*(drive>28?5:drive>20?6:7)*Math.max(0.45,Math.min(1,Math.sqrt(C/50)))*(R>25?0.8:1)*tidalTransmission : 0;
    const pmus = drive>0 ? own/C*1.15 : 0;                 // inspiratory muscle pressure for the waveform, cmH2O
    let fio2 = (oxygenBoost ? 100 : v.fio2)/100, peep=v.peep;
    let asv;
    const bilevel=SimtactPhysiology.bilevelTiming(v);
    let fM=0, dP=0, ti=1, fS=0, dPs=v.dps, target=0, adaptive=false, apnea=false, assist=false, hfPeep=0;
    const mvTarget = v.pmv/100*kg*(kg>=30?0.1:0.1+(30-kg)/27*0.2);
    switch(v.mode){
      case '(S)CMV+': fM=Math.max(v.f,drive); assist=true; adaptive=true; target=v.vt; break;
      case '(S)CMV': fM=Math.max(v.f,drive); break;
      case 'SIMV+': fM=v.f; fS=Math.max(0,drive-v.f); adaptive=true; target=v.vt; break;
      case 'PCV+': fM=Math.max(v.f,drive); assist=true; dP=v.dpc; break;
      case 'PSIMV+': fM=v.f; fS=Math.max(0,drive-v.f); dP=v.dpc; break;
      case 'DuoPAP': fM=v.f; fS=drive; dP=Math.max(0,v.ph-peep); break;
      case 'APRV': fM=60/(bilevel.ti+bilevel.te); fS=drive; dP=Math.max(0,v.ph-peep); dPs=0; break;
      case 'CPR': fM=v.f; dP=v.dpc; break;
      case 'NIV-ST': if(drive>=v.f) fS=drive; else { fS=drive; fM=v.f-drive; dP=v.dps; } break;
      case 'SPONT': case 'NIV': fS=drive; break;
      case 'HiFlowO2': fS=drive; dPs=0; hfPeep=v.hf/15; fio2 = v.hf>=40 ? fio2 : 0.21+(fio2-0.21)*v.hf/40; peep=hfPeep; break;
      case 'ASV': {
        const VD=2.2*kg/1000, RCe=tau/60; let f=15;
        for(let i=0;i<25;i++){ const x=(mvTarget-f*VD)/VD; f = x>0 ? (Math.sqrt(1+4*Math.PI*Math.PI*RCe*x)-1)/(2*Math.PI*Math.PI*RCe) : 5; }
        const fmax=Math.min(mvTarget/(4.4*kg/1000), 20/Math.max(0.05,tau), 60);
        f=Math.max(kg>=30?5:15-(kg-3)/27*7.5, Math.min(fmax,f));
        fM=Math.max(0,f-drive); fS=Math.min(drive,f+30); target=Math.max(4.4*kg, mvTarget*1000/Math.max(1,fM+fS)); adaptive=true;
        if(fS>0) dPs=null; // spontaneous breaths get the same adaptive support
        asv={f:Math.round(f), vt:Math.round(target), mv:mvTarget};
        break; }
    }
    if(M.apnea && drive===0 && v.mode!=='HiFlowO2'){ apnea=true; if(v.apnea){ fM=kg>=30?12:20; dP=Math.max(v.dps,10); fS=0; } }
    const fTot = fM+fS;
    const Ttot = fTot>0 ? 60/fTot : 60;
    // In linked NIV-ST the backup rate is the total rate floor. The number
    // of missed triggers is not the clock for an individual mandatory breath.
    const mixedST=integrated&&v.mode==='NIV-ST'&&fM>0&&fS>0;
    if(mixedST) ti=Ttot/(1+v.ie);
    else if(bilevel) ti=bilevel.ti;
    else if(fM>0) ti=(fS===0?Ttot:60/Math.max(fM,1))/(1+v.ie);
    const tiS = Math.min(1.0, Ttot*0.4);
    const meanTi=mixedST?(fM*ti+fS*tiS)/fTot:(fM>=fS?ti:tiS);
    const fill=t=>1-Math.exp(-t/Math.max(0.02,tau));
    const dPmax = SimtactPhysiology.pressureHeadroom(v.plim,peep);
    const pressureCeiling = M.hf || v.mode==='CPR' ? Infinity : Math.max(peep, M.vc ? v.pHi : v.plim);
    // mandatory breath pressure (adaptive modes find the pressure that gives the target volume)
    let autoP=0, vtM=0, vtS=0, dPm=dP, limited=false;
    const addM = assist ? 0.5*own : 0;
    let dS = dPs;
    // Plimit caps the total inspiratory pressure in every mode (manual: "the ventilator only delivers pressure equal to Plimit")
    if(!adaptive && v.mode!=='CPR' && dP>dPmax){ dP=dPmax; dPm=dP; limited=true; }
    if(dPs!=null && dPs>dPmax){ dPs=dPmax; limited=true; }
    for(let it=0; it<4; it++){
      if(adaptive){ const need = (target-addM)/(C*fill(ti)) + autoP; dPm=Math.min(dPmax, Math.max(5, need)); limited = limited || need>dPmax+0.5; }
      vtM = fM>0 ? Math.max(0, C*(dPm-autoP)*fill(ti) + addM) : 0;
      dS = dPs==null ? Math.min(dPmax, Math.max(5, (target-own)/(C*fill(tiS)) + autoP*0.5)) : dPs;
      vtS = fS>0 ? Math.max(0, own*Math.max(0.3,1-dS/20) + C*Math.max(0,dS-autoP*0.5)*fill(tiS)) : 0;   // more support, less own effort
      if(v.mode==='HiFlowO2') vtS = fS>0 ? Math.max(4*kg*tidalTransmission, own) : 0;
      const vtAvg = fTot>0 ? (fM*vtM+fS*vtS)/fTot : 0;
      const teAvg = bilevel ? bilevel.te : Math.max(0.15, Ttot-meanTi);
      const x = Math.exp(-teAvg/Math.max(0.02,tau));
      autoP = fTot>0 ? Math.min(25, vtAvg*x/(1-x)/C) : 0;
    }
    let vcFlow=0;
    if(M.vc){
      for(let it=0; it<4; it++){
        vcFlow = vtM/Math.max(0.2,ti);                                       // ml/s, square flow
        const x=Math.exp(-Math.max(0.15,Ttot-ti)/Math.max(0.02,tau)); autoP = Math.min(25, vtM*x/(1-x)/C);
        vtM = v.vt;
        const pk = peep+autoP+vtM/C+vcFlow*R/1000;
        if(pk>=v.pHi){ vtM = Math.max(0,(v.pHi-peep-autoP)/(1/C+R/1000/Math.max(0.2,ti))); limited=true; }   // inspiration stops at Pressure high
      }
      vcFlow = vtM/Math.max(0.2,ti); dPm = vtM/C + vcFlow*R/1000 + autoP;
    }
    if(disc){ vtM=0; vtS=0; autoP=0; }
    const dSup = dS;
    const vti = fTot>0 ? (fM*vtM+fS*vtS)/fTot : 0;
    const vte = vti*(1-leak);
    const mvE = (fM*vtM+fS*vtS)*(1-leak)/1000;
    const ppeak = disc ? 1 : Math.min(pressureCeiling,
      (fM>0 ? peep+dPm : peep+(dSup||0)) + (fM>0||fS>0 ? 1 : 0));
    const peepTot = peep+autoP;
    const pplat = disc ? 0 : peepTot + (fM>0 ? vtM-addM : Math.min(vtS, C*(dS||0)))/C;
    const pmean = disc ? 0 : peepTot + (fM*ti*(ppeak-peep) + fS*tiS*(dSup||0)*0.7)/60*0.9;
    // gas exchange
    const VDan = (anatomicalMl(kg) + (v.offvent ? 0 : M.niv ? defaultMaskMl : v.mode==='HiFlowO2' ? -0.7*kg : 0.6*kg))/1000;   // anatomic + circuit/mask, HFNC washes out part of it
    let VA = (fM*Math.max(0,vtM/1000-VDan) + fS*Math.max(0,vtS/1000-VDan))*(1-vdA);
    if(disc) VA=0;
    return {M,kg,ev,C,R,shunt,recl,vdA,vq,disc,leak,tau,drive,pmus,fio2,peep,peepTot,
      bilevel,pressureCeiling,adaptive,apnea,assist,asv,mvTarget,fTot,fM,fS,ti,tiS,Ttot,
      autoP,vtM,vtS,dPm,dSup,limited,vti,vte,mvE,ppeak,pplat,pmean,VA,VDan};
  }

  function legacyPhysio(s,v=s.vent,{now=0,pulse=true,translate=value=>value,tidalTransmission}={}){
    if(!v?.on)return null;
    const {M,kg,ev,C,R,shunt,recl,vdA,vq,disc,leak,tau,pmus,fio2,peep,peepTot,
      bilevel,pressureCeiling,adaptive,apnea,assist,asv,mvTarget,fTot,fM,fS,ti,tiS,Ttot,
      autoP,vtM,vtS,dPm,dSup,limited,vti,vte,mvE,ppeak,pplat,pmean,VA}=ventilatedBreaths(s,v,now<v.o2,
        bounded(tidalTransmission,0,s.cardioPulmonary?.version===1?1.6:1.06,1),s.cardioPulmonary?.version===1);
    const A=[];
    const al=(p,m)=>A.push({p,m});
    const temp=(s.temp10||370)/10, vco2 = 3.0*kg*(1+0.1*(temp-37));
    const paco2 = Math.min(130, VA>0.05 ? 0.863*vco2/VA : 130);
    let etco2 = disc ? 0 : Math.max(0, paco2-(3+40*vdA));
    if(!pulse) etco2 = Math.min(etco2, s.etco2);
    else if(s.sys<90) etco2*=Math.max(0.45,s.sys/100);   // low cardiac output: less CO2 reaches the lungs
    const pao2A = Math.max(0, fio2*713 - paco2/0.8);
    const pc = Math.max(1, pao2A - vq*(0.21/fio2));
    const rec = Math.max(0,Math.min(1,(peepTot-5)/10));
    let qs = Math.min(0.8, shunt*(1-recl*rec) + (peepTot<5 ? 0.03*(5-peepTot)/5 : 0) + (disc?0.08:0));
    const Hb=13, avd = s.sys<80 ? 6.5 : 5;
    const cc = 1.34*Hb*oSat(pc)+0.003*pc;
    const ca = Math.max(2, cc - avd*qs/(1-qs));
    let lo=1, hi=700; for(let i=0;i<40;i++){ const m=(lo+hi)/2; if(1.34*Hb*oSat(m)+0.003*m < ca) lo=m; else hi=m; }
    const pao2=(lo+hi)/2, spo2=Math.max(40,Math.min(100,Math.round(oSat(pao2)*100)));
    const dSys = Math.max(-60, -(s.hypo?2.4:0.7)*Math.max(0,pmean-8) - (ev==='pnx'?35:0));
    const dHr = Math.round(-0.5*dSys);
    // alarms (priority: hi = red, med = yellow, low = cyan)
    if(disc) al('hi',translate('Disconnessione lato paziente'));
    if(apnea) { al('hi',translate('Apnea')); if(v.apnea) al('med',translate('Ventilazione backup apnea')); }
    if(!disc && (ppeak>=v.pHi || (M.vc && limited))) al('hi',translate('Pressione alta'));
    if(!disc && limited) al('med',translate('Limite di pressione'));
    if(!adaptive && (v.mode==='PCV+'||v.mode==='PSIMV+'||v.mode==='SPONT'||v.mode==='NIV'||v.mode==='NIV-ST'||v.mode==='DuoPAP'||v.mode==='APRV') && ((v.mode==='DuoPAP'||v.mode==='APRV') ? v.ph : peep+(v.mode==='PCV+'||v.mode==='PSIMV+'?v.dpc:v.dps))>v.plim) al('med',translate('Controllare LimiteP'));
    if(!disc && v.mode!=='HiFlowO2' && mvE<v.mvLo) al('hi',translate('Vol. min. basso'));
    if(v.mode!=='HiFlowO2' && mvE>v.mvHi) al('med',translate('Vol. min. alto'));
    if(fTot>v.fHi) al('med',translate('fTotale alta'));
    if(!disc && leak>0.3) al('med',translate('Perdita'));
    if(!disc && autoP>=4) al('low',translate('AutoPEEP'));
    if(ev==='ostruzione' && !disc) al('hi',translate('Ostruzione'));
    return {kg, mvTarget, fTot, fM, fS, ti, tiS, te:bilevel?bilevel.te:Math.max(0.1,Ttot-ti), bilevel, pressureCeiling, vtM, vtS, vti, vte, mv:mvE, ppeak, pplat, pmean, peep, peepTot, autoP,
      dPm, dSup, C, R, tau, paco2, etco2, pao2, spo2, fio2, dSys, dHr, apnea, limited, disc, leak, A, pmus, assist, ...(asv?{asv}:{})};
  }

  const supportedModes=new Set(['(S)CMV+','(S)CMV','SIMV+','PCV+','PSIMV+','SPONT','DuoPAP',
    'APRV','ASV','NIV','NIV-ST','HiFlowO2','CPR']);
  const ventilatorInputs={
    h:[30,250,174],f:[1,80,12],vt:[20,2000,560],dpc:[5,60,15],dps:[0,60,15],
    peep:[0,35,5],fio2:[21,100,50],ie:[0.25,9,2],plim:[5,60,30],trig:[0.5,20,5],pmv:[25,350,100],
    ph:[5,60,20],th:[0.1,40,1.7],tl:[0.2,40,0.5],hf:[2,60,40],pHi:[15,70,40],
    mvLo:[0.1,50,3.5],mvHi:[0.1,50,14],fHi:[1,99,40],ets:[5,80,25],ramp:[0,200,50]
  };
  const gasBounds={paco2:[0,130,40],pao2:[1,700,95],sao2:[0,100,97],etco2:[0,120,36],rr:[0,80,14]};
  const bounded=(value,min,max,fallback)=>Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
  const numeric=value=>typeof value==='number'||typeof value==='string'?Number(value):NaN;

  function cleanVentilator(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
    const o2=numeric(raw.o2), man=numeric(raw.man);
    const vent={on:!!raw.on,mode:supportedModes.has(raw.mode)?raw.mode:'ASV',ped:!!raw.ped,
      sex:raw.sex==='f'?'f':'m',apnea:raw.apnea!==false,
      o2:Number.isFinite(o2)?o2:0,man:Number.isFinite(man)?man:0};
    for(const [key,limit] of Object.entries(ventilatorInputs)){
      vent[key]=bounded(numeric(raw[key]),...limit);
    }
    vent.h=Math.round(bounded(numeric(raw.h)||174,30,250,174));
    return vent;
  }

  function cleanRespiratoryEffects(raw){
    const controls={};
    for(const key of ['respiratoryDepression','sedation','analgesia','neuromuscularBlock']){
      controls[key]=bounded(raw?.[key],0,1,0);
    }
    return controls;
  }

  function spontaneousBreaths(lung,kg,drive,muscleTransmission){
    const {C,R,vdA}=lung;
    const unimpeded=drive===0?0:kg*(drive>28?5:drive>20?6:7)*
      Math.max(0.45,Math.min(1,Math.sqrt(C/50)))*(R>25?0.8:1)*muscleTransmission;
    const tau=R*C/1000;
    const retained=drive>0?Math.exp(-Math.max(0.15,36/drive)/Math.max(0.02,tau)):0;
    const trapping=retained/(1-retained);
    const tidal=unimpeded/(1+0.25*trapping);
    const autoP=Math.min(25,tidal*trapping/C);
    const minuteVentilation=drive*tidal/1000;
    const alveolarVentilation=drive*Math.max(0,tidal/1000-anatomicalMl(kg)/1000)*(1-vdA);
    return {minuteVentilation,alveolarVentilation,tidal,autoP,pmus:unimpeded/C*1.15};
  }

  function manualVentilation(vent,fio2){
    // The operator's bag uses the existing pressure-control equations with a
    // fixed simulated squeeze. Attachment to a powered ventilator takes priority.
    return cleanVentilator({sex:vent?.sex,h:vent?.h,on:true,mode:'PCV+',f:10,dpc:12,peep:0,ie:2,fio2:fio2*100});
  }

  // Experimental adult COPD loop. Pressure-time load is a proxy for effort,
  // not a measured work integral. All time constants use simulated seconds.
  const endurance=reserve=>0.55+0.45*Math.min(1,reserve/0.3);
  function muscleResponse(state,seconds,arrest=false){
    const cp=state.cardioPulmonary, generation=state.disease.generation;
    const prior=cp.muscles?.generation===generation?cp.muscles:null;
    const burden=state.disease.burden;
    const reserve=prior?.reserve??bounded(state.airwaySettings?.respiratoryReserve,0,1,1-0.45*burden);
    const rate=prior?.rate??cp.drive;
    if(arrest)return {generation,reserve,rate,demand:0,sustainable:0,load:0,pressure:0};
    const gas=cp.gas, ph=state.metabolism?.acidBase?.ph??7.35;
    const stimulus=0.25*(gas.paco2-64)+35*(7.31-ph)+0.22*Math.min(12,86-gas.sao2);
    const demand=cp.drive>0?bounded(cp.drive+stimulus,Math.min(10,cp.drive),45,cp.drive):0;
    const refinement=state.disease.config?.clinicalRefinement===1;
    // Experimental recruitment of inspiratory effort independently of rate.
    // Chronic hypercapnia alone is not a new full respiratory stimulus.
    const reference=bounded(state.metabolism?.settings?.paco2,45,85,64);
    const depthStimulus=refinement&&cp.drive>0?bounded(
      0.012*Math.max(0,gas.paco2-reference)+0.9*Math.max(0,7.35-ph),0,0.25,0):0;
    const target=demand*endurance(reserve);
    const dt=bounded(seconds,0,5,0);
    const nextRate=cp.drive===0?0:rate+(target-rate)*-Math.expm1(-dt/18);
    // Demand precedes the frequency limit, central depression and backup breaths.
    const oxygen=state.metabolism?.oxygen;
    const supply=oxygen?.demand>0?bounded(oxygen.vo2/oxygen.demand,0,1,1):1;
    // Baseline inspiratory capacity persists when reversible fatigue resolves.
    const strengthScale=bounded(state.airwaySettings?.inspiratoryStrength,0.3,1,1);
    return {generation,reserve,demand,sustainable:target,supply,strengthScale,rate:nextRate,load:prior?.load??0,pressure:prior?.pressure??0,
      ...(refinement?{refinement:1,depthStimulus}:{})};
  }

  function muscleBalance(muscles,breaths,seconds){
    const {effectiveDrive:rate,compliance,resistance,pbw,autoPeep,muscleAssist}=breaths;
    const ti=Math.min(1,24/Math.max(1,rate));
    const refined=muscles.refinement===1;
    const measured=breaths.copdWork;
    // Blending with desired displacement avoids making a nearly ineffective
    // breath appear cost-free; pressure-generated volume is not muscle work.
    const desiredLitres=refined&&measured?0.5*pbw*0.005+0.5*measured.volume:pbw*0.005;
    const elastic=desiredLitres*1000/compliance;
    const resistive=resistance*desiredLitres/ti;
    const patientRate=refined&&measured?measured.rate:rate;
    const pressure=patientRate>0?Math.max(0,elastic+resistive+autoPeep-muscleAssist):0;
    const load=pressure*ti*patientRate/60;
    // Below the existing fatigue knee, the same absolute pressure-time load
    // consumes a larger share of the remaining capacity. Never divide by rate.
    const capacity=5.2*endurance(muscles.reserve)*(muscles.strengthScale??1);
    const relativeLoad=load/capacity;
    const supply=muscles.supply??1;
    const exhaustion=Math.max(0,relativeLoad-1)*(refined?1+0.5*(1-supply):1)/600;
    const recovery=Math.max(0,1-relativeLoad)*supply/420;
    const speed=exhaustion+recovery;
    const dt=bounded(seconds,0,5,0);
    const reserve=speed>0?muscles.reserve+(recovery/speed-muscles.reserve)*-Math.expm1(-speed*dt):muscles.reserve;
    return {...muscles,reserve,load,relativeLoad,pressure};
  }

  // Linked respiratory flow budget in L/min. Account for the two breath types independently:
  // a short assisted breath cannot borrow unused volume from a backup breath.
  function partitionVentilation(kg,vdA,maskMl,{fM,vtM,fS,vtS,leak}){
    const airway=anatomicalMl(kg)/1000;
    const fixed=(anatomicalMl(kg)+maskMl)/1000;
    const delivered=1-0.8*leak;
    const mandatory=vtM*delivered/1000, spontaneous=vtS*delivered/1000;
    const inspired=fM*mandatory+fS*spontaneous;
    const anatomical=fM*Math.min(mandatory,airway)+fS*Math.min(spontaneous,airway);
    const distal=fM*Math.max(0,mandatory-fixed)+fS*Math.max(0,spontaneous-fixed);
    const instrumental=maskMl===0?0:Math.max(0,inspired-anatomical-distal);
    return {inspired,anatomical,instrumental,alveolar:distal*vdA,effective:distal*(1-vdA)};
  }

  function mechanics(patient={},rawVent=patient.vent,options={}){
    const vent=cleanVentilator(rawVent);
    const input={lC:bounded(patient.lC,5,150,50),lR:bounded(patient.lR,2,80,10),
      lShunt:bounded(patient.lShunt,0,70,5),lRecl:bounded(patient.lRecl,0,100,30),
      lVd:bounded(patient.lVd,0,70,5),lVq:bounded(patient.lVq,0,60,0),vevt:patient.vevt};
    const lung=lungProperties(input);
    const effects=cleanRespiratoryEffects(options.respiratoryEffects);
    const ownRate=bounded(options.drive??patient.drive,0,60,bounded(patient.rr,0,60,14));
    const painDrive=bounded(options.painDrive,0,25,0)*(1-effects.analgesia);
    const reserve=bounded(options.respiratoryReserve,0,1,1);
    const centralActivity=(1-effects.respiratoryDepression)*(1-effects.sedation);
    const ventilatoryEffort=Math.max(0,1-(1-centralActivity)*(1+0.7*(1-reserve)));
    const drive=bounded((ownRate+painDrive)*ventilatoryEffort,0,60,0);
    const muscleStrength=1-effects.neuromuscularBlock;
    const strength=options.muscles?(options.muscles.strengthScale??1)*(1-0.65*(1-options.muscles.reserve)**2):1;
    const effectiveDrive=muscleStrength>=0.12?Math.round(drive):0;
    // Smooth the historic 5/6/7 ml/kg rate bands without changing legacy devices.
    const band=effectiveDrive>28?5:effectiveDrive>20?6:7;
    const continuous=bounded(5+(28-drive)/8,5,7,5);
    // Compensate the device's discrete tidal bands with a continuous depth.
    // The pressure-generated volume remains independent of this patient effort.
    // In left-heart scenarios, hypocapnia preferentially withdraws patient
    // inspiratory motor output; pressure-generated tidal volume remains free.
    // Experimental asymmetric gain, not a clinical PaCO2 target or limit.
    const chemo=bounded(options.edemaEffort,-1,1,0);
    const effortScale=Number.isFinite(options.edemaEffort)?
      bounded(6+(24-drive)/8,5,7,5)/band*(1+(chemo<0?0.65:0.22)*chemo):1;
    const neuro=options.neuromechanical;
    const neuralDepth=neuro?bounded(neuro.depth,0.65,1.15,1):1;
    const tidalTransmission=effortScale*muscleStrength*Math.sqrt(ventilatoryEffort)*strength*bounded(options.depthScale,0.94,1.06,1)*
      (options.muscles?Math.min(1,continuous/band):1)*neuralDepth*(1+(options.muscles?.depthStimulus??0));
    const disconnected=!!vent?.on&&patient.vevt==='disconnessione';
    const powered=!!vent?.on&&!disconnected;
    const mechanical=powered&&vent.mode!=='HiFlowO2';
    const oxygen=bounded(options.fio2,0.21,1,0.21);
    const manual=options.bagging===true&&!mechanical;
    const kg=Math.max(3,pbw(vent?.sex??'m',vent?.h??174));
    const support=manual?manualVentilation(vent,oxygen):powered?vent:null;
    const supported=support?ventilatedBreaths({...input,drive:manual?0:effectiveDrive,
      vevt:manual&&input.vevt==='disconnessione'?'':input.vevt},support,!manual&&options.oxygenBoost===true,tidalTransmission,true):null;
    const spontaneous=spontaneousBreaths(lung,kg,effectiveDrive,tidalTransmission);
    const minuteVentilation=supported?.mvE??spontaneous.minuteVentilation;
    // The leak measurement is expiratory. Assume part of it occurs on
    // inspiration before subtracting the fixed airway/mask dead volume.
    // In cardiogenic edema use the same per-breath accounting as COPD.
    // Expiratory positive pressure can wash out part of interface dead space.
    // This assumes a nominal vented interface; the actual circuit is unknown.
    const leftHeart=Number.isFinite(options.edemaEffort);
    const maskMl=bounded(options.nivMaskMl,0,150,defaultMaskMl);
    const effectiveMaskMl=leftHeart&&supported?.M.niv?
      maskMl*(1-0.5*bounded(supported.peep/8,0,1,0)):maskMl;
    const ventilationBudget=!options.muscles&&!leftHeart?null:
      supported?.M.niv?partitionVentilation(kg,lung.vdA,
        effectiveMaskMl,supported):
      !supported?partitionVentilation(kg,lung.vdA,0,
        {fM:0,vtM:0,fS:effectiveDrive,vtS:spontaneous.tidal,leak:0}):null;
    const alveolarVentilation=ventilationBudget?.effective??
      (supported?supported.VA*(1-supported.leak):spontaneous.alveolarVentilation);
    const rr=supported?.fTot??effectiveDrive;
    const peep=supported?.peep??0;
    const autoPeep=supported?.autoP??spontaneous.autoP;
    const meanAirwayPressure=supported?.pmean??0;
    // The elastic average omits the resistive component of airway pressure.
    const elastic=supported?(
      supported.fM*supported.ti*Math.max(0,supported.pplat-supported.peepTot)+
      supported.fS*supported.tiS*supported.vtS/lung.C
    )/120:0;
    const alveolarPressure=peep+autoPeep+elastic;
    const chestWallCompliance=90;
    const transmission=lung.C/(lung.C+chestWallCompliance);
    const musclePressure=supported?.pmus??spontaneous.pmus;
    const spontaneousShare=rr>0?Math.min(1,effectiveDrive/rr):0;
    const muscleAssist=supported&&!manual?
      (supported.fS>0?supported.dSup??0:supported.dPm)*(1-supported.leak)**2+Math.min(autoPeep,peep*0.6):0;
    const edema=Number.isFinite(options.distress);
    const residualEffort=edema?Math.max(0,musclePressure-muscleAssist):musclePressure;
    const inspiratoryFraction=0.1+0.48*bounded(options.distress,0,1,0);
    const muscleSwing=inspiratoryFraction*residualEffort*spontaneousShare;
    // Pressure-time burden, not measured work (J) or esophageal pressure.
    // Exclude mandatory breaths from the patient-generated component.
    const spontaneousRate=supported?.fS??effectiveDrive;
    const spontaneousTi=supported?.tiS??Math.min(1,24/Math.max(1,spontaneousRate));
    const muscleLoad=spontaneousRate>0?residualEffort*spontaneousTi*spontaneousRate/60:0;
    // Estimate the equation-of-motion terms for a spontaneous breath.
    // Use inspiratory tidal displacement and mean inspiratory flow; the
    // resulting rectangular pressure-time proxy is not measured PTP.
    // Mandatory breaths (including bagging) do not enter this estimate.
    const effortVolume=spontaneousRate>0?(supported?.vtS??spontaneous.tidal)/1000:0;
    const effortTime=Math.max(0.15,spontaneousTi);
    const elasticLoad=1000*effortVolume/lung.C;
    const resistiveLoad=lung.R*effortVolume/effortTime;
    const thresholdLoad=Math.max(0,autoPeep-Math.min(autoPeep,peep*0.6));
    const deliveredAssist=supported&&!manual&&spontaneousRate>0?
      Math.max(0,supported.dSup??0)*(1-supported.leak)**2:0;
    const patientPressure=spontaneousRate>0?
      Math.max(0,elasticLoad+resistiveLoad+thresholdLoad-deliveredAssist):0;
    const pressureTimeLoad=patientPressure*effortTime*spontaneousRate/60;
    const workProxy=edema?{elastic:elasticLoad,resistive:resistiveLoad,threshold:thresholdLoad,
      assistance:deliveredAssist,patientPressure,pressureTimeLoad,leak:supported?.leak??0}:null;
    const pleuralPressure=-3.2+transmission*alveolarPressure-muscleSwing+
      (patient.vevt==='pnx'?12:bounded(options.thoracicPressure,0,24,0));
    const transpulmonaryPressure=alveolarPressure-pleuralPressure;
    const recruitmentTarget=lung.recl*bounded((peep+autoPeep-3)/10,0,1,0);
    // Left-heart patients carry the preceding recruitment state. Pressure
    // still determines the equilibrium; recruitment and collapse take time.
    // These are illustrative kinetics, not clinical maneuver settings.
    const history=options.recruitmentHistory;
    const previousRecruitment=bounded(history?.previous,0,1,0);
    const recruitment=history?
      previousRecruitment+(recruitmentTarget-previousRecruitment)*
        -Math.expm1(-bounded(history.seconds,0,86400,0)/(recruitmentTarget>previousRecruitment?12:6)):
      recruitmentTarget;
    const overdistension=bounded((transpulmonaryPressure-11)/12,0,1,0);
    // A small portion of edema-related impairment is poorly ventilated
    // rather than completely unventilated. Partition the existing burden;
    // do not add a second full shunt penalty. lowVq is the legacy O2
    // pressure-deficit surrogate (mmHg at FiO2 0.21), not a V/Q ratio.
    const edemaShunt=bounded(options.edemaShunt,0,Math.min(0.8,lung.shunt),0);
    const partialVq=0.15*edemaShunt*(1-recruitment);
    const lowVq=bounded(lung.vq+300*partialVq,0,60,0);
    const shunt=bounded(lung.shunt*(1-recruitment)-partialVq+
      0.03*Math.max(0,5-peep-autoPeep)/5+0.06*overdistension,0,0.8,0.05);
    const deadSpace=minuteVentilation>0?bounded(1-alveolarVentilation/minuteVentilation,0,1,0):1;
    const temp=bounded(patient.temp10,250,450,370)/10;
    const effectiveSpontaneous=rr>0&&alveolarVentilation>0.05;
    const source=manual?'manual':mechanical?'mechanical':effectiveSpontaneous?'spontaneous':'apnea';
    return {source,rr,drive,effectiveDrive,...(edema?{muscleSwing,muscleLoad,workProxy}:{}),
      ...(options.muscles?.refinement===1?{copdWork:{rate:manual?0:spontaneousRate,
        volume:manual||spontaneousRate===0?0:effortVolume}}:{}),...(options.muscles||edema?{muscleAssist}:{}),...(tidalTransmission!==1?{tidalTransmission}:{}),
      ...(options.describeSpontaneous===true?{spontaneousVentilation:spontaneous.minuteVentilation}:{}),
      tidalVolume:supported?.vte??spontaneous.tidal,
      ...(ventilationBudget?{ventilationBudget}:{}),
      minuteVentilation,alveolarVentilation,deadSpace,alveolarDeadSpace:lung.vdA,shunt,lowVq:options.edemaShunt===undefined?lung.vq:lowVq,
      fio2:supported?.fio2??oxygen,meanAirwayPressure,peakAirwayPressure:supported?.ppeak??0,
      plateauAirwayPressure:supported?.pplat??0,alveolarPressure,peep,autoPeep,pleuralPressure,
      transpulmonaryPressure,recruitment,...(history?{recruitmentTarget}:{}),overdistension,disconnected,
      compliance:lung.C,resistance:lung.R,pbw:kg,vco2:3*kg*bounded(1+0.1*(temp-37),0.4,1.8,1)};
  }

  function pressureFromSaturation(percent){
    let low=1,high=700;
    for(let i=0;i<32;i++){
      const middle=(low+high)/2;
      if(oSat(middle)*100<percent)low=middle;
      else high=middle;
    }
    return (low+high)/2;
  }

  function cleanGasExchange(raw){
    if(!raw||!Object.keys(gasBounds).every(key=>Number.isFinite(raw[key])))return null;
    const gas=Object.fromEntries(Object.entries(gasBounds).map(([key,limit])=>[key,bounded(raw[key],...limit)]));
    gas.etco2=Math.min(gas.etco2,gas.paco2);
    return gas;
  }

  function initializeGasExchange(patient={}){
    const sao2=bounded(patient.sao2??patient.spo2,0,100,97);
    const paco2=bounded(patient.paco2??patient.metabolismSettings?.paco2,0,130,40);
    const etco2=Math.min(paco2,bounded(patient.etco2,0,120,Math.max(0,paco2-4)));
    return {paco2,
      pao2:bounded(patient.pao2,1,700,pressureFromSaturation(sao2)),
      sao2,etco2,rr:bounded(patient.rr,0,80,14)};
  }

  function gasTargets(breaths,perfusion,paco2){
    const q=bounded(perfusion,0,25,0);
    const ventilation=breaths.alveolarVentilation;
    const transport=bounded(q/4.2,0,1,1);
    const effectiveVentilation=ventilation*(0.2+0.8*transport);
    const co2Target=effectiveVentilation>0.05&&q>0
      ? bounded(0.863*breaths.vco2/effectiveVentilation,10,130,130):130;
    const capno=q>0&&breaths.rr>0&&ventilation>0.05;
    const endTidal=capno?Math.max(0,paco2-2-26*breaths.alveolarDeadSpace)*Math.min(1,q/3.5):0;
    if(ventilation<=0.05||q<=0)return {paco2:co2Target,pao2:8,etco2:endTidal,capno};

    const pao2A=Math.max(1,breaths.fio2*713-paco2/0.8-breaths.lowVq*(0.21/breaths.fio2));
    const hb=13;
    const content=pressure=>1.34*hb*oSat(pressure)+0.003*pressure;
    const extraction=5+bounded(1.5*(5.25/q-1),0,3,0);
    const arterial=Math.max(1,content(pao2A)-extraction*breaths.shunt/(1-breaths.shunt));
    let low=1,high=700;
    for(let i=0;i<30;i++){
      const middle=(low+high)/2;
      if(content(middle)<arterial)low=middle;
      else high=middle;
    }
    return {paco2:co2Target,pao2:(low+high)/2,etco2:endTidal,capno};
  }

  function stepGasExchange(raw,breaths,perfusion,dt){
    const gas=cleanGasExchange(raw);
    if(!gas||!breaths||!Number.isFinite(dt)||dt<=0)return gas;
    const step=Math.min(dt,0.5);
    const target=gasTargets(breaths,perfusion,gas.paco2);
    const toward=(current,next,tau)=>current+(next-current)*-Math.expm1(-step/tau);
    const pao2=toward(gas.pao2,target.pao2,target.pao2>=gas.pao2?16:26);
    return cleanGasExchange({
      paco2:toward(gas.paco2,target.paco2,breaths.alveolarVentilation<=0.05?55:35),
      pao2,sao2:toward(gas.sao2,oSat(pao2)*100,3),
      etco2:target.capno?toward(gas.etco2,target.etco2,3):0,
      rr:breaths.rr
    });
  }

  // Scripted arterial targets, mmHg internally. Phase-specific gaps preserve
  // the historic capnogram. These are teaching assumptions, not a regression.
  const copdPhases=[[64,10],[80,12],[55,8]];
  function scriptedGas(state){
    if(state?.caseId!=='b-resp'||state.scenario||state.cardioPulmonary||state.resus)return null;
    const index=state.phaseIdx??0;
    if(!Number.isInteger(index)||!copdPhases[index])return null;
    const [paco2,gap]=copdPhases[index];
    return {paco2,etco2:paco2-gap,bicarbonate:31+0.1*(paco2-52)};
  }

  // Measurement policy of the authored COPD and pulmonary oedema exercises, independent of gas kinetics.
  function egaOnlyCO2(state){
    return (state?.caseId==='b-resp'||['copd','pulmonary-edema','scape','hf-congestion','lv-shock'].includes(state?.disease?.config?.profile)) && !!state.vent?.on && modeFlags(state.vent.mode).niv;
  }

  root.SimtactRespiratory=Object.freeze({
    egaOnlyCO2,scriptedGas,muscleResponse,muscleBalance,
    legacyPhysio,cleanVentilator,mechanics,cleanGasExchange,initializeGasExchange,stepGasExchange,cleanRespiratoryEffects
  });
})(globalThis);
