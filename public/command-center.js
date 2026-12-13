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
  pacing:tr("Per confermare il ROSC con il pacing, seleziona la cattura meccanica.","Für ROSC unter Stimulation die mechanische Erregung auswählen.","Pour confirmer la RACS sous stimulation, sélectionnez la capture mécanique.","Select mechanical capture to confirm ROSC during pacing."),
  noBaseline:tr("Il recupero richiede una perfusione prearresto registrata.","Die Erholung erfordert einen gespeicherten Perfusionswert vor dem Stillstand.","La reprise nécessite une perfusion pré-arrêt enregistrée.","Recovery requires a recorded pre-arrest perfusion."),
  pseudoRhythm:tr("La pseudo-PEA richiede un ritmo organizzato.","Pseudo-PEA erfordert einen organisierten Rhythmus.","La pseudo-AESP requiert un rythme organisé.","Pseudo-PEA requires an organized rhythm."),
  pseudoClear:tr("Azzera la contrazione residua prima di applicare un ritmo non organizzato.","Die Restkontraktion vor dem Wechsel zu einem unorganisierten Rhythmus auf null setzen.","Ramenez la contraction résiduelle à zéro avant d’appliquer un rythme non organisé.","Set residual contraction to zero before applying a disorganized rhythm.")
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
 const readyForPseudo=(rhythm,hr)=>rhythm==="pea"&&hr>0||readyForROSC(rhythm,hr);
 const pseudoLabel=tr("Pseudo-PEA","Pseudo-PEA","Pseudo-AESP","Pseudo-PEA");
 function action(id,label,cls="btn"){
  const button=node("button",cls,label);button.type="button";button.dataset.resusAction=id;
  return button;
 }
 function send(type,extra={}){
  const run=regia.s?.resus?.paused?undefined:regia.s?.hemoRun||undefined;
  const ok=Sync.command("resus",{type,run,...(type==="arrest"?{metabolism:true}:{}),...extra});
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
 const presets=node("fieldset","cc-resus-presets");
 presets.append(node("legend","",tr("Qualità RCP","CPR-Qualität","Qualité de la RCP","CPR quality")));
 const presetButtons=node("div","cc-resus-preset-buttons");
 const quickPresets=[
  [35,tr("Bassa","Gering","Faible","Low")],
  [65,tr("Media","Mittel","Moyenne","Medium")],
  [100,tr("Alta","Hoch","Élevée","High")]
 ].map(([quality,label])=>{
  const button=action("quality-preset",label);button.dataset.resusQuality=quality;
  button.onclick=()=>send("settings",{quality});
  presetButtons.append(button);
  return button;
 });
 presets.append(presetButtons);
 const readings=node("dl","cc-resus-readings");
 const perfusion=node("details","cc-resus-settings");
 perfusion.append(node("summary","",tr("Perfusione e tempi simulati","Perfusion und Simulationszeiten","Perfusion et durées simulées","Perfusion and simulated times")));
 const perfusionReadings=node("dl","cc-resus-readings");
 perfusion.append(perfusionReadings);
 const values={};
 function addReadings(container,labels){
  for(const [key,label] of labels){
   const cell=node("div"),value=node("dd");value.dataset.resusReading=key;
   cell.append(node("dt","",label),value);container.append(cell);values[key]=value;
  }
 }
 addReadings(readings,[
  ["heart",tr("Contrazione miocardica","Herzkontraktion","Contraction myocardique","Myocardial contraction")],
  ["arterial",tr("Pressione arteriosa","Arterieller Druck","Pression artérielle","Arterial pressure")],
  ["spontaneous",tr("Flusso spontaneo","Spontaner Blutfluss","Débit spontané","Spontaneous flow")],
  ["compressions",tr("Flusso da compressioni","Kompressionsblutfluss","Débit des compressions","Compression flow")]
 ]);
 addReadings(perfusionReadings,[
  ["rightAtrial",tr("Pressione atriale destra in decompressione","Rechter Vorhofdruck bei Entlastung","Pression auriculaire droite en décompression","Right atrial pressure at decompression")],
  ["cpp",tr("Perfusione coronarica stimata (CPP)","Geschätzter koronarer Perfusionsdruck (CPP)","Pression de perfusion coronarienne estimée (PPC)","Estimated coronary perfusion pressure (CPP)")],
  ["pulmonary",tr("Flusso polmonare simulato","Simulierter Lungenblutfluss","Débit pulmonaire simulé","Simulated pulmonary flow")],
  ["noFlow",tr("Tempo senza flusso","Zeit ohne Blutfluss","Durée sans débit","No-flow time")],
  ["lowFlow",tr("Tempo a flusso ridotto","Zeit mit vermindertem Blutfluss","Durée à faible débit","Low-flow time")],
  ["compressionFraction",tr("Frazione di compressione","Kompressionsanteil","Fraction de compression","Compression fraction")]
 ]);
 const capno=node("p","note cc-resus-co2");
 const electrical=node("fieldset","cc-resus-electrical");
 electrical.append(node("legend","",tr("Attività elettrica","Elektrische Aktivität","Activité électrique","Electrical activity")));
 const rhythmLabel=node("label","",tr("Ritmo ECG","EKG-Rhythmus","Rythme ECG","ECG rhythm"));
 const rhythm=node("select");rhythm.id="ccResusRhythm";
 for(const key of ["pea","vf","vt","asys","sinus","af","svt","bav1","bav2a","bav2b","bav3","tdp","paced"]){
  const option=node("option","",RHYTHMS[key].label);option.value=key;rhythm.append(option);
 }
 rhythm.value="pea";rhythmLabel.append(rhythm);
 function numberField(label,id,min,max,setting,step=1){
  const wrapper=node("label","",label),input=node("input");
  input.id=id;input.type="number";input.min=min;input.max=max;input.step=step;input.inputMode=step===1?"numeric":"decimal";
  if(setting)input.dataset.resusSetting=setting;
  wrapper.append(input);
  return {wrapper,input};
 }
 const {wrapper:hrLabel,input:hr}=numberField(tr("Frequenza ECG (bpm)","EKG-Frequenz (bpm)","Fréquence ECG (bpm)","ECG rate (bpm)"),"ccResusHr",0,300);
 hr.value=60;
 const rhythmApply=action("rhythm",tr("Applica ECG","EKG übernehmen","Appliquer l’ECG","Apply ECG"));
 const pacing=node("p","note cc-resus-pacing");
 const rhythmHint=node("p","note",messages.pseudoClear);
 electrical.append(rhythmLabel,hrLabel,rhythmApply,rhythmHint,pacing);
 const settings=node("details","cc-resus-settings");
 settings.append(node("summary","",tr("Parametri avanzati","Erweiterte Einstellungen","Réglages avancés","Advanced settings")));
 function advancedGroup(label){
  const group=node("fieldset","cc-resus-group");
  group.append(node("legend","",label));
  const fields=node("div","cc-resus-fields");
  group.append(fields);settings.append(group);
  return fields;
 }
 const compressionFields=advancedGroup(tr("Compressioni","Kompressionen","Compressions","Compressions"));
 const ventilationFields=advancedGroup(tr("Ventilazione","Beatmung","Ventilation","Ventilation"));
 const circulationFields=advancedGroup(tr("Funzione miocardica","Myokardfunktion","Fonction myocardique","Myocardial function"));
 const numericSettings=[
  [compressionFields,tr("Frequenza (min⁻¹)","Frequenz (min⁻¹)","Fréquence (min⁻¹)","Rate (min⁻¹)"),"ccResusRate",60,140,"rate",1],
  [compressionFields,tr("Profondità (cm)","Tiefe (cm)","Profondeur (cm)","Depth (cm)"),"ccResusDepth",0,8,"depth",0.1],
  [compressionFields,tr("Riespansione (%)","Entlastung (%)","Relâchement (%)","Recoil (%)"),"ccResusRecoil",0,100,"recoil",1],
  [ventilationFields,tr("Ventilazione alveolare (% del riferimento)","Alveoläre Ventilation (% des Referenzwerts)","Ventilation alvéolaire (% de la référence)","Alveolar ventilation (% of reference)"),"ccResusVentilation",0,200,"ventilation",1],
  [circulationFields,tr("Pseudo-PEA · contrazione residua (%)","Pseudo-PEA · Restkontraktion (%)","Pseudo-AESP · contraction résiduelle (%)","Pseudo-PEA · residual contraction (%)"),"ccResusPseudoPea",0,20,"pseudoPea",1],
  [circulationFields,tr("Contrattilità dopo ROSC (% del nominale)","Kontraktilität nach ROSC (% des Nennwerts)","Contractilité après RACS (% de la valeur nominale)","Post-ROSC contractility (% of nominal)"),"ccResusRoscFunction",5,150,"roscFunction",1]
 ].map(([group,label,id,min,max,key,step])=>{
  const {wrapper,input}=numberField(label,id,min,max,key,step);
  group.append(wrapper);
  return input;
 });
 const pseudoHint=node("p","note cc-resus-pseudo-hint",messages.pseudoRhythm);
 pseudoHint.id="ccResusPseudoHint";
 circulationFields.after(pseudoHint);
 numericSettings.find(input=>input.dataset.resusSetting==="pseudoPea").setAttribute("aria-describedby",pseudoHint.id);
 const ventilationLabel=node("label","cc-resus-vent",tr("Atti respiratori simulati","Simulierte Atemzüge","Cycles respiratoires simulés","Simulated breaths"));
 const ventilation=node("input");ventilation.type="checkbox";ventilation.dataset.resusSetting="ventilating";
 ventilationLabel.prepend(ventilation);
 const usingVentilator=node("p","note");
 const ventilatorControl=tr("Ventilazione controllata dal dispositivo","Beatmung vom Gerät gesteuert","Ventilation commandée par le dispositif","Ventilation controlled by the device");
 const ventilatorApnea=tr("Ventilatore in uso · atti assenti","Gerät in Betrieb · keine Atemzüge","Ventilateur en service · aucun cycle","Ventilator in use · no breaths");
 ventilationLabel.after(usingVentilator);
 const feedback=node("p","note cc-resus-feedback");feedback.setAttribute("role","status");
 panel.append(summary,reason,controls,roscHint,presets,ventilationLabel,usingVentilator,readings,capno,electrical,start,settings,perfusion,feedback);

 let last=null,electricalDraft=false,committedECG="";
 const settingDrafts=new WeakSet();
 const numericRate=()=>noRate.has(rhythm.value)?0:Number(hr.value);
 const validECG=()=>noRate.has(rhythm.value)||(hr.value!==""&&hr.checkValidity());
 function updateElectricalButtons(){
  const canEdit=!electrical.disabled;
  hr.disabled=!canEdit||noRate.has(rhythm.value);
  start.disabled=!canEdit||!validECG();
  const pseudoBlocks=last?.phase!=="rosc"&&last?.pseudoPea>0&&!readyForPseudo(rhythm.value,numericRate());
  rhythmApply.disabled=!canEdit||!validECG()||pseudoBlocks||(last?.phase==="rosc"&&!readyForROSC(rhythm.value,numericRate()));
  rhythmHint.hidden=!pseudoBlocks;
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
  if(regia.s?.resus&&Sync.wsOk)send("manual");
  manual.querySelector("h3")?.focus({preventScroll:true});
  manual.scrollIntoView({block:"start",behavior:"auto"});
 }
 takeover.onclick=manualTakeover;
 ventilation.onchange=()=>send("settings",{ventilation:ventilation.checked?100:0});
 for(const input of numericSettings){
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
  const s=regia.s,r=s?.resus,online=!!Sync.wsOk,eligible=s?.pz==="ADULTO"&&
   (!s.caseId||s.scenario?.status==="running");
  const anotherOwner=!r&&!!s?.hemo?.autonomic&&Sync.hemoOwner!==s.hemoRun;
  const editable=online&&eligible&&!anotherOwner&&!r?.paused;
  const focused=document.activeElement;
  if(!!r!==!!last){
   electricalDraft=false;committedECG="";
   feedback.textContent="";
   if(r)panel.open=true;
  }
  const activePhase=r?.pseudoPea>0&&r.phase==="arrest"?pseudoLabel:statusNames[r?.phase];
  const stateLabel=r?(r.paused?tr("Sospesa","Pausiert","Suspendue","Paused"):activePhase):"";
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
  const electricalCaptureOnly=!!s?.resusPacing?.electrical&&!s.resusPacing.mechanical;
  const canConfirm=organizedECG&&recoveryTarget&&!electricalCaptureOnly;
  rosc.hidden=compress.hidden;rosc.disabled=!editable||!canConfirm;
  roscHint.hidden=rosc.hidden||!editable||canConfirm;
  const roscMessage=!recoveryTarget?messages.noBaseline:electricalCaptureOnly?messages.pacing:messages.rhythm;
  if(roscHint.textContent!==roscMessage)roscHint.textContent=roscMessage;
  resume.hidden=!r?.paused||!!s.scenario;resume.disabled=!online||!eligible;
  rearrest.hidden=!r||r.paused||r.phase!=="rosc";rearrest.disabled=!editable;
  electrical.disabled=!editable;
  start.hidden=!!r;rhythmApply.hidden=!r;
  presets.hidden=!r||r.phase==="rosc";
  presets.disabled=!editable;
  const bagActive=s?.airwaySettings?.bagging===true;
  const mechanical=!!(s?.cardioPulmonary&&s.vent?.on&&s.vlink!==false&&s.vent.mode!=="HiFlowO2"&&
   (s.vevt!=="disconnessione"||!bagActive));
  const manualSupport=bagActive&&!mechanical;
  settings.hidden=!r;perfusion.hidden=!r;ventilationLabel.hidden=!r||mechanical||manualSupport;
  usingVentilator.hidden=!r||!(mechanical||manualSupport);
  if(mechanical)usingVentilator.textContent=s.cardioPulmonary.mechanics?.source==="apnea"?ventilatorApnea:ventilatorControl;
  else if(manualSupport)usingVentilator.textContent=tr("Ventilazione manuale attiva","Manuelle Beatmung aktiv","Ventilation manuelle active","Manual ventilation active");
  const validPseudoECG=readyForPseudo(s?.rhythm,s?.hr);
  const selectedPreset=r?root.SimtactResuscitation.compressionPreset(r):null;
  for(const button of quickPresets){
   button.setAttribute("aria-pressed",String(selectedPreset===Number(button.dataset.resusQuality)));
  }
  for(const input of numericSettings){
   const key=input.dataset.resusSetting;
   input.disabled=!editable||((key==="rate"||key==="depth"||key==="recoil")&&r?.phase==="rosc")||
    (key==="pseudoPea"&&(!validPseudoECG||r?.phase==="rosc"))||(key==="ventilation"&&(mechanical||manualSupport));
   if(r&&!settingDrafts.has(input)&&input.value!==String(r[key]))input.value=r[key];
  }
  pseudoHint.hidden=!r||validPseudoECG||r.phase==="rosc";
  ventilation.disabled=!editable||mechanical||manualSupport;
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
   tr("del nominale","des Nennwerts","de la valeur nominale","of nominal"):
   tr("Assente","Fehlt","Absente","Absent");
  values.arterial.textContent=Math.round(p.sys)+"/"+Math.round(p.dia)+" mmHg";
  values.spontaneous.textContent=formatting.format(p.spontaneous)+" L/min";
  values.compressions.textContent=formatting.format(p.compressions)+" L/min";
  values.rightAtrial.textContent=formatting.format(p.rightAtrial)+" mmHg";
  values.cpp.textContent=formatting.format(p.cpp)+" mmHg";
  values.pulmonary.textContent=formatting.format(p.pulmonary)+" L/min";
  values.noFlow.textContent=formatting.format(r.time.noFlow)+" s";
  values.lowFlow.textContent=formatting.format(r.time.lowFlow)+" s";
  values.compressionFraction.textContent=Math.round(100*root.SimtactResuscitation.compressionFraction(r))+"%";
  const capnography=capnographyStatus(s);
  capno.textContent="EtCO₂ "+(capnography==="no-signal"?
   tr("· segnale assente","· kein Signal","· signal absent","· no signal"):
   capnography==="apnea"?tr("· apnea","· Apnoe","· apnée","· apnea"):formatting.format(p.etco2)+" mmHg");
  ventilation.checked=r.ventilation>0;
  const capture=s.resusPacing;
  pacing.hidden=!capture;
  if(capture)pacing.textContent=capture.mechanical?
   tr("Pacing · cattura elettrica e meccanica","Stimulation · elektrische und mechanische Erregung","Stimulation · capture électrique et mécanique","Pacing · electrical and mechanical capture"):
   capture.electrical?
    tr("Pacing · cattura elettrica","Stimulation · elektrische Erregung","Stimulation · capture électrique","Pacing · electrical capture"):
    tr("Pacing · cattura assente","Stimulation · keine Erregung","Stimulation · aucune capture","Pacing · no capture");
 }
 return {el:panel,sync,manualTakeover};
}
function buildConsolePanels(regia,{host,tab,work,left,right,main,vitals,rhythms,resuscitation,therapy,
 hemo,disease,tech,casePanel,timeline,actions,scenarioControls,takeover,navigation,devices,pacing,runStatus,advancedPage}){
 const names={
  therapy:tr("Terapie","Therapien","Traitements","Therapies"),
  vent:tr("Respirazione","Atmung","Respiration","Breathing"),
  rcp:tr("Rianimazione","Reanimation","Réanimation","Resuscitation"),
  exams:tr("Esami","Untersuchungen","Examens","Tests"),
  observe:tr("Registra evento","Ereignis erfassen","Noter un événement","Record event"),
  more:tr("Menu","Menü","Menu","Menu"),
  case:tr("Scenario e fasi","Szenario und Phasen","Scénario et phases","Scenario and phases"),
  physiology:tr("Fisiologia e patologie","Physiologie und Erkrankungen","Physiologie et pathologies","Physiology and conditions"),
  devices:tr("Collegamenti e inviti","Verbindungen und Einladungen","Connexions et invitations","Connections and invitations"),
  alarms:tr("Allarmi e sensori","Alarme und Sensoren","Alarmes et capteurs","Alarms and sensors"),
  events:tr("Interventi ed eventi","Maßnahmen und Ereignisse","Interventions et événements","Interventions and events"),
  temporary:tr("Modifica temporanea","Vorübergehende Änderung","Modification temporaire","Temporary change")
 };
 const panel=node("aside","cc-action-panel");
 panel.id="ccActionPanel";panel.hidden=true;panel.setAttribute("aria-labelledby","ccPanelTitle");
 const header=node("div","cc-action-header"),title=node("h2");
 title.id="ccPanelTitle";title.tabIndex=-1;
 const closeButton=button(tr("Torna ai comandi","Zurück zur Regie","Revenir aux commandes","Back to controls"),()=>close());
 header.append(title,closeButton);
 const contents=node("div","cc-action-content");
 panel.append(header,contents);
 let moves=[],trigger=null;
 const stash=node("div");stash.hidden=true;tab.append(stash);
 const lastTab=Array.from(host.querySelectorAll(":scope > .tab")).at(-1);
 if(lastTab)lastTab.after(advancedPage.el);else host.append(advancedPage.el);
 const [ventilator,lung,ventilatorActions,participantChanges,ventilatorConnection]=
  host.querySelector('[data-tab="vent"]').children;
 const trend=vitals.querySelector(".trow"),capno=by("rCo2On").closest(".pctl");
 // Alarms, CO₂ unit and simulated sensor faults belong to the monitor page.
 // Physiology and conditions are specialist tools: they live on the advanced page.
 // The rhythm buttons duplicate the rhythm selector next to the vitals, so they stay off the menu.
 const co2Unit=node("div","sec");
 co2Unit.append(node("h3","",tr("Unità della CO₂","CO₂-Einheit","Unité du CO₂","CO₂ unit")),capno);
 tech.append(co2Unit);
 host.querySelector('.tab[data-tab="monitor"]')?.append(tech);
 advancedPage.addPhysiology([trend,hemo],disease?.el);
 const physiology=node("div","cc-physiology");
 const spareRhythms=node("div");spareRhythms.append(rhythms);
 const events=node("div");events.append(actions,timeline);
 const logbookHost=node("div");logbookHost.id="ccLogbook";
 regia.logbook=root.SimtactLogbook?.mount({
  host:logbookHost,language:LANG,role:"regia",
  send:(type,data)=>Sync.command(type,data),canSend:()=>Sync.wsOk
 });
 Sync.onLogbook=(type,data)=>{
  if(type==="logbook-changed"){
   if(panel.contains(logbookHost))regia.logbook?.changed();
   regia.debriefing?.logbookChanged();
  }
  else regia.logbook?.receive(data);
 };
 stash.append(physiology,spareRhythms,casePanel,resuscitation.el,events,logbookHost,pacing);
 if(navigation)stash.append(navigation);
 if(devices)stash.append(devices);
 const airway=node("div","cc-therapy");
 const ventilationDetails=node("details","cc-therapy-details");
 ventilationDetails.append(node("summary","",tr("Impostazioni e collegamento del ventilatore",
  "Beatmungsgerät einstellen und verbinden","Réglages et connexion du ventilateur","Ventilator settings and connection")));
 stash.append(ventilationDetails);
 if(therapy){airway.append(therapy.airway);stash.append(therapy.el,airway);}

 function button(label,onclick,classes="btn"){
  const item=node("button",classes,label);item.type="button";item.onclick=onclick;return item;
 }
 function close(restoreFocus=true){
  if(panel.hidden)return;
  for(const [item,mark] of moves)mark.replaceWith(item);
  moves=[];contents.replaceChildren();panel.hidden=true;
  if(restoreFocus&&trigger?.isConnected){
   trigger.focus({preventScroll:true});
   trigger.scrollIntoView({block:"nearest"});
  }
  trigger?.setAttribute("aria-expanded","false");
  trigger=null;
 }
 function move(items,destination=contents){
  for(const item of items.filter(Boolean)){
   const mark=document.createComment("console panel");
   item.before(mark);moves.push([item,mark]);destination.append(item);
   if(item.tagName==="DETAILS")item.open=true;
  }
 }
 function show(key,source,items){
  const returnTo=source&&panel.contains(source)?trigger:source;
  close(false);
  if(tab.hidden)host.querySelector(".cc-top").after(panel);
  else operations.after(panel);
  trigger=returnTo;
  trigger?.setAttribute("aria-expanded","true");
  title.textContent=names[key];panel.dataset.action=key;panel.hidden=false;
  move(items);
  panel.scrollTop=0;
  title.focus({preventScroll:true});
  const viewport=root.visualViewport;
  const bottom=(viewport?.height??innerHeight)+(viewport?.offsetTop??0);
  if(title.getBoundingClientRect().bottom+16>bottom)header.scrollIntoView({block:"nearest"});
  layoutViewport();
 }
 function shortcut(key){
  const item=button(names[key],()=>activate(key,item));
  item.dataset.ccAction=key;
  item.setAttribute("aria-controls",panel.id);item.setAttribute("aria-expanded","false");
  return item;
 }
 const electrical=node("div","cc-quick-actions");
 for(const key of ["defib","cardio","pacing"]){
  const action=by("rIntv").querySelector('[data-id="'+key+'"]');
  if(action)electrical.append(button(action.textContent,()=>action.click()));
 }
 // The menu groups the secondary destinations by purpose. Pages open as full tabs, panels open in place.
 const tabNames={
  comandi:tr("Torna alla regia","Zurück zur Regie","Retour à la régie","Back to control room"),
  casi:tr("Scenari","Szenarien","Scénarios","Scenarios"),
  monitor:tr("Monitor e allarmi","Monitor und Alarme","Moniteur et alarmes","Monitor and alarms"),
  vent:tr("Ventilatore","Beatmungsgerät","Ventilateur","Ventilator"),
  media:tr("Archivio esami","Untersuchungsarchiv","Archive des examens","Exam archive"),
  debrief:tr("Debriefing","Debriefing","Débriefing","Debriefing"),
  advanced:tr("Impostazioni avanzate","Erweiterte Einstellungen","Réglages avancés","Advanced settings")
 };
 const tabButtons=[];
 function page(key){
  const item=button(tabNames[key],()=>regia.showTab(key));
  item.dataset.t=key;tabButtons.push(item);return item;
 }
 function group(label,items){
  const section=node("section","cc-menu-group"),heading=node("h3","",label),list=node("div","cc-quick-actions");
  list.append(...items);section.append(heading,list);return section;
 }
 const back=page("comandi");back.classList.add("cc-menu-back");
 const utilities=node("div","cc-menu");
 // Entries already reachable from the main page are left out: ventilator (Breathing), exams (Tests),
 // interventions (Resuscitation, Therapies, Record event). Scenario phases appear only with a loaded case.
 // A normal instructor sees only the essentials; specialist settings are on the advanced page.
 const caseEntry=shortcut("case");
 const essentials=node("div","cc-quick-actions");
 essentials.append(page("casi"),caseEntry,page("monitor"),shortcut("devices"),page("debrief"),page("advanced"));
 utilities.append(back,essentials);
 function syncMenu(){
  const current=host.querySelector(".tab:not([hidden])")?.dataset.tab??"comandi";
  for(const item of tabButtons){
   const original=tab.ownerDocument.querySelector('#rTabs [data-t="'+item.dataset.t+'"]');
   item.hidden=!!original?.hidden||(item.dataset.t==="comandi"&&current==="comandi");
   if(item.dataset.t===current)item.setAttribute("aria-current","page");else item.removeAttribute("aria-current");
  }
  caseEntry.hidden=!regia.s?.caseId;
 }
 stash.append(electrical,utilities);

 function activate(key,source){
  const primary=grid.querySelector('[data-cc-action="'+key+'"]');
  if(primary&&tab.hidden)regia.showTab("comandi");
  source=source??primary;
  if(!panel.hidden&&source&&source===trigger&&panel.dataset.action===key){close();return;}
  if(key==="exams"){
   show(key,source,[by("rmExams")]);
   regia.examWorkspace?.refresh();
  } else if(key==="rcp")show(key,source,[resuscitation.el,electrical,pacing]);
  else if(key==="therapy")show(key,source,[therapy?.el]);
  else if(key==="vent"){
   advancedPage.relocateLung();
   show(key,source,[therapy&&airway,ventilator,ventilatorActions,ventilationDetails]);
   move([lung,participantChanges,ventilatorConnection],ventilationDetails);
   ventilationDetails.open=false;
  }
  else if(key==="observe"){
   const legacy=by("ccCrmQuick");
   show(key,source,[logbookHost,legacy]);
   if(legacy)legacy.open=false;
   regia.logbook?.refresh();
  }
  else if(key==="case")show(key,source,[casePanel]);
  else if(key==="devices")show(key,source,[devices]);
  else if(key==="alarms")show(key,source,[tech]);
  else if(key==="physiology")show(key,source,[physiology]);
  else if(key==="events")show(key,source,[events]);
  else if(key==="temporary"){
   show(key,source,[]);
   contents.append(makeOverrideForm());
  } else if(key==="more"){syncMenu();show(key,source,[utilities]);}
 }
 // The same handlers remain owned by the original action and diagnostic modules.
 const operations=node("section","cc-panel cc-operations"),grid=node("div","cc-quick-actions");
 operations.append(node("h3","",tr("Azioni","Aktionen","Actions","Actions")),grid);
 const therapyAction=shortcut("therapy");
 therapyAction.disabled=!therapy;
 const exams=shortcut("exams");
 regia.ccDiagnosticsAvailable=()=>{exams.disabled=by("rTabMedia").hidden;};
 regia.ccDiagnosticsAvailable();
 grid.append(therapyAction,shortcut("vent"),shortcut("rcp"),exams,shortcut("observe"));
 left.append(operations,panel);

 const heading=vitals.querySelector("h3");heading.tabIndex=-1;
 const modes=node("div","cc-mode-controls");
 const manualButton=button(tr("Controllo manuale","Manuelle Steuerung","Contrôle manuel","Manual control"),takeover);
 const temporary=shortcut("temporary");
 const end=button(tr("Termina modifica","Änderung beenden","Terminer la modification","End change"),()=>
  scenarioControls?.execute("clear-override"));
 const overrideSummary=node("p","note cc-override-summary");overrideSummary.setAttribute("role","status");
 modes.append(manualButton,temporary,end);
 const vitalHeader=node("div","cc-vital-header");
 heading.before(vitalHeader);vitalHeader.append(heading,runStatus);
 vitalHeader.after(modes,overrideSummary);
 const rhythmLabel=tr("Ritmo ECG","EKG-Rhythmus","Rythme ECG","ECG rhythm");
 const rhythmRow=node("label","cc-rhythms",rhythmLabel);
 const rhythm=node("select");rhythm.id="ccRhythmSelect";
 for(const data of regia.RBTNS){
  const item=node("option","",data.label);item.value=data.id;rhythm.append(item);
 }
 const custom=node("option","","—");custom.value="";custom.disabled=true;rhythm.append(custom);
 rhythm.onchange=()=>regia.rEls.find(([item])=>item.id===rhythm.value)?.[1].click();
 rhythmRow.append(rhythm);
 const editor=node("div","cc-vital-editor"),readout=node("dl","cc-calculated-values");
 function reading(label){
  const row=node("div"),value=node("dd");
  row.append(node("dt","",label),value);readout.append(row);
  return value;
 }
 const values=regia.PARAMS.map(parameter=>{
  return {parameter,value:reading(parameter.compact)};
 });
 const rhythmReading=reading(rhythmLabel);
 editor.append(rhythmRow,by("rParams"));
 vitals.append(editor,readout);main.append(vitals);right.append(main);
 work.append(left,right);tab.append(work);
 const measurements=root.SimtactRegiaMeasurements?.mount({
  regia,readoutRows:Object.fromEntries(values.map(({parameter,value})=>[parameter.k,value.parentElement])),
  after:readout,manualAfter:rhythmRow,tr
 });

 let viewportFrame;
 function layoutViewport(){
  cancelAnimationFrame(viewportFrame);
  viewportFrame=requestAnimationFrame(()=>{
   const viewport=root.visualViewport;
   if(!viewport||viewport.scale!==1)return;
   const field=document.activeElement;
   const editing=field?.matches('input[type="number"],textarea,[type="search"]');
   host.style.setProperty("--cc-viewport-height",Math.round(viewport.height)+"px");
   const viewportBottom=viewport.height+viewport.offsetTop;
   if(!panel.hidden){
    const available=Math.floor(viewportBottom-panel.getBoundingClientRect().top-12);
    panel.style.setProperty("--cc-panel-space",Math.max(152,available)+"px");
   }
   if(!editing||!host.contains(field))return;
   const inPanel=panel.contains(field);
   if(inPanel){
    const clipped=field.getBoundingClientRect().bottom+8-panel.getBoundingClientRect().bottom;
    if(clipped>0)panel.scrollTop+=clipped;
   }
   const covered=field.getBoundingClientRect().bottom+8-viewportBottom;
   if(covered>0)root.scrollBy({top:covered,behavior:"instant"});
  });
 }
 root.visualViewport?.addEventListener("resize",layoutViewport);
 root.visualViewport?.addEventListener("scroll",layoutViewport);
 if(typeof ResizeObserver!=="undefined"){
  const resize=new ResizeObserver(layoutViewport);
  resize.observe(operations);
  resize.observe(left.firstElementChild);
 }
 host.addEventListener("focusin",layoutViewport);host.addEventListener("focusout",()=>requestAnimationFrame(layoutViewport));
 host.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&!panel.hidden&&!event.defaultPrevented){event.preventDefault();close();}
 });
 layoutViewport();

 function makeOverrideForm(){
  const form=node("form","cc-override-form");
  const instructions=node("p","note",tr("Seleziona i parametri e la durata in secondi simulati.","Vitalwerte und Dauer in Simulationssekunden auswählen.",
   "Sélectionnez les constantes et la durée en secondes simulées.","Select vitals and duration in simulated seconds."));
  const durationLabel=node("label","",tr("Durata (s)","Dauer (s)","Durée (s)","Duration (s)"));
  const seconds=node("input");seconds.type="number";seconds.min=1;seconds.max=300;seconds.value=30;seconds.required=true;
  durationLabel.append(seconds);form.append(instructions,durationLabel);
  const fields=node("div","cc-override-fields");
  form.append(fields);
  const draft=regia.PARAMS.filter(item=>item.k in root.SimtactScenario.vitalLimits).map(item=>{
   const kpa=item.k==="etco2"&&regia.s.co2u==="kPa";
   const unit=kpa?"kPa":item.u;
   const scale=item.k==="temp10"?10:kpa?KPA:1;
   const decimal=scale!==1;
   const row=node("div"),select=node("input"),enabled=node("label","",item.nm+" ("+unit+")");
   select.type="checkbox";enabled.prepend(select);row.append(enabled);
   const input=node("input");const [min,max]=root.SimtactScenario.vitalLimits[item.k];
   const asDisplay=value=>decimal?Math.round(value/scale*10)/10:Math.round(value);
   input.type="number";input.min=asDisplay(min);input.max=asDisplay(max);input.step=decimal?0.1:1;
   input.inputMode=decimal?"decimal":"numeric";input.value=asDisplay(regia.s[item.k]);
   input.setAttribute("aria-label",item.nm+" ("+unit+")");input.required=true;
   input.disabled=true;select.onchange=()=>{input.disabled=!select.checked;};
   row.append(input);fields.append(row);
   return {item,select,input,scale,max};
  });
  const apply=node("button","btn primary",tr("Applica modifica","Änderung anwenden","Appliquer la modification","Apply change"));
  apply.type="submit";form.append(apply);
  const opened=regia.s.scenario;
  form.onsubmit=event=>{
   event.preventDefault();
   const current=regia.s.scenario;
   if(current?.generation!==opened?.generation||current?.phaseRevision!==opened?.phaseRevision){
    regia.toast(root.SimtactScenarioPanel.feedback(tr,"stale"));return;
   }
   const values=Object.fromEntries(draft.filter(field=>field.select.checked).map(({item,input,scale,max})=>
    [item.k,Math.min(max,Math.round(input.valueAsNumber*scale*100)/100)]));
   const command={type:"override",values,seconds:seconds.valueAsNumber};
   if(!root.SimtactScenario.validatePhysiologyAction(command)){
    regia.toast(root.SimtactScenarioPanel.feedback(tr,"invalid"));return;
   }
   scenarioControls?.execute("override",{values,seconds:command.seconds},()=>{if(contents.contains(form))close();});
  };
  return form;
 }

 const decimal=new Intl.NumberFormat(LANG,{maximumFractionDigits:1});
 function displayValue(parameter,value,state){
  const kpa=parameter.k==="etco2"&&state.co2u==="kPa";
  const scale=parameter.k==="temp10"?10:kpa?KPA:1;
  return decimal.format(value/scale)+" "+(kpa?"kPa":parameter.u);
 }
 let changeGeneration=null;
 function sync(automatic,paused,override){
  const state=regia.s;
  const connected=TRANSPORT!=="ws"||Sync.wsOk;
  const editable=connected&&!automatic;
  const focused=document.activeElement;
  if((!editable&&editor.contains(focused))||(editable&&focused===manualButton))heading.focus({preventScroll:true});
  editor.hidden=!editable;
  readout.hidden=editable;
  for(const {rg,number} of Object.values(regia.pEls))rg.disabled=number.disabled=!editable;
  const activeRhythm=regia.RBTNS.find(item=>item.on(state));
  rhythm.disabled=!editable;
  rhythm.value=activeRhythm?.id??"";
  measurements?.sync(state,{editable,connected});
  if(!editable){
   for(const {parameter,value} of values){
    const text=displayValue(parameter,state[parameter.k],state);
    if(value.textContent!==text)value.textContent=text;
   }
   const label=activeRhythm?.label??RHYTHMS[state.rhythm]?.label??"—";
   if(rhythmReading.textContent!==label)rhythmReading.textContent=label;
  }
  manualButton.hidden=!connected||!automatic;
  temporary.hidden=!connected||state.scenario?.mode!=="hybrid"||state.scenario.status!=="running"||!!override;
  end.hidden=!connected||!override;
  modes.hidden=manualButton.hidden&&temporary.hidden&&end.hidden;
  const generation=state.scenario?.generation;
  if(override){
   changeGeneration=generation;
   const remaining=Math.max(0,Math.ceil(override.expiresAt-state.scenario.elapsed));
   const calculated=tr("calcolato","berechnet","calculé","calculated");
   const changes=regia.PARAMS.filter(p=>Object.hasOwn(override.values,p.k)).map(p=>{
    const effective=displayValue(p,state[p.k],state), value=regia.calculatedVitals?.[p.k];
    return p.compact+" "+effective+(value==null?"":" ("+calculated+" "+displayValue(p,value,state)+")");
   }).join(", ");
   const msg=changes+" · "+remaining+" "+tr("s rimanenti","s verbleibend","s restantes","s remaining")+
    (paused?" · "+tr("In pausa","Pausiert","En pause","Paused"):"");
   if(overrideSummary.textContent!==msg)overrideSummary.textContent=msg;
  } else if(changeGeneration!==null&&generation===changeGeneration){
   const msg=tr("Modifica temporanea conclusa.","Vorübergehende Änderung beendet.",
    "Modification temporaire terminée.","Temporary change ended.");
   if(overrideSummary.textContent!==msg)overrideSummary.textContent=msg;
  } else {
   changeGeneration=null;
  }
  overrideSummary.hidden=changeGeneration===null;
 }
 overrideSummary.hidden=true;
 return {activate,close,sync,advancedPage};
}

// Specialist settings live on their own page so the everyday panels show only common controls.
function buildAdvancedPage(regia,{reserveOptions,modelOptions}){
 const page=node("div","tab cc-advanced");page.id="ccAdvanced";
 page.dataset.tab="advanced";page.hidden=true;
 const title=node("h2","",tr("Impostazioni avanzate","Erweiterte Einstellungen","Réglages avancés","Advanced settings"));
 const intro=node("p","note",tr("Regolazioni per formatori esperti. I valori predefiniti vanno bene per la maggior parte degli scenari.",
  "Einstellungen für erfahrene Ausbildende. Die Standardwerte passen für die meisten Szenarien.",
  "Réglages pour formateurs expérimentés. Les valeurs par défaut conviennent à la plupart des scénarios.",
  "Settings for experienced instructors. The defaults suit most scenarios."));
 const section=(title,items,extra="")=>{
  const group=node("section",("cc-advanced-group "+extra).trim());
  group.append(node("h3","",title),...items.filter(Boolean));
  return group;
 };
 const lung=node("div","cc-advanced-lung");lung.id="ccAdvancedLung";
 // Physiology and conditions are added by the console once their panels exist.
 const physiology=section(tr("Fisiologia","Physiologie","Physiologie","Physiology"),[]);
 const conditions=section(tr("Patologie","Erkrankungen","Pathologies","Conditions"),[]);
 const archive=section(tr("Archivio esami","Untersuchungsarchiv","Archive des examens","Exam archive"),
  [by("rmArchive"),by("rmAdd")]);
 page.append(title,intro,physiology,conditions,
  section(tr("Polmone del paziente","Lunge des Patienten","Poumon du patient","Patient lung"),[lung]),
  section(tr("Metabolismo ed EGA","Stoffwechsel und BGA","Métabolisme et gaz du sang","Metabolism and blood gas"),[by("rmMetabolic")]),
  archive);
 function addPhysiology(items,disease){
  physiology.append(...items.filter(Boolean),reserveOptions,modelOptions);
  if(disease)conditions.append(disease);else conditions.hidden=true;
 }
 // The lung presets and spontaneous breathing stay under Breathing; the fine lung mechanics move here.
 function relocateLung(){
  const params=by("rvParams");
  if(!params||lung.childElementCount)return;
  const rows=Array.from(params.children);
  if(rows.length!==regia.VLP?.length)return;
  lung.append(...rows.filter((row,index)=>regia.VLP[index].k!=="drive"));
 }
 relocateLung();
 // A separate page: the specialist settings open fully expanded, outside the everyday panels.
 function opened(){
  relocateLung();
  // The facility archive exists only with multi-tenant storage.
  archive.hidden=!["rmArchive","rmAdd"].some(id=>by(id)&&!by(id).hidden);
  for(const details of page.querySelectorAll("details"))details.open=true;
 }
 return {el:page,relocateLung,opened,addPhysiology};
}

function makePatientSelector(regia,scenarioControls,onApply){
 const patient=node("div","cc-scenario-select");
 const select=node("select","cc-session-title");
 select.id="ccScenarioMenu";
 select.setAttribute("aria-label",tr("Paziente o scenario","Patient oder Szenario","Patient ou scénario","Patient or scenario"));
 patient.append(select);
 const free=tr("Paziente libero","Freier Patient","Patient libre","Free patient");
 const options=new Map();
 let caseId,library,libraryLength;
 const option=(id,title)=>{
  const entry=node("option","",title);entry.value=id;return entry;
 };
 function sync(){
  const current=regia.s.caseId||"";
  if(current!==caseId||library!==regia.myCases||libraryLength!==regia.myCases?.length){
   caseId=current;library=regia.myCases;libraryLength=library?.length;
   options.clear();
   const builtin=node("optgroup"),personal=node("optgroup");
   builtin.label=tr("Scenari disponibili","Verfügbare Szenarien","Scénarios disponibles","Available scenarios");
   personal.label=tr("Scenari della libreria","Szenarien der Bibliothek","Scénarios de la bibliothèque","Library scenarios");
   select.replaceChildren(option("",free));
   for(const item of regia.allCases()){
    if(!item.id||!item.fasi?.length||options.has(item.id))continue;
    options.set(item.id,item);
    (item.builtin?builtin:personal).append(option(item.id,item.titolo));
   }
   if(current&&!options.has(current)){
    const active=regia.findCase(current);
    select.append(option(current,active?.titolo||current));
   }
   for(const group of [builtin,personal])if(group.childElementCount)select.append(group);
  }
  if(select.value!==current)select.value=current;
  select.title=select.selectedOptions[0]?.textContent??free;
  select.disabled=TRANSPORT==="ws"&&!Sync.wsOk;
 }
 const dialog=node("dialog","cc-scenario-confirm");
 const title=node("h2","",tr("Cambiare paziente o scenario?","Patient oder Szenario wechseln?","Changer de patient ou de scénario ?","Change patient or scenario?"));
 title.id="ccScenarioConfirmTitle";dialog.setAttribute("aria-labelledby",title.id);
 const message=node("p");message.id="ccScenarioConfirmMessage";dialog.setAttribute("aria-describedby",message.id);
 const buttons=node("div","row");
 const cancel=node("button","btn",tr("Annulla","Abbrechen","Annuler","Cancel"));
 const apply=node("button","btn primary",tr("Conferma cambio","Wechsel bestätigen","Confirmer le changement","Confirm change"));
 cancel.type=apply.type="button";cancel.autofocus=true;
 buttons.append(cancel,apply);dialog.append(title,message,buttons);
 patient.append(dialog);
 dialog.addEventListener("keydown",event=>event.stopPropagation());
 const noChange=tr("Lo scenario è cambiato. Selezionalo di nuovo.","Das Szenario hat sich geändert. Wähle es erneut.",
  "Le scénario a changé. Sélectionnez-le à nouveau.","The scenario changed. Select it again.");
 const address=()=>[Sync.ws,regia.s.caseId,regia.s.phaseIdx,regia.s.scenario?.generation,regia.s.scenario?.phaseRevision];
 let pending;
 cancel.onclick=()=>{pending=null;dialog.close();};
 dialog.addEventListener("cancel",()=>{pending=null;});
 dialog.addEventListener("close",()=>{if(!dialog.open)select.focus({preventScroll:true});});
 function change(id){
  const selected=id?options.get(id):null;
  if(id&&!selected){regia.toast(noChange);return;}
  const begin=()=>{
   if(regia.s.scenario){regia.toast(noChange);return;}
   if(selected)regia.startCase(selected);
   else if(regia.s.caseId)regia.set({caseId:"",phaseIdx:0});
  };
  onApply();
  if(regia.s.scenario)scenarioControls?.execute("end",{},()=>{
   if(regia.s.caseId){regia.toast(noChange);return;}
   begin();
  });
  else begin();
 }
 apply.onclick=()=>{
  const draft=pending;
  pending=null;dialog.close();
  const current=address();
  if(!draft||!draft.address.every((value,index)=>value===current[index])||
    (TRANSPORT==="ws"&&!Sync.wsOk)){regia.toast(noChange);return;}
  change(draft.id);
 };
 select.onchange=()=>{
  const id=select.value||"",state=regia.s;
  sync();
  if(id===(state.caseId||"")||(TRANSPORT==="ws"&&!Sync.wsOk))return;
  const active=state.caseId||state.scenario||state.resus||state.hemo?.autonomic||state.hemo?.paused||state.therapy?.journal?.length;
  if(!active){change(id);return;}
  pending={id,address:address()};
  message.textContent=tr("Concludi l’esercitazione attiva e passa a","Beende die aktuelle Übung und wechsle zu",
   "Terminez l’exercice en cours et passez à","End the current exercise and switch to")+
   " “"+(options.get(id)?.titolo??free)+"”.";
  dialog.showModal();
 };
 return {patient,sync};
}

function mount(regia){
 const host=by("regia");
 if(!host||host.querySelector(".cc-top"))return;
 const head=host.querySelector(".rhead"),tabs=by("rTabs"),warning=by("rWarn"),log=by("rEvLog");
 const tab=host.querySelector('[data-tab="comandi"]');
 if(!head||!tabs||!warning||!log||!tab)return;
 const sections=Array.from(tab.children).filter(el=>el.classList.contains("sec"));
 if(sections.length!==7)return;
 host.classList.add("cc-console-enabled");
 const top=node("div","cc-top");
 host.insertBefore(top,head);
 const sessionCode=head.firstElementChild;
 const runLabels={
  offline:tr("Connessione alla sessione assente","Keine Sitzungsverbindung","Session déconnectée","Session disconnected"),
  paused:tr("Fisiologia in pausa","Physiologie pausiert","Physiologie en pause","Physiology paused")
 };
 const runStatus=node("div","cc-run-status");
 runStatus.id="ccRunStatus";
 runStatus.setAttribute("role","status");
 const context=node("div","cc-session-context");
 const phaseName=node("p","cc-session-phase");
 const phaseLine=node("div","cc-phase-line"),next=by("rNext");
 phaseLine.append(phaseName,next);
 const modelLimit=node("p","note","");
 modelLimit.id="ccModelLimit";
 modelLimit.hidden=true;
 modelLimit.setAttribute("role","alert");
 context.append(phaseLine,modelLimit);
 const sessionControls=node("div","cc-session-controls");
 const utilities=node("button","btn cc-utilities",tr("Menu","Menü","Menu","Menu"));
 utilities.type="button";utilities.id="ccUtilities";utilities.dataset.ccAction="more";
 utilities.setAttribute("aria-controls","ccActionPanel");
 utilities.setAttribute("aria-expanded","false");
 const connectionStatus=by("rStatus");connectionStatus.setAttribute("role","status");
 sessionControls.append(connectionStatus,utilities);
 head.replaceChildren(context,sessionControls);
 top.append(head);
 const navigation=node("div","cc-navigation");navigation.append(tabs);
 const tabLabels={
  comandi:tr("Regia","Regie","Régie","Control room"),
  casi:tr("Scenari","Szenarien","Scénarios","Scenarios"),
  monitor:tr("Impostazioni monitor","Monitoreinstellungen","Réglages du moniteur","Monitor settings"),
  vent:tr("Impostazioni ventilatore","Beatmungsgeräteeinstellungen","Réglages du ventilateur","Ventilator settings"),
  media:tr("Impostazioni diagnostica","Diagnostikeinstellungen","Réglages diagnostiques","Diagnostic settings")
 };
 for(const b of tabs.querySelectorAll("button"))if(tabLabels[b.dataset.t])b.textContent=tabLabels[b.dataset.t];
 if(typeof ResizeObserver!=="undefined"){
  new ResizeObserver(()=>host.style.setProperty("--cc-sticky-clearance",top.offsetHeight+8+"px")).observe(top);
 }
 // Reuse the live controls and their existing handlers in the console and contextual panels.
 const [actions,rhythms,vitals,pacing,sensors,alarms,connection]=sections;
 const work=node("div","cc-workspace cc-console");
 const left=node("div","cc-column cc-console-left"),right=node("div","cc-column cc-console-right");
 const casePanel=node("div","cc-case");casePanel.id="ccScenario";
 const load=node("button","btn",tr("Carica scenario","Szenario laden","Charger un scénario","Load scenario"));
 load.type="button";load.onclick=()=>regia.showTab("casi");
 casePanel.append(load,by("rCase"));
 const devices=node("section","cc-devices");
 const devStatus=node("p","cc-device-status","—");
 devices.append(sessionCode,devStatus,warning,by("rInviteBox"),by("rObserverInvite"),connection);
 const refreshDevices=()=>{
  const st=Sync.status(),online=!!(st.ws||st.db||st.room);
  const labels=[
   [tr("Monitor","Monitor","Moniteur","Monitor"),st.monitors],
   [tr("Ventilatore","Beatmungsgerät","Ventilateur","Ventilator"),st.vents],
   [tr("Schermo","Bildschirm","Écran","Screen"),st.screens]
  ];
  const text=labels.map(([label,count])=>label+" "+(online?count||0:"—")).join(" · ");
  if(devStatus.textContent!==text)devStatus.textContent=text;
 };
 vitals.classList.add("cc-vitals");actions.classList.add("cc-actions");
 vitals.id="ccManual";rhythms.id="ccRhythms";actions.id="ccActions";
 const manual=node("section","cc-manual cc-panel");
 const scenarioControls=root.SimtactScenarioPanel?.live(regia,tr,()=>focusSection(manual));
 if(scenarioControls){casePanel.append(scenarioControls.el);regia.ccScenario=scenarioControls;}
 const preview=root.SimtactMonitorPreview.create(regia,tr);
 const resuscitation=makeResuscitation(regia,manual);
 left.append(preview.el);
 const timeline=node("section","cc-panel cc-timeline");timeline.id="ccTimeline";
 timeline.append(node("h3","",tr("Eventi recenti","Letzte Ereignisse","Événements récents","Recent events")));
 const emptyLog=node("p","note",tr("Nessun evento ricevuto.","Noch keine Ereignisse.","Aucun événement reçu.","No events received yet."));
 timeline.append(emptyLog,log);
 const debrief=root.SimtactDebriefingPanel?.mount({
  host:by("rDebrief"),tab:tabs.querySelector("#rTabDebrief"),quickHost:timeline,language:LANG,session:regia.code,notify:text=>regia.toast(text),
  send:(type,data)=>Sync.command(type,data),canSend:()=>Sync.wsOk,getSocket:()=>Sync.ws,getState:()=>regia.s,
  getMedia:id=>MediaLib.get(id),renderMedia:item=>MediaView.node(item),
  loadMedia:async id=>{
   if(!Account.multi)return null;
   const response=await Account.api("/api/media/"+id);
   return response.ok?response.json():null;
  }
 });
 if(debrief){
  regia.debriefing=debrief;
  Sync.onHistory=Sync.onPresentationInvite=(type,data)=>debrief.receive(type,data);
 }
 new MutationObserver(()=>{emptyLog.hidden=!log.hidden;}).observe(log,{attributes:true,attributeFilter:["hidden"]});
 actions.classList.add("cc-panel");
 const tech=node("div","cc-technical");
 tech.append(sensors,alarms);
 const hemo=node("details","cc-hemo");hemo.open=true;hemo.id="ccPhysiology";
 hemo.append(node("summary","",tr("Fisiologia cardiopolmonare","Herz-Lungen-Physiologie","Physiologie cardiopulmonaire","Cardiopulmonary physiology")));
 const note=node("p","note",tr("Modello didattico per il paziente adulto. L’avvio richiede un ritmo sinusale.","Lehrmodell für Erwachsene. Der Start erfordert einen Sinusrhythmus.","Modèle pédagogique pour adultes. Le démarrage requiert un rythme sinusal.","Teaching model for adult patients. Starting requires sinus rhythm."));
 hemo.append(note);
 const mode=node("div","cc-hemo-mode");
 const manualMode=node("button","btn",tr("Manuale","Manuell","Manuel","Manual"));manualMode.type="button";
 const linkedMode=node("button","btn",tr("Collega FC e PA ai target","HF und BD mit Zielwerten koppeln","Lier la FC et la PA aux cibles","Link HR and BP to targets"));linkedMode.type="button";
 mode.append(manualMode);hemo.append(mode);
 const status=node("p","cc-hemo-state");status.setAttribute("role","status");hemo.append(status);
 const ventilationStatus=node("p","note");hemo.append(ventilationStatus);
 const reflexLabel=tr("Fisiologia integrata","Integrierte Physiologie","Physiologie intégrée","Integrated physiology");
 const resumeReflexLabel=tr("Riprendi fisiologia","Physiologie fortsetzen","Reprendre la physiologie","Resume physiology");
 const handoffLabel=tr("Passa alla fisiologia integrata","Zur integrierten Physiologie wechseln","Passer à la physiologie intégrée","Switch to integrated physiology");
 const reflex=node("button","btn cc-reflex",reflexLabel);
 reflex.type="button";mode.append(reflex);
 function reserveControl(container,key,label){
  const wrapper=node("label","cc-transition",label),input=node("input");
  input.type="number";input.min=0;input.max=100;input.step="any";input.value=100;input.inputMode="decimal";
  input.dataset.reserve=key;wrapper.append(input);container.append(wrapper);return input;
 }
 const reserveOptions=node("details","cc-hemo-advanced cc-hemo-reserves");
 reserveOptions.append(node("summary","",tr("Riserve del baroriflesso","Baroreflexreserven","Réserves du baroréflexe","Baroreflex reserves")));
 const reserve=reserveControl(reserveOptions,"global",tr("Riserva riflessa globale (%)","Globale Reflexreserve (%)","Réserve réflexe globale (%)","Global reflex reserve (%)"));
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
  const l=node("label","",label),i=node("input");i.type="number";i.min=min;i.max=max;i.step="any";i.value=val;i.inputMode="decimal";
  i.dataset.hemoInput=id;
  l.append(i);grid.append(l);fields[id]=i;
 }
 const advanced=node("details","cc-hemo-advanced");
 advanced.append(node("summary","",tr("Parametri del modello","Modellparameter","Paramètres du modèle","Model parameters")),grid);
 hemo.append(advanced);
 const transitionLabel=node("label","cc-transition",tr("Transizione emodinamica","Hämodynamischer Übergang","Transition hémodynamique","Hemodynamic transition"));
 const transition=node("select");for(const v of [5,10,20,30,60,120]){const o=node("option","",v+" s");o.value=v;transition.append(o);}transition.value="20";transitionLabel.append(transition);advanced.append(transitionLabel);
 const output=node("div","cc-hemo-output");hemo.append(output);
 const indices=node("p","note");indices.id="ccDynamicIndices";hemo.append(indices);
 const limits={
  arterial:tr("ART disattivata","ART ausgeschaltet","ART désactivée","ART off"),
  rhythm:tr("ritmo non sinusale","kein Sinusrhythmus","rythme non sinusal","non-sinus rhythm"),
  effort:tr("respiro spontaneo o ventilazione non controllata","Spontanatmung oder unkontrollierte Beatmung","respiration spontanée ou ventilation non contrôlée","spontaneous effort or uncontrolled ventilation"),
  signal:tr("segnale insufficiente","Signal unzureichend","signal insuffisant","insufficient signal"),
  override:tr("valori temporanei","temporäre Werte","valeurs temporaires","temporary values"),
  plr:tr("PLR in corso","PLR läuft","PLR en cours","PLR in progress"),
  niv:"NIV",volume:"VT < 8 mL/kg PBW",compliance:"C ≤ 30 mL/cmH₂O",
  ratio:tr("FC/FR ≤ 3,6","HF/AF ≤ 3,6","FC/FR ≤ 3,6","HR/RR ≤ 3.6"),
  right:tr("disfunzione o sovraccarico del ventricolo destro","Rechtsherzbelastung oder -dysfunktion","dysfonction ou surcharge du ventricule droit","RV dysfunction or overload")
 };
 function showIndices(patient){
  const cp=patient?.cardioPulmonary, v=cp?.variation, index=v?.indices;
  indices.hidden=!patient?.scenario||!!patient.resus;
  if(indices.hidden)return;
  const notAvailable=tr("PPV / SVV non disponibili","PPV / SVV nicht verfügbar","PPV / SVV indisponibles","PPV / SVV unavailable");
  const blocked=patient.rhythm!=="sinus"?limits.rhythm:!patient.hemo?.autonomic?
    tr("fisiologia sospesa","Physiologie pausiert","physiologie suspendue","physiology paused"):
    !patient.airwaySettings?.variability?tr("variabilità cardiorespiratoria disattivata","kardiorespiratorische Variabilität aus","variabilité cardiorespiratoire désactivée","cardiorespiratory variability off"):
    patient.scenario.override?limits.override:cp?.plr&&cp.plr.phase!=="done"?limits.plr:
    !patient.artOn?limits.arterial:limits[index?.blocked?.[0]];
  if(blocked){indices.textContent=notAvailable+" · "+blocked;return;}
  const reading=Number.isFinite(index?.ppv)&&Number.isFinite(index?.svv)?
    "PPV "+Math.round(index.ppv)+"% · SVV "+Math.round(index.svv)+"%":
    index?.window?.sparse?notAvailable+" · "+limits.signal:
    tr("PPV / SVV · Cicli acquisiti","PPV / SVV · Erfasste Zyklen","PPV / SVV · Cycles acquis","PPV / SVV · Cycles acquired")+" "+(index?.window?.cycles.length??0)+"/3";
  indices.textContent=reading+(index?.flags?.length?" · "+tr("Interpretazione limitata","Eingeschränkt interpretierbar","Interprétation limitée","Limited interpretation")+" · "+
    index.flags.map(k=>limits[k]).join(" · "):"");
 }
 const apply=node("button","btn primary",tr("Applica FC e PA una volta","HF und BD einmal übernehmen","Appliquer FC et PA une fois","Apply HR and BP once"));apply.type="button";
 const staticActions=node("div","cc-hemo-mode");
 staticActions.append(linkedMode,apply);advanced.append(staticActions);
 const feedback=node("p","note");feedback.setAttribute("role","status");
 const rejections={
  active:tr("Compensazione già attiva nella sessione.","Kompensation ist in der Sitzung bereits aktiv.","Compensation déjà active dans la session.","Compensation is already active in this session."),
  unavailable:tr("Fisiologia non disponibile per questo paziente.","Physiologie für diesen Patienten nicht verfügbar.","Physiologie indisponible pour ce patient.","Physiology is unavailable for this patient."),
  unrepresentable:tr("Il modello non riesce a riprodurre FC e pressione attuali con questi parametri. Il controllo manuale resta disponibile.","Das Modell kann die aktuelle Herzfrequenz und den Blutdruck mit diesen Parametern nicht abbilden. Die manuelle Steuerung bleibt verfügbar.","Le modèle ne peut pas reproduire la fréquence cardiaque et la pression actuelles avec ces paramètres. Le contrôle manuel reste disponible.","The model cannot reproduce the current heart rate and blood pressure with these settings. Manual control remains available."),
  stale:tr("La sessione è cambiata. Verifica lo stato e riprova.","Die Sitzung hat sich geändert. Status prüfen und erneut versuchen.","La session a changé. Vérifiez son état et réessayez.","The session changed. Check its state and try again.")
 };
 Sync.onHemoRejected=reason=>{
  if(!disease?.rejectResume(reason))feedback.textContent=rejections[reason]||rejections.stale;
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
 hemo.append(volumeActions,feedback);
 const engine=root.SimtactPhysiology;
 const reasons={
  manual:tr("Controllo manuale attivato.","Manuelle Steuerung aktiviert.","Contrôle manuel activé.","Manual control activated."),
  connection:tr("Compensazione sospesa per perdita della connessione di controllo. Riattivala esplicitamente.","Kompensation wegen Verbindungsverlust pausiert. Bitte erneut aktivieren.","Compensation suspendue après perte de la connexion de contrôle. Réactivez-la.","Compensation paused after losing the controller connection. Enable it again to resume."),
  unsupported:tr("Serve un adulto libero in ritmo sinusale con polso.","Erfordert einen freien Erwachsenen im Sinusrhythmus mit Puls.","Adulte libre en rythme sinusal avec pouls requis.","Requires an adult patient in sinus rhythm with a pulse outside a case."),
  range:tr("Pressione fuori dal campo del modello.","Druck außerhalb des Modellbereichs.","Pression hors du domaine du modèle.","Pressure outside model range.")
 };
 const unavailable=tr("La compensazione richiede la connessione al server.","Die Kompensation erfordert eine Serververbindung.","La compensation nécessite une connexion au serveur.","Compensation requires a server connection.");
 let seenHemo=null;
 const drafts=new WeakSet();
 function read(field){
  if([reserve,...Object.values(fields),...Object.values(channelFields)].some(i=>!i.disabled&&(!i.checkValidity()||i.value==="")))return null;
  const saved=regia.s?.hemo;
  let configured=saved?.configured;
  if(Object.hasOwn(fields,field)){
   const previous=configured??defs.filter(([key,,,,value])=>saved?.inputs?.[key]!=null&&saved.inputs[key]!==value).map(([key])=>key);
   configured=[...new Set([...previous,field])];
  }
  return engine.cleanHemodynamicState({linked:!!saved?.linked,configured,
    inputs:Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,Number(i.value)])),
    transition:Number(transition.value),reserve:Number(reserve.value),
    reserves:Object.fromEntries(Object.entries(channelFields).map(([k,i])=>[k,i.disabled?(regia.s?.hemo?.reserves?.[k]??100):Number(i.value)]))});
 }
 function calc(){
  const patient=regia.s,active=patient?.hemo,dynamic=!!active?.autonomic,resus=patient?.resus;
  const handoff=patient?.hemoHandoff;
  const legacy=(active?.autonomic||active?.paused)?.version===1;
  for(const input of Object.values(channelFields))input.disabled=legacy||!!resus;
  for(const input of Object.values(fields))input.disabled=!!resus;
  reserve.disabled=!!resus;
  reserveOptions.hidden=!!resus;
  advanced.hidden=!!resus;
  note.hidden=!!resus;
  volumeActions.hidden=!!resus;
  reserveHelp.hidden=legacy;legacyReserveHelp.hidden=!legacy;
  const h=resus?engine.cleanHemodynamicState(active||{}):read();
  const effects=dynamic?root.SimtactPharmacology?.deriveConventionalTherapy?.(patient.therapy,active.autonomic.drivers.hr,
   {sympatheticReserve:patient.neurology?.sympatheticReserve}):null;
  const coupled=patient?.cardioPulmonary;
  showIndices(patient);
  const result=dynamic?(patient.diseaseStatus??engine.deriveHemodynamics(active.inputs,active.autonomic,effects,coupled?.circulation)):h&&engine.hemodynamics(h.inputs);
  const valid=h&&engine.targetPatch(h), eligible=canIntegratePhysiology(patient);
  const source=coupled?.mechanics?.source;
  ventilationStatus.hidden=!source;
  if(source)ventilationStatus.textContent=source==="mechanical"?
   tr("Ventilazione dal dispositivo","Beatmung durch das Gerät","Ventilation par le dispositif","Ventilator support"):
   source==="manual"?tr("Ventilazione manuale","Maskenbeatmung","Ventilation manuelle","Manual ventilation"):
   source==="spontaneous"?tr("Respiro spontaneo","Spontanatmung","Respiration spontanée","Spontaneous breathing"):
   tr("Ventilazione assente","Keine Beatmung","Ventilation absente","No ventilation");
  const hr=tr("FC intrinseca → effettiva","HF intrinsisch → effektiv","FC intrinsèque → effective","Intrinsic → effective HR");
  output.textContent=handoff?
   tr("Transizione emodinamica dopo ROSC","Hämodynamischer Übergang nach ROSC","Transition hémodynamique après RACS","Hemodynamic transition after ROSC")+"\n"+
   tr("FC","HF","FC","HR")+" "+patient.hr+" bpm · CO "+handoff.co.toFixed(1)+" L/min · MAP "+Math.round(patient.dia+(patient.sys-patient.dia)/3)+" mmHg\n"+
   tr("PA","BD","PA","BP")+" "+patient.sys+"/"+patient.dia+" mmHg":
   result?(dynamic?tr("Stato paziente","Patientenzustand","État du patient","Patient state"):
   tr("Previsione del modello","Modellprognose","Prévision du modèle","Model prediction"))+"\n"+
   hr+" "+(dynamic?Math.round(active.autonomic.drivers.hr):h.inputs.hr)+" → "+Math.round(result.hr)+" bpm · SVR "+result.svr.toFixed(1)+" mmHg·min/L\n"+
   "CO "+result.co.toFixed(1)+" L/min · MAP "+Math.round(result.map)+" mmHg"+
   (dynamic?" / "+Math.round(active.autonomic.referenceMap)+" "+tr("rif.","Ref.","réf.","ref."):"")+
   "\n"+tr("PA","BD","PA","BP")+" "+Math.round(result.sys)+"/"+Math.round(result.dia)+" mmHg · SV "+Math.round(result.sv)+" mL":"—";
  output.hidden=!!resus;
  apply.disabled=!!resus||!valid||!regia.s||!hasPulse(regia.s)||regia.s.rhythm!=="sinus"||!!active?.linked;
  linkedMode.disabled=!!resus||!valid||!engine.canLink(patient)||!!active?.linked;
  linkedMode.hidden=!!resus;
  apply.hidden=!!resus||!!active?.linked||!!patient.scenario;
  const nextReflexLabel=resus?handoffLabel:active?.paused?resumeReflexLabel:reflexLabel;
  if(reflex.textContent!==nextReflexLabel)reflex.textContent=nextReflexLabel;
  const canHandOff=resus?.phase==="rosc"&&!resus.paused&&resus.perfusion.spontaneous>0&&!!active?.paused&&
   Sync.hemoOwner===regia.s.hemoRun&&eligible;
  reflex.setAttribute("aria-pressed",String(dynamic));
  reflex.hidden=!!resus&&(resus.phase!=="rosc"||!active?.paused);
  reflex.disabled=!Sync.wsOk||(resus?!canHandOff:!dynamic&&(!h||!eligible));
  transition.disabled=dynamic||!!resus;
  const reason=regia.s?.hemoReason;
  const message=!Sync.wsOk?runLabels.offline:
   resus?.paused||active?.paused&&!dynamic&&!resus?runLabels.paused:
   resus?tr("Baroriflesso sospeso durante la rianimazione","Baroreflex während der Reanimation ausgesetzt","Baroréflexe suspendu pendant la réanimation","Baroreflex suspended during resuscitation"):
   dynamic?tr("COMPENSAZIONE ATTIVA","KOMPENSATION AKTIV","COMPENSATION ACTIVE","COMPENSATION ACTIVE"):
   active?.linked?tr("COLLEGATO · transizione del monitor","GEKOPPELT · Monitorübergang","LIÉ · transition du moniteur","LINKED · monitor transition"):
   tr("MANUALE","MANUELL","MANUEL","MANUAL");
  const detail=resus||!Sync.wsOk?"":reason==="connection"||reason==="range"?reasons[reason]:!eligible?reasons.unsupported:
   !dynamic&&h&&!valid?reasons.range:reasons[reason]||"";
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
 function change(field){const h=read(field);calc();if(h)send(h,false,field);}
 for(const [key,input] of [...Object.entries(fields),["reserve",reserve],...Object.entries(channelFields)]){
  input.addEventListener("input",()=>{drafts.add(input);calc();});
  input.addEventListener("change",()=>{drafts.delete(input);change(key);});
  input.addEventListener("blur",()=>drafts.delete(input));
 }
 transition.onchange=()=>change("transition");
 linkedMode.onclick=()=>{const h=read();if(h){h.linked=true;send(h,false);}};
 function takeover(){
  if(regia.s?.scenario){
   if(regia.s.scenario.status==="manual")focusSection(manual);
   else scenarioControls?.execute("manual",{},()=>focusSection(manual));
   return;
  }
  if(regia.s?.resus){resuscitation.manualTakeover();return;}
  const h=regia.s?.hemo;
  if(h?.linked||h?.paused)send({...h,linked:false,autonomic:null,paused:null},false);
  focusSection(manual);
 }
 manualMode.onclick=takeover;
 reflex.onclick=()=>{
  if(regia.s?.scenario&&!regia.s.resus){
   if(regia.s.scenario.status==="running")takeover();
   else scenarioControls?.execute("resume");
   return;
  }
  if(regia.s?.resus)feedback.textContent=Sync.command("hemo-start",{cardiopulmonary:true,metabolism:true})?"":unavailable;
  else if(regia.s?.hemo?.autonomic)takeover();
  else if(read())feedback.textContent=Sync.command("hemo-start",{cardiopulmonary:true,metabolism:true})?"":unavailable;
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
 function focusSection(target){
  if(tab.hidden)regia.showTab("comandi");
  if(target.tagName==="DETAILS"){
   target.open=true;
   target.querySelector("summary").focus({preventScroll:true});
  }
  target.scrollIntoView({block:"start",behavior:"auto"});
 }
 const therapy=root.SimtactPharmacology&&root.SimtactTherapyPanel?.create(regia,tr,()=>
  regia.s?.resus?activate("rcp"):regia.showTab("advanced"));
 const disease=root.SimtactDiseasePanel?.create(regia,tr,takeover,()=>
  regia.s.scenario?scenarioControls?.execute("resume"):
   Sync.command("hemo-start",{cardiopulmonary:true,metabolism:true}));
 // "Shown now" repeats the publish and withdraw controls of Actions → Tests.
 by("rmNow")?.closest(".sec")?.classList.add("cc-redundant");
 const vehicle=buildConsolePanels(regia,{host,tab,work,left,right,main:manual,vitals,rhythms,
  resuscitation,therapy,hemo,disease,tech,casePanel,timeline,actions,scenarioControls,takeover,navigation,devices,pacing,runStatus,
  advancedPage:buildAdvancedPage(regia,{reserveOptions,modelOptions:advanced})});
 const activate=vehicle.activate;
 const picker=makePatientSelector(regia,scenarioControls,()=>vehicle.close(false));
 context.prepend(picker.patient);
 utilities.onclick=()=>activate("more",utilities);
 regia.observerInviteConnection=setUpObserverInvite(regia.code);
 regia.ccOpenTherapy=()=>activate("therapy");
 regia.ccOpenResuscitation=()=>activate("rcp");
 regia.ccTabChanged=tabName=>{
  vehicle.close(false);
  if(tabName==="advanced")vehicle.advancedPage.opened();
 };
 const pause=node("button","btn");
 pause.type="button";pause.id="ccPause";
 utilities.before(pause);
 const pauseText=tr("Pausa","Pause","Pause","Pause");
 const resumeText=tr("Riprendi","Fortsetzen","Reprendre","Resume");
 const automaticText=tr("Valori calcolati","Berechnete Werte","Valeurs calculées","Calculated values");
 const manualText=tr("Controllo manuale","Manuelle Steuerung","Contrôle manuel","Manual control");
 const temporaryText=tr("Modifica temporanea","Vorübergehende Änderung","Modification temporaire","Temporary change");
 pause.onclick=()=>{
  const s=regia.s, paused=s.scenario?.status==="paused"||s.resus?.paused||s.hemo?.paused;
  if(s.scenario)scenarioControls?.execute(paused?"resume":"pause");
  else if(paused) {
   if(s.resus)by("ccResuscitation")?.querySelector('[data-resus-action="resume"]')?.click();
   else if(!Sync.command("hemo-start",{cardiopulmonary:true,metabolism:true}))regia.toast(unavailable);
  } else if(!Sync.command("hemo-pause",{run:Sync.hemoOwner}))regia.toast(unavailable);
 };
 let shownGeneration;
 regia.ccRefresh=()=>{
  syncHemodynamics();resuscitation.sync();therapy?.sync();disease?.sync();preview.sync();
  const s=regia.s;
  const paused=!!(s.scenario?.status==="paused"||s.resus?.paused||s.hemo?.paused);
  const automatic=!!(s.scenario?.status==="running"||s.scenario?.status==="paused"||s.resus||s.hemo?.autonomic||s.hemo?.paused||s.hemo?.linked);
  const patch=s.scenario?.override;
  const runState=!Sync.wsOk?"offline":paused?"paused":automatic?"running":s.caseId&&!s.scenario?"legacy":"manual";
  runStatus.dataset.state=runState;
  const mode=patch?temporaryText:automatic?automaticText:manualText;
  if(runStatus.textContent!==mode)runStatus.textContent=mode;
  pause.hidden=!automatic||(!s.scenario&&!s.hemo?.autonomic&&!s.resus&&!s.hemo?.paused);
  pause.disabled=!Sync.wsOk||(!s.scenario&&!paused&&!Sync.hemoOwner);
  pause.textContent=paused?resumeText:pauseText;
  pause.setAttribute("aria-pressed",String(paused));
  const activeCase=s.caseId?regia.findCase(s.caseId):null;
  picker.sync();
  const phase=activeCase?.fasi?.[s.phaseIdx]?.nome??"";
  if(phaseName.textContent!==phase)phaseName.textContent=phase;
  phaseLine.hidden=!activeCase?.fasi?.length;
  const copd=s.disease?.config.profile==="copd";
  const notices=[];
  if(copd&&!s.resus){
   if(s.neurology?.consciousness==="obtunded")notices.push(tr("Vigilanza ridotta","Vigilanz vermindert","Vigilance diminuée","Reduced alertness"));
   if(s.neurology?.consciousness==="unresponsive")notices.push(tr("Non responsivo","Reaktionslos","Non réactif","Unresponsive"));
   const criticalFlow=s.cardioPulmonary?.perfusion!=null&&s.cardioPulmonary.perfusion<1.2;
   if(criticalFlow)notices.push(tr("Perfusione critica","Kritische Perfusion","Perfusion critique","Critical perfusion"));
   if(s.metabolism?.gas?.sao2<70||criticalFlow){
    if(s.metabolism?.gas?.sao2<70)notices.push(tr("Ipossiemia estrema · modello sperimentale","Extreme Hypoxämie · experimentelles Modell",
      "Hypoxémie extrême · modèle expérimental","Extreme hypoxaemia · experimental model"));
    notices.push(s.disease.config.autoPea?tr("PEA automatica attiva","Automatische PEA aktiv","AESP automatique activée","Automatic PEA enabled"):
     tr("Arresto manuale","Manueller Kreislaufstillstand","Arrêt manuel","Manual arrest"));
   }
  }
  const notice=notices.join(" · ");
  if(modelLimit.textContent!==notice)modelLimit.textContent=notice;
  modelLimit.hidden=!notice;
  next.hidden=!activeCase?.fasi?.[s.phaseIdx+1];
  load.hidden=!!activeCase;
  const generation=s.scenario?.generation;
  if(generation&&generation!==shownGeneration)hemo.open=false;
  shownGeneration=generation;
  scenarioControls?.sync();
  vehicle.sync(automatic,paused,patch);
  refreshDevices();
 };
 regia.ccRefresh();
}
function sync(regia){if(regia.ccRefresh)regia.ccRefresh();}
root.SimtactCommandCenter=Object.freeze({mount,sync});
})(globalThis);
