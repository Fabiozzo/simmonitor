/* Instructor-only controls. Session state supplies all therapy times and effects. */
(function(root) {
"use strict";

function node(tag, className, text) {
 const element=document.createElement(tag);
 if(className)element.className=className;
 if(text!==undefined)element.textContent=text;
 return element;
}

function field(label, input) {
 const wrapper=node("label","",label);
 wrapper.append(input);
 return wrapper;
}

function button(label, action, className="btn") {
 const element=node("button",className,label);
 element.type="button";
 element.dataset.therapyAction=action;
 return element;
}

function select(id) {
 const element=node("select");
 element.id=id;
 return element;
}

function numberField(id) {
 const element=node("input");
 element.id=id;
 element.type="number";
 element.step="any";
 element.inputMode="decimal";
 element.required=true;
 return element;
}

function setOptions(element, options, selected=element.value) {
 element.replaceChildren(...options.map(([value,label])=>{
  const option=node("option","",label);
  option.value=value;
  return option;
 }));
 if(options.some(([value])=>value===selected))element.value=selected;
}

const unitText=unit=>unit.replace("mcg","µg");
const unitOptions=units=>units.map(unit=>[unit,unitText(unit)]);
const favoritesKey="simtact.therapy-favorites";
const defaultFavorites=["epinephrine","norepinephrine","amiodarone"];

function readFavorites(catalog) {
 try {
  const saved=JSON.parse(root.localStorage.getItem(favoritesKey));
  if(Array.isArray(saved))return new Set(saved.filter(key=>typeof key==="string"&&Object.hasOwn(catalog,key)));
 } catch {}
 return new Set(defaultFavorites.filter(key=>Object.hasOwn(catalog,key)));
}

function airwayPanel(tr){
 const section=node("section","cc-therapy-airway");
 section.append(node("h3","",tr("Stato e supporto respiratorio","Zustand und Atemunterstützung","État et assistance respiratoire","Patient state and breathing support")));
 const summary=node("p","cc-therapy-patient-status");
 summary.id="ccTherapyPatientState";
 const oxygen=button(tr("O₂ supplementare","Zusätzlicher Sauerstoff","O₂ supplémentaire","Supplemental O₂"),"oxygen");
 const bag=button(tr("Ventilazione manuale","Maskenbeatmung","Ventilation manuelle","Manual ventilation"),"bag");
 const row=node("div","cc-therapy-grid");row.append(oxygen,bag);
 const pending=node("p","note");pending.setAttribute("role","status");
 const setup=node("details","cc-therapy-details");
 const advanced=node("form","cc-therapy-grid");
 const pain=numberField("ccTherapyPain"),reserve=numberField("ccTherapyRespiratoryReserve");
 for(const field of [pain,reserve]){field.min=0;field.max=100;field.step=1;}
 const obstructed=node("input");obstructed.type="checkbox";obstructed.id="ccTherapyAirwayObstructed";
 const airway=node("label","cc-therapy-check");airway.append(obstructed,document.createTextNode(tr("Via aerea ostruita","Atemweg verlegt","Voies aériennes obstruées","Airway obstructed")));
 const apply=button(tr("Applica","Übernehmen","Appliquer","Apply"),"airway-settings");apply.type="submit";
 advanced.append(field(tr("Stimolo doloroso (%)","Schmerzreiz (%)","Stimulus douloureux (%)","Pain stimulus (%)"),pain),
  field(tr("Riserva respiratoria (%)","Atemreserve (%)","Réserve respiratoire (%)","Respiratory reserve (%)"),reserve),airway,apply);
 const readings=node("p","note");
 setup.append(node("summary","",tr("Dettagli respiratori","Details zur Atmung","Détails respiratoires","Breathing details")),advanced,readings);
 section.append(summary,row,pending,setup);

 const consciousness={obtunded:tr("Vigilanza ridotta","Vigilanz vermindert","Vigilance diminuée","Reduced alertness"),awake:tr("Vigile","Wach","Éveillé","Awake"),reduced:tr("Sedato","Sediert","Sédaté","Sedated"),
  unresponsive:tr("Non responsivo","Reaktionslos","Non réactif","Unresponsive"),arrest:tr("In arresto","Im Kreislaufstillstand","En arrêt","In cardiac arrest")};
 const sources={spontaneous:tr("Respiro spontaneo","Spontanatmung","Respiration spontanée","Spontaneous breathing"),
  apnea:tr("Apnea","Apnoe","Apnée","Apnoea"),manual:bag.textContent,
  mechanical:tr("Ventilazione da dispositivo","Beatmung durch das Gerät","Ventilation par le dispositif","Ventilator support")};
 const ineffectiveBreaths=tr("Respiri inefficaci","Unwirksame Atemzüge","Respiration inefficace","Ineffective breaths");
 const muscle={preserved:tr("Forza conservata","Kraft erhalten","Force conservée","Muscle strength preserved"),
  reduced:tr("Forza ridotta","Kraft vermindert","Force réduite","Reduced muscle strength"),
  blocked:tr("Paralisi neuromuscolare","Neuromuskuläre Lähmung","Paralysie neuromusculaire","Neuromuscular paralysis")};
 const analgesia=tr("Analgesia presente","Analgesie wirksam","Analgésie présente","Analgesia present");
 const blocked=tr("Via aerea ostruita","Atemweg verlegt","Voies aériennes obstruées","Airway obstructed");
 const inactive=tr("Avvia la fisiologia integrata per far evolvere il paziente.","Integrierte Physiologie starten, damit sich der Zustand entwickelt.","Activez la physiologie intégrée pour faire évoluer le patient.","Start integrated physiology to advance the patient state.");
 const rejected=tr("Impostazione respiratoria rifiutata.","Atemeinstellung abgelehnt.","Réglage respiratoire refusé.","Breathing setting declined.");
 const number=new Intl.NumberFormat(document.documentElement.lang,{maximumFractionDigits:1});
 let settings={},draft=false,submitting=null;
 function send(changes,kind="quick"){
  if(submitting)return;
  if(Sync.command("airway",{settings:changes})){submitting=kind;pending.textContent="";}
 }
 oxygen.onclick=()=>send({fio2:settings.fio2>0.21?0.21:1});
 bag.onclick=()=>send({bagging:!settings.bagging});
 advanced.oninput=()=>{draft=true;};
 advanced.onsubmit=event=>{
  event.preventDefault();
  if(advanced.reportValidity())send({pain:pain.valueAsNumber/100,respiratoryReserve:reserve.valueAsNumber/100,airwayObstructed:obstructed.checked},"advanced");
 };
 Sync.onAirwayResult=accepted=>{
  if(accepted&&submitting==="advanced")draft=false;
  submitting=null;
  pending.textContent=accepted?"":rejected;
 };
 function sync(patient,canConfigure){
  section.hidden=patient?.pz!=="ADULTO"||!!patient.caseId&&!patient.scenario;
  settings=patient?.airwaySettings??{};
  if(!Sync.wsOk)submitting=null;
  oxygen.disabled=bag.disabled=!canConfigure;
  oxygen.setAttribute("aria-pressed",String(settings.fio2>0.21));
  bag.setAttribute("aria-pressed",String(settings.bagging===true));
  for(const field of [pain,reserve,obstructed,apply])field.disabled=!canConfigure;
  if(!draft){
   pain.value=Math.round((settings.pain??0)*100);
   reserve.value=Math.round((settings.respiratoryReserve??1)*100);
   obstructed.checked=patient?.metabolismSettings?.airwayObstructed===true;
  }
  const state=patient?.neurology;
  const breathing=state?.ventilationSource==="apnea"&&state.spontaneousVentilation>0?
   ineffectiveBreaths:sources[state?.ventilationSource];
  const status=state?[consciousness[state.consciousness],state.analgesia>=0.15?analgesia:"",
   muscle[state.muscleStrength<=0.08?"blocked":state.muscleStrength<0.75?"reduced":"preserved"],
   state.airwayPatent===false?blocked:"",breathing].filter(Boolean).join(" · "):inactive;
  if(summary.textContent!==status)summary.textContent=status;
  readings.hidden=!state;
  if(state){
   const drive=tr("Drive centrale","Zentraler Atemantrieb","Commande centrale","Central drive");
   const capacity=tr("Ventilazione spontanea potenziale","Mögliche Spontanventilation","Ventilation spontanée potentielle","Potential spontaneous ventilation");
   readings.textContent=drive+" "+number.format(state.centralDrive)+" /min · "+capacity+" "+number.format(state.spontaneousVentilation)+" L/min";
  }
 }
 return {el:section,oxygen,sync};
}

function create(regia,tr,openPhysiology) {
 const core=root.SimtactPharmacology;
 const catalog=core.catalog;
 const summaryFor=core.therapySummary;
 const drugs={
  epinephrine:tr("Adrenalina","Adrenalin","Adrénaline","Epinephrine"),
  furosemide:tr("Furosemide","Furosemid","Furosémide","Furosemide"),
  nitroglycerin:tr("Nitroglicerina","Nitroglycerin","Trinitrine","Nitroglycerin"),
  norepinephrine:tr("Noradrenalina","Noradrenalin","Noradrénaline","Norepinephrine"),
  dobutamine:tr("Dobutamina","Dobutamin","Dobutamine","Dobutamine"),
  atropine:tr("Atropina","Atropin","Atropine","Atropine"),
  amiodarone:tr("Amiodarone","Amiodaron","Amiodarone","Amiodarone"),
  adenosine:tr("Adenosina","Adenosin","Adénosine","Adenosine"),
  crystalloid:tr("Cristalloidi","Kristalloide","Cristalloïdes","Crystalloids"),
  propofol:"Propofol",midazolam:"Midazolam",ketamine:tr("Ketamina","Ketamin","Kétamine","Ketamine"),etomidate:tr("Etomidato","Etomidat","Étomidate","Etomidate"),
  fentanyl:tr("Fentanil","Fentanyl","Fentanyl","Fentanyl"),rocuronium:tr("Rocuronio","Rocuronium","Rocuronium","Rocuronium"),
  succinylcholine:tr("Succinilcolina","Succinylcholin","Succinylcholine","Succinylcholine"),
  naloxone:tr("Naloxone","Naloxon","Naloxone","Naloxone"),sugammadex:"Sugammadex"
 };
 const labels={
  therapy:tr("Terapie","Therapien","Thérapies","Therapies"),
  dose:tr("Dose","Dosis","Dose","Dose"),
  rate:tr("Velocità","Rate","Débit","Rate"),
  unit:tr("Unità","Einheit","Unité","Unit"),
  weight:tr("Peso paziente (kg)","Patientengewicht (kg)","Poids du patient (kg)","Patient weight (kg)"),
  calculationWeight:tr("Peso usato per il calcolo","Gewicht für die Berechnung","Poids utilisé pour le calcul","Weight used for calculation"),
  bolus:tr("Bolo","Bolus","Bolus","Bolus"),
  infusion:tr("Infusione","Infusion","Perfusion","Infusion"),
  submitDose:tr("Somministra bolo","Bolus verabreichen","Administrer le bolus","Give bolus"),
  start:tr("Avvia infusione","Infusion starten","Démarrer la perfusion","Start infusion"),
  change:tr("Modifica velocità","Rate ändern","Modifier le débit","Change rate"),
  stop:tr("Ferma infusione","Infusion stoppen","Arrêter la perfusion","Stop infusion"),
  noInfusions:tr("Nessuna infusione in corso.","Keine laufenden Infusionen.","Aucune perfusion en cours.","No ongoing infusions."),
  noEffects:tr("Nessun effetto residuo.","Keine Restwirkung.","Aucun effet résiduel.","No residual effects."),
  waiting:tr("In attesa di distribuzione","Verteilung ausstehend","En attente de distribution","Awaiting distribution"),
  autoStart:tr("La somministrazione attiva la fisiologia quando il paziente è compatibile.","Bei einem geeigneten Patienten aktiviert die Verabreichung die Physiologie.","L’administration active la physiologie si l’état du patient le permet.","Giving therapy starts physiology when the patient is eligible."),
  resumeResus:tr("Riprendi la rianimazione per somministrare una terapia.","Reanimation fortsetzen, um eine Therapie zu verabreichen.","Reprenez la réanimation pour administrer un traitement.","Resume resuscitation to give therapy."),
  unsupported:tr("Per avviare la fisiologia servono ritmo sinusale e polso.","Für den Start der Physiologie sind Sinusrhythmus und Puls erforderlich.","Le démarrage de la physiologie nécessite un rythme sinusal et un pouls.","Starting physiology requires sinus rhythm and a pulse."),
  unrepresentable:tr("FC e pressione attuali incompatibili con i parametri del modello. Somministrazione non registrata.","Aktuelle Herzfrequenz und Blutdruck sind mit den Modellparametern nicht vereinbar. Verabreichung nicht erfasst.","La fréquence cardiaque et la pression actuelles sont incompatibles avec les paramètres du modèle. Administration non enregistrée.","Current heart rate and blood pressure are outside what the model can reproduce. Administration not recorded."),
  unavailable:tr("Disponibile per il paziente adulto libero.","Für den freien erwachsenen Patienten verfügbar.","Disponible pour un patient adulte hors scénario.","Available for an adult patient outside a scenario."),
  offline:tr("Connessione necessaria per modificare le terapie.","Zum Ändern der Therapien ist eine Verbindung erforderlich.","Connexion requise pour modifier les thérapies.","A connection is needed to change therapies."),
  paused:tr("Tempo simulato in pausa","Simulationszeit pausiert","Temps simulé suspendu","Simulated time paused"),
  resumeScenario:tr("Riprendi la fisiologia dal pannello Scenario per somministrare terapie.",
   "Setze im Szenario die Physiologie fort, um Therapien zu verabreichen.",
   "Reprenez la physiologie dans le scénario pour administrer un traitement.","Resume physiology from the scenario panel to give therapy."),
  busy:tr("Attendo conferma della sessione…","Warte auf Bestätigung der Sitzung…","En attente de confirmation de la session…","Waiting for session confirmation…"),
  saved:tr("Comando registrato.","Befehl registriert.","Commande enregistrée.","Command recorded."),
  invalid:tr("Dati rifiutati. Verifica valore, unità e via.","Eingaben abgelehnt. Wert, Einheit und Verabreichungsweg prüfen.","Saisie refusée. Vérifiez la valeur, l’unité et la voie.","Entry rejected. Check the value, unit and route."),
  stale:tr("La sessione è cambiata. Verifica il registro.","Die Sitzung hat sich geändert. Protokoll prüfen.","La session a changé. Vérifiez le registre.","The session changed. Check the log."),
  uncertain:tr("Conferma persa durante la disconnessione. Verifica il registro prima di ripetere.","Bestätigung bei Verbindungsverlust ausgeblieben. Vor Wiederholung das Protokoll prüfen.","Confirmation perdue lors de la déconnexion. Vérifiez le registre avant de répéter.","Confirmation was lost on disconnect. Check the log before repeating."),
  choose:tr("Seleziona un farmaco o un fluido","Medikament oder Flüssigkeit wählen","Sélectionner un médicament ou un soluté","Select a drug or fluid"),
  favorites:tr("Preferiti","Favoriten","Favoris","Favorites"),
  editFavorites:tr("Modifica preferiti","Favoriten bearbeiten","Modifier les favoris","Edit favorites"),
  favoritesLocal:tr("I preferiti sono salvati su questo dispositivo.","Favoriten werden auf diesem Gerät gespeichert.","Les favoris sont enregistrés sur cet appareil.","Favorites are saved on this device."),
  favoritesTemporary:tr("I preferiti saranno disponibili finché questa pagina resta aperta.","Favoriten bleiben verfügbar, solange diese Seite geöffnet ist.","Les favoris restent disponibles tant que cette page est ouverte.","Favorites remain available while this page stays open."),
  controls:tr("Peso e controllo del formatore","Gewicht und Ausbilderkontrolle","Poids et contrôle du formateur","Weight and instructor control"),
  saveWeight:tr("Imposta peso","Gewicht festlegen","Définir le poids","Set weight"),
  weightLock:tr("Modifica il peso quando non sono presenti infusioni o effetti attivi.","Das Gewicht kann ohne laufende Infusionen oder aktive Wirkungen geändert werden.","Modifiez le poids en l’absence de perfusions ou d’effets actifs.","Change weight when infusions and effects are inactive."),
  applyConduction:tr("Applica effetti sulla conduzione AV","Wirkungen auf die AV-Überleitung anwenden","Appliquer les effets sur la conduction AV","Apply AV conduction effects"),
  clear:tr("Azzera effetti e infusioni","Wirkungen und Infusionen zurücksetzen","Réinitialiser les effets et perfusions","Clear effects and infusions"),
  clearNote:tr("Il registro delle terapie viene conservato.","Das Therapieprotokoll bleibt erhalten.","Le registre des thérapies est conservé.","The therapy log is retained."),
  fluid:tr("Cristalloidi somministrati","Kristalloide verabreicht","Cristalloïdes administrés","Crystalloids delivered"),
  preload:tr("Precarico efficace aggiunto","Effektive Vorlasterhöhung","Précharge efficace ajoutée","Effective preload added"),
  time:tr("Tempo simulato","Simulationszeit","Temps simulé","Simulated time"),
  last:tr("Ultima somministrazione","Letzte Verabreichung","Dernière administration","Last administration"),
  journal:tr("Registro · più recenti prima","Protokoll · neueste zuerst","Registre · plus récents d’abord","Log · newest first"),
  noEntries:tr("Nessun intervento registrato.","Keine Eingriffe protokolliert.","Aucune intervention enregistrée.","No interventions recorded."),
  toPhysiology:tr("Apri controlli di rianimazione","Reanimationssteuerung öffnen","Ouvrir les commandes de réanimation","Open resuscitation controls")
 };
 const formats={
  number:new Intl.NumberFormat(document.documentElement.lang||undefined,{maximumSignificantDigits:10}),
  effect:new Intl.NumberFormat(document.documentElement.lang||undefined,{style:"percent",maximumFractionDigits:0})
 };
 const measure=(value,unit)=>formats.number.format(value)+" "+unit;
 function simTime(value) {
  const seconds=Math.max(0,Math.floor(value));
  const mins=Math.floor(seconds/60);
  return mins?mins+" min "+String(seconds%60).padStart(2,"0")+" s":seconds+" s";
 }
 const panel=node("details","cc-panel cc-therapy");
 panel.id="ccTherapies";
 panel.append(node("summary","",labels.therapy));
 const condition=node("p","note cc-therapy-condition");
 const toPhysiology=button(labels.toPhysiology,"clock");
 toPhysiology.onclick=openPhysiology;
 const feedback=node("p","note cc-therapy-feedback");
 feedback.setAttribute("role","status");
 panel.append(condition,toPhysiology,feedback);

 const form=node("form","cc-therapy-form");
 const drug=select("ccTherapyDrug");
 setOptions(drug,[["",labels.choose],...Object.keys(catalog).map(key=>[key,drugs[key]??key])]);
 const favorites=readFavorites(catalog);
 const quick=node("div","cc-therapy-grid cc-therapy-favorites");
 quick.setAttribute("role","group");
 quick.setAttribute("aria-label",labels.favorites);
 const editFavorites=node("details","cc-therapy-details");
 const favoriteChoices=node("div","cc-therapy-grid");
 const preferenceStatus=node("p","note",labels.favoritesLocal);
 preferenceStatus.setAttribute("role","status");
 editFavorites.append(node("summary","",labels.editFavorites),favoriteChoices,preferenceStatus);
 const mode=select("ccTherapyMode");
 setOptions(mode,[["dose",labels.bolus],["start",labels.infusion]]);
 const route=select("ccTherapyRoute");
 const amount=numberField("ccTherapyAmount");
 const doseNumber=field(labels.dose,amount);
 const unit=select("ccTherapyUnit");
 const weightContext=node("p","note cc-therapy-calculation-weight");
 weightContext.id="ccTherapyCalculationWeight";
 unit.setAttribute("aria-describedby",weightContext.id);
 const submit=button(labels.submitDose,"dose","btn primary");
 submit.type="submit";
 const doseFields=node("div","cc-therapy-grid");
 doseFields.append(field(tr("Somministrazione","Verabreichung","Administration","Administration"),mode),
  field(tr("Via","Verabreichungsweg","Voie","Route"),route),doseNumber,field(labels.unit,unit));
 form.append(field(tr("Farmaco o fluido","Medikament oder Flüssigkeit","Médicament ou soluté","Drug or fluid"),drug),
  doseFields,weightContext,submit);
 panel.append(quick,editFavorites,form);
 const plr=node("section","cc-therapy-results");
 const raiseLabel=tr("PLR · Solleva le gambe","PLR · Beine anheben","PLR · Lever les jambes","PLR · Raise legs");
 const lowerLabel=tr("Ripristina la posizione iniziale","Zurück zur Ausgangslage","Revenir à la position initiale","Return to starting position");
 const raise=button(raiseLabel,"plr-start");
 raise.id="ccPlr";
 const plrText=node("p","note");
 plrText.id="ccPlrStatus";
 raise.setAttribute("aria-describedby",plrText.id);
 raise.onclick=()=>{
  const test=regia.s?.cardioPulmonary?.plr;
  send(test?.phase==="raise"?"plr-stop":"plr-start",{reference:test?.id??null});
 };
 plr.append(raise,plrText);
 panel.append(plr);

 function showPlr(patient){
  const cp=patient?.cardioPulmonary,p=cp?.plr;
  const lifting=p?.phase==="raise";
  plr.hidden=!cp||!!patient.resus;
  if(plr.hidden)return;
  raise.disabled=!canConfigure||!!pending||!patient.hemoRun||!!patient.hemoHandoff||
    p?.phase==="return"||(!lifting&&(!(cp.perfusion>0)||!!patient.scenario?.override));
  raise.textContent=lifting?lowerLabel:raiseLabel;
  raise.dataset.therapyAction=lifting?"plr-stop":"plr-start";
  if(!p){
   plrText.textContent=tr("Sollevamento passivo delle gambe. Ritorno automatico dopo 60 s.",
    "Passives Beinheben. Automatische Rückkehr nach 60 s.",
    "Lever passif des jambes. Retour automatique après 60 s.",
    "Passive leg raise. Automatic return after 60 s.");
   return;
  }
  const format=(value,digits)=>value.toLocaleString(document.documentElement.lang||undefined,{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const delta=(a,b)=>{
   const value=100*(b/a-1);
   return (value>=0.05?"+":"")+format(Math.abs(value)<0.05?0:value,1)+"%";
  };
  const compare=(key,unit,digits)=>format(p.baseline[key],digits)+" → "+format(p.current[key],digits)+" "+unit+
    " ("+delta(p.baseline[key],p.current[key])+")";
  const phase=lifting?tr("Gambe sollevate","Beine angehoben","Jambes levées","Legs raised")+" "+simTime(p.elapsed)+" / 60 s":
   p.phase==="return"?tr("Recupero","Erholung","Récupération","Recovery")+" "+simTime(p.elapsed-p.lowered)+" / 45 s":
   tr("PLR concluso","PLR abgeschlossen","PLR terminé","PLR complete");
  const peak=p.peak?tr("Picco CO","Max. HZV","Pic de débit","Peak CO")+" "+format(p.peak.co,2)+" L/min ("+
   delta(p.baseline.co,p.peak.co)+", "+format(p.peak.at,1)+" s) · SV "+format(p.peak.sv,1)+" mL ("+
   delta(p.baseline.sv,p.peak.sv)+")":"";
  const warning=p.changed?tr("Altre modifiche durante il test. Interpretare con cautela.",
   "Weitere Änderungen während des Tests. Vorsichtig interpretieren.",
   "Autres changements pendant le test. Interpréter avec prudence.",
   "Other changes during the test. Interpret with caution."):"";
  plrText.textContent=[phase,"CO "+compare("co","L/min",2),"SV "+compare("sv","mL",1),peak,warning].filter(Boolean).join(" · ");
 }
 const airway=airwayPanel(tr);
 panel.append(airway.el);

 const doses=node("section","cc-therapy-results");
 doses.append(node("h3","",tr("Terapie attive","Aktive Therapien","Thérapies actives","Active therapies")));
 const infusions=node("ul","cc-therapy-list cc-therapy-infusions");
 const noInfusions=node("p","note",labels.noInfusions);
 const liveEffects=node("ul","cc-therapy-list cc-therapy-effects");
 const noEffects=node("p","note",labels.noEffects);
 const fluids=node("p","note cc-therapy-fluids");
 const preload=node("p","note");
 const effectsPanel=node("details","cc-therapy-details");
 effectsPanel.append(node("summary","",tr("Intensità residua simulata","Simulierte Restwirkung","Effet résiduel simulé","Simulated residual intensity")),liveEffects,noEffects,preload);
 const urine=node("p","note cc-therapy-urine");
 const renal=node("details","cc-therapy-details");
 const metrics=node("p","note");
 const comparison=node("p","note cc-fluid-comparison");
 renal.append(node("summary","",tr("Emodinamica e funzione renale simulate","Simulierte Hämodynamik und Nierenfunktion","Hémodynamique et fonction rénale simulées","Simulated haemodynamics and renal function")),comparison,metrics);
 doses.append(infusions,noInfusions,fluids,urine,renal,effectsPanel);
 panel.append(doses);

 const last=node("p","note cc-therapy-last");
 panel.append(last);
 const log=node("details","cc-therapy-details");
 const history=node("ol","cc-therapy-list cc-therapy-journal");
 const historyEmpty=node("p","note",labels.noEntries);
 log.append(node("summary","",labels.journal),historyEmpty,history);
 panel.append(log);

 const controls=node("details","cc-therapy-details");
 const weightForm=node("form","cc-therapy-grid");
 const weight=numberField("ccTherapyWeight");
 [weight.min,weight.max]=core.limits.weightRange;
 const saveWeight=button(labels.saveWeight,"weight");
 saveWeight.type="submit";
 weightForm.append(field(labels.weight,weight),saveWeight);
 const weightLock=node("p","note",labels.weightLock);
 const conduction=node("input");
 conduction.type="checkbox";
 conduction.id="ccTherapyConduction";
 const conductionField=node("label","cc-therapy-check");
 conductionField.append(conduction,document.createTextNode(labels.applyConduction));
 const override=button(labels.clear,"clear","btn danger");
 controls.append(node("summary","",labels.controls),weightForm,weightLock,conductionField,override,node("p","note",labels.clearNote));
 panel.append(controls);

 let pending=null, canAdminister=false, canConfigure=false, rangeRecovery=false, journalKey="", effectKey="", canonicalWeight, weightDraft=false;
 const infusionRows=new Map();
 const favoriteButtons=new Map();
 for(const key of Object.keys(catalog)){
  const name=drugs[key]??key;
  const choose=button(name,"favorite");
  choose.setAttribute("aria-controls",drug.id);
  choose.onclick=()=>{
   if(choose.disabled)return;
   if(drug.value!==key){
    drug.value=key;
    reviseForm();
   }
   amount.focus();
  };
  favoriteButtons.set(key,choose);
  const checkbox=node("input");
  checkbox.type="checkbox";
  checkbox.checked=favorites.has(key);
  checkbox.onchange=()=>{
   if(checkbox.checked)favorites.add(key);
   else favorites.delete(key);
   try {
    root.localStorage.setItem(favoritesKey,JSON.stringify([...favorites]));
    preferenceStatus.textContent=labels.favoritesLocal;
   } catch {
    preferenceStatus.textContent=labels.favoritesTemporary;
   }
   renderFavorites();
  };
  const label=node("label","cc-therapy-check");
  label.append(checkbox,document.createTextNode(name));
  favoriteChoices.append(label);
 }
 function renderFavorites() {
  quick.replaceChildren(...[...favorites].map(key=>favoriteButtons.get(key)));
  quick.hidden=!favorites.size;
 }
 renderFavorites();

 function reviseOptions() {
  const selected=catalog[drug.value];
  const modes=[["dose",labels.bolus],["start",labels.infusion]];
  const previousInfusionOnly=mode.options.length===1&&mode.value==="start";
  setOptions(mode,selected?modes.filter(([type])=>
    (type==="dose"?selected.bolusUnits:selected.rateUnits).length):modes,previousInfusionOnly?"dose":mode.value);
  const infusion=mode.value==="start";
  const useDefaultUnit=unit.value.startsWith("mL")!==Boolean(drug.value==="crystalloid");
  const bolusUnit=!infusion&&core.isNeuroRespiratoryDrug(drug.value)?(drug.value==="fentanyl"?"mcg":"mg"):null;
  setOptions(route,(selected?.routes||[]).map(value=>[value,value.toUpperCase()]));
  setOptions(unit,unitOptions((infusion?selected?.rateUnits:selected?.bolusUnits)||[]),bolusUnit??(useDefaultUnit?"":unit.value));
  doseNumber.firstChild.textContent=infusion?labels.rate:labels.dose;
  submit.textContent=infusion?labels.start:labels.submitDose;
  submit.dataset.therapyAction=mode.value;
 }
 reviseOptions();

 function report(text) {
  if(feedback.textContent!==text)feedback.textContent=text;
 }

 function send(type, fields={}) {
  if(pending)return;
  const id=root.crypto?.randomUUID?.();
  const activate=(type==="dose"||type==="start")&&!regia.s?.hemoRun;
  if(!id||!Sync.command("therapy",{type,id,run:regia.s?.hemoRun||undefined,...(activate?{cardiopulmonary:true,metabolism:true}:{}),...fields})){
   report(labels.offline);
   return;
  }
  pending={id,type,ws:Sync.ws,infusionId:fields.infusionId};
  report(labels.busy);
  sync();
 }

 function acknowledge(message,status) {
  if(!pending||message?.id!==pending.id)return;
  const {type,infusionId}=pending;
  pending=null;
  if(status==="saved"){
   if(type==="dose"||type==="start")amount.value="";
   if(type==="rate"&&infusionRows.has(infusionId))infusionRows.get(infusionId).submitted=true;
   if(type==="weight")weightDraft=false;
  }
  report(status==="capacity" ? tr("Registro terapie pieno. Concludi e archivia l’esercitazione.",
    "Therapieverlauf voll. Beende und archiviere die Übung.",
    "Registre thérapeutique plein. Terminez et archivez l’exercice.",
    "Therapy log is full. End and archive the exercise.") : labels[status]||labels.invalid);
  sync();
 }
 Sync.onTherapyRejected=message=>acknowledge(message,message?.reason);
 Sync.onTherapyAck=message=>acknowledge(message,"saved");

 function formatEvent(entry) {
  const name=drugs[entry.drug]||"";
  const value=typeof entry.dose==="number"?measure(entry.dose,unitText(entry.unit)):"";
  const route=entry.route?.toUpperCase()||"";
  switch(entry.type) {
   case "dose": return [labels.bolus,name,value,route].filter(Boolean).join(" · ");
   case "start": return [labels.start,name,value,route].filter(Boolean).join(" · ");
   case "rate": return [labels.change,name,value].filter(Boolean).join(" · ");
   case "stop": return [labels.stop,name].filter(Boolean).join(" · ");
   case "weight": return labels.saveWeight+" · "+measure(entry.weight,"kg");
   case "controls": return labels.applyConduction+" · "+(entry.automaticConduction?
    tr("Sì","Ja","Oui","Yes"):tr("No","Nein","Non","No"));
   case "clear": return labels.clear;
   default: return labels.therapy;
  }
 }

 function makeInfusionRow(item) {
  const element=node("li","cc-therapy-infusion");
  element.dataset.infusionId=item.id;
  const name=node("strong","",drugs[item.drug]+" · "+item.route.toUpperCase());
  const readout=node("span","cc-therapy-measure");
  const rateForm=node("form","cc-therapy-grid cc-therapy-infusion-controls");
  const rate=numberField("ccTherapyRate-"+item.id);
  const unit=select("ccTherapyRateUnit-"+item.id);
  setOptions(unit,unitOptions(catalog[item.drug].rateUnits),item.unit);
  const change=button(labels.change,"rate");
  change.type="submit";
  const stop=button(labels.stop,"stop");
  rateForm.append(field(labels.rate,rate),field(labels.unit,unit),change,stop);
  element.append(name,readout,rateForm);
  const row={element,readout,rate,unit,change,stop,latest:null,draft:false,submitted:false};
  rate.oninput=unit.onchange=()=>{row.draft=true;sync();};
  rateForm.onsubmit=event=>{
   event.preventDefault();
   if(canConfigure&&row.draft&&rate.checkValidity()&&rate.valueAsNumber>0)
    send("rate",{infusionId:item.id,dose:rate.valueAsNumber,unit:unit.value});
  };
  stop.onclick=()=>{if(!stop.disabled)send("stop",{infusionId:item.id});};
  return row;
 }

 function updateInfusions(items) {
  const current=new Set(items.map(item=>item.id));
  for(const [id,row] of infusionRows)if(!current.has(id)){row.element.remove();infusionRows.delete(id);}
  for(const item of items) {
   let row=infusionRows.get(item.id);
   if(!row){
    row=makeInfusionRow(item);
    infusions.append(row.element);
    infusionRows.set(item.id,row);
   }
   const rateText=measure(item.dose,unitText(item.unit));
   const deliveredUnit=item.drug==="crystalloid"?"mL":"µg";
   row.readout.textContent=rateText+" · "+tr("Somministrati","Verabreicht","Administré","Delivered")+" "+measure(item.delivered,deliveredUnit);
   if(row.submitted||(!row.draft&&row.latest!==rateText)){
    row.rate.value=item.dose;
    row.unit.value=item.unit;
    row.draft=false;
    row.submitted=false;
   }
   row.latest=rateText;
   row.rate.disabled=row.unit.disabled=!canConfigure||!!pending;
   row.stop.disabled=(!canConfigure&&!rangeRecovery)||!!pending;
   row.change.disabled=row.rate.disabled||!row.draft||!(row.rate.valueAsNumber>0);
  }
  noInfusions.hidden=items.length>0;
 }

 function sync() {
  const patient=regia.s;
  const freeAdult=patient?.pz==="ADULTO"&&(!patient.caseId||patient.scenario?.status==="running");
  const hasClock=!!patient?.hemo?.autonomic||!!patient?.resus&&!patient.resus.paused;
  canConfigure=!!(Sync.wsOk&&freeAdult);
  rangeRecovery=!!(Sync.wsOk&&patient?.scenario?.status==="paused"&&patient.hemoReason==="range");
  airway.sync(patient,canConfigure);
  showPlr(patient);
  const canStart=!patient?.resus&&!patient.scenario&&canIntegratePhysiology(patient);
  canAdminister=canConfigure&&(hasClock?!!patient.hemoRun:canStart);
  const state=summaryFor(patient?.therapy,{rhythm:patient?.rhythm,intrinsicRate:patient?.hr,paceElectrical:!!patient?.resusPacing?.electrical});
  if(pending&&Sync.wsOk&&pending.ws!==Sync.ws){
   const p=patient.cardioPulmonary?.plr;
   const saved=p?.id===pending.id||p?.stopId===pending.id||state.journal.some(entry=>entry.id===pending.id);
   acknowledge(pending,saved?"saved":"uncertain");
   return;
  }
  const reason=rangeRecovery?tr(
   "Pressione fuori scala. Puoi fermare le infusioni. Gli effetti residui restano in pausa. Per azzerarli usa i controlli avanzati.",
   "Druck ausserhalb des Messbereichs. Infusionen können gestoppt werden. Resteffekte bleiben pausiert und lassen sich in den erweiterten Einstellungen zurücksetzen.",
   "Pression hors plage. Vous pouvez arrêter les perfusions. Les effets résiduels restent en pause et peuvent être effacés dans les réglages avancés.",
   "Pressure out of range. You can stop infusions. Residual effects remain paused. Use advanced controls to reset them."):
   !Sync.wsOk?labels.offline:patient.scenario&&!hasClock?labels.resumeScenario:!freeAdult?labels.unavailable:hasClock?"":
   patient.resus?labels.resumeResus:canStart?labels.autoStart:labels.unsupported;
  if(condition.textContent!==reason)condition.textContent=reason;
  condition.hidden=!reason;
  toPhysiology.hidden=!canConfigure||!patient?.resus?.paused;
  drug.disabled=mode.disabled=!canAdminister||!!pending;
  for(const [key,choose] of favoriteButtons){
   choose.disabled=drug.disabled;
   choose.setAttribute("aria-pressed",String(key===drug.value));
  }
  const available=!!(canAdminister&&!pending&&catalog[drug.value]);
  route.disabled=amount.disabled=unit.disabled=!available;
  weightContext.hidden=!unit.value.includes("/kg");
  if(!weightContext.hidden)weightContext.textContent=labels.calculationWeight+" · "+measure(state.weight,"kg");
  submit.disabled=!available||!(amount.valueAsNumber>0);
  updateInfusions(state.infusions);
  const entries=state.active.map(entry=>[drugs[entry.drug],formats.effect.format(entry.intensity),
   entry.pending>0?labels.waiting:""]);
  const nextEffects=JSON.stringify(entries);
  if(effectKey!==nextEffects){
   effectKey=nextEffects;
   liveEffects.replaceChildren(...entries.map(([name,value,waiting])=>{
    const item=node("li","cc-therapy-effect");
    item.append(node("strong","",name),node("span","cc-therapy-measure",value),node("small","",waiting));
    return item;
   }));
  }
  noEffects.hidden=entries.length>0;
  fluids.hidden=!(state.fluidDelivered>0);
  if(!fluids.hidden)fluids.textContent=labels.fluid+" "+measure(state.fluidDelivered,"mL");
  const r=patient?.renal;
  urine.hidden=renal.hidden=!r;
  if(r){
   const ml=x=>measure(Math.round(x),"mL");
   urine.textContent=tr("Diuresi","Diurese","Diurèse","Urine output")+" "+ml(Math.floor(r.urine))+
    " · "+measure(Math.round(r.rate),"mL/h")+" ("+measure(Math.round(100*r.rate/state.weight)/100,"mL/kg/h")+") · "+
    tr("Cristalloidi − urine","Kristalloide − Urin","Cristalloïdes − urines","Crystalloids − urine")+" "+ml(r.intake-r.urine);
   const b=r.baseline, status=patient.diseaseStatus;
   const venous=patient.cardioPulmonary?.circulation?.venousPressure;
   comparison.hidden=!b||b.generation!==patient.disease?.generation||!!patient.resus||
    !Number.isFinite(venous)||!Number.isFinite(status?.sv)||!Number.isFinite(status.co)||!(b.sv>0);
   if(!comparison.hidden){
    const pair=(x,y,unit)=>formats.number.format(Math.round(10*x)/10)+" → "+measure(Math.round(10*y)/10,unit);
    comparison.textContent=tr("Dall’ultimo avvio di cristalloidi","Seit letzter Kristalloidgabe","Depuis le dernier début de perfusion de cristalloïdes","Since last crystalloid start")+
     " · "+simTime(state.elapsed-b.at)+" · "+ml(state.fluidDelivered-b.intake)+
     " · SV "+pair(b.sv,status.sv,"mL")+" ("+measure(Math.round(100*(status.sv/b.sv-1)),"%")+")"+
     " · CO "+pair(b.co,status.co,"L/min")+" · "+tr("P venosa","Venendruck","P veineuse","Venous pressure")+" "+pair(b.venous,venous,"mmHg");
   }
   metrics.textContent=(r.gfr==null?"":tr("Gradiente","Gradient","Gradient","Gradient")+" "+
    measure(Math.round(r.gradient),"mmHg")+" · GFR "+measure(Math.round(r.gfr),"mL/min")+" · ")+
    tr("Δ intravascolare","Δ intravasal","Δ intravasculaire","Intravascular Δ")+" "+ml(r.vascular)+" · "+
    tr("Δ interstiziale","Δ interstitiell","Δ interstitiel","Interstitial Δ")+" "+ml(r.interstitial);
  }
  preload.hidden=!!r||!(state.effectiveVolume>0);
  if(!preload.hidden)preload.textContent=labels.preload+" "+
   measure(Math.round(state.effectiveVolume*100)/100,tr("p.p.","Pp.","pp","pp"));
  const lastEntry=state.last;
  last.hidden=!hasClock&&!state.journal.length;
  last.textContent=(hasClock?labels.time:labels.paused)+" · "+simTime(state.elapsed)+
   (lastEntry?" · "+labels.last+" "+simTime(state.elapsed-lastEntry.at):"");
  const nextJournal=state.journal.length+":"+state.journal.at(-1)?.id;
  if(nextJournal!==journalKey){
   journalKey=nextJournal;
   historyEmpty.hidden=state.journal.length>0;
   history.replaceChildren(...[...state.journal].reverse().map(entry=>{
    const item=node("li");
    item.append(node("time","",simTime(entry.at)),node("span","",formatEvent(entry)));
    return item;
   }));
  }
  if(!weightDraft&&canonicalWeight!==state.weight)weight.value=state.weight;
  canonicalWeight=state.weight;
  weight.disabled=!canConfigure||!!pending||!state.weightEditable;
  saveWeight.disabled=weight.disabled||!weight.checkValidity()||weight.valueAsNumber===state.weight;
  weightLock.hidden=!!state.weightEditable;
  conduction.checked=state.automaticConduction;
  conduction.disabled=!canConfigure||!!pending;
  override.disabled=(!canConfigure&&!rangeRecovery)||!!pending||(!state.infusions.length&&!state.active.length&&!(state.effectiveVolume>0));
 }
 function reviseForm() {
  amount.value="";
  reviseOptions();
  sync();
 }
 drug.onchange=mode.onchange=reviseForm;
 amount.oninput=unit.onchange=sync;
 form.onsubmit=event=>{
  event.preventDefault();
  if(canAdminister&&!submit.disabled&&form.reportValidity())
   send(mode.value,{drug:drug.value,dose:amount.valueAsNumber,unit:unit.value,route:route.value});
 };
 weight.oninput=()=>{weightDraft=true;sync();};
 weightForm.onsubmit=event=>{
  event.preventDefault();
  if(!saveWeight.disabled&&weight.checkValidity())send("weight",{weight:weight.valueAsNumber});
 };
 conduction.onchange=()=>send("controls",{automaticConduction:conduction.checked});
 override.onclick=()=>send("clear");
 return {el:panel,sync,label:labels.therapy,airway:airway.el,oxygen:airway.oxygen};
}

root.SimtactTherapyPanel=Object.freeze({create});
})(globalThis);
