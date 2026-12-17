/* Validation and initialization for authored physiological scenarios. The live
 * session owns the clock, applies phase events and projects patient state. */
(function(root) {
  "use strict";

  const maxPhases=30;
  const maxTherapies=6;
  const initialDefaults=Object.freeze({
    pz:'ADULTO',rhythm:'sinus',hr:78,sys:125,dia:78,spo2:97,rr:14,etco2:36,temp10:369,
    isch:'',vtPulse:false,pacerSpikes:false,leadsOff:false,probeOff:false,spo2Bad:false,nibpFail:false,co2On:true,artOn:false,
    lung:'normale',lC:50,lR:10,lShunt:5,lRecl:30,lVd:5,lVq:0,vevt:'',hypo:false
  });
  const vitalLimits=Object.freeze({hr:Object.freeze([0,300]),sys:Object.freeze([0,300]),
    dia:Object.freeze([0,250]),rr:Object.freeze([0,80]),spo2:Object.freeze([0,100]),etco2:Object.freeze([0,120])});
  const lungLimits={lC:[5,150],lR:[2,80],lShunt:[0,70],lRecl:[0,100],lVd:[0,70],lVq:[0,60],drive:[0,60]};
  const metabolicBounds={apneicFio2:[0.21,1]};
  const respiratoryBounds={fio2:[0.21,1],pain:[0,1],respiratoryReserve:[0,1],inspiratoryStrength:[0.3,1],oxygenSensitivity:[0,1]};
  const contextKeys=['isch','temp10','leadsOff','probeOff','spo2Bad','nibpFail','co2On','artOn'];
  const monitorTypes=['defib','spot','icu'];
  const rhythms=['sinus','af','vt','vf','asys','pea','svt','bav1','bav2a','bav2b','bav3','tdp','paced'];
  const ischemia=['','ant','apic','sett','antsett','antlat','lat','inf','post','vd','wellens','dewinter','tronco'];
  const lungPresets=['normale','ards','edema','polmonite','bpco','asma'];
  const respiratoryEvents=['','disconnessione','ostruzione','broncospasmo','pnx','selettiva','perdita'];
  const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const within=(value,[low,high])=>Number.isFinite(value)&&value>=low&&value<=high;
  const only=(value,keys)=>isRecord(value)&&Object.keys(value).every(key=>keys.includes(key));
  const isText=(value,limit)=>typeof value==='string'&&value.length<=limit;
  const isInteger=value=>Number.isInteger(value);
  const wholeVital=value=>Object.entries(value).every(([key,input])=>key==='etco2'||isInteger(input));

  function numberSettings(raw,bounds,booleans=[],nullable=[]){
    if(!only(raw,[...Object.keys(bounds),...booleans]))return null;
    for(const [key,value] of Object.entries(raw)){
      if(booleans.includes(key) ? typeof value!=='boolean' :
        !(nullable.includes(key)&&value===null)&&!within(value,bounds[key]))return null;
    }
    return {...raw};
  }

  function validateInitialTherapies(raw,weight){
    if(!Array.isArray(raw)||raw.length>maxTherapies)return null;
    const pharmacology=root.SimtactPharmacology;
    let therapy=pharmacology.initializeTherapy(weight);
    for(const [index,entry] of raw.entries()){
      if(!only(entry,['type','drug','dose','unit','route'])||!['dose','start'].includes(entry.type))return null;
      therapy=pharmacology.applyTherapy(therapy,{...entry,id:'scenario-initial-'+(index+1)});
      if(!therapy)return null;
    }
    return therapy;
  }

  function initialTherapy(patient){
    if(patient?.therapies===undefined&&patient?.weight===undefined&&patient?.renalReserve===undefined)return null;
    return validateInitialTherapies(patient.therapies??[],patient.weight);
  }

  function validatePatient(raw){
    if(!only(raw,['metabolism','respiration','therapies','weight','renalReserve']))return null;
    const patient={};
    if(raw.metabolism!==undefined){
      const {limits,bloodChemistryLimits}=root.SimtactMetabolism;
      patient.metabolism=numberSettings(raw.metabolism,{...limits,...bloodChemistryLimits,...metabolicBounds},
        ['airwayObstructed'],['paco2']);
      if(!patient.metabolism)return null;
    }
    if(raw.respiration!==undefined){
      patient.respiration=numberSettings(raw.respiration,respiratoryBounds,['bagging','airwayObstructed','variability']);
      if(!patient.respiration)return null;
      const {airwayObstructed}=patient.respiration;
      if(airwayObstructed!==undefined&&patient.metabolism?.airwayObstructed!==undefined&&
        airwayObstructed!==patient.metabolism.airwayObstructed)return null;
    }
    if(raw.renalReserve!==undefined){
      if(!within(raw.renalReserve,[0,100]))return null;
      patient.renalReserve=raw.renalReserve;
    }
    if(raw.weight!==undefined){
      if(!within(raw.weight,root.SimtactPharmacology.limits.weightRange))return null;
      patient.weight=raw.weight;
    }
    if(raw.therapies!==undefined){
      if(!validateInitialTherapies(raw.therapies,patient.weight))return null;
      patient.therapies=raw.therapies.map(entry=>({...entry}));
    }
    return patient;
  }

  function validateDiseaseAction(raw){
    if(!isRecord(raw))return null;
    if(raw.type==='control'||raw.type==='rebleed'||raw.type==='control-infection')return only(raw,['type'])?{type:raw.type}:null;
    if(raw.type==='transfuse')return only(raw,['type','product','ml','id'])&&
      ['rbc','plasma','whole-blood'].includes(raw.product)&&within(raw.ml,[1,1500])&&
      typeof raw.id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(raw.id)?
      {type:raw.type,product:raw.product,ml:raw.ml,id:raw.id}:null;
    if(raw.type!=='relieve'||!only(raw,['type','remaining']))return null;
    if(raw.remaining===undefined)return {type:'relieve'};
    return within(raw.remaining,[0,1])&&raw.remaining<1?{type:'relieve',remaining:raw.remaining}:null;
  }

  function validatePhysiologyAction(raw){
    if(!isRecord(raw))return null;
    if(raw.type==='replace-disease'){
      const config=only(raw,['type','config'])&&root.SimtactDisease.validateSettings(raw.config);
      return config?{type:raw.type,config}:null;
    }
    if(raw.type==='clear-disease'||raw.type==='pause')return only(raw,['type'])?{type:raw.type}:null;
    if(raw.type!=='override'||!only(raw,['type','seconds','values']))return null;
    const values=numberSettings(raw.values,vitalLimits);
    const seconds=raw.seconds===undefined?30:raw.seconds;
    if(!values||!Object.keys(values).length||!wholeVital(values)||!within(seconds,[1,300])||
        (Object.hasOwn(values,'sys')&&Object.hasOwn(values,'dia')&&values.dia>values.sys))return null;
    return {type:raw.type,seconds,values};
  }

  function phaseContext(state){
    const scalar=phaseState(state??{});
    if(!scalar)return {};
    const context={};
    for(const key of contextKeys)if(Object.hasOwn(scalar,key))context[key]=scalar[key];
    return context;
  }

  function phaseState(raw){
    if(!isRecord(raw))return null;
    const scalar={};
    const numeric={...vitalLimits,...lungLimits,temp10:[250,450]};
    const named={pz:['ADULTO','PEDIATRICO','NEONATO'],rhythm:rhythms,isch:ischemia,
      lung:lungPresets,vevt:respiratoryEvents};
    const flags=['vtPulse','leadsOff','probeOff','spo2Bad','nibpFail','pacerSpikes','co2On','artOn','hypo'];
    for(const [key,value] of Object.entries(raw)){
      if(Object.hasOwn(numeric,key)){
        if(!within(value,numeric[key])||(key!=='etco2'&&!isInteger(value)))return null;
      }else if(Object.hasOwn(named,key)){
        if(!named[key].includes(value))return null;
      }else if(flags.includes(key)){
        if(typeof value!=='boolean')return null;
      }else continue;
      scalar[key]=value;
    }
    return scalar;
  }

  function initialVitals(stato={}){
    const scalar=phaseState(stato);
    return scalar?{...initialDefaults,...scalar,drive:scalar.drive??scalar.rr??initialDefaults.rr}:null;
  }

  function validatePhase(source,phaseCount,mode){
    if(!isRecord(source))return null;
    const stato=phaseState(source.stato??{});
    if(!stato)return null;
    const hasDisease=source.diseaseAction!==undefined;
    const hasPhysiology=source.physiologyAction!==undefined;
    if((hasDisease&&hasPhysiology)||((hasDisease||hasPhysiology)&&mode!=='hybrid'))return null;
    const diseaseAction=hasDisease?validateDiseaseAction(source.diseaseAction):null;
    const physiologyAction=hasPhysiology?validatePhysiologyAction(source.physiologyAction):null;
    if((hasDisease&&!diseaseAction)||(hasPhysiology&&!physiologyAction))return null;
    const phase={stato};
    for(const [key,limit] of [['nome',60],['note',1200]]){
      if(source[key]===undefined)continue;
      if(!isText(source[key],limit))return null;
      phase[key]=source[key];
    }
    if(source.mostra!==undefined){
      if(source.mostra!==''&&(typeof source.mostra!=='string'||!/^m[0-9a-f]{24}$/.test(source.mostra)))return null;
      phase.mostra=source.mostra;
    }
    if(source.nibp!==undefined){
      if(typeof source.nibp!=='boolean')return null;
      phase.nibp=source.nibp;
    }
    if(source.trend!==undefined){
      if(!within(source.trend,[0,120]))return null;
      phase.trend=source.trend;
    }
    if(source.dopo!==undefined){
      if(!Array.isArray(source.dopo)||source.dopo.length>8)return null;
      phase.dopo=[];
      for(const branch of source.dopo){
        if(!isRecord(branch)||!isInteger(branch.fase)||branch.fase<0||branch.fase>=phaseCount||
          (branch.label!==undefined&&!isText(branch.label,80))||
          (branch.tipo!==undefined&&!['','ok','ko'].includes(branch.tipo))||
          (branch.intervento!==undefined&&!isText(branch.intervento,24)))return null;
        const {fase,label,tipo,intervento}=branch;
        phase.dopo.push({fase,label:label??'',tipo:tipo??'',intervento:intervento??''});
      }
    }
    if(diseaseAction)phase.diseaseAction=diseaseAction;
    if(physiologyAction)phase.physiologyAction=physiologyAction;
    return phase;
  }

  function validateCase(document){
    if(!isRecord(document))return {ok:false,reason:'invalid-case'};
    const {diseaseScenario,monitor}=document;
    const rawPhases=Array.isArray(document.fasi)?document.fasi:[];
    if(diseaseScenario===undefined){
      return rawPhases.some(phase=>phase?.diseaseAction!==undefined||phase?.physiologyAction!==undefined)
        ?{ok:false,reason:'invalid-action'}:{ok:true,mode:'legacy'};
    }
    if(!only(diseaseScenario,['version','mode','initial','patient'])||diseaseScenario.version!==1||
      !['dynamic','hybrid'].includes(diseaseScenario.mode))return {ok:false,reason:'invalid-scenario'};
    const {mode}=diseaseScenario;
    const raw=diseaseScenario.initial;
    const initial=raw?.profile==='healthy'&&only(raw,['profile'])?{profile:'healthy'}:
      root.SimtactDisease.validateSettings(raw);
    if(!initial)return {ok:false,reason:'invalid-disease'};
    const specification={version:1,mode,initial};
    if(diseaseScenario.patient!==undefined){
      const patient=validatePatient(diseaseScenario.patient);
      if(!patient)return {ok:false,reason:'invalid-patient'};
      specification.patient=patient;
    }
    if(!rawPhases.length||rawPhases.length>maxPhases)return {ok:false,reason:'invalid-phases'};
    const phases=[];
    for(const [index,raw] of rawPhases.entries()){
      const phase=validatePhase(raw,rawPhases.length,mode);
      if(!phase)return {ok:false,reason:'invalid-phase',phase:index};
      phases.push(phase);
    }
    if(mode==='hybrid'){
      const possibleProfiles=[initial,...phases.filter(phase=>phase.physiologyAction?.type==='replace-disease')
        .map(phase=>phase.physiologyAction.config)];
      const pathology=root.SimtactDisease;
      const available=new Set(possibleProfiles.filter(p=>p.profile!=='healthy').flatMap(profile=>pathology.availableInterventions(pathology.initialize(profile)))
        .map(action=>action.type));
      // A later phase may re-open a source after an earlier control action.
      if(possibleProfiles.some(p=>(p.hemorrhageModel===2&&p.progression&&p.bleedingRate!==0)||p.mixedWith==='hemorrhage'))available.add('rebleed');
      const invalid=phases.findIndex(phase=>phase.diseaseAction&&!available.has(phase.diseaseAction.type));
      if(invalid>=0)return {ok:false,reason:'invalid-action',phase:invalid};
    }
    const initialState=initialVitals(phases[0].stato);
    if(initialState.pz!=='ADULTO'||initialState.rhythm!=='sinus'||
      !root.SimtactPhysiology.fitHemodynamicState(initialState))return {ok:false,reason:'unrepresentable',phase:0};
    return {ok:true,mode,specification,phases,initialState,monitor:monitorTypes.includes(monitor)?monitor:'defib'};
  }

  root.SimtactScenario=Object.freeze({validateCase,validatePatient,validateDiseaseAction,validatePhysiologyAction,
    initialVitals,initialTherapy,phaseContext,maxPhases,maxTherapies,vitalLimits});
})(globalThis);
