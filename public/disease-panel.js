/* Instructor controls for the authoritative disease profile. */
(function(root) {
"use strict";

function node(tag,text,className) {
 const element=document.createElement(tag);
 if(text!==undefined)element.textContent=text;
 if(className)element.className=className;
 return element;
}

function field(text,input) {
 const label=node("label",text);
 label.append(input);
 return label;
}

function select(id,options,initial) {
 const input=node("select");
 input.id=id;
 for(const [value,text] of Object.entries(options)){
  const option=node("option",text);
  option.value=value;
  input.append(option);
 }
 input.value=initial;
 return input;
}

function number(id,min,max,initial,step=1) {
 const input=node("input");
 Object.assign(input,{id,type:"number",min,max,step,value:initial,inputMode:step===1?"numeric":"decimal",required:true});
 return input;
}

function button(text,action,style="btn") {
 const element=node("button",text,style);
 element.type="button";
 element.dataset.diseaseAction=action;
 return element;
}

function updateText(element,text) {
 if(element.textContent!==text)element.textContent=text;
}

function create(regia,tr,manual,onResume) {
 const profiles={
  hemorrhage:tr("Emorragia","Blutung","Hémorragie","Haemorrhage"),
  sepsis:tr("Shock distributivo (sepsi)","Distributiver Schock (Sepsis)","Choc distributif (sepsis)","Distributive shock (sepsis)"),
  "scape":tr("SCAPE · edema ipertensivo","SCAPE · hypertensives Lungenödem","SCAPE · œdème hypertensif","SCAPE · hypertensive pulmonary oedema"),
  "hf-congestion":tr("Scompenso congestizio","Herzinsuffizienz mit Volumenüberlastung","Insuffisance cardiaque congestive","Congestive heart failure"),
  "lv-shock":tr("Shock cardiogeno con edema","Kardiogener Schock mit Lungenödem","Choc cardiogénique avec œdème","Cardiogenic shock with pulmonary oedema"),
  "pulmonary-edema":tr("Edema polmonare cardiogeno","Kardiogenes Lungenödem","Œdème pulmonaire cardiogénique","Cardiogenic pulmonary oedema"),
  "cardiogenic-left":tr("Shock cardiogeno sinistro","Linksventrikulärer Schock","Choc cardiogénique gauche","Left ventricular shock"),
  "cardiogenic-right":tr("Shock cardiogeno destro","Rechtsventrikulärer Schock","Choc cardiogénique droit","Right ventricular shock"),
  "copd":tr("BPCO riacutizzata","COPD-Exazerbation","Exacerbation de BPCO","COPD exacerbation"),
  "pulmonary-embolism":tr("Embolia polmonare","Lungenembolie","Embolie pulmonaire","Pulmonary embolism"),
  "tension-pneumothorax":tr("Pneumotorace iperteso","Spannungspneumothorax","Pneumothorax sous tension","Tension pneumothorax")
 };
 const severities={
  mild:tr("Lieve","Leicht","Légère","Mild"),
  moderate:tr("Moderata","Mittel","Modérée","Moderate"),
  severe:tr("Severa","Schwer","Sévère","Severe")
 };
 const compensation={
  compensated:tr("Compensato","Kompensiert","Compensé","Compensated"),
  decompensated:tr("Scompensato","Dekompensiert","Décompensé","Decompensated")
 };
 const copy={
  heading:tr("Patologie","Krankheitsprofile","Pathologies","Disease profiles"),
  stable:tr("Stabile","Stabil","Stable","Stable"),
  progressive:tr("Progressiva","Fortschreitend","Progressive","Progressive"),
  running:tr("Fisiologia attiva","Physiologie aktiv","Physiologie active","Physiology active"),
  paused:tr("Fisiologia in pausa","Physiologie pausiert","Physiologie en pause","Physiology paused"),
  manual:tr("Controllo manuale","Manuelle Steuerung","Contrôle manuel","Manual control"),
  offline:tr("Connessione necessaria","Verbindung erforderlich","Connexion requise","Connection required"),
  causal:tr("Azioni sulla causa","Ursächliche Maßnahmen","Actions sur la cause","Actions on the cause"),
  controlled:tr("Sanguinamento inattivo","Blutung inaktiv","Saignement inactif","Bleeding inactive"),
  relieved:tr("Causa ostruttiva rimossa","Obstruktion aufgehoben","Cause obstructive levée","Obstruction relieved"),
  settings:tr("Impostazioni avanzate","Erweiterte Einstellungen","Réglages avancés","Advanced settings"),
  working:tr("Comando in corso…","Befehl wird ausgeführt…","Commande en cours…","Sending command…"),
  accepted:tr("Comando applicato.","Befehl angewendet.","Commande appliquée.","Command applied."),
  invalid:tr("Impostazioni non valide.","Ungültige Einstellungen.","Réglages invalides.","Invalid settings."),
  stale:tr("La sessione è cambiata. Verifica lo stato e riprova.","Die Sitzung hat sich geändert. Status prüfen und erneut versuchen.","La session a changé. Vérifiez son état et réessayez.","The session changed. Check its state and try again."),
  unavailable:tr("Comando non disponibile nello stato attuale.","Befehl im aktuellen Zustand nicht verfügbar.","Commande indisponible dans cet état.","Command unavailable in the current state."),
  unrepresentable:tr("La fisiologia non può partire dai parametri correnti.","Die Physiologie kann mit den aktuellen Werten nicht starten.","La physiologie ne peut pas démarrer avec les valeurs actuelles.","Physiology cannot start from the current values."),
  active:tr("È già attivo un profilo.","Ein Profil ist bereits aktiv.","Un profil est déjà actif.","A profile is already active.")
 };

 const panel=node("details",undefined,"cc-panel cc-disease");
 panel.id="ccDisease";
 const heading=node("summary",copy.heading);
 const feedback=node("p",undefined,"note cc-disease-feedback");
 feedback.setAttribute("role","status");
 panel.append(heading);

 const form=node("form");
 const profile=select("ccDiseaseProfile",{"":tr("Scegli una patologia","Profil auswählen","Choisir une pathologie","Choose a profile"),...profiles},"");
 profile.required=true;
 const severity=select("ccDiseaseSeverity",severities,"moderate");
 const progression=select("ccDiseaseProgression",{stable:copy.stable,progressive:copy.progressive},"stable");
 const opening=node("fieldset",undefined,"cc-disease-fields");
 opening.append(field(tr("Patologia","Krankheitsprofil","Pathologie","Profile"),profile),
  field(tr("Gravità","Schweregrad","Gravité","Severity"),severity),
  field(tr("Evoluzione spontanea","Spontaner Verlauf","Évolution spontanée","Spontaneous course"),progression));
 const advanced=node("details",undefined,"cc-disease-advanced");
 const advancedFields=node("div",undefined,"cc-disease-fields");
 const prior=number("ccDiseasePriorMinutes",0,1440,0);
 const reserve=number("ccDiseaseReserve",0,100,100);
 const compensationMode=select("ccDiseaseCompensation",compensation,"compensated");
 const version=select("ccDiseaseHemorrhageModel",{legacy:tr("Classico","Klassisch","Classique","Classic"),
  advanced:tr("Avanzato (sperimentale)","Erweitert (experimentell)","Avancé (expérimental)","Advanced (experimental)")},"legacy");
 const versionField=field(tr("Modello emorragico","Blutungsmodell","Modèle hémorragique","Haemorrhage model"),version);
 const septicVersion=select("ccDiseaseSepsisModel",{legacy:tr("Classico","Klassisch","Classique","Classic"),
  hyperdynamic:tr("V2 · iperdinamico","V2 · hyperdynamisch","V2 · hyperdynamique","V2 · hyperdynamic"),
  vasoplegic:tr("V2 · vasoplegico","V2 · vasoplegisch","V2 · vasoplégique","V2 · vasoplegic"),
  mixed:tr("V2 · misto cardiodepressivo","V2 · gemischt kardiodepressiv","V2 · mixte cardiodepressif","V2 · mixed cardiodepressive")},"legacy");
 const septicField=field(tr("Fenotipo settico","Sepsisphänotyp","Phénotype septique","Sepsis phenotype"),septicVersion);
 const mixedWith=select("ccDiseaseMixedWith",{"":tr("Nessuno","Keiner","Aucun","None"),
  hemorrhage:profiles.hemorrhage,"cardiogenic-left":profiles["cardiogenic-left"],"pulmonary-embolism":profiles["pulmonary-embolism"]},"");
 const mixedSeverity=select("ccDiseaseMixedSeverity",severities,"moderate");
 const mixedField=field(tr("Secondo meccanismo di shock","Zweiter Schockmechanismus","Deuxième mécanisme de choc","Second shock mechanism"),mixedWith);
 const mixedSeverityField=field(tr("Gravità del secondo meccanismo","Schweregrad des zweiten Mechanismus","Gravité du deuxième mécanisme","Secondary severity"),mixedSeverity);
 const refinement=select("ccDiseaseClinicalRefinement",{baseline:tr("Base A3","Basis A3","Base A3","A3 baseline"),
  candidate:tr("A4 sperimentale","A4 experimentell","A4 expérimental","A4 experimental")},"baseline");
 const refinementField=field(tr("Revisione fisiologica","Physiologie-Revision","Révision physiologique","Physiology revision"),refinement);
 const rate=number("ccDiseaseBleedingRate",0,8,1,0.1);
 const rateField=field(tr("Perdita di sangue (% volemia/min)","Blutverlust (% Blutvolumen/min)","Perte de sang (% volémie/min)","Blood loss (% blood volume/min)"),rate);
 const custom=node("input");custom.type="checkbox";
 const customRate=field(tr("Imposta la velocità di sanguinamento","Blutungsrate einstellen","Régler le débit du saignement","Set the bleeding rate"),custom);
 customRate.className="cc-disease-check";
 advancedFields.append(field(tr("Stato all'inizio","Ausgangszustand","État initial","Initial state"),compensationMode),
  field(tr("Durata precedente (min)","Bisherige Dauer (min)","Durée préalable (min)","Prior duration (min)"),prior),
  field(tr("Riserva compensatoria (%)","Kompensationsreserve (%)","Réserve compensatoire (%)","Compensatory reserve (%)"),reserve),
  versionField,septicField,mixedField,mixedSeverityField,refinementField,customRate,rateField);
 advanced.append(node("summary",copy.settings),advancedFields);
 opening.append(advanced);
 const start=button(tr("Avvia profilo","Profil starten","Démarrer le profil","Start profile"),"start","btn primary");
 start.type="submit";
 opening.append(start);
 form.append(opening);
 const formHint=node("p",undefined,"note");
 panel.append(form,formHint);

 const active=node("section",undefined,"cc-disease-active");
 const stateLine=node("p",undefined,"cc-disease-state");
 const causeLabel=node("h3",copy.causal);
 const causeLine=node("p",undefined,"note");
 const actions=node("div",undefined,"cc-disease-actions");
 const control=button(tr("Arresta emorragia","Blutung stoppen","Arrêter l’hémorragie","Control bleeding"),"control","btn primary");
 const relieve=button(tr("Rimuovi l’ostruzione","Obstruktion aufheben","Lever l’obstruction","Relieve obstruction"),"relieve","btn primary");
 const resume=button(tr("Riprendi fisiologia","Physiologie fortsetzen","Reprendre la physiologie","Resume physiology"),"resume","btn primary");
 const takeover=button(copy.manual,"manual");
 const rebleed=button(tr("Riattiva sanguinamento","Blutung erneut öffnen","Réactiver le saignement","Resume bleeding"),"rebleed");
 const infectionControl=button(tr("Controlla fonte infettiva","Infektionsherd kontrollieren","Contrôler le foyer infectieux","Control infection source"),"control-infection");
 actions.append(control,relieve,rebleed,infectionControl,resume,takeover);
 const activeDetails=node("details",undefined,"cc-disease-advanced");
 const activeValues=node("p",undefined,"note");
 const partialActions=node("div",undefined,"cc-disease-fields");
 const fractions=select("ccDiseaseRemaining",{"0.75":"75 %","0.5":"50 %","0.25":"25 %"},"0.5");
 const partialLabel=field(tr("Ostruzione residua","Verbleibende Obstruktion","Obstruction résiduelle","Remaining obstruction"),fractions);
 const partial=button(tr("Applica riduzione","Verringerung anwenden","Appliquer la réduction","Apply reduction"),"partial");
 partialActions.append(partialLabel,partial);
 const clear=button(tr("Rimuovi il profilo","Profil entfernen","Retirer le profil","Remove profile"),"clear");
 const bloodFields=node("div",undefined,"cc-disease-fields");
 const product=select("ccDiseaseBloodProduct",{rbc:tr("Concentrato eritrocitario","Erythrozytenkonzentrat","Concentré érythrocytaire","Packed red cells"),
  plasma:tr("Plasma","Plasma","Plasma","Plasma"),"whole-blood":tr("Sangue intero","Vollblut","Sang total","Whole blood")},"rbc");
 const bloodVolume=number("ccDiseaseBloodVolume",1,1500,300);
 const transfuse=button(tr("Registra emoderivato simulato","Simuliertes Blutprodukt erfassen","Enregistrer le produit sanguin simulé","Record simulated blood product"),"transfuse");
 bloodFields.append(field(tr("Prodotto","Produkt","Produit","Product"),product),
  field(tr("Volume simulato (mL)","Simuliertes Volumen (mL)","Volume simulé (mL)","Simulated volume (mL)"),bloodVolume),transfuse);
 activeDetails.append(node("summary",copy.settings),activeValues,partialActions,bloodFields,clear);
 active.append(stateLine,causeLabel,causeLine,actions,activeDetails);
 panel.append(active,feedback);

 let pending=null;
 let awaitingResume=null;
 const formatted=new Intl.NumberFormat(document.documentElement.lang,{maximumFractionDigits:1});

 function send(type,extra={}) {
  if(pending)return;
  const run=regia.s?.hemoRun;
  const generation=type==="start"?null:regia.s?.disease?.generation;
  if(!Sync.command("disease",{type,...(run?{run}:{}),...(generation?{generation}:{}),...extra})){
   updateText(feedback,copy.offline);
   return;
  }
  pending={socket:Sync.ws,type};
  updateText(feedback,copy.working);
  sync();
 }

 function toggleRate() {
  const progressingHemorrhage=profile.value==="hemorrhage"&&progression.value==="progressive";
  versionField.hidden=profile.value!=="hemorrhage";
  version.disabled=versionField.hidden;
  septicField.hidden=profile.value!=="sepsis";septicVersion.disabled=septicField.hidden;
  mixedField.hidden=septicField.hidden||septicVersion.value==="legacy";
  const lv=Array.from(mixedWith.children).find(option=>option.value==="cardiogenic-left");
  lv.disabled=septicVersion.value==="mixed";
  if(lv.disabled&&mixedWith.value==="cardiogenic-left")mixedWith.value="";
  mixedWith.disabled=mixedField.hidden;
  mixedSeverityField.hidden=mixedField.hidden||!mixedWith.value;
  mixedSeverity.disabled=mixedSeverityField.hidden;
  refinementField.hidden=!(profile.value==='copd'||globalThis.SimtactDisease.leftProfile(profile.value)||(profile.value==='sepsis'&&septicVersion.value!=='legacy'));
  refinement.disabled=refinementField.hidden;if(refinement.disabled)refinement.value='baseline';
  customRate.hidden=!progressingHemorrhage;
  rateField.hidden=!progressingHemorrhage||!custom.checked;
  rate.disabled=rateField.hidden;
 }
 profile.onchange=progression.onchange=custom.onchange=septicVersion.onchange=mixedWith.onchange=toggleRate;
 form.onsubmit=event=>{
  event.preventDefault();
  const config={profile:profile.value,severity:severity.value,progression:progression.value==="progressive",
   compensation:compensationMode.value,priorMinutes:prior.valueAsNumber,reserve:reserve.valueAsNumber};
  if(!version.disabled&&version.value==="advanced")config.hemorrhageModel=2;
  if(!septicVersion.disabled&&septicVersion.value!=="legacy"){config.sepsisModel=2;config.sepsisPhenotype=septicVersion.value;}
  if(!mixedWith.disabled&&mixedWith.value){config.mixedWith=mixedWith.value;config.mixedSeverity=mixedSeverity.value;}
  if(!refinement.disabled&&refinement.value==='candidate')config.clinicalRefinement=1;
  if(!rate.disabled)config.bleedingRate=rate.valueAsNumber/100;
  send("start",{config});
 };
 control.onclick=()=>send("intervene",{action:{type:"control"}});
 infectionControl.onclick=()=>send("intervene",{action:{type:"control-infection"}});
 rebleed.onclick=()=>send("intervene",{action:{type:"rebleed"}});
 transfuse.onclick=()=>{
  if(!bloodVolume.checkValidity())return bloodVolume.reportValidity();
  const id=globalThis.crypto.randomUUID();
  send("intervene",{action:{type:"transfuse",product:product.value,ml:bloodVolume.valueAsNumber,id}});
 };
 relieve.onclick=()=>send("intervene",{action:{type:"relieve"}});
 partial.onclick=()=>send("intervene",{action:{type:"relieve",remaining:Number(fractions.value)}});
 clear.onclick=()=>send("clear");
 takeover.onclick=manual;
 resume.onclick=()=>{
  if(!onResume()){updateText(feedback,copy.offline);return;}
  awaitingResume=Sync.ws;
  updateText(feedback,copy.working);
  sync();
 };
 Sync.onDiseaseResult=(data,accepted)=>{
  if(!pending)return;
  const {type}=pending;
  pending=null;
  if(accepted&&type==="start"&&regia.s?.disease){
   panel.open=true;
   heading.focus({preventScroll:true});
  }
  updateText(feedback,accepted?copy.accepted:(copy[data?.reason]||copy.unavailable));
  sync();
 };

 function sync() {
  const patient=regia.s,disease=patient?.disease,config=disease?.config;
  const hasProfile=Object.hasOwn(profiles,config?.profile);
  const activeClock=!!patient?.hemoRun&&!patient?.resus?.paused;
  if(pending&&(!Sync.wsOk||pending.socket!==Sync.ws))pending=null;
  if(awaitingResume&&(activeClock||!Sync.wsOk)){
   awaitingResume=null;
   updateText(feedback,activeClock?copy.accepted:copy.offline);
  }
  const eligible=patient?.pz==="ADULTO"&&(!patient.caseId||!!patient.scenario&&hasProfile);
  const conventional=eligible&&!patient.scenario&&patient.rhythm==="sinus"&&patient.hr>0&&!patient.resus;
  panel.hidden=!eligible;
  form.hidden=hasProfile;
  active.hidden=!hasProfile;
  opening.disabled=!conventional||!Sync.wsOk||!!pending;
  formHint.hidden=hasProfile||!opening.disabled||!!pending;
  if(!formHint.hidden)updateText(formHint,Sync.wsOk?copy.unavailable:copy.offline);
  if(!hasProfile){updateText(heading,copy.heading);return;}

  const title=profiles[config.profile]+(config.mixedWith?' + '+profiles[config.mixedWith]:'');
  updateText(heading,title);
  const status=activeClock?copy.running:patient.hemoReason==="manual"?copy.manual:copy.paused;
  updateText(stateLine,[severities[config.severity],status].filter(Boolean).join(" · "));
  const bleeding=config.profile==="hemorrhage"||config.mixedWith==="hemorrhage";
  const embolism=config.profile==="pulmonary-embolism"||config.mixedWith==="pulmonary-embolism";
  const obstructed=embolism||config.profile==="tension-pneumothorax";
  const interventions=root.SimtactDisease?.availableInterventions(disease)??[];
  const hasSource=disease.source>0;
  const secondarySource=disease.secondary?.source??disease.source;
  const controlled=bleeding&&secondarySource===0,relieved=obstructed&&secondarySource===0;
  control.hidden=!interventions.some(({type})=>type==="control");
  relieve.hidden=!interventions.some(({type})=>type==="relieve");
  infectionControl.hidden=!interventions.some(({type})=>type==="control-infection");
  rebleed.hidden=!interventions.some(({type})=>type==="rebleed");
  bloodFields.hidden=!interventions.some(({type})=>type==="transfuse");
  const septic=config.sepsisModel===2;
  causeLabel.hidden=!(bleeding||obstructed||septic);
  causeLine.hidden=!(controlled||relieved||septic&&!hasSource);
  if(!causeLine.hidden)updateText(causeLine,[controlled?copy.controlled:"",relieved?copy.relieved:"",septic&&!hasSource?tr("Fonte controllata; recupero graduale","Herd kontrolliert; langsame Erholung","Foyer contrôlé ; récupération progressive","Source controlled; gradual recovery"):""].filter(Boolean).join(" · "));
  resume.hidden=activeClock||!conventional;
  const disabled=!Sync.wsOk||!!pending||!!patient.scenario&&patient.scenario.status!=="running";
  for(const button of [control,relieve,rebleed,transfuse,infectionControl])button.disabled=disabled;
  product.disabled=bloodVolume.disabled=disabled;
  clear.hidden=!!patient.scenario;
  clear.disabled=disabled||!!patient.resus;
  resume.disabled=disabled||!!awaitingResume;
  partialActions.hidden=!embolism||secondarySource<=0.25;
  for(const option of fractions.options)option.disabled=Number(option.value)>=secondarySource;
  if(fractions.selectedOptions[0]?.disabled)fractions.value=Array.from(fractions.options).find(option=>!option.disabled)?.value??"";
  fractions.disabled=partial.disabled=disabled;
  const age=formatted.format((config.priorMinutes??0)+(disease.elapsed??0)/60);
  const minutes=tr("Durata del profilo","Dauer des Profils","Durée du profil","Profile duration");
  updateText(activeValues,[config.progression?copy.progressive:copy.stable,compensation[config.compensation],minutes+" "+age+" min"].filter(Boolean).join(" · "));
 }

 function rejectResume(reason) {
  if(!awaitingResume)return false;
  awaitingResume=null;
  updateText(feedback,copy[reason]||copy.unavailable);
  sync();
  return true;
 }

 toggleRate();
 return {el:panel,sync,rejectResume,advanced};
}

root.SimtactDiseasePanel=Object.freeze({create});
})(globalThis);
