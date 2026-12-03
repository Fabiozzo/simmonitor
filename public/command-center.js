/* SIMTACT Command Center: instructor-only progressive enhancement.
 * No changes to participant monitor DOM or scenario schema.
 */
(function(root){
"use strict";
const tr=(it,de,fr,en)=>({it,de,fr,en})[typeof LANG==="undefined"?"it":LANG]||it;
const by=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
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
 center.append(preview.el);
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
 const reflex=node("button","btn cc-reflex",tr("Compensazione baroriflessa","Baroreflex-Kompensation","Compensation baroréflexe","Baroreflex compensation"));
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
  const active=regia.s?.hemo, dynamic=!!active?.autonomic;
  const legacy=(active?.autonomic||active?.paused)?.version===1;
  for(const input of Object.values(channelFields))input.disabled=legacy;
  reserveHelp.hidden=legacy;legacyReserveHelp.hidden=!legacy;
  const h=read();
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
  apply.disabled=!valid||!regia.s||!hasPulse(regia.s)||regia.s.rhythm!=="sinus"||!!active?.linked;
  linkedMode.disabled=!valid||!eligible||!!active?.linked;
  apply.hidden=!!active?.linked;
  reflex.setAttribute("aria-pressed",String(dynamic));
  reflex.disabled=dynamic?!Sync.wsOk:!canStart||!eligible||!Sync.wsOk;
  transition.disabled=dynamic;
  const reason=regia.s?.hemoReason;
  const message=dynamic?tr("COMPENSAZIONE ATTIVA","KOMPENSATION AKTIV","COMPENSATION ACTIVE","COMPENSATION ACTIVE"):
   active?.linked?tr("COLLEGATO · transizione del monitor","GEKOPPELT · Monitorübergang","LIÉ · transition du moniteur","LINKED · monitor transition"):
   tr("MANUALE","MANUELL","MANUEL","MANUAL");
  const detail=reason==="connection"||reason==="range"?reasons[reason]:!eligible?reasons.unsupported:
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
  const h=regia.s?.hemo;
  if(h?.linked||h?.paused)send({...h,linked:false,autonomic:null,paused:null},false);
  manual.open=true;
 }
 manualMode.onclick=takeover;
 reflex.onclick=()=>{
  if(regia.s?.hemo?.autonomic)takeover();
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
 for(const [target,label] of [[preview.el,tr("Monitor","Monitor","Moniteur","Monitor")],[actions,tr("Interventi","Interventionen","Interventions","Actions")],[scenario,tr("Scenario","Szenario","Scénario","Scenario")],[hemo,tr("Fisiologia","Physiologie","Physiologie","Physiology")],[manual,tr("Manuale","Manuell","Manuel","Manual")]]){
  const b=node("button","",label);b.type="button";b.onclick=()=>{if(tab.hidden)regia.showTab("comandi");if(target===manual)manual.open=true;target.scrollIntoView({block:"start",behavior:"auto"});};shortcuts.append(b);
 }
 regia.ccRefresh=()=>{syncHemodynamics();preview.sync();free.hidden=!by("rCase").hidden;const s=regia.s;mapTile.lastElementChild.textContent=hasPulse(s)?Math.round(s.dia+(s.sys-s.dia)/3):"—";refreshDevices();};
 regia.ccRefresh();
}
function sync(regia){if(regia.ccRefresh)regia.ccRefresh();}
root.SimtactCommandCenter=Object.freeze({mount,sync});
})(globalThis);
