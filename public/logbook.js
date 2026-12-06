/* Shared observation composer for Observer and Regia. It writes observations only. */
(function(root){
 "use strict";

 const locales={it:"it-CH",de:"de-CH",fr:"fr-CH",en:"en-GB"};
 const languageIndex={it:0,de:1,fr:2,en:3};
 const labels={
  recording:["Registra un evento","Ereignis erfassen","Enregistrer un événement","Record an event"],
  training:["Solo dati di simulazione","Nur Simulationsdaten","Données de simulation uniquement","Simulation data only"],
  elapsed:["Durata dell’esercitazione","Übungsdauer","Durée de l’exercice","Exercise duration"],
  working:["Connesso","Verbunden","Connecté","Connected"],
  offline:["Disconnesso","Getrennt","Déconnecté","Disconnected"],
  waiting:["In attesa dell’avvio dell’esercitazione.","Warte auf den Übungsbeginn.","En attente du début de l’exercice.","Waiting for the exercise to start."],
  ended:["Esercitazione conclusa","Übung beendet","Exercice terminé","Exercise ended"],
  loading:["Caricamento…","Wird geladen…","Chargement…","Loading…"],
  cprTimer:["RCP osservata in corso","Beobachtete Reanimation läuft","RCP observée en cours","Observed CPR in progress"],
  recent:["Ultimi eventi","Letzte Ereignisse","Derniers événements","Recent events"],
  history:["Cronologia","Verlauf","Chronologie","Timeline"],
  older:["Mostra eventi precedenti","Frühere Ereignisse anzeigen","Afficher les événements précédents","Show earlier events"],
  empty:["Nessun evento registrato.","Keine Ereignisse erfasst.","Aucun événement enregistré.","No events recorded."],
  more:["Tutte le categorie","Alle Kategorien","Toutes les catégories","All categories"],
  preferences:["Preferenze del registro","Protokolleinstellungen","Préférences du journal","Logbook preferences"],
  shortcuts:["Scorciatoie per questo scenario","Schnellzugriffe für dieses Szenario","Raccourcis pour ce scénario","Shortcuts for this scenario"],
  shortcutHint:["Le categorie rimanenti sono disponibili in Tutte le categorie.","Weitere Kategorien stehen unter Alle Kategorien.","Les autres catégories restent accessibles dans Toutes les catégories.","Other categories are available under All categories."],
  editFavorite:["Modifica preferito","Favorit bearbeiten","Modifier le favori","Edit favourite"],
  pickFavorite:["Scegli un preferito","Favorit auswählen","Choisir un favori","Choose a favourite"],
  retry:["Riprova il salvataggio","Erneut speichern","Réessayer l’enregistrement","Retry saving"],
  unsure:["Connessione interrotta durante il salvataggio.","Verbindung beim Speichern getrennt.","Connexion pendant l’enregistrement interrompue.","Connection lost while saving."],
  unlink:["Rimuovi collegamento","Verknüpfung entfernen","Supprimer le lien","Remove link"],
  favorites:["Farmaci preferiti","Bevorzugte Medikamente","Médicaments favoris","Favourite medicines"],
  addFavorite:["Aggiungi preferito","Favorit hinzufügen","Ajouter un favori","Add favourite"],
  removeFavorite:["Rimuovi preferito","Favorit entfernen","Retirer le favori","Remove favourite"],
  favoriteHint:["Le preferenze restano su questo dispositivo.","Einstellungen bleiben auf diesem Gerät.","Les préférences restent sur cet appareil.","Preferences stay on this device."],
  medicine:["Farmaco o soluzione","Medikament oder Lösung","Médicament ou solution","Medicine or solution"],
  dose:["Dose o quantità","Dosis oder Menge","Dose ou quantité","Dose or amount"],
  unit:["Unità","Einheit","Unité","Unit"],
  route:["Via","Verabreichungsweg","Voie","Route"],
  action:["Azione osservata","Beobachtete Maßnahme","Action observée","Observed action"],
  note:["Nota","Notiz","Note","Note"],
  optionalNote:["Nota facoltativa","Optionale Notiz","Note facultative","Optional note"],
  details:["Aggiungi nota o modifica l’orario","Notiz oder andere Uhrzeit","Ajouter une note ou modifier l’heure","Add a note or change the time"],
  prior:["Registra un evento precedente","Früheres Ereignis erfassen","Enregistrer un événement antérieur","Record an earlier event"],
  priorHint:["Tempo trascorso dall’inizio dell’esercitazione.","Zeit seit Übungsbeginn.","Temps écoulé depuis le début de l’exercice.","Time elapsed since the exercise started."],
  minutes:["Minuti","Minuten","Minutes","Minutes"],
  seconds:["Secondi","Sekunden","Secondes","Seconds"],
  cancel:["Annulla","Abbrechen","Annuler","Cancel"],
  save:["Registra osservazione","Beobachtung erfassen","Enregistrer l’observation","Record observation"],
  correct:["Correggi","Korrigieren","Corriger","Correct"],
  correction:["Correggi osservazione","Beobachtung korrigieren","Corriger l’observation","Correct observation"],
  saveCorrection:["Salva correzione","Korrektur speichern","Enregistrer la correction","Save correction"],
  original:["Traccia delle modifiche","Änderungsverlauf","Historique des corrections","Correction history"],
  logged:["Registrato","Erfasst","Enregistré","Recorded"],
  recordedAt:["Registrato alle","Erfasst um","Enregistré à","Recorded at"],
  corrected:["Correzione salvata","Korrektur gespeichert","Correction enregistrée","Correction saved"],
  observed:["Osservazione umana","Menschliche Beobachtung","Observation humaine","Human observation"],
  applied:["Comando applicato","Angewendeter Befehl","Commande appliquée","Applied command"],
  device:["Dal dispositivo","Vom Gerät","Depuis l’appareil","From device"],
  system:["Evento del simulatore","Simulatorereignis","Événement du simulateur","Simulator event"],
  regia:["Regia","Regie","Régie","Instructor"],
  observer:["Observer","Observer","Observateur","Observer"],
  candidate:["Possibile coincidenza","Mögliche Übereinstimmung","Correspondance possible","Possible match"],
  candidateHint:["Controlla se si tratta dello stesso evento.","Prüfe, ob es dasselbe Ereignis ist.","Vérifiez s’il s’agit du même événement.","Check whether this is the same event."],
  linked:["Collegamento confermato","Bestätigte Verknüpfung","Lien confirmé","Confirmed match"],
  link:["Collega allo stesso evento","Demselben Ereignis zuordnen","Associer au même événement","Link to the same event"],
  timeError:["Il momento deve rientrare nell’esercitazione.","Die Zeit muss innerhalb der Übung liegen.","L’heure doit se situer pendant l’exercice.","Time must be within the exercise."],
  invalid:["Verifica i dati e riprova.","Prüfe die Daten und versuche es erneut.","Vérifiez les données et réessayez.","Check the details and try again."],
  stale:["Il registro è cambiato. Controlla l’evento e riprova.","Das Protokoll hat sich geändert. Prüfe das Ereignis und versuche es erneut.","Le journal a changé. Vérifiez l’événement et réessayez.","The log changed. Review the event and try again."],
  "invalid-time":["Il momento deve rientrare nell’esercitazione.","Die Zeit muss innerhalb der Übung liegen.","L’heure doit se situer pendant l’exercice.","Time must be within the exercise."],
  "not-related":["La corrispondenza non è più disponibile.","Die Übereinstimmung ist nicht mehr verfügbar.","La correspondance n’est plus disponible.","This match is no longer available."],
  "history-capacity":["Registro pieno. L’evento non è stato salvato.","Protokoll voll. Das Ereignis wurde nicht gespeichert.","Journal plein. L’événement n’a pas été enregistré.","Logbook full. The event was not saved."],
  rejected:["Operazione non riuscita.","Vorgang fehlgeschlagen.","L’opération a échoué.","The request failed."],
  sending:["Salvataggio…","Wird gespeichert…","Enregistrement…","Saving…"],
  categories:["Categorie","Kategorien","Catégories","Categories"],
  title:["Registro eventi","Ereignisprotokoll","Journal des événements","Event log"],
  medication:["Farmaci","Medikamente","Médicaments","Medicines"],
  infusion:["Infusioni","Infusionen","Perfusions","Infusions"],
  vascular:["Accessi vascolari","Gefäßzugänge","Accès vasculaires","Vascular access"],
  oxygen:["Ossigenazione","Oxygenierung","Oxygénation","Oxygenation"],
  ventilation:["Ventilazione","Beatmung","Ventilation","Ventilation"],
  place:["Posizionamento","Anlage","Mise en place","Placement"],
  assess:["Valutazione","Beurteilung","Évaluation","Assessment"],
  et:["Endotracheale","Endotracheal","Endotrachéale","Endotracheal"],
  sl:["Sublinguale","Sublingual","Sublinguale","Sublingual"],
  rectal:["Rettale","Rektal","Rectale","Rectal"],
  airway:["Vie aeree","Atemwege","Voies aériennes","Airway"],
  cpr:["RCP","Reanimation","RCP","CPR"],
  rhythm:["Ritmo","Rhythmus","Rythme","Rhythm"],
  defibrillation:["Defibrillazione","Defibrillation","Défibrillation","Defibrillation"],
  assessment:["Valutazione clinica","Klinische Beurteilung","Évaluation clinique","Clinical assessment"],
  diagnostics:["Diagnostica","Diagnostik","Diagnostic","Diagnostics"],
  procedure:["Procedure","Maßnahmen","Procédures","Procedures"],
  help:["Chiamata di aiuto","Hilfe rufen","Appel à l’aide","Call for help"],
  crm:["CRM","CRM","CRM","CRM"],
  crmCategory:["Aspetto del lavoro di squadra","Aspekt der Teamarbeit","Aspect du travail d’équipe","Aspect of teamwork"],
  tone:["Classificazione","Einordnung","Classification","Classification"],
  leadership:["Leadership","Führung","Leadership","Leadership"],
  communication:["Comunicazione","Kommunikation","Communication","Communication"],
  "closed-loop":["Comunicazione a circuito chiuso","Closed-Loop-Kommunikation","Communication en boucle fermée","Closed-loop communication"],
  "task-distribution":["Distribuzione dei compiti","Aufgabenverteilung","Répartition des tâches","Task allocation"],
  "situational-awareness":["Consapevolezza della situazione","Situationsbewusstsein","Conscience de la situation","Situational awareness"],
  "decision-making":["Processo decisionale","Entscheidungsfindung","Prise de décision","Decision-making"],
  "resource-use":["Uso delle risorse","Ressourcennutzung","Utilisation des ressources","Resource use"],
  safety:["Sicurezza","Sicherheit","Sécurité","Safety"],
  positive:["Punto positivo","Positiver Punkt","Point positif","Positive point"],
  discussion:["Punto da discutere","Diskussionspunkt","Point à discuter","Discussion point"],
  neutral:["Neutra","Neutral","Neutre","Neutral"],
  other:["Altri eventi","Weitere Ereignisse","Autres événements","Other events"],
  otherRoute:["Altra via","Anderer Weg","Autre voie","Other route"],
  administer:["Somministrazione","Verabreichung","Administration","Administration"],
  start:["Inizio","Beginn","Début","Start"],
  stop:["Fine","Ende","Fin","Stop"],
  adjust:["Modifica","Änderung","Ajustement","Adjustment"],
  check:["Controllo","Kontrolle","Contrôle","Check"],
  shock:["Scarica","Schock","Choc","Shock"],
  rosc:["ROSC","ROSC","RACS","ROSC"],
  establish:["Posizionamento","Anlage","Mise en place","Placement"],
  remove:["Rimozione","Entfernung","Retrait","Removal"],
  request:["Richiesta","Anforderung","Demande","Request"],
  sample:["Prelievo","Entnahme","Prélèvement","Sample"],
  result:["Risultato","Ergebnis","Résultat","Result"],
  perform:["Esecuzione","Durchführung","Réalisation","Performed"],
  call:["Chiamata","Anruf","Appel","Call"],
  noteAction:["Annotazione","Notiz","Annotation","Note"],
  iv:["EV","IV","IV","IV"],
  io:["IO","IO","IO","IO"],
  im:["IM","IM","IM","IM"],
  sc:["SC","SC","SC","SC"],
  po:["Orale","Oral","Orale","Oral"],
  inh:["Inalatoria","Inhalativ","Inhalée","Inhaled"],
  in:["Intranasale","Intranasal","Intranasale","Intranasal"],
  scenario:["Scenario","Szenario","Scénario","Scenario"],
  resuscitation:["Rianimazione","Reanimation","Réanimation","Resuscitation"],
  therapy:["Terapia","Therapie","Traitement","Treatment"],
  respiration:["Respirazione","Atmung","Respiration","Respiration"],
  disease:["Patologia","Erkrankung","Pathologie","Disease"],
  vitals:["Vitali","Vitalwerte","Constantes","Vital signs"],
  devices:["Dispositivi","Geräte","Appareils","Devices"],
  alarms:["Allarmi","Alarme","Alarmes","Alarms"],
  physiology:["Fisiologia","Physiologie","Physiologie","Physiology"],
  phase:["Cambio di fase","Phasenwechsel","Changement de phase","Phase change"],
  resume:["Ripresa","Fortsetzung","Reprise","Resumed"],
  pause:["Pausa","Pause","Pause","Pause"],
  ready:["Referto disponibile","Befund verfügbar","Compte rendu disponible","Result available"],
  publish:["Referto pubblicato","Befund veröffentlicht","Compte rendu publié","Result published"],
  doseAction:["Dose","Dosis","Dose","Dose"],
  monitor:["Monitor","Monitor","Moniteur","Monitor"],
  free:["Sessione libera","Freie Sitzung","Session libre","Free session"],
 };

 const categories=Object.freeze({
  medication:["administer"],infusion:["start","adjust","stop"],vascular:["place","remove"],
  oxygen:["start","adjust","stop"],ventilation:["start","adjust","stop"],airway:["place","check","remove"],
  cpr:["start","stop"],rhythm:["check"],defibrillation:["shock"],assessment:["check","rosc"],
  diagnostics:["request","sample","result"],procedure:["perform"],help:["call"],crm:["note"],other:["other"]
 });
 const categoryKeys=Object.keys(categories);
 const shortcutsDefault=categoryKeys;
 const routes=["iv","io","im","sc","po","in","inh","et","sl","rectal","other"];
 const crmCategories=["leadership","communication","closed-loop","task-distribution","situational-awareness","decision-making","resource-use","safety"];
 const crmTones=["positive","discussion","neutral"];
 const quickCategories=new Set(["oxygen","ventilation","airway","cpr","rhythm","defibrillation","assessment","diagnostics","procedure","help"]);

 function routeKey(key){return key==="other"?"otherRoute":key;}

 function translate(language,key){
  return labels[key]?.[languageIndex[language]??0]??"";
 }
 function el(tag,css,text){
  const node=document.createElement(tag);
  if(css)node.className=css;
  if(text!==undefined)node.textContent=text;
  return node;
 }
 function labelled(title,node){
  const label=el("label","lb-field");
  label.append(el("span","",title),node);
  return label;
 }
 function select(items){
  const field=el("select");
  for(const [key,text] of items){
   const option=el("option","",text);
   option.value=key;
   field.append(option);
  }
  return field;
 }
 function button(text,run,css="lb-button"){
  const node=el("button",css,text);
  node.type="button";
  if(run)node.onclick=run;
  return node;
 }
 function delayLabel(seconds){
  if(!Number.isFinite(seconds))return "–:––";
  const elapsed=Math.max(0,Math.floor(seconds));
  const digits=value=>String(value).padStart(2,"0");
  if(elapsed>=3600)return digits(Math.floor(elapsed/3600))+":"+digits(Math.floor(elapsed/60)%60)+":"+digits(elapsed%60);
  return digits(Math.floor(elapsed/60))+":"+digits(elapsed%60);
 }
 function preferRead(key,fallback){
  try{
   const stored=localStorage.getItem("simtact.logbook."+key);
   return stored===null?fallback:JSON.parse(stored);
  }catch{return fallback;}
 }
 function preferSave(key,value){
  try{localStorage.setItem("simtact.logbook."+key,JSON.stringify(value));}catch{/* Preferences remain in this view. */}
 }
 function describe(event,language){
  const t=key=>translate(language,key);
  const fields=event?.event??event?.data?.event??event?.data??{};
  const category=fields.category??event?.category;
  const type=fields.action??event?.type;
  const label=t(category)||(event?.kind==="accepted"?t("applied"):t("system"));
  const action=category==="crm"&&fields.crmCategory?t(fields.crmCategory):t(type==="note"?"noteAction":type==="dose"?"doseAction":type);
  return action&&action!==label?[label,action].join(" · "):label;
 }

 function mount({host,language="it",send,canSend,role}){
  if(!host||typeof send!=="function"||typeof canSend!=="function")return null;
  const t=key=>translate(language,key);
  const number=Intl.NumberFormat(locales[language]??locales.it,{maximumFractionDigits:6});
  const time=Intl.DateTimeFormat(locales[language]??locales.it,{timeStyle:"medium"});
  let run=null,entries=[],pending=null,loadId=null,queued=false,showAll=false,scenarioKey="",snapshotKey="";
  let latestCpr=null,loadTimeout,mutationTimeout,changeTimeout;
  let syncedAt=0,syncedAtPerformance=0,composer=null;
  let favorites=preferRead("favorites",[]);
  if(!Array.isArray(favorites))favorites=[];
  favorites=favorites.filter(item=>item&&typeof item.medication==="string").slice(0,16);

  host.classList.add("lb-logbook");
  if(role==="regia")host.classList.add("lb-regia");
  const header=el("header","lb-header");
  const exercise=el("p","lb-exercise",t("title"));
  const timerGroup=el("div","lb-timer-group");
  const elapsedLabel=el("span","lb-caption",t("elapsed"));
  const elapsed=el("time","lb-clock","–:––");
  elapsed.setAttribute("role","timer");
  elapsed.setAttribute("aria-label",t("elapsed"));
  timerGroup.append(elapsedLabel,elapsed);
  const connectionState=el("span","lb-connection",t("offline"));
  connectionState.setAttribute("role","status");
  const contextualTimer=el("p","lb-contextual-timer");
  contextualTimer.hidden=true;
  const runState=el("p","lb-caption",t("waiting"));
  header.append(exercise,timerGroup,connectionState,contextualTimer,runState);

  const status=el("p","lb-status");
  status.setAttribute("role","status");
  const retry=button(t("retry"),()=>retryPending());
  retry.hidden=true;

  const workspace=el("div","lb-workspace");
  const controls=el("section","lb-controls");
  const heading=el("h3","",t("recording"));
  const shortcutGrid=el("div","lb-category-grid");
  const remaining=el("details","lb-extra-categories");
  const otherGrid=el("div","lb-category-grid");
  remaining.append(el("summary","",t("more")),otherGrid);
  const formHost=el("div","lb-compose");formHost.hidden=true;
  const prefs=el("details","lb-preferences");
  const categoryPrefs=el("fieldset","lb-shortcut-prefs");
  categoryPrefs.append(el("legend","",t("shortcuts")),el("p","lb-caption",t("shortcutHint")));
  const categoryOptions=el("div","lb-category-options");
  categoryPrefs.append(categoryOptions);
  const favoriteHeading=el("h4","",t("favorites"));
  const favoriteList=el("ul","lb-favorites");
  const favoriteForm=el("form","lb-favorite-form");
  let editingFavorite=-1;

  function medicationFields(prefix){
   const area=el("div","lb-medication");
   const medicine=el("input");
   medicine.type="text";medicine.maxLength=80;medicine.autocomplete="off";
   medicine.name=prefix+"medication";
   const dose=el("input");
   dose.type="number";dose.inputMode="decimal";dose.step="any";dose.min="0";dose.name=prefix+"dose";
   const unit=el("input");
   unit.type="text";unit.maxLength=24;unit.autocomplete="off";unit.name=prefix+"unit";
   const route=select([["","—"],...routes.map(key=>[key,t(routeKey(key))])]);
   route.name=prefix+"route";
   area.append(labelled(t("medicine"),medicine),labelled(t("dose"),dose),labelled(t("unit"),unit),labelled(t("route"),route));
   function fill(value={}){
    medicine.value=value.medication??"";
    dose.value=value.dose??"";
    unit.value=value.unit??"";
    route.value=value.route??"";
   }
   function contents(){
    const payload={};
    if(medicine.value.trim())payload.medication=medicine.value.trim();
    if(dose.value!=="")payload.dose=dose.valueAsNumber;
    if(unit.value.trim())payload.unit=unit.value.trim();
    if(route.value)payload.route=route.value;
    return payload;
   }
   return {area,medicine,dose,unit,route,fill,contents};
  }

  const favoriteFields=medicationFields("favorite-");
  favoriteFields.medicine.required=true;
  const favoriteSave=el("button","lb-button",t("addFavorite"));
  favoriteSave.type="submit";
  favoriteForm.append(favoriteFields.area,favoriteSave);
  favoriteForm.onsubmit=event=>{
   event.preventDefault();
   const favorite=favoriteFields.contents();
   if(!favorite.medication||!validDose(favorite)){
    showStatus(t("invalid"));
    return;
   }
   if(editingFavorite<0){
    editingFavorite=favorites.findIndex(item=>item.medication.toLowerCase()===favorite.medication.toLowerCase());
   }
   if(editingFavorite<0){
    if(favorites.length>=16){showStatus(t("rejected"));return;}
    favorites.push(favorite);
   }else favorites[editingFavorite]=favorite;
   preferSave("favorites",favorites);
   editingFavorite=-1;
   favoriteFields.fill();
   favoriteSave.textContent=t("addFavorite");
   renderFavorites();
   showStatus(t("logged"));
  };
  prefs.append(el("summary","",t("preferences")),categoryPrefs,favoriteHeading,el("p","lb-caption",t("favoriteHint")),favoriteList,favoriteForm);
  controls.append(heading,shortcutGrid,remaining,formHost,prefs);

  const timeline=el("section","lb-timeline");
  const recentTitle=el("h3","",t("recent"));
  const history=button(t("history"),()=>{
   showAll=!showAll;
   recentTitle.textContent=t(showAll?"history":"recent");
   history.textContent=t(showAll?"recent":"history");
   history.setAttribute("aria-expanded",String(showAll));
   renderHistory();
  },"lb-button lb-history");
  history.setAttribute("aria-expanded","false");
  const timelineHead=el("div","lb-timeline-head");timelineHead.append(recentTitle,history);
  const list=el("ul","lb-recent");
  timeline.append(timelineHead,list);
  workspace.append(controls,timeline);
  host.replaceChildren(header,status,retry,workspace);

  function showStatus(text){
   if(status.textContent!==text)status.textContent=text;
  }
  function validDose(payload){
   return payload.dose===undefined||Number.isFinite(payload.dose)&&payload.dose>0&&payload.dose<=1e9&&Boolean(payload.unit);
  }
  function timestamp(){
   return syncedAt+Math.max(0,performance.now()-syncedAtPerformance);
  }
  function exerciseLimit(){
   return run ? (run.endedAt??timestamp()) : 0;
  }
  function ordered(){
   return entries.slice().sort((first,second)=>second.observedAt-first.observedAt||second.registeredAt-first.registeredAt);
  }
  function updateClocks(){
   const duration=run?delayLabel((exerciseLimit()-run.startedAt)/1000):"–:––";
   if(elapsed.textContent!==duration)elapsed.textContent=duration;
   const exerciseState=run?.endedAt!=null?t("ended"):run?"":t("waiting");
   if(runState.textContent!==exerciseState)runState.textContent=exerciseState;
   runState.hidden=!exerciseState;
   contextualTimer.hidden=!run||run.endedAt!=null||latestCpr?.event?.action!=="start";
   if(!contextualTimer.hidden){
    const value=t("cprTimer")+" · "+delayLabel((exerciseLimit()-latestCpr.observedAt)/1000);
    if(contextualTimer.textContent!==value)contextualTimer.textContent=value;
   }
  }
  function updateAvailability(){
   const online=canSend();
   const state=t(online?"working":"offline");
   if(connectionState.textContent!==state)connectionState.textContent=state;
   connectionState.dataset.online=String(online);
   host.querySelectorAll(".lb-category,.lb-submit,.lb-edit,.lb-link").forEach(control=>{
    control.disabled=!online||!run||Boolean(pending);
   });
   retry.hidden=!pending?.unsure||!online;
  }
  function renderShortcuts(){
   const stored=preferRead("shortcuts."+scenarioKey,shortcutsDefault);
   const chosen=new Set(Array.isArray(stored)?stored.filter(key=>Object.hasOwn(categories,key)):shortcutsDefault);
   shortcutGrid.replaceChildren();
   otherGrid.replaceChildren();
   categoryOptions.replaceChildren();
   for(const category of categoryKeys){
    const opener=button(t(category),()=>begin(category,{opener}),"lb-button lb-category");
    opener.dataset.category=category;
    (chosen.has(category)?shortcutGrid:otherGrid).append(opener);
    const option=el("input");option.type="checkbox";option.checked=chosen.has(category);
    const label=el("label","lb-check");label.append(option,t(category));
    option.onchange=()=>{
     if(option.checked)chosen.add(category);else chosen.delete(category);
     preferSave("shortcuts."+scenarioKey,Array.from(chosen));
     (option.checked?shortcutGrid:otherGrid).append(opener);
     remaining.hidden=!otherGrid.childElementCount;
    };
    categoryOptions.append(label);
   }
   remaining.hidden=!otherGrid.childElementCount;
   updateAvailability();
  }
  function renderFavorites(){
   favoriteList.replaceChildren();
   for(const [index,favorite] of favorites.entries()){
    const item=el("li");
    const text=[favorite.medication,favorite.dose===undefined?"":number.format(favorite.dose),favorite.unit,t(routeKey(favorite.route))].filter(Boolean).join(" ");
    item.append(el("span","",text),
     button(t("editFavorite"),()=>{
      editingFavorite=index;favoriteFields.fill(favorite);favoriteSave.textContent=t("save");favoriteFields.medicine.focus();
     }),
     button(t("removeFavorite"),()=>{
      favorites.splice(index,1);
      if(editingFavorite===index){editingFavorite=-1;favoriteFields.fill();favoriteSave.textContent=t("addFavorite");}
      else if(editingFavorite>index)editingFavorite--;
      preferSave("favorites",favorites);renderFavorites();
     }));
    favoriteList.append(item);
   }
  }
  function cancelComposition(returnFocus=true){
   const opener=composer?.opener;
   composer=null;
   formHost.hidden=true;
   formHost.replaceChildren();
   if(returnFocus&&opener?.isConnected)opener.focus();
  }
  function begin(category,{item=null,opener=null}={}){
   if(!run||!canSend()||pending)return;
   const data=item?.event??{category};
   const form=el("form","lb-event-form");
   const title=el("h4","",item?t("correction")+" · "+t(category):t(category));
   title.tabIndex=-1;
   const actionKeys=[...categories[category]];
   if(data.action&&!actionKeys.includes(data.action))actionKeys.push(data.action);
   const actionLabel=key=>t(key==="note"?"noteAction":key);
   const action=select(actionKeys.map(key=>[key,actionLabel(key)]));
   action.name="action";
   if(data.action)action.value=data.action;
   const actions=labelled(t("action"),action);
   actions.hidden=actionKeys.length<2;
   const hasQuickActions=!item&&run.endedAt==null&&quickCategories.has(category);
   const main=hasQuickActions?el("div","lb-additional-fields"):form;
   form.append(title);
   if(hasQuickActions){
    const quick=el("div","lb-quick-actions");
    for(const key of actionKeys){
     const actionButton=button(actionLabel(key),()=>mutate("log-add",{event:{category,action:key}}),"lb-button lb-submit");
     quick.append(actionButton);
    }
    form.append(quick);
   }
   main.append(actions);
   let drug=null,access=null,crmSubtype=null,crmTone=null;
   if(category==="medication"||category==="infusion"){
    drug=medicationFields("event-");
    drug.fill(data);drug.medicine.required=true;
    if(favorites.length){
     const choice=select([["","—"],...favorites.map((favorite,index)=>[String(index),favorite.medication])]);
     choice.name="favorite";
     choice.onchange=()=>{if(choice.value!=="")drug.fill(favorites[Number(choice.value)]);};
     main.append(labelled(t("pickFavorite"),choice));
    }
    main.append(drug.area);
   }else if(category==="vascular"){
    const accessRoutes=["iv","io"];
    if(data.route&&!accessRoutes.includes(data.route))accessRoutes.push(data.route);
    access=select(accessRoutes.map(key=>[key,t(routeKey(key))]));
    access.name="vascular-route";
    if(data.route)access.value=data.route;
    main.append(labelled(t("route"),access));
   }else if(category==="crm"){
    crmSubtype=select([["","—"],...crmCategories.map(key=>[key,t(key)])]);
    crmSubtype.name="crmCategory";crmSubtype.value=data.crmCategory??"";
    crmTone=select([["","—"],...crmTones.map(key=>[key,t(key)])]);
    crmTone.name="tone";crmTone.value=data.tone??"";
    main.append(labelled(t("crmCategory"),crmSubtype),labelled(t("tone"),crmTone));
   }
   const note=el("textarea");note.name="text";note.rows=2;note.maxLength=160;note.value=data.text??"";
   note.required=category==="other";
   main.append(labelled(t(note.required?"note":"optionalNote"),note));
   const earlier=el("details","lb-retrospective");
   const retroFields=el("div","lb-retro-fields");
   const mins=el("input"),secs=el("input");
   for(const input of [mins,secs]){
    input.type="number";input.inputMode="numeric";input.min="0";input.step="1";
    input.value="0";
   }
   mins.name="minutes";secs.name="seconds";
   secs.max="59";
   retroFields.append(labelled(t("minutes"),mins),labelled(t("seconds"),secs));
   if(item){
    const offset=Math.max(0,Math.floor((item.observedAt-run.startedAt)/1000));
    mins.value=String(Math.floor(offset/60));secs.value=String(offset%60);
   }else if(run.endedAt!=null){
    const offset=Math.max(0,Math.floor((run.endedAt-run.startedAt)/1000));
    mins.value=String(Math.floor(offset/60));secs.value=String(offset%60);
   }
   let timeChanged=false;
   retroFields.oninput=()=>{timeChanged=true;};
   earlier.open=Boolean(item)||run.endedAt!=null;
   earlier.append(el("summary","",t("prior")),el("p","lb-caption",t("priorHint")),retroFields);
   main.append(earlier);
   const submit=el("button","lb-button lb-primary lb-submit",t(item?"saveCorrection":"save"));
   submit.type="submit";
   const choices=el("div","lb-form-actions");
   choices.append(submit);
   if(!hasQuickActions)choices.append(button(t("cancel"),()=>cancelComposition()));
   main.append(choices);
   if(hasQuickActions){
    const advanced=el("details","lb-advanced-observation");
    advanced.append(el("summary","",t("details")),main);
    const dismiss=button(t("cancel"),()=>cancelComposition());
    form.append(advanced,dismiss);
   }
   form.onsubmit=event=>{
    event.preventDefault();
    let observedAt=item?.observedAt;
    if(earlier.open&&(!item||timeChanged)){
     observedAt=run.startedAt+(mins.valueAsNumber*60+secs.valueAsNumber)*1000;
     if(!Number.isFinite(observedAt)||observedAt<run.startedAt||observedAt>exerciseLimit()){
      showStatus(t("timeError"));mins.focus();return;
     }
    }
    const payload={category,action:action.value,...(note.value.trim()?{text:note.value.trim()}:{}),
     ...(drug?.contents()??{}),...(access?{route:access.value}:{})};
    if(!validDose(payload)){
     showStatus(t("invalid"));drug?.unit.focus();return;
    }
    if(crmSubtype?.value)payload.crmCategory=crmSubtype.value;
    if(crmTone?.value)payload.tone=crmTone.value;
    const draft={event:payload,...(observedAt!==undefined?{observedAt}:{})};
    mutate(item?"log-correct":"log-add",draft,item);
   };
   composer={opener,form,generation:run.generation};
   formHost.replaceChildren(form);
   formHost.hidden=false;
   formHost.scrollIntoView({block:"nearest"});
   title.focus({preventScroll:true});
  }

  function readDetails(value){
   const fields=value??{};
   return [fields.medication,
    fields.dose===undefined?"":[number.format(fields.dose),fields.unit].filter(Boolean).join(" "),
    t(routeKey(fields.route)),t(fields.tone),fields.text].filter(Boolean).join(" · ");
  }
  function displayEvent(item){
   const detail=el("div","lb-entry");
   const eventTime=el("time","lb-at",delayLabel((item.observedAt-run.startedAt)/1000));
   eventTime.dateTime=new Date(item.observedAt).toISOString();
   const title=el("strong","",describe(item,language));
   const line=el("div","lb-entry-head");line.append(eventTime,title);
   detail.append(line);
   const human=item.source==="logbook";
   const provenance=t(human?"observed":item.kind==="accepted"?"applied":item.kind==="observed"?"device":"system");
   const roleText=t(item.role);
   const source=el("span","lb-source",roleText?[provenance,roleText].join(" · "):provenance);
   source.dataset.kind=human?"observation":item.kind;
   detail.append(source);
   const summary=readDetails(item.event);
   if(summary)detail.append(el("p","lb-event-note",summary));
   if(!human)return detail;

   if(item.registeredAt!==item.observedAt){
    detail.append(el("p","lb-caption",t("recordedAt")+" "+time.format(item.registeredAt)));
   }
   if(item.trail?.length){
    const trail=el("details","lb-trail");
    trail.append(el("summary","",t("original")));
    const revisions=el("ol"),original=el("li");
    original.textContent=[
     delayLabel((item.original.observedAt-run.startedAt)/1000),
     describe({event:item.original.event},language),
     readDetails(item.original.event)
    ].filter(Boolean).join(" · ");
    revisions.append(original);
    for(const entry of item.trail){
     const label=entry.type==="correction"?t("corrected"):entry.related?t("linked"):t("unlink");
     const content=[time.format(entry.registeredAt),t(entry.role),label,readDetails(entry.event)].filter(Boolean);
     if(entry.event)content.push(describe(entry,language));
     revisions.append(el("li","",content.join(" · ")));
    }
    trail.append(revisions);
    detail.append(trail);
   }
   if(item.related){
    const linked=el("div","lb-correlation");
    linked.append(el("span","lb-match",t("linked")));
    if(item.canEdit){
     linked.append(button(t("unlink"),()=>mutate("log-link",{related:null},item),"lb-button lb-link"));
    }
    detail.append(linked);
   }else if(item.candidates?.length){
    const matches=el("details","lb-candidates");
    matches.append(el("summary","",t("candidate")),el("p","lb-caption",t("candidateHint")));
    for(const related of item.candidates){
     const existing=entries.find(entry=>entry.id===related);
     if(!existing)continue;
     const description=delayLabel((existing.observedAt-run.startedAt)/1000)+" · "+describe(existing,language);
     if(item.canEdit){
      const link=button(t("link")+" · "+description,()=>mutate("log-link",{related},item),"lb-button lb-link");
      matches.append(link);
     }else matches.append(el("p","",description));
    }
    detail.append(matches);
   }
   if(item.canEdit){
    const edit=button(t("correct"),()=>begin(item.event.category,{item,opener:edit}),"lb-button lb-edit");
    detail.append(edit);
   }
   return detail;
  }
  function renderHistory(){
   list.replaceChildren();
   if(!run||!entries.length){
    list.append(el("li","lb-caption",t("empty")));
    return;
   }
   const orderedEntries=ordered();
   const official=new Set(orderedEntries.filter(item=>item.source!=="logbook").map(item=>item.id));
   const grouped=new Map();
   for(const item of orderedEntries){
    if(item.related&&official.has(item.related)){
     const matches=grouped.get(item.related)??[];
     matches.push(item);
     grouped.set(item.related,matches);
    }
   }
   const main=orderedEntries.filter(item=>!item.related||!official.has(item.related));
   for(const item of (showAll?main:main.slice(0,8))){
    const row=el("li","lb-row");row.dataset.eventId=item.id;
    row.append(displayEvent(item));
    for(const match of grouped.get(item.id)??[]){
     const related=displayEvent(match);related.classList.add("lb-related");
     row.append(related);
    }
    list.append(row);
   }
  }

  function refresh(){
   if(!canSend()){updateAvailability();return false;}
   if(loadId||pending&&!pending.unsure){queued=true;return false;}
   queued=false;
   const id=crypto.randomUUID();
   if(send("history",{type:"log-get",id})===false)return false;
   loadId=id;
   loadTimeout=setTimeout(()=>{
    if(loadId!==id)return;
    loadId=null;
    if(canSend()&&host.getClientRects().length)refresh();
   },7000);
   return true;
  }
  function changed(){
   clearTimeout(changeTimeout);
   if(host.getClientRects().length)changeTimeout=setTimeout(refresh,120);
  }
  function markUnsure(){
   if(!pending||pending.unsure)return;
   pending.unsure=true;
   showStatus(t("unsure"));
   updateAvailability();
  }
  function connection(){
   if(!canSend()){
    queued=false;loadId=null;
    clearTimeout(changeTimeout);
    clearTimeout(loadTimeout);
    clearTimeout(mutationTimeout);
    markUnsure();
   }else if(host.getClientRects().length)refresh();
   updateAvailability();
  }
  function retryPending(){
   if(!pending?.unsure||!canSend())return;
   if(send("history",pending.command)===false)return;
   pending.unsure=false;
   mutationTimeout=setTimeout(markUnsure,10000);
   showStatus(t("sending"));
   updateAvailability();
  }
  function mutate(type,fields,item){
   if(!canSend()||!run||pending)return;
   const command={
    type,id:crypto.randomUUID(),generation:run.generation,...fields,
    ...(item?{target:item.id,expected:item.revision}:{})
   };
   if(send("history",command)===false){showStatus(t("offline"));return;}
   pending={command,unsure:false};
   mutationTimeout=setTimeout(markUnsure,10000);
   showStatus(t("sending"));
   updateAvailability();
  }
  function receive(data){
   if(typeof data?.id!=="string")return false;
   const fromLoad=data.id===loadId;
   const fromMutation=data.id===pending?.command.id;
   if(!fromLoad&&!fromMutation)return false;
   if(fromLoad){loadId=null;clearTimeout(loadTimeout);}
   const request=pending?.command;
   if(fromMutation){pending=null;clearTimeout(mutationTimeout);}
   if(data.reason){
    showStatus(t(data.reason)||t(["logbook-conflict","generation"].includes(data.reason)?"stale":"rejected"));
   }else if(fromMutation){
    const messages={"log-correct":"corrected","log-add":"logged","log-link":request.related?"linked":"unlink"};
    if(request.type!=="log-link")cancelComposition();
    showStatus(t(messages[request.type]));
   }
   if(!data.reason){
    if(Number.isFinite(data.serverNow)){
     syncedAt=data.serverNow;syncedAtPerformance=performance.now();
    }
    if(Object.hasOwn(data,"run")){
     const previous=run?.generation;
     run=data.run??null;
     exercise.textContent=run?.scenario?.title||t(run?"free":"title");
     const key=run?.scenario?.id||run?.scenario?.title||run?.scenario?.mode||"";
     if(key!==scenarioKey){scenarioKey=key;renderShortcuts();}
     if(composer&&run?.generation!==previous)cancelComposition(false);
    }
    if(Array.isArray(data.events)){
     entries=data.events;
     const key=JSON.stringify([run?.generation,entries]);
     if(key!==snapshotKey){
      snapshotKey=key;
      latestCpr=ordered().find(item=>item.source==="logbook"&&item.event?.category==="cpr")??null;
      renderHistory();
     }
    }
   }
   updateClocks();
   updateAvailability();
   if(queued||(fromMutation&&!Array.isArray(data.events)))refresh();
   return true;
  }

  renderShortcuts();
  renderFavorites();
  renderHistory();
  setInterval(()=>{if(host.getClientRects().length)updateClocks();},500);
  updateAvailability();
  return Object.freeze({receive,changed,refresh,connection});
 }

 root.SimtactLogbook=Object.freeze({mount,describe});
})(globalThis);
