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
 const top=node("div","cc-top");
 host.insertBefore(top,head);
 const brand=node("div","cc-brand","SIMTACT / MEDICAL");
 head.firstElementChild.prepend(brand);
 top.append(head,mini);
 const meta=node("div","cc-meta",tr("Valori target del paziente · il monitor può essere in transizione","Patienten-Zielwerte · Monitor kann im Übergang sein","Valeurs cibles · le moniteur peut être en transition","Patient target values · monitor may be transitioning"));
 top.append(meta,warning,tabs);
 // Preserve existing IDs, DOM nodes, event listeners and order on narrow displays.
 const sections=Array.from(tab.children).filter(el=>el.classList.contains("sec"));
 const [actions,rhythms,vitals,pacing,sensors,alarms,connection]=sections;
 if(sections.length!==7)return;
 const work=node("div","cc-workspace"),left=node("div","cc-column"),center=node("div","cc-column"),right=node("div","cc-column");
 const scenario=node("div","cc-case");
 scenario.append(by("rCase"));
 left.append(scenario);
 vitals.classList.add("cc-vitals");rhythms.classList.add("cc-rhythms");actions.classList.add("cc-actions");
 center.append(vitals,rhythms);
 right.append(actions,log);
 const tech=node("div","cc-technical");
 const details=node("details","card");
 details.append(node("summary","",tr("Dispositivi e impostazioni","Geräte und Einstellungen","Appareils et réglages","Devices and settings")),pacing,sensors,alarms,connection);
 tech.append(details);left.append(tech);
 const hemo=node("details","cc-hemo");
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
 center.append(hemo);work.append(left,center,right);tab.append(work);
 regia.ccRefresh=calc;calc();
}
function sync(regia){if(regia.ccRefresh)regia.ccRefresh();}
root.SimtactCommandCenter=Object.freeze({mount,sync});
})(globalThis);
