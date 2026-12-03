/* SIMTACT Command Center: instructor-only progressive enhancement.
 * No changes to participant monitor DOM or scenario schema.
 */
(function(root){
"use strict";
const tr=(it,de,fr,en)=>({it,de,fr,en})[typeof LANG==="undefined"?"it":LANG]||it;
const by=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
function makeResuscitation(regia,manual){
 const panel=node("details","cc-panel cc-resus");panel.id="ccResuscitation";
 const summary=node("summary","",tr("Rianimazione","Reanimation","Réanimation","Resuscitation"));
 const badge=node("span","cc-resus-phase");badge.setAttribute("role","status");summary.append(badge);
 const reason=node("p","note cc-resus-reason");
 const messages={
  offline:tr("Connessione necessaria per controllare la rianimazione.","Die Steuerung der Reanimation benötigt eine Verbindung.","Une connexion est nécessaire pour piloter la réanimation.","Resuscitation controls need a connection."),
  unavailable:tr("Disponibile per il paziente adulto libero.","Für den freien erwachsenen Patienten verfügbar.","Disponible pour un patient adulte hors scénario.","Available for an adult patient outside a scenario."),
  active:tr("La Regia che controlla il clock può passare all’arresto.","Die Regie mit Kontrolle über die Uhr kann den Kreislaufstillstand auslösen.","La régie qui contrôle la simulation peut déclencher l’arrêt circulatoire.","The instructor controlling the clock can start cardiac arrest."),
  stale:tr("Lo stato della sessione è cambiato. Controlla e riprova.","Der Sitzungszustand hat sich geändert. Prüfen und erneut versuchen.","L’état de la session a changé. Vérifiez-le puis réessayez.","The session changed. Check its state and try again."),
  rhythm:tr("Per il ROSC seleziona e applica un ritmo organizzato con frequenza maggiore di zero.","Für ROSC einen organisierten Rhythmus mit einer Frequenz über null auswählen und übernehmen.","Pour la RACS, sélectionner et appliquer un rythme organisé à une fréquence supérieure à zéro.","To enable ROSC, select and apply an organized rhythm with a rate above zero."),
  noBaseline:tr("Il recupero richiede una perfusione prearresto registrata.","Die Erholung erfordert einen gespeicherten Perfusionswert vor dem Stillstand.","La reprise nécessite une perfusion pré-arrêt enregistrée.","Recovery requires a recorded pre-arrest perfusion.")
 };
 const formatting=new Intl.NumberFormat(typeof LANG==="undefined"?"it":LANG,{minimumFractionDigits:1,maximumFractionDigits:1});
 const statusNames={
  arrest:tr("Arresto","Kreislaufstillstand","Arrêt circulatoire","Cardiac arrest"),
  cpr:tr("RCP","CPR","RCP","CPR"),
  rosc:tr("ROSC","ROSC","RACS","ROSC")
 };
 const organized=new Set(["sinus","af","svt","bav1","bav2a","bav2b","bav3","paced"]);
 const noRate=new Set(["vf","asys"]);
 const readyForROSC=(rhythm,hr)=>organized.has(rhythm)&&hr>0;
 function action(id,label,cls="btn"){
  const button=node("button",cls,label);button.type="button";button.dataset.resusAction=id;
  return button;
 }
 function send(type,extra={}){
  const run=regia.s?.resus?.paused?undefined:regia.s?.hemoRun||undefined;
  const ok=Sync.command("resus",{type,run,...extra});
  feedback.textContent=ok?"":messages.offline;
  return ok;
 }
 const start=action("arrest",tr("Avvia arresto","Stillstand auslösen","Déclencher l’arrêt","Start cardiac arrest"),"btn danger");
 const controls=node("div","cc-resus-actions");
 const compress=action("cpr","","btn primary");
 const rosc=action("rosc",tr("Conferma ROSC","ROSC bestätigen","Confirmer la RACS","Confirm ROSC"));
 const resume=action("resume",tr("Riprendi simulazione","Simulation fortsetzen","Reprendre la simulation","Resume simulation"),"btn primary");
 const rearrest=action("rearrest",tr("Nuovo arresto","Erneuter Stillstand","Nouvel arrêt","Re-arrest"),"btn danger");
 const takeover=action("manual",tr("Controllo manuale","Manuelle Steuerung","Contrôle manuel","Manual control"));
 controls.append(compress,rosc,resume,rearrest,takeover);
 const roscHint=node("p","note",messages.rhythm);
 const readings=node("dl","cc-resus-readings");
 const values={};
 for(const [key,label] of [
  ["heart",tr("Contrazione miocardica","Herzkontraktion","Contraction myocardique","Myocardial contraction")],
  ["arterial",tr("Pressione arteriosa","Arterieller Druck","Pression artérielle","Arterial pressure")],
  ["spontaneous",tr("Flusso spontaneo","Spontaner Blutfluss","Débit spontané","Spontaneous flow")],
  ["compressions",tr("Flusso da compressioni","Kompressionsblutfluss","Débit des compressions","Compression flow")]
 ]){
  const cell=node("div"),value=node("dd");value.dataset.resusReading=key;
  cell.append(node("dt","",label),value);readings.append(cell);values[key]=value;
 }
 const capno=node("p","note cc-resus-co2");
 const electrical=node("fieldset","cc-resus-electrical");
 electrical.append(node("legend","",tr("Attività elettrica","Elektrische Aktivität","Activité électrique","Electrical activity")));
 const rhythmLabel=node("label","",tr("Ritmo ECG","EKG-Rhythmus","Rythme ECG","ECG rhythm"));
 const rhythm=node("select");rhythm.id="ccResusRhythm";
 for(const key of ["pea","vf","vt","asys","sinus","af","svt","bav1","bav2a","bav2b","bav3","tdp","paced"]){
  const option=node("option","",RHYTHMS[key].label);option.value=key;rhythm.append(option);
 }
 rhythm.value="pea";rhythmLabel.append(rhythm);
 function numberField(label,id,min,max,setting){
  const wrapper=node("label","",label),input=node("input");
  input.id=id;input.type="number";input.min=min;input.max=max;input.step=1;input.inputMode="numeric";
  if(setting)input.dataset.resusSetting=setting;
  wrapper.append(input);
  return {wrapper,input};
 }
 const {wrapper:hrLabel,input:hr}=numberField(tr("Frequenza ECG (bpm)","EKG-Frequenz (bpm)","Fréquence ECG (bpm)","ECG rate (bpm)"),"ccResusHr",0,300);
 hr.value=60;
 const rhythmApply=action("rhythm",tr("Applica ECG","EKG übernehmen","Appliquer l’ECG","Apply ECG"));
 electrical.append(rhythmLabel,hrLabel,rhythmApply);
 const settings=node("details","cc-resus-settings");
 settings.append(node("summary","",tr("Impostazioni delle compressioni","Kompressionseinstellungen","Réglages des compressions","Compression settings")));
 const compressionFields=node("div","cc-resus-fields");
 const quality=numberField(tr("Qualità simulata (%)","Simulierte Qualität (%)","Qualité simulée (%)","Simulated quality (%)"),"ccResusQuality",0,100,"quality");
 const rate=numberField(tr("Frequenza compressioni (min⁻¹)","Kompressionsfrequenz (min⁻¹)","Fréquence des compressions (min⁻¹)","Compression rate (min⁻¹)"),"ccResusRate",60,140,"rate");
 compressionFields.append(quality.wrapper,rate.wrapper);settings.append(compressionFields);
 const ventilationLabel=node("label","cc-resus-vent",tr("Ventilazione efficace simulata","Simulierte wirksame Beatmung","Ventilation efficace simulée","Simulated effective ventilation"));
 const ventilation=node("input");ventilation.type="checkbox";ventilation.dataset.resusSetting="ventilating";
 ventilationLabel.prepend(ventilation);
 const feedback=node("p","note cc-resus-feedback");feedback.setAttribute("role","status");
 panel.append(summary,reason,controls,roscHint,ventilationLabel,readings,capno,electrical,start,settings,feedback);

 let last=null,electricalDraft=false,committedECG="";
 const settingDrafts=new WeakSet();
 const numericRate=()=>noRate.has(rhythm.value)?0:Number(hr.value);
 const validECG=()=>noRate.has(rhythm.value)||(hr.value!==""&&hr.checkValidity());
 function updateElectricalButtons(){
  const canEdit=!electrical.disabled;
  hr.disabled=!canEdit||noRate.has(rhythm.value);
  start.disabled=!canEdit||!validECG();
  rhythmApply.disabled=!canEdit||!validECG()||(last?.phase==="rosc"&&!readyForROSC(rhythm.value,numericRate()));
 }
 rhythm.onchange=()=>{
  hr.value=noRate.has(rhythm.value)?0:(regia.RBTNS.find(item=>item.id===rhythm.value)?.set.hr??60);
  electricalDraft=true;updateElectricalButtons();
 };
 hr.oninput=()=>{electricalDraft=true;updateElectricalButtons();};
 start.onclick=()=>send("arrest",{rhythm:rhythm.value,hr:numericRate()});
 compress.onclick=()=>send(last?.phase==="cpr"?"stop-cpr":"cpr");
 rosc.onclick=()=>send("rosc");
 resume.onclick=()=>send("resume");
 rearrest.onclick=()=>send("arrest",{rhythm:"pea",hr:60});
 rhythmApply.onclick=()=>{
  if(send("rhythm",{rhythm:rhythm.value,hr:numericRate()}))electricalDraft=false;
 };
 function manualTakeover(){
  manual.open=true;
  if(regia.s?.resus&&Sync.wsOk)send("manual");
  manual.querySelector("summary").focus({preventScroll:true});
  manual.scrollIntoView({block:"start",behavior:"auto"});
 }
 takeover.onclick=manualTakeover;
 ventilation.onchange=()=>send("settings",{ventilating:ventilation.checked});
 for(const {input} of [quality,rate]){
  input.oninput=()=>settingDrafts.add(input);
  input.onchange=()=>{
   settingDrafts.delete(input);
   const key=input.dataset.resusSetting;
   if(input.value!==""&&input.checkValidity())send("settings",{[key]:Number(input.value)});
   else input.value=last?.[key]??"";
  };
 }
 Sync.onResusRejected=code=>{
  feedback.textContent=messages[code]||messages.stale;
  electricalDraft=false;committedECG="";
  sync();
 };
 function sync(){
  const s=regia.s,r=s?.resus,online=!!Sync.wsOk,eligible=s?.pz==="ADULTO"&&!s.caseId;
  const anotherOwner=!r&&!!s?.hemo?.autonomic&&Sync.hemoOwner!==s.hemoRun;
  const editable=online&&eligible&&!anotherOwner&&!r?.paused;
  const focused=document.activeElement;
  if(!!r!==!!last){
   electricalDraft=false;committedECG="";
   feedback.textContent="";
   if(r)panel.open=true;
  }
  const stateLabel=r?(r.paused?tr("Sospesa","Pausiert","Suspendue","Paused"):statusNames[r.phase]):"";
  if(badge.textContent!==stateLabel)badge.textContent=stateLabel;
  badge.dataset.phase=r?.paused?"paused":r?.phase||"";
  panel.dataset.active=String(!!r);
  const reasonLabel=!online?messages.offline:!eligible?messages.unavailable:anotherOwner?messages.active:"";
  if(reason.textContent!==reasonLabel)reason.textContent=reasonLabel;
  reason.hidden=!reason.textContent;
  controls.hidden=!r;readings.hidden=!r;capno.hidden=!r;
  compress.hidden=!r||r.paused||r.phase==="rosc";
  const compressing=r?.phase==="cpr";
  const compressionLabel=compressing?tr("Ferma compressioni","Kompressionen stoppen","Arrêter les compressions","Stop compressions"):
   tr("Avvia compressioni","Kompressionen starten","Démarrer les compressions","Start compressions");
  if(compress.textContent!==compressionLabel)compress.textContent=compressionLabel;
  compress.dataset.resusAction=compressing?"stop-cpr":"cpr";
  compress.disabled=!editable;
  const organizedECG=readyForROSC(s?.rhythm,s?.hr),recoveryTarget=r?.baseline.sys>0&&r.baseline.co>0;
  rosc.hidden=compress.hidden;rosc.disabled=!editable||!organizedECG||!recoveryTarget;
  roscHint.hidden=rosc.hidden||!editable||(organizedECG&&recoveryTarget);
  const roscMessage=recoveryTarget?messages.rhythm:messages.noBaseline;
  if(roscHint.textContent!==roscMessage)roscHint.textContent=roscMessage;
  resume.hidden=!r?.paused;resume.disabled=!online||!eligible;
  rearrest.hidden=!r||r.paused||r.phase!=="rosc";rearrest.disabled=!editable;
  electrical.disabled=!editable;
  start.hidden=!!r;rhythmApply.hidden=!r;
  settings.hidden=!r;ventilationLabel.hidden=!r;
  quality.input.disabled=rate.input.disabled=ventilation.disabled=!editable;
  for(const option of rhythm.options)option.disabled=r?.phase==="rosc"&&!organized.has(option.value);
  const ecg=r?s.rhythm+":"+s.hr:"ready";
  if(ecg!==committedECG&&!electricalDraft){
   rhythm.value=r?s.rhythm:"pea";hr.value=r?s.hr:60;committedECG=ecg;
  }
  last=r;
  updateElectricalButtons();
  if((focused===start||focused===compress||focused===rosc||focused===resume||focused===rearrest)&&focused.hidden){
   const next=[resume,compress,rearrest,start].find(button=>!button.hidden&&!button.disabled);
   (next||summary).focus({preventScroll:true});
  }
  if(!r)return;
  const p=r.perfusion;
  const contraction=r.myocardial??(r.phase==="rosc"?1:0);
  values.heart.textContent=contraction>0?Math.round(contraction*100)+"% "+
   tr("del prearresto","vor Stillstand","du niveau pré-arrêt","of pre-arrest level"):
   tr("Assente","Fehlt","Absente","Absent");
  values.arterial.textContent=Math.round(p.sys)+"/"+Math.round(p.dia)+" mmHg";
  values.spontaneous.textContent=formatting.format(p.spontaneous)+" L/min";
  values.compressions.textContent=formatting.format(p.compressions)+" L/min";
  capno.textContent="EtCO₂ "+formatting.format(p.etco2)+" mmHg";
  if(!settingDrafts.has(quality.input)&&quality.input.value!==String(r.quality))quality.input.value=r.quality;
  if(!settingDrafts.has(rate.input)&&rate.input.value!==String(r.rate))rate.input.value=r.rate;
  ventilation.checked=r.ventilating;
 }
 return {el:panel,sync,manualTakeover};
}
function mount(regia){
 const host=by("regia");
 if(!host||host.querySelector(".cc-top"))return;
 const head=host.querySelector(".rhead"),mini=by("rMini"),tabs=by("rTabs"),warning=by("rWarn"),log=by("rEvLog");
 const tab=host.querySelector('[data-tab="comandi"]');
 if(!head||!mini||!tabs||!warning||!log||!tab)return;
 const sections=Array.from(tab.children).filter(el=>el.classList.contains("sec"));
 if(sections.length!==7)return;
 const top=node("div","cc-top");
 host.insertBefore(top,head);
 const brand=node("div","cc-brand","SIMTACT / MEDICAL");
 head.firstElementChild.prepend(brand);
 top.append(head,mini);
 const meta=node("div","cc-meta",tr("Valori target del paziente · il monitor può essere in transizione","Patienten-Zielwerte · Monitor kann im Übergang sein","Valeurs cibles · le moniteur peut être en transition","Patient target values · monitor may be transitioning"));
 top.append(meta,warning,tabs);
 const tabLabels={comandi:"Live",casi:tr("Scenari","Szenarien","Scénarios","Scenarios"),monitor:tr("Monitor","Monitor","Moniteur","Monitor"),vent:tr("Ventilazione","Beatmung","Ventilation","Ventilation"),media:tr("Esami","Befunde","Examens","Tests")};
 for(const b of tabs.querySelectorAll("button"))if(tabLabels[b.dataset.t])b.textContent=tabLabels[b.dataset.t];
 const mapTile=node("div","cc-map");mapTile.style.color="var(--art)";mapTile.append(node("small","","MAP"),node("span","","—"));mini.insertBefore(mapTile,mini.children[3]);
 const shortcuts=node("nav","cc-shortcuts");shortcuts.setAttribute("aria-label",tr("Comandi rapidi","Schnellnavigation","Navigation rapide","Quick navigation"));
 top.append(shortcuts);
 if(typeof ResizeObserver!=="undefined"){
  new ResizeObserver(()=>host.style.setProperty("--cc-sticky-clearance",top.offsetHeight+8+"px")).observe(top);
 }
 // Preserve existing IDs, DOM nodes, event listeners and order on narrow displays.
 const [actions,rhythms,vitals,pacing,sensors,alarms,connection]=sections;
 const work=node("div","cc-workspace"),left=node("div","cc-column"),center=node("div","cc-column"),right=node("div","cc-column");
 const scenario=node("div","cc-case");
 const free=node("section","cc-panel cc-free");free.append(node("h3","",tr("Scenario","Szenario","Scénario","Scenario")),node("strong","",tr("Paziente libero","Freier Patient","Patient libre","Free patient")));
 const load=node("button","btn",tr("Carica scenario","Szenario laden","Charger un scénario","Load scenario"));load.type="button";load.onclick=()=>regia.showTab("casi");free.append(load);
 scenario.append(free,by("rCase"));scenario.id="ccScenario";
 left.append(scenario);
 const devices=node("section","cc-panel cc-devices");devices.append(node("h3","",tr("Dispositivi","Geräte","Appareils","Devices")));
 const devStatus=node("p","cc-device-status","—");devices.append(devStatus);left.append(devices);
 const refreshDevices=()=>{const st=Sync.status(),online=!!(st.ws||st.db||st.room);devStatus.textContent=(online?"● ":"○ ")+tr("Monitor","Monitor","Moniteur","Monitor")+" "+(online?(st.monitors||0):"—")+"   ·   "+tr("Ventilatore","Beatmungsgerät","Ventilateur","Ventilator")+" "+(online?(st.vents||0):"—")+"   ·   "+tr("Schermo","Bildschirm","Écran","Screen")+" "+(online?(st.screens||0):"—");};
 refreshDevices();setInterval(refreshDevices,2000);
 vitals.classList.add("cc-vitals");rhythms.classList.add("cc-rhythms");actions.classList.add("cc-actions");
 vitals.id="ccManual";rhythms.id="ccRhythms";actions.id="ccActions";
 const manual=node("details","cc-manual cc-panel");manual.append(node("summary","",tr("Controllo manuale dei parametri","Manuelle Parametersteuerung","Contrôle manuel des paramètres","Manual vital controls")),vitals,rhythms);
 const preview=root.SimtactMonitorPreview.create(regia,tr);
 const resuscitation=makeResuscitation(regia,manual);
 center.append(preview.el,resuscitation.el);
 const timeline=node("section","cc-panel cc-timeline");timeline.id="ccTimeline";
 timeline.append(node("h3","",tr("Eventi recenti","Letzte Ereignisse","Événements récents","Recent events")));
 const emptyLog=node("p","note",tr("Nessun evento ricevuto.","Noch keine Ereignisse.","Aucun événement reçu.","No events received yet."));
 timeline.append(emptyLog,log);
 new MutationObserver(()=>{emptyLog.hidden=!log.hidden;}).observe(log,{attributes:true,attributeFilter:["hidden"]});
 right.append(actions,timeline);
 actions.classList.add("cc-panel");
 const tech=node("div","cc-technical");
 const details=node("details","card");
 details.append(node("summary","",tr("Dispositivi e impostazioni","Geräte und Einstellungen","Appareils et réglages","Devices and settings")),pacing,sensors,alarms,connection);
 tech.append(details);left.append(tech);
 const hemo=node("details","cc-hemo");hemo.open=true;hemo.id="ccPhysiology";
 hemo.append(node("summary","",tr("Emodinamica · modello sperimentale","Hämodynamik · experimentelles Modell","Hémodynamique · modèle expérimental","Hemodynamics · experimental model")));
 const note=node("p","note",tr("Modello didattico non validato. Collegamento automatico solo per adulto, ritmo sinusale, paziente libero, senza ventilazione collegata.","Nicht validiertes Lehrmodell. Automatik nur bei freiem erwachsenem Patienten im Sinusrhythmus ohne gekoppelte Beatmung.","Modèle didactique non validé. Liaison automatique réservée à l’adulte libre en rythme sinusal sans ventilation couplée.","Unvalidated teaching model. Auto-link only for free adult patient, sinus rhythm, without linked ventilation."));
 hemo.append(note);
 const mode=node("div","cc-hemo-mode");
 const manualMode=node("button","btn",tr("Manuale","Manuell","Manuel","Manual"));manualMode.type="button";
 const linkedMode=node("button","btn",tr("Collega fisiologia","Physiologie koppeln","Lier la physiologie","Link physiology"));linkedMode.type="button";
 mode.append(manualMode,linkedMode);hemo.append(mode);
 const status=node("p","cc-hemo-state");status.setAttribute("role","status");hemo.append(status);
 const reflexLabel=tr("Compensazione baroriflessa","Baroreflex-Kompensation","Compensation baroréflexe","Baroreflex compensation");
 const handoffLabel=tr("Passa al baroriflesso","Zum Baroreflex wechseln","Passer au baroréflexe","Switch to baroreflex");
 const reflex=node("button","btn cc-reflex",reflexLabel);
 reflex.type="button";hemo.append(reflex);
 function reserveControl(container,key,label){
  const wrapper=node("label","cc-transition",label),input=node("input");
  input.type="number";input.min=0;input.max=100;input.step="any";input.value=100;input.inputMode="decimal";
  input.dataset.reserve=key;wrapper.append(input);container.append(wrapper);return input;
 }
 const reserve=reserveControl(hemo,"global",tr("Riserva riflessa globale (%)","Globale Reflexreserve (%)","Réserve réflexe globale (%)","Global reflex reserve (%)"));
 const reserveOptions=node("details","cc-hemo-advanced cc-hemo-reserves");
 reserveOptions.append(node("summary","",tr("Riserve per risposta","Reflexreserven nach Wirkung","Réserves par réponse","Reserves by response")));
 const reserveHelp=node("p","note cc-reserve-help",tr("La riserva globale moltiplica ciascuna riserva specifica.","Die globale Reserve skaliert jede einzelne Reserve.","La réserve globale multiplie chaque réserve spécifique.","Global reserve scales each individual reserve."));
 const legacyReserveHelp=node("p","note cc-reserve-help",tr("Questa traiettoria usa il modello precedente. Le riserve specifiche sono disponibili alla prossima nuova attivazione.","Dieser Verlauf nutzt das frühere Modell. Die Einzelreserven sind beim nächsten Neustart verfügbar.","Cette trajectoire utilise le modèle précédent. Les réserves spécifiques seront disponibles à la prochaine nouvelle activation.","This trajectory uses the previous model. Individual reserves are available on the next fresh activation."));
 reserveOptions.append(reserveHelp,legacyReserveHelp);
 const channelFields={
  chronotropic:reserveControl(reserveOptions,"chronotropic",tr("Cronotropa (%)","Chronotrop (%)","Chronotrope (%)","Chronotropic (%)")),
  inotropic:reserveControl(reserveOptions,"inotropic",tr("Inotropa (%)","Inotrop (%)","Inotrope (%)","Inotropic (%)")),
  vasoconstrictor:reserveControl(reserveOptions,"vasoconstrictor",tr("Vasocostrittrice (%)","Vasokonstriktorisch (%)","Vasoconstrictrice (%)","Vasoconstrictor (%)"))
 };
 hemo.append(reserveOptions);
 const grid=node("div","cc-hemo-grid");
 const defs=[
 ["volume",tr("Volemia efficace (%)","Effektives Volumen (%)","Volémie efficace (%)","Effective volume (%)"),30,130,100],
 ["contractility",tr("Contrattilità (%)","Kontraktilität (%)","Contractilité (%)","Contractility (%)"),20,150,100],
 ["svr",tr("Tono vascolare (%)","Gefäßtonus (%)","Tonus vasculaire (%)","Vascular tone (%)"),25,180,100],
 ["hr",tr("FC intrinseca (bpm)","Intrinsische HF (bpm)","FC intrinsèque (bpm)","Intrinsic HR (bpm)"),30,200,75],
 ["obstruction",tr("Ostacolo (%)","Obstruktion (%)","Obstruction (%)","Obstruction (%)"),0,85,0],
 ["compliance",tr("Compliance arteriosa (ml/mmHg)","Arterielle Compliance (ml/mmHg)","Compliance artérielle (ml/mmHg)","Arterial compliance (ml/mmHg)"),0.7,3,1.65]
 ];
 const fields={};
 for(const [id,label,min,max,val] of defs){
  const l=node("label","",label),i=node("input");i.type="number";i.min=min;i.max=max;i.step=id==="compliance"?"0.05":"1";i.value=val;i.inputMode="decimal";
  l.append(i);grid.append(l);fields[id]=i;
 }
 const advanced=node("details","cc-hemo-advanced");
 advanced.append(node("summary","",tr("Parametri del modello","Modellparameter","Paramètres du modèle","Model parameters")),grid);
 hemo.append(advanced);
 const transitionLabel=node("label","cc-transition",tr("Transizione emodinamica","Hämodynamischer Übergang","Transition hémodynamique","Hemodynamic transition"));
 const transition=node("select");for(const v of [5,10,20,30,60,120]){const o=node("option","",v+" s");o.value=v;transition.append(o);}transition.value="20";transitionLabel.append(transition);advanced.append(transitionLabel);
 const output=node("div","cc-hemo-output");hemo.append(output);
 const apply=node("button","btn primary",tr("Applica FC e PA una volta","HF und BD einmal übernehmen","Appliquer FC et PA une fois","Apply HR and BP once"));apply.type="button";
 const feedback=node("p","note");feedback.setAttribute("role","status");
 Sync.onHemoRejected=reason=>{
  feedback.textContent=reason==="active"?
   tr("Compensazione già attiva nella sessione.","Kompensation ist in der Sitzung bereits aktiv.","Compensation déjà active dans la session.","Compensation is already active in this session."):
   tr("La sessione è cambiata. Verifica lo stato e riprova.","Die Sitzung hat sich geändert. Status prüfen und erneut versuchen.","La session a changé. Vérifiez son état et réessayez.","The session changed. Check its state and try again.");
 };
 const volumeActions=node("div","cc-hemo-mode");
 for(const [delta,label] of [[-10,tr("Perdita −10 p.p.","Verlust −10 Pp.","Perte −10 pts","Loss −10 pp")],[10,tr("Volume +10 p.p.","Volumen +10 Pp.","Volume +10 pts","Volume +10 pp")]]){
   const b=node("button","btn",label);b.type="button";
   b.title=tr("Volemia efficace, punti percentuali","Effektives Volumen, Prozentpunkte","Volémie efficace, points de pourcentage","Effective volume, percentage points");
   b.onclick=()=>{
    if(regia.s?.hemo?.autonomic){
     sendDynamic({volumeDelta:delta});
     return;
    }
    const h=read();if(!h)return;
    const next=root.SimtactPhysiology.volumeChange(h,delta);
    fields.volume.value=next.inputs.volume;change('volume');
   };volumeActions.append(b);
 }
 hemo.append(volumeActions,apply,feedback);
 const engine=root.SimtactPhysiology;
 const reasons={
  manual:tr("Controllo manuale attivato.","Manuelle Steuerung aktiviert.","Contrôle manuel activé.","Manual control activated."),
  connection:tr("Compensazione sospesa per perdita della connessione di controllo. Riattivala esplicitamente.","Kompensation wegen Verbindungsverlust pausiert. Bitte erneut aktivieren.","Compensation suspendue après perte de la connexion de contrôle. Réactivez-la.","Compensation paused after losing the controller connection. Enable it again to resume."),
  unsupported:tr("Serve un adulto libero in ritmo sinusale con polso e senza ventilazione attiva o applicata.","Erfordert einen freien Erwachsenen im Sinusrhythmus mit Puls und ohne aktive oder angewandte Beatmung.","Adulte libre en rythme sinusal avec pouls et sans ventilation active ou appliquée requis.","Requires a free adult in sinus rhythm with a pulse and no active or applied ventilation."),
  range:tr("Pressione fuori dal campo del modello.","Druck außerhalb des Modellbereichs.","Pression hors du domaine du modèle.","Pressure outside model range.")
 };
 const unavailable=tr("La compensazione richiede la connessione al server.","Die Kompensation erfordert eine Serververbindung.","La compensation nécessite une connexion au serveur.","Compensation requires a server connection.");
 let seenHemo=null;
 const drafts=new WeakSet();
 function read(){
  if([reserve,...Object.values(fields),...Object.values(channelFields)].some(i=>!i.disabled&&(!i.checkValidity()||i.value==="")))return null;
  return engine.cleanHemodynamicState({linked:!!regia.s?.hemo?.linked,
    inputs:Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,Number(i.value)])),
    transition:Number(transition.value),reserve:Number(reserve.value),
    reserves:Object.fromEntries(Object.entries(channelFields).map(([k,i])=>[k,i.disabled?(regia.s?.hemo?.reserves?.[k]??100):Number(i.value)]))});
 }
 function calc(){
  const active=regia.s?.hemo, dynamic=!!active?.autonomic,resus=regia.s?.resus;
  const legacy=(active?.autonomic||active?.paused)?.version===1;
  for(const input of Object.values(channelFields))input.disabled=legacy||!!resus;
  for(const input of Object.values(fields))input.disabled=!!resus;
  reserve.disabled=!!resus;
  reserve.parentElement.hidden=!!resus;
  reserveOptions.hidden=!!resus;
  advanced.hidden=!!resus;
  note.hidden=!!resus;
  volumeActions.hidden=!!resus;
  reserveHelp.hidden=legacy;legacyReserveHelp.hidden=!legacy;
  const h=resus?engine.cleanHemodynamicState(active||{}):read();
  const result=dynamic?engine.deriveHemodynamics(active.inputs,active.autonomic):h&&engine.hemodynamics(h.inputs);
  const valid=h&&engine.targetPatch(h), eligible=engine.canLink(regia.s);
  const canStart=h&&engine.targetPatch({...h,linked:true,
   autonomic:active?.paused||engine.initializeAutonomicState(h.inputs)});
  const hr=tr("FC intrinseca → effettiva","HF intrinsisch → effektiv","FC intrinsèque → effective","Intrinsic → effective HR");
  output.textContent=result?(dynamic?tr("Stato paziente","Patientenzustand","État du patient","Patient state"):
   tr("Previsione del modello","Modellprognose","Prévision du modèle","Model prediction"))+"\n"+
   hr+" "+(dynamic?Math.round(active.autonomic.drivers.hr):h.inputs.hr)+" → "+Math.round(result.hr)+" bpm · SVR "+result.svr.toFixed(1)+" mmHg·min/L\n"+
   "CO "+result.co.toFixed(1)+" L/min · MAP "+Math.round(result.map)+" mmHg"+
   (dynamic?" / "+Math.round(active.autonomic.referenceMap)+" "+tr("rif.","Ref.","réf.","ref."):"")+
   "\n"+tr("PA","BD","PA","BP")+" "+Math.round(result.sys)+"/"+Math.round(result.dia)+" mmHg · SV "+Math.round(result.sv)+" mL":"—";
  output.hidden=!!resus;
  apply.disabled=!!resus||!valid||!regia.s||!hasPulse(regia.s)||regia.s.rhythm!=="sinus"||!!active?.linked;
  linkedMode.disabled=!!resus||!valid||!eligible||!!active?.linked;
  linkedMode.hidden=!!resus;
  apply.hidden=!!resus||!!active?.linked;
  const nextReflexLabel=resus?handoffLabel:reflexLabel;
  if(reflex.textContent!==nextReflexLabel)reflex.textContent=nextReflexLabel;
  const canHandOff=resus?.phase==="rosc"&&!resus.paused&&resus.perfusion.spontaneous>0&&!!active?.paused&&
   Sync.hemoOwner===regia.s.hemoRun&&eligible&&canStart;
  reflex.setAttribute("aria-pressed",String(dynamic));
  reflex.hidden=!!resus&&(resus.phase!=="rosc"||!active?.paused);
  reflex.disabled=!Sync.wsOk||(resus?!canHandOff:!dynamic&&(!canStart||!eligible));
  transition.disabled=dynamic||!!resus;
  const reason=regia.s?.hemoReason;
  const message=resus?tr("Baroriflesso sospeso durante la rianimazione","Baroreflex während der Reanimation ausgesetzt","Baroréflexe suspendu pendant la réanimation","Baroreflex suspended during resuscitation"):
   dynamic?tr("COMPENSAZIONE ATTIVA","KOMPENSATION AKTIV","COMPENSATION ACTIVE","COMPENSATION ACTIVE"):
   active?.linked?tr("COLLEGATO · transizione del monitor","GEKOPPELT · Monitorübergang","LIÉ · transition du moniteur","LINKED · monitor transition"):
   tr("MANUALE","MANUELL","MANUEL","MANUAL");
  const detail=resus?"":reason==="connection"||reason==="range"?reasons[reason]:!eligible?reasons.unsupported:
   !dynamic&&h&&!valid?reasons.range:!Sync.wsOk?unavailable:reasons[reason]||"";
  const label=message+(detail?" · "+detail:"");
  if(status.textContent!==label)status.textContent=label;
  status.classList.toggle("linked",!!active?.linked);
 }
 function sendDynamic(changes){
  feedback.textContent=Sync.command("hemo-edit",{run:regia.s.hemoRun,changes:{...changes,linked:true}})?"":unavailable;
 }
 function send(h,force,field){
  if(!h)return;
  if(regia.s?.hemo?.autonomic && h.linked){
   const changes=field==="reserve"?{reserve:h.reserve}:
    Object.hasOwn(channelFields,field)?{reserves:{[field]:h.reserves[field]}}:{inputs:{[field]:h.inputs[field]}};
   sendDynamic(changes);
   return;
  }
  const targets=engine.targetPatch(h);
  if(h.linked&&!engine.canLink(regia.s))return;
  if((h.linked||force)&&!targets){feedback.textContent=reasons.range;return;}
  regia.set(Object.assign({hemo:h},(h.linked||force)?targets:{}));
  feedback.textContent="";
 }
 function change(field){const h=read();calc();if(h)send(h,false,field);}
 for(const [key,input] of [...Object.entries(fields),["reserve",reserve],...Object.entries(channelFields)]){
  input.addEventListener("input",()=>{drafts.add(input);calc();});
  input.addEventListener("change",()=>{drafts.delete(input);change(key);});
  input.addEventListener("blur",()=>drafts.delete(input));
 }
 transition.onchange=()=>change("transition");
 linkedMode.onclick=()=>{const h=read();if(h){h.linked=true;send(h,false);}};
 function takeover(){
  if(regia.s?.resus){resuscitation.manualTakeover();return;}
  const h=regia.s?.hemo;
  if(h?.linked||h?.paused)send({...h,linked:false,autonomic:null,paused:null},false);
  manual.open=true;
 }
 manualMode.onclick=takeover;
 reflex.onclick=()=>{
  if(regia.s?.resus)feedback.textContent=Sync.command("hemo-start",{})?"":unavailable;
  else if(regia.s?.hemo?.autonomic)takeover();
  else{
   const h=read();
   if(h) feedback.textContent=Sync.command("hemo-start",h)?"":unavailable;
  }
  calc();
 };
 apply.onclick=()=>{const h=read();if(h)send({...h,linked:false},true);};
 function updateField(input,value,previous){
  if(value!==previous&&!drafts.has(input))input.value=value;
 }
 function syncHemodynamics(){
  const h=regia.s?.hemo;
  if(h){
   for(const [k,i] of Object.entries(fields))updateField(i,h.inputs[k],seenHemo?.inputs[k]);
   updateField(reserve,h.reserve??100,seenHemo?(seenHemo.reserve??100):undefined);
   for(const [k,i] of Object.entries(channelFields))updateField(i,h.reserves?.[k]??100,seenHemo?(seenHemo.reserves?.[k]??100):undefined);
   updateField(transition,h.transition,seenHemo?.transition);
  }
  seenHemo=h;calc();
 }
 center.append(hemo,manual);work.append(left,center,right);tab.append(work);
 // Navigation on narrow screens avoids hunting through a long control page.
 for(const [target,label] of [[preview.el,tr("Monitor","Monitor","Moniteur","Monitor")],[resuscitation.el,tr("RCP","CPR","RCP","CPR")],[actions,tr("Interventi","Interventionen","Interventions","Actions")],[scenario,tr("Scenario","Szenario","Scénario","Scenario")],[hemo,tr("Fisiologia","Physiologie","Physiologie","Physiology")],[manual,tr("Manuale","Manuell","Manuel","Manual")]]){
  const b=node("button","",label);b.type="button";
  b.onclick=()=>{
   if(tab.hidden)regia.showTab("comandi");
   if(target===manual||target===resuscitation.el){target.open=true;target.querySelector("summary").focus({preventScroll:true});}
   target.scrollIntoView({block:"start",behavior:"auto"});
  };shortcuts.append(b);
 }
 regia.ccRefresh=()=>{
  syncHemodynamics();resuscitation.sync();preview.sync();free.hidden=!by("rCase").hidden;
  const s=regia.s,pressure=s.resus?.perfusion||s;
  mapTile.lastElementChild.textContent=s.resus||hasPulse(s)?Math.round(pressure.dia+(pressure.sys-pressure.dia)/3):"—";
  refreshDevices();
 };
 regia.ccRefresh();
}
function sync(regia){if(regia.ccRefresh)regia.ccRefresh();}
root.SimtactCommandCenter=Object.freeze({mount,sync});
})(globalThis);
