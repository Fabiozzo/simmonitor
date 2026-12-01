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
 hemo.append(node("summary","",tr("Emodinamica · anteprima sperimentale","Hämodynamik · experimentelle Vorschau","Hémodynamique · aperçu expérimental","Hemodynamics · experimental preview")));
 const note=node("p","note",tr("Modello didattico non validato. Nessun effetto sui monitor finché non applichi i valori. Solo per pazienti con circolo spontaneo.","Nicht validiertes Lehrmodell. Keine Monitoränderung bis zur Übernahme. Nur bei Spontankreislauf.","Modèle didactique non validé. Aucun effet avant application. Uniquement en circulation spontanée.","Unvalidated teaching model. No monitor changes until applied. Spontaneous circulation only."));
 hemo.append(note);
 const grid=node("div","cc-hemo-grid");
 const defs=[
 ["volume",tr("Volemia efficace (%)","Effektives Volumen (%)","Volémie efficace (%)","Effective volume (%)"),30,130,100],
 ["contractility",tr("Contrattilità (%)","Kontraktilität (%)","Contractilité (%)","Contractility (%)"),20,150,100],
 ["svr",tr("Tono vascolare (%)","Gefäßtonus (%)","Tonus vasculaire (%)","Vascular tone (%)"),25,180,100],
 ["hr",tr("FC (bpm)","HF (bpm)","FC (bpm)","HR (bpm)"),30,200,75],
 ["obstruction",tr("Ostacolo (%)","Obstruktion (%)","Obstruction (%)","Obstruction (%)"),0,85,0],
 ["compliance",tr("Compliance arteriosa (ml/mmHg)","Arterielle Compliance (ml/mmHg)","Compliance artérielle (ml/mmHg)","Arterial compliance (ml/mmHg)"),0.7,3,1.65]
 ];
 const fields={};
 for(const [id,label,min,max,val] of defs){
  const l=node("label","",label),i=node("input");i.type="number";i.min=min;i.max=max;i.step=id==="compliance"?"0.05":"1";i.value=val;i.inputMode="decimal";
  l.append(i);grid.append(l);fields[id]=i;
 }
 hemo.append(grid);
 const output=node("div","cc-hemo-output");output.setAttribute("aria-live","polite");hemo.append(output);
 const apply=node("button","btn primary",tr("Applica FC e PA alla regia","HF und BD übernehmen","Appliquer FC et PA","Apply HR and BP"));apply.type="button";
 const feedback=node("p","note");hemo.append(apply,feedback);
 let result=null;
 function calc(){
  result=null;
  if(Object.values(fields).some(i=>!i.checkValidity()||i.value==="")){output.textContent="—";apply.disabled=true;return;}
  result=root.SimtactPhysiology.hemodynamics(Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,Number(i.value)])));
  output.textContent="CO "+result.co.toFixed(1)+" L/min   ·   SV "+Math.round(result.sv)+" ml\nMAP "+Math.round(result.map)+" mmHg   ·   "+Math.round(result.sys)+"/"+Math.round(result.dia);
  apply.disabled=!regia.s||!hasPulse(regia.s)||regia.s.rhythm!=="sinus"||result.sys>260||result.dia>180;
 }
 for(const i of Object.values(fields))i.addEventListener("input",calc);
 apply.onclick=()=>{
  calc();if(apply.disabled||!result)return;
  regia.set({hr:Math.round(result.hr),sys:Math.round(result.sys),dia:Math.round(result.dia)});
  feedback.textContent=tr("Valori target applicati; modello non collegato continuamente.","Zielwerte übernommen; kein kontinuierlicher Modellbetrieb.","Valeurs cibles appliquées ; modèle non continu.","Target values applied; model is not continuously linked.");
 };
 center.append(hemo,manual);work.append(left,center,right);tab.append(work);
 // Navigation on narrow screens avoids hunting through a long control page.
 for(const [target,label] of [[preview.el,tr("Monitor","Monitor","Moniteur","Monitor")],[actions,tr("Interventi","Interventionen","Interventions","Actions")],[scenario,tr("Scenario","Szenario","Scénario","Scenario")],[hemo,tr("Fisiologia","Physiologie","Physiologie","Physiology")],[manual,tr("Manuale","Manuell","Manuel","Manual")]]){
  const b=node("button","",label);b.type="button";b.onclick=()=>{if(tab.hidden)regia.showTab("comandi");if(target===manual)manual.open=true;target.scrollIntoView({block:"start",behavior:"auto"});};shortcuts.append(b);
 }
 regia.ccRefresh=()=>{calc();preview.sync();free.hidden=!by("rCase").hidden;const s=regia.s;mapTile.lastElementChild.textContent=hasPulse(s)?Math.round(s.dia+(s.sys-s.dia)/3):"—";refreshDevices();};
 regia.ccRefresh();
}
function sync(regia){if(regia.ccRefresh)regia.ccRefresh();}
root.SimtactCommandCenter=Object.freeze({mount,sync});
})(globalThis);
