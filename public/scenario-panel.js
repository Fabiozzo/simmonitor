/* Instructor presentation for the Scenario Engine. Session messages own phase execution. */
(function(root) {
"use strict";

function node(tag,text,className){
 const result=document.createElement(tag);
 if(text!==undefined)result.textContent=text;
 if(className)result.className=className;
 return result;
}

function labelled(title,input){
 const label=node("label",title);
 label.append(input);
 return label;
}

function select(id,options,value,change){
 const input=node("select");
 input.id=id;
 for(const [key,title] of Object.entries(options)){
  const option=node("option",title);
  option.value=key;
  input.append(option);
 }
 input.value=value;
 input.onchange=()=>change(input.value);
 return input;
}

function number(id,value,[min,max],step,change){
 const input=node("input");
 Object.assign(input,{id,type:"number",inputMode:step===1?"numeric":"decimal",min,max,step,value:value??""});
 input.oninput=()=>change(input.value===""?undefined:input.valueAsNumber);
 return input;
}

function setOptional(target,key,value){
 if(value===undefined)delete target[key];
 else target[key]=value;
}

function labels(tr){
 return {
  modes:{legacy:tr("Tradizionale","Traditionell","Traditionnel","Traditional"),
   dynamic:tr("Dinamica","Dynamisch","Dynamique","Dynamic"),hybrid:tr("Ibrida","Hybrid","Hybride","Hybrid")},
  profiles:{hemorrhage:tr("Emorragia","Blutung","Hémorragie","Haemorrhage"),
   sepsis:tr("Shock distributivo (sepsi)","Distributiver Schock (Sepsis)","Choc distributif (sepsis)","Distributive shock (sepsis)"),
   "scape":tr("SCAPE · edema ipertensivo","SCAPE · hypertensives Lungenödem","SCAPE · œdème hypertensif","SCAPE · hypertensive pulmonary oedema"),
  "hf-congestion":tr("Scompenso congestizio","Herzinsuffizienz mit Volumenüberlastung","Insuffisance cardiaque congestive","Congestive heart failure"),
  "lv-shock":tr("Shock cardiogeno con edema","Kardiogener Schock mit Lungenödem","Choc cardiogénique avec œdème","Cardiogenic shock with pulmonary oedema"),
  "pulmonary-edema":tr("Edema polmonare cardiogeno","Kardiogenes Lungenödem","Œdème pulmonaire cardiogénique","Cardiogenic pulmonary oedema"),
  "cardiogenic-left":tr("Shock cardiogeno sinistro","Linksventrikulärer Schock","Choc cardiogénique gauche","Left ventricular shock"),
   "cardiogenic-right":tr("Disfunzione ventricolare destra","Rechtsventrikuläre Dysfunktion","Dysfonction ventriculaire droite","Right ventricular dysfunction"),
   "copd":tr("BPCO riacutizzata","COPD-Exazerbation","Exacerbation de BPCO","COPD exacerbation"),
  "pulmonary-embolism":tr("Embolia polmonare","Lungenembolie","Embolie pulmonaire","Pulmonary embolism"),
   "tension-pneumothorax":tr("Pneumotorace iperteso","Spannungspneumothorax","Pneumothorax sous tension","Tension pneumothorax")},
  severities:{mild:tr("Lieve","Leicht","Légère","Mild"),moderate:tr("Moderata","Mittel","Modérée","Moderate"),
   severe:tr("Severa","Schwer","Sévère","Severe")},
  courses:{stable:tr("Stabilizzata","Stabilisiert","Stable","Stable"),progressive:tr("Progressiva","Fortschreitend","Progressive","Progressive")},
  compensation:{compensated:tr("Compensato","Kompensiert","Compensé","Compensated"),decompensated:tr("Scompensato","Dekompensiert","Décompensé","Decompensated")},
  vitals:{hr:tr("FC (bpm)","HF (bpm)","FC (bpm)","HR (bpm)"),sys:tr("PAS (mmHg)","Systolisch (mmHg)","PAS (mmHg)","SBP (mmHg)"),
   dia:tr("PAD (mmHg)","Diastolisch (mmHg)","PAD (mmHg)","DBP (mmHg)"),
   rr:tr("FR (/min)","AF (/min)","FR (/min)","RR (/min)"),spo2:"SpO₂ (%)",etco2:"EtCO₂ (mmHg)",
   temp10:tr("Temperatura (°C)","Temperatur (°C)","Température (°C)","Temperature (°C)")},
  metabolism:{hemoglobin:tr("Emoglobina (g/dL)","Hämoglobin (g/dL)","Hémoglobine (g/dL)","Haemoglobin (g/dL)"),
   lactate:tr("Lattato (mmol/L)","Laktat (mmol/L)","Lactate (mmol/L)","Lactate (mmol/L)"),
   bicarbonate:tr("Bicarbonato (mmol/L)","Bicarbonat (mmol/L)","Bicarbonate (mmol/L)","Bicarbonate (mmol/L)"),
   paco2:"PaCO₂ (mmHg)"},
  bloodChemistry:{na:"Na⁺",k:"K⁺",cl:"Cl⁻",
   ica:tr("Ca²⁺ ionizzato","Ionisiertes Ca²⁺","Ca²⁺ ionisé","Ionised Ca²⁺"),
   glucose:tr("Glicemia","Glukose","Glycémie","Blood glucose")},
  actions:{"":tr("Nessuna","Keine","Aucune","None"),control:tr("Controlla il sanguinamento","Blutung stillen","Contrôler le saignement","Control bleeding"),
   "control-infection":tr("Controlla la fonte infettiva","Infektionsherd kontrollieren","Contrôler le foyer infectieux","Control infection source"),
   rebleed:tr("Riattiva il sanguinamento","Blutung erneut öffnen","Réactiver le saignement","Resume bleeding"),
   transfuse:tr("Emoderivato simulato","Simuliertes Blutprodukt","Produit sanguin simulé","Simulated blood product"),
   relieve:tr("Rimuovi l’ostruzione","Obstruktion aufheben","Lever l’obstruction","Relieve obstruction"),
   "replace-disease":tr("Cambia patologia","Erkrankung ändern","Changer de pathologie","Change disease"),
   "clear-disease":tr("Rimuovi la patologia","Erkrankung entfernen","Retirer la pathologie","Clear disease"),
   pause:tr("Metti in pausa","Pausieren","Mettre en pause","Pause"),
   override:tr("Imposta vitali temporanei","Vitalwerte vorübergehend setzen","Imposer des constantes temporaires","Temporarily set vitals")}
 };
}

const defaults=()=>({profile:"hemorrhage",severity:"moderate",progression:false,compensation:"compensated",reserve:100,priorMinutes:0});
const vitalBounds={hr:[0,300],sys:[0,300],dia:[0,250],rr:[0,80],spo2:[0,100],etco2:[0,120],temp10:[25,45]};

function profileFields(config,tr,prefix,changed){
 const copy=labels(tr), fields=node("div",undefined,"cc-scenario-fields");
 const autoPea=select(prefix+"AutoPea",{
   manual:tr("Solo manuale","Nur manuell","Manuel uniquement","Manual only"),
   automatic:tr("PEA automatica sperimentale","Experimentelle automatische PEA","AESP automatique expérimentale","Experimental automatic PEA")
 },config.autoPea?"automatic":"manual",value=>{
   if(value==="automatic")config.autoPea=true;
   else delete config.autoPea;
   changed();
 });
 const hemorrhageVersion=select(prefix+"HemorrhageModel",{legacy:tr("Classico","Klassisch","Classique","Classic"),
  advanced:tr("Avanzato (sperimentale)","Erweitert (experimentell)","Avancé (expérimental)","Advanced (experimental)")},
  config.hemorrhageModel===2?"advanced":"legacy",value=>{
   if(value==="advanced")config.hemorrhageModel=2;else delete config.hemorrhageModel;
   changed();
  });
 const hemorrhageField=labelled(tr("Modello emorragico","Blutungsmodell","Modèle hémorragique","Haemorrhage model"),hemorrhageVersion);
 hemorrhageField.hidden=config.profile!=="hemorrhage";
 const septicVersion=select(prefix+"SepsisModel",{legacy:tr("Classico","Klassisch","Classique","Classic"),
  hyperdynamic:tr("V2 · iperdinamico","V2 · hyperdynamisch","V2 · hyperdynamique","V2 · hyperdynamic"),
  vasoplegic:tr("V2 · vasoplegico","V2 · vasoplegisch","V2 · vasoplégique","V2 · vasoplegic"),
  mixed:tr("V2 · misto cardiodepressivo","V2 · gemischt kardiodepressiv","V2 · mixte cardiodepressif","V2 · mixed cardiodepressive")},
  config.sepsisModel===2?config.sepsisPhenotype??"vasoplegic":"legacy",value=>{
   if(value==="legacy"){delete config.sepsisModel;delete config.sepsisPhenotype;}
   else {config.sepsisModel=2;config.sepsisPhenotype=value;}
   updateMixed();updateRefinement();changed();
  });
 const septicField=labelled(tr("Fenotipo settico","Sepsisphänotyp","Phénotype septique","Sepsis phenotype"),septicVersion);
 septicField.hidden=config.profile!=="sepsis";
 const mixedWith=select(prefix+"MixedWith",{"":tr("Nessuno","Keiner","Aucun","None"),
  hemorrhage:copy.profiles.hemorrhage,"cardiogenic-left":copy.profiles["cardiogenic-left"],"pulmonary-embolism":copy.profiles["pulmonary-embolism"]},
  config.mixedWith??"",value=>{if(value){config.mixedWith=value;config.mixedSeverity??="moderate";}else{delete config.mixedWith;delete config.mixedSeverity;}updateMixed();changed();});
 const mixedSeverity=select(prefix+"MixedSeverity",copy.severities,config.mixedSeverity??"moderate",value=>{if(config.mixedWith)config.mixedSeverity=value;changed();});
 const mixedField=labelled(tr("Secondo meccanismo di shock","Zweiter Schockmechanismus","Deuxième mécanisme de choc","Second shock mechanism"),mixedWith);
 const mixedSeverityField=labelled(tr("Gravità del secondo meccanismo","Schweregrad des zweiten Mechanismus","Gravité du deuxième mécanisme","Secondary severity"),mixedSeverity);
 function updateMixed(){
  mixedField.hidden=config.profile!=="sepsis"||config.sepsisModel!==2;
  const lv=Array.from(mixedWith.children).find(option=>option.value==="cardiogenic-left");
  lv.disabled=config.sepsisPhenotype==="mixed";
  if(mixedField.hidden||(lv.disabled&&config.mixedWith==="cardiogenic-left")){
   delete config.mixedWith;delete config.mixedSeverity;mixedWith.value="";
  }
  mixedSeverityField.hidden=mixedField.hidden||!config.mixedWith;
 }
 updateMixed();
 const refinement=select(prefix+"ClinicalRefinement",{baseline:tr("Base A3","Basis A3","Base A3","A3 baseline"),
  candidate:tr("A4 sperimentale","A4 experimentell","A4 expérimental","A4 experimental")},
  config.clinicalRefinement===1?"candidate":"baseline",value=>{
    if(value==="candidate")config.clinicalRefinement=1;else delete config.clinicalRefinement;changed();
  });
 const refinementField=labelled(tr("Revisione fisiologica","Physiologie-Revision","Révision physiologique","Physiology revision"),refinement);
 function updateRefinement(){
   refinementField.hidden=!(config.profile==="copd"||globalThis.SimtactDisease.leftProfile(config.profile)||(config.profile==="sepsis"&&config.sepsisModel===2));
   if(refinementField.hidden){delete config.clinicalRefinement;refinement.value="baseline";}
 }
 updateRefinement();
 const arrest=labelled(tr("Arresto da ipossia","Hypoxischer Kreislaufstillstand","Arrêt hypoxique","Hypoxic arrest"),autoPea);
 arrest.hidden=config.profile!=="copd";
 fields.append(
  labelled(tr("Patologia","Erkrankung","Pathologie","Disease"),select(prefix+"Profile",copy.profiles,config.profile,key=>{
   config.profile=key;
   septicField.hidden=key!=="sepsis";
   if(septicField.hidden){delete config.sepsisModel;delete config.sepsisPhenotype;septicVersion.value="legacy";}updateMixed();updateRefinement();
   hemorrhageField.hidden=key!=="hemorrhage";
   if(hemorrhageField.hidden){delete config.hemorrhageModel;hemorrhageVersion.value="legacy";}
   arrest.hidden=key!=="copd";
   if(arrest.hidden){delete config.autoPea;autoPea.value="manual";}
   changed();
  })),
  labelled(tr("Gravità","Schweregrad","Gravité","Severity"),select(prefix+"Severity",copy.severities,config.severity??"moderate",key=>{config.severity=key;changed();})),
  labelled(tr("Evoluzione spontanea","Spontaner Verlauf","Évolution spontanée","Spontaneous course"),select(prefix+"Progression",copy.courses,config.progression?"progressive":"stable",key=>{config.progression=key==="progressive";changed();}))
 );
 fields.append(arrest,hemorrhageField,septicField,mixedField,mixedSeverityField,refinementField);
 return fields;
}

function prepareEditor(doc,tr,rebuild,initialPhase){
 const copy=labels(tr), panel=node("section",undefined,"cc-scenario-editor");
 const modeValue=doc.diseaseScenario?.mode??"legacy";
 const mode=select("edScenarioMode",copy.modes,modeValue,value=>{
  if(value==="legacy"){
   delete doc.diseaseScenario;
   for(const phase of doc.fasi){delete phase.diseaseAction;delete phase.physiologyAction;}
  }else{
   doc.diseaseScenario={...doc.diseaseScenario,version:1,mode:value,initial:doc.diseaseScenario?.initial??defaults()};
   if(value==="dynamic")for(const phase of doc.fasi){delete phase.diseaseAction;delete phase.physiologyAction;}
   if(!doc.fasi.length)doc.fasi.push(initialPhase());
  }
  rebuild();
  document.getElementById("edScenarioMode")?.focus({preventScroll:true});
 });
 panel.append(labelled(tr("Modalità dello scenario","Szenariomodus","Mode du scénario","Scenario mode"),mode));
 if(modeValue==="legacy")return panel;
 const specification=doc.diseaseScenario, config=specification.initial??(specification.initial=defaults());
 const summary=node("p",undefined,"note");
 const update=()=>{
  if(oxygenField)oxygenField.hidden=config.profile!=="copd";
  if(strengthField)strengthField.hidden=config.profile!=="copd";
  if(config.profile!=="hemorrhage")delete config.bleedingRate;
   if(rateField)rateField.hidden=config.profile!=="hemorrhage"||!config.progression;
  summary.textContent=[copy.profiles[config.profile],copy.severities[config.severity??"moderate"],
   copy.courses[config.progression?"progressive":"stable"]].filter(Boolean).join(" · ");
 };
 let rateField,strengthField,oxygenField;
 const healthy=config.profile==="healthy";
 if(healthy)panel.append(node("p",tr(
  "Adulto sano a riposo. Lascia vuoti SpO₂, EtCO₂ e PaCO₂ per calcolare i gas iniziali in equilibrio.",
  "Gesunder Erwachsener in Ruhe. SpO₂, EtCO₂ und PaCO₂ leer lassen, um die Blutgase im Gleichgewicht zu berechnen.",
  "Adulte sain au repos. Laisser SpO₂, EtCO₂ et PaCO₂ vides pour calculer les gaz initiaux à l’équilibre.",
  "Healthy adult at rest. Leave SpO₂, EtCO₂ and PaCO₂ blank to calculate initial gases at equilibrium."),"note"));
 else panel.append(profileFields(config,tr,"edScenario",update),summary);
 update();
 const expanded=node("details",undefined,"cc-scenario-advanced");
 expanded.append(node("summary",tr("Configurazione avanzata del paziente","Erweiterte Patienteneinstellungen","Configuration avancée du patient","Advanced patient setup")));
 const history=node("p",tr("La durata pregressa modifica la patologia. Imposta i valori metabolici iniziali per rappresentare alterazioni già presenti.",
  "Die Vordauer verändert die Erkrankung. Stellen Sie metabolische Ausgangswerte für bestehende Störungen ein.",
  "La durée préalable modifie la pathologie. Réglez les valeurs métaboliques initiales pour représenter les troubles préexistants.",
  "Prior duration changes the disease. Set initial metabolic values to represent existing disturbances."),"note");
 const reserve=node("div",undefined,"cc-scenario-fields");
 reserve.append(
  labelled(tr("Durata pregressa (min)","Vordauer (min)","Durée préalable (min)","Prior duration (min)"),
   number("edScenarioPrior",config.priorMinutes??0,[0,1440],1,value=>setOptional(config,"priorMinutes",value))),
  labelled(tr("Riserva compensatoria (%)","Kompensationsreserve (%)","Réserve compensatoire (%)","Compensatory reserve (%)"),
   number("edScenarioReserve",config.reserve??100,[0,100],1,value=>setOptional(config,"reserve",value))),
  labelled(tr("Compenso iniziale","Ausgangskompensation","Compensation initiale","Initial compensation"),
   select("edScenarioCompensation",copy.compensation,config.compensation??"compensated",value=>{config.compensation=value;}))
 );
 rateField=labelled(tr("Perdita di sangue (% volemia/min)","Blutverlust (% Blutvolumen/min)","Perte de sang (% volémie/min)","Blood loss (% blood volume/min)"),
  number("edScenarioBleedingRate",config.bleedingRate===undefined?undefined:config.bleedingRate*100,[0,8],"any",
   value=>setOptional(config,"bleedingRate",value===undefined?undefined:value/100)));
 reserve.append(rateField);update();
 if(!healthy)expanded.append(history,reserve);
 const patient=specification.patient??(specification.patient={});
 const first=doc.fasi[0];
 if(first){
  const vitals=node("div",undefined,"cc-scenario-fields");
  for(const [key,title] of Object.entries(copy.vitals)){
   const temperature=key==="temp10";
   const divisor=temperature?10:1;
   vitals.append(labelled(title,number("edScenarioInitial-"+key,first.stato[key]===undefined?undefined:first.stato[key]/divisor,
    vitalBounds[key],temperature?0.1:1,value=>setOptional(first.stato,key,value===undefined?undefined:Math.round(value*divisor)))));
  }
  expanded.append(node("h4",tr("Vitali iniziali","Ausgangsvitalwerte","Constantes initiales","Initial vitals")),vitals);
 }
 const metabolic=patient.metabolism??(patient.metabolism={});
 const metabolicFields=node("div",undefined,"cc-scenario-fields");
 for(const [key,title] of Object.entries(copy.metabolism)){
  const [min,max]=root.SimtactMetabolism.limits[key];
  const gas=key==="paco2"?root.SimtactDiagnosticReports:null;
  const unit=gas?.pressureUnit()??"mmHg",factor=gas?.pressureValue(1,unit)??1;
  const display=value=>value==null?undefined:factor===1?value:Number((value*factor).toFixed(3));
  metabolicFields.append(labelled(title.replace("mmHg",unit),number("edScenarioMetabolism-"+key,
   display(metabolic[key]),[display(min),display(max)],"any",
   value=>setOptional(metabolic,key,value===undefined?undefined:Math.max(min,Math.min(max,value/factor))))));
 }
 expanded.append(node("h4",tr("Condizioni metaboliche","Stoffwechsellage","État métabolique","Metabolic conditions")),metabolicFields);
 const chemistryFields=node("div",undefined,"cc-scenario-fields");
 const chemistryHelp=node("p",tr(
  "I campi vuoti usano i valori basali standard. I valori iniziali restano impostati durante lo scenario.",
  "Leere Felder verwenden die Standard-Ausgangswerte. Die Ausgangswerte bleiben im Szenario eingestellt.",
  "Les champs vides utilisent les valeurs de départ standard. Les valeurs initiales restent définies pendant le scénario.",
  "Empty fields use the standard baseline values. The baseline values stay set throughout the scenario."),"note");
 chemistryHelp.id="edScenarioBloodChemistryHelp";
 const {bloodChemistryDefaults,bloodChemistryLimits}=root.SimtactMetabolism;
 const decimal=new Intl.NumberFormat(document.documentElement.lang||undefined,{maximumFractionDigits:2});
 for(const [key,title] of Object.entries(copy.bloodChemistry)){
  const input=number("edScenarioMetabolism-"+key,metabolic[key],bloodChemistryLimits[key],"any",
   value=>setOptional(metabolic,key,input.validity.badInput?NaN:value));
  input.placeholder=decimal.format(bloodChemistryDefaults[key]);
  input.setAttribute("aria-describedby",chemistryHelp.id);
  chemistryFields.append(labelled(title+" (mmol/L)",input));
 }
 expanded.append(node("h4",tr("Elettroliti e glicemia basali","Elektrolyte und Glukose zu Beginn",
  "Électrolytes et glycémie de départ","Baseline electrolytes and glucose")),chemistryHelp,chemistryFields);
 const respiration=patient.respiration??(patient.respiration={});
 const respiratoryFields=node("div",undefined,"cc-scenario-fields");
 respiratoryFields.append(
  labelled("FiO₂ (%)",number("edScenarioFiO2",respiration.fio2===undefined?undefined:respiration.fio2*100,[21,100],1,
   value=>setOptional(respiration,"fio2",value===undefined?undefined:value/100))),
  labelled(tr("Riserva respiratoria (%)","Atemreserve (%)","Réserve respiratoire (%)","Respiratory reserve (%)"),
   number("edScenarioRespiratoryReserve",respiration.respiratoryReserve===undefined?undefined:respiration.respiratoryReserve*100,[0,100],1,
   value=>setOptional(respiration,"respiratoryReserve",value===undefined?undefined:value/100)))
 );
 strengthField=labelled(tr("Forza inspiratoria relativa (%)","Relative Inspirationskraft (%)",
  "Force inspiratoire relative (%)","Relative inspiratory strength (%)"),
  number("edScenarioInspiratoryStrength",respiration.inspiratoryStrength===undefined?undefined:
   Math.round(respiration.inspiratoryStrength*100),[30,100],1,
   value=>setOptional(respiration,"inspiratoryStrength",value===undefined?undefined:value/100)));
 strengthField.hidden=config.profile!=="copd";
 oxygenField=labelled(tr("Sensibilità all’ossigeno sperimentale (0–100, vuoto = disattivata)",
  "Experimentelle O₂-Empfindlichkeit (0–100, leer = aus)",
  "Sensibilité expérimentale à l’O₂ (0–100, vide = désactivée)",
  "Experimental oxygen sensitivity (0–100, blank = off)"),
  number("edScenarioOxygenSensitivity",respiration.oxygenSensitivity===undefined?undefined:
   Math.round(respiration.oxygenSensitivity*100),[0,100],1,
   value=>setOptional(respiration,"oxygenSensitivity",value===undefined?undefined:value/100)));
 oxygenField.hidden=config.profile!=="copd";
 respiratoryFields.append(strengthField,oxygenField);
 for(const [key,title] of [
  ["variability",tr("Variabilità cardiorespiratoria","Kardiorespiratorische Variabilität","Variabilité cardiorespiratoire","Cardiorespiratory variability")],
  ["airwayObstructed",tr("Vie aeree ostruite","Verlegte Atemwege","Voies aériennes obstruées","Obstructed airway")],
  ["bagging",tr("Ventilazione manuale attiva","Manuelle Beatmung aktiv","Ventilation manuelle active","Manual ventilation active")]
 ]){
  const input=node("input");
  Object.assign(input,{id:"edScenarioResp-"+key,type:"checkbox",checked:respiration[key]===true});
  input.onchange=()=>{respiration[key]=input.checked;};
  respiratoryFields.append(labelled(title,input));
 }
 expanded.append(node("h4",tr("Respirazione iniziale","Ausgangsatmung","Respiration initiale","Initial breathing")),respiratoryFields);
 expanded.append(therapyFields(patient,tr));
 panel.append(expanded);
 return panel;
}

function therapyFields(patient,tr){
 const section=node("section",undefined,"cc-scenario-initial-therapies");
 const therapies=patient.therapies??(patient.therapies=[]);
 const catalog=root.SimtactPharmacology.catalog;
 const drugLabels=Object.fromEntries(Object.keys(catalog).map(key=>[key,key]));
 drugLabels.furosemide=tr("Furosemide","Furosemid","Furosémide","Furosemide");
 drugLabels.nitroglycerin=tr("Nitroglicerina","Nitroglycerin","Trinitrine","Nitroglycerin");
 const add=node("button",tr("Aggiungi terapia","Therapie hinzufügen","Ajouter une thérapie","Add therapy"),"btn");
 add.type="button";
 function render(){
  const fields=node("div",undefined,"cc-scenario-fields");
  fields.append(labelled(tr("Peso per la terapia (kg)","Gewicht für die Therapie (kg)","Poids pour la thérapie (kg)","Therapy weight (kg)"),
   number("edScenarioWeight",patient.weight,[2,350],"any",value=>setOptional(patient,"weight",value))));
  fields.append(labelled(tr("Riserva renale (% · vuoto = automatica alla prima furosemide)",
    "Nierenreserve (% · leer = automatisch ab erster Furosemidgabe)",
    "Réserve rénale (% · vide = automatique dès le premier furosémide)",
    "Renal reserve (% · blank = automatic on first furosemide)"),
   number("edScenarioRenal",patient.renalReserve,[0,100],1,value=>setOptional(patient,"renalReserve",value))));
  for(let i=0;i<therapies.length;i++){
   const item=therapies[i], prefix="edScenarioTherapy"+i;
   const row=node("div",undefined,"cc-scenario-fields cc-scenario-therapy");
   const selected=catalog[item.drug];
   const units=(item.type==="start"?selected?.rateUnits:selected?.bolusUnits)??[];
   const redraw=()=>{render();document.getElementById(prefix+"Drug")?.focus({preventScroll:true});};
   row.append(labelled(tr("Farmaco o fluido","Arzneimittel oder Flüssigkeit","Médicament ou soluté","Drug or fluid"),
    select(prefix+"Drug",{"":tr("Scegli","Auswählen","Choisir","Choose"),...drugLabels},item.drug??"",value=>{
     item.drug=value;delete item.unit;
     item.type=catalog[value]?.bolusUnits.length===0?"start":"dose";
     if(!catalog[value]?.routes.includes(item.route))item.route="iv";
     redraw();
    })),
    labelled(tr("Somministrazione","Verabreichung","Administration","Administration"),
    select(prefix+"Type",selected?.bolusUnits.length===0?{start:tr("Infusione","Infusion","Perfusion","Infusion")}:
     selected?.rateUnits.length?{dose:tr("Bolo","Bolus","Bolus","Bolus"),start:tr("Infusione","Infusion","Perfusion","Infusion")}:
     {dose:tr("Bolo","Bolus","Bolus","Bolus")},item.type,value=>{item.type=value;delete item.unit;redraw();})),
    labelled(tr("Quantità o velocità","Menge oder Rate","Quantité ou débit","Amount or rate"),
     number(prefix+"Amount",item.dose,[0,root.SimtactPharmacology.limits.maxAmount],"any",value=>setOptional(item,"dose",value))),
    labelled(tr("Unità","Einheit","Unité","Unit"),
     select(prefix+"Unit",{"":tr("Scegli","Auswählen","Choisir","Choose"),...Object.fromEntries(units.map(unit=>[unit,unit]))},item.unit??"",value=>{item.unit=value;})),
    labelled(tr("Via","Zugang","Voie","Route"),select(prefix+"Route",Object.fromEntries((selected?.routes??["iv","io"]).map(key=>[key,key.toUpperCase()])),item.route,value=>{item.route=value;}))
   );
   const remove=node("button",tr("Rimuovi terapia","Therapie entfernen","Retirer la thérapie","Remove therapy"),"btn");
   remove.type="button";
   remove.onclick=()=>{therapies.splice(i,1);render();add.focus();};
   row.append(remove);fields.append(row);
  }
  add.disabled=therapies.length>=root.SimtactScenario.maxTherapies;
  section.replaceChildren(node("h4",tr("Terapie iniziali","Ausgangstherapien","Thérapies initiales","Initial therapies")),fields,add);
 }
 add.onclick=()=>{therapies.push({type:"dose",route:"iv"});render();document.getElementById("edScenarioTherapy"+(therapies.length-1)+"Drug")?.focus();};
 render();
 return section;
}

function phaseEditor(doc,index,tr){
 const phase=doc.fasi[index], copy=labels(tr), panel=node("div",undefined,"cc-scenario-phase");
 if(doc.diseaseScenario?.mode!=="hybrid")return panel;
 const render=()=>{
  const action=phase.diseaseAction??phase.physiologyAction;
  const id="edScenarioPhaseAction"+index;
  const selectAction=select(id,copy.actions,action?.type??"",value=>{
   delete phase.diseaseAction;
   delete phase.physiologyAction;
   if(value==="transfuse")phase.diseaseAction={type:value,product:"rbc",ml:300,id:"phase-blood-"+index};
   else if(value==="control"||value==="relieve"||value==="rebleed"||value==="control-infection")phase.diseaseAction={type:value};
   else if(value==="replace-disease")phase.physiologyAction={type:value,config:doc.diseaseScenario.initial.profile==="healthy"?defaults():{...doc.diseaseScenario.initial}};
   else if(value==="override")phase.physiologyAction={type:value,seconds:30,values:{}};
   else if(value)phase.physiologyAction={type:value};
   render();
   document.getElementById(id)?.focus({preventScroll:true});
  });
  panel.replaceChildren(labelled(tr("Azione all’ingresso in fase","Aktion beim Phasenwechsel","Action à l’entrée dans la phase","Action on phase entry"),selectAction));
  if(action?.type==="replace-disease"){
   panel.append(profileFields(action.config,tr,id,()=>{if(action.config.profile!=="hemorrhage")delete action.config.bleedingRate;}));
  }
  if(action?.type==="transfuse"){
   panel.append(labelled(tr("Prodotto","Produkt","Produit","Product"),
    select(id+"Product",{rbc:tr("Concentrato eritrocitario","Erythrozytenkonzentrat","Concentré érythrocytaire","Packed red cells"),
     plasma:tr("Plasma","Plasma","Plasma","Plasma"),"whole-blood":tr("Sangue intero","Vollblut","Sang total","Whole blood")},
     action.product,value=>{action.product=value;})),
    labelled(tr("Volume simulato (mL)","Simuliertes Volumen (mL)","Volume simulé (mL)","Simulated volume (mL)"),
     number(id+"Volume",action.ml,[1,1500],1,value=>setOptional(action,"ml",value))));
  }
  if(action?.type==="relieve"){
   panel.append(labelled(tr("Ostruzione residua (%)","Verbleibende Obstruktion (%)","Obstruction résiduelle (%)","Remaining obstruction (%)"),
    number(id+"Remaining",action.remaining===undefined?0:action.remaining*100,[0,99],1,
     value=>setOptional(action,"remaining",value===undefined?undefined:value/100))));
  }
  if(action?.type==="override"){
   const fields=node("div",undefined,"cc-scenario-fields");
   fields.append(labelled(tr("Durata simulata (s)","Simulierte Dauer (s)","Durée simulée (s)","Simulated duration (s)"),
    number(id+"Seconds",action.seconds??30,[1,300],1,value=>setOptional(action,"seconds",value))));
   for(const key of ["hr","sys","dia","rr","spo2","etco2"]){
    fields.append(labelled(copy.vitals[key],number(id+"-"+key,action.values[key],vitalBounds[key],1,
     value=>setOptional(action.values,key,value))));
   }
   panel.append(fields);
  }
 };
 render();
 return panel;
}

function feedback(tr,reason,phase){
 const reasons={
  "history-capacity":tr("Registro pieno. Esporta e rimuovi una prova conclusa in Debriefing.","Verlauf voll. Exportiere und entferne eine abgeschlossene Übung im Debriefing.",
   "Historique plein. Exportez puis retirez un exercice terminé dans le débriefing.","History is full. Export and remove a completed exercise in Debriefing."),
  unrepresentable:tr("Modifica i vitali iniziali. Prova con ritmo sinusale, FC 75 e PA 117/75.",
   "Passe die Ausgangsvitalwerte an. Versuche Sinusrhythmus, HF 75 und Blutdruck 117/75.",
   "Modifiez les constantes initiales. Essayez un rythme sinusal, une FC de 75 et une PA de 117/75.",
   "Adjust the initial vitals. Try sinus rhythm, HR 75 and BP 117/75."),
  stale:tr("Lo scenario è cambiato. Controlla la fase e riprova.","Das Szenario hat sich geändert. Prüfe die Phase und versuche es erneut.",
   "Le scénario a changé. Vérifiez la phase et réessayez.","The scenario changed. Check the phase and try again."),
  unavailable:tr("Comando indisponibile nello stato attuale.","Befehl in diesem Zustand nicht verfügbar.",
   "Commande indisponible dans cet état.","Command unavailable in the current state."),
  active:tr("Concludi prima lo scenario attivo.","Beende zuerst das laufende Szenario.",
   "Terminez d’abord le scénario en cours.","End the current scenario first."),
  "not-found":tr("Il caso non è nel catalogo. Salvalo e riprova.","Der Fall ist nicht im Katalog. Speichere ihn und versuche es erneut.",
   "Le cas est absent du catalogue. Enregistrez-le et réessayez.","The case is missing from the library. Save it and try again."),
  "invalid-patient":tr("Verifica i valori iniziali e completa unità e quantità delle terapie inserite.",
   "Prüfe die Ausgangswerte und vervollständige Einheiten und Mengen der erfassten Therapien.",
   "Vérifiez les valeurs initiales et complétez les unités et quantités des thérapies saisies.",
   "Check initial values and complete amount and unit for each listed therapy."),
  "invalid-phases":tr("Aggiungi almeno una fase.","Füge mindestens eine Phase hinzu.",
   "Ajoutez au moins une phase.","Add at least one phase."),
  "invalid-phase":tr("Verifica l’azione, i valori e il collegamento al prossimo passaggio.",
   "Prüfe Aktion, Werte und Verknüpfung zur nächsten Phase.",
   "Vérifiez l’action, les valeurs et le lien vers la phase suivante.",
   "Check the action, its values and the branch destination."),
  offline:tr("Connessione necessaria.","Verbindung erforderlich.","Connexion requise.","Connection required.")
 };
 const invalid=tr("Verifica l’impostazione dello scenario e i valori indicati.", "Prüfe die Szenarioeinstellungen und Eingabewerte.",
  "Vérifiez la configuration du scénario et les valeurs saisies.","Check the scenario settings and entered values.");
 return (Number.isInteger(phase)?tr("Fase","Phase","Phase","Phase")+" "+(phase+1)+" · ":"")+(reasons[reason]??invalid);
}

function live(regia,tr,openManual){
 const copy=labels(tr), panel=node("section",undefined,"cc-scenario-live");
 panel.id="ccScenarioRun";
 const authority=node("strong",undefined,"cc-scenario-authority");
 authority.setAttribute("role","status");
 const hint=node("p",undefined,"note");
 const actions=node("div",undefined,"cc-scenario-buttons");
 const status=node("p",undefined,"note"), effect=node("p",undefined,"note");
 status.setAttribute("role","status");
 const choices={
  pause:tr("Pausa","Pause","Pause","Pause"),resume:tr("Riprendi fisiologia","Physiologie fortsetzen","Reprendre la physiologie","Resume physiology"),
  manual:tr("Passa al manuale","Manuell steuern","Passer en manuel","Take manual control"),
  repeat:tr("Ripeti fase","Phase wiederholen","Répéter la phase","Repeat phase"),
  restart:tr("Riavvia caso","Fall neu starten","Redémarrer le cas","Restart case"),
  end:tr("Concludi caso","Fall beenden","Terminer le cas","End case")
 };
 let pending=null,confirmation=null;
 const buttons=Object.fromEntries(Object.entries(choices).map(([key,title])=>{
  const item=node("button",title,"btn");
  item.type="button";item.dataset.scenarioAction=key;
  item.onclick=()=>{
   if(key==="restart"&&confirmation!==regia.s.scenario?.generation){
    confirmation=regia.s.scenario?.generation;
    status.textContent=tr("Tocca di nuovo per ricominciare con il paziente iniziale, le terapie e gli esami del caso.",
     "Erneut antippen, um den Fall mit Ausgangspatient, Ausgangstherapien und Befunden neu zu starten.",
     "Touchez de nouveau pour repartir du patient initial, de ses thérapies et des examens du cas.",
     "Tap again to restart with the initial patient, therapies and tests.");
    return;
   }
   execute(key,{},key==="manual"?openManual:undefined);
  };
  actions.append(item);
  return [key,item];
 }));
 panel.append(authority,hint,actions,effect,status);
 function inform(value){
  status.textContent=value;
  if(value&&(!regia.s.scenario||panel.closest("[hidden]")))regia.toast(value);
 }
 function execute(type,fields={},after){
  if(pending)return false;
  confirmation=null;
  const current=regia.s.scenario, id=root.crypto?.randomUUID?.();
  const expectation=current?{generation:current.generation,phaseRevision:current.phaseRevision}:{};
  const audience=["phase","repeat","restart","start"].includes(type)?{audience:regia.mTarget??"tutti"}:{};
  if(!id||!Sync.command("scenario",{type,id,...expectation,...audience,...fields})){
   inform(feedback(tr,"offline"));
   return false;
  }
  pending={id,ws:Sync.ws,after};
  status.textContent="";
  sync();
  return true;
 }
 Sync.onScenarioResult=(reply,accepted)=>{
  if(!pending||pending.id!==reply?.id)return;
  const {after}=pending;
  pending=null;
  if(!accepted)inform(feedback(tr,reply.reason,reply.phase));
  else{status.textContent="";after?.();}
  sync();
 };
 function sync(){
  const state=regia.s, current=state.scenario;
  if(pending&&(!Sync.wsOk||Sync.ws!==pending.ws))pending=null;
  panel.hidden=!current;
  if(!current)return;
  const stage=!Sync.wsOk?"offline":current.status==="running"&&current.override?"override":current.status;
  const name={
   offline:tr("Riconnetti la regia per usare i comandi del caso.","Verbinde die Regie erneut, um den Fall zu steuern.","Reconnectez la régie pour piloter le scénario.","Reconnect the instructor console to control the scenario."),
   running:copy.modes[current.mode]+" · "+tr("Fisiologia attiva","Physiologie aktiv","Physiologie active","Physiology active"),
   paused:tr("Fisiologia in pausa","Physiologie pausiert","Physiologie en pause","Physiology paused"),
   manual:tr("Controllo manuale","Manuelle Steuerung","Contrôle manuel","Manual control"),
   override:tr("Vitali manuali temporanei","Vorübergehend manuelle Vitalwerte","Constantes manuelles temporaires","Temporary manual vitals")
  }[stage];
  if(authority.textContent!==name)authority.textContent=name??"";
  const explanations={
   paused:tr("Il tempo simulato è fermo. Riprendi per continuare.","Die Simulationszeit steht. Setze sie fort, um weiterzumachen.",
    "Le temps simulé est arrêté. Reprenez pour continuer.","Simulated time is stopped. Resume to continue."),
   manual:tr("I comandi manuali hanno la precedenza finché riprendi la fisiologia.",
    "Manuelle Eingaben gelten, bis du die Physiologie fortsetzt.",
    "Les commandes manuelles priment jusqu’à la reprise de la physiologie.","Manual controls take priority until physiology resumes.")
  };
  const explanation=explanations[stage]??"";
  if(hint.textContent!==explanation)hint.textContent=explanation;
  const last=current?.lastAction;
  const label=last?copy.actions[last.type]??"":null;
  const result=!label?"":last.result==="applied"
   ?tr("Azione applicata","Aktion angewendet","Action appliquée","Action applied")
   :tr("Azione non disponibile","Aktion nicht verfügbar","Action indisponible","Action unavailable");
  const effectText=result?result+" · "+label:"";
  if(effect.textContent!==effectText)effect.textContent=effectText;
  actions.hidden=stage==="offline";
  for(const item of Object.values(buttons))item.disabled=!!pending||!Sync.wsOk;
  buttons.pause.hidden=stage==="paused"||stage==="manual";
  buttons.resume.hidden=stage!=="paused"&&stage!=="manual";
  buttons.manual.hidden=stage==="manual";
 }
 return {el:panel,execute,sync};
}

root.SimtactScenarioPanel=Object.freeze({prepareEditor,phaseEditor,feedback,live});
})(globalThis);
