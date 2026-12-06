/* Instructor workflow for existing reports, findings and the simulated ECG. */
(function(root){
 "use strict";
 const words={
  categories:["Categorie di esame","Untersuchungskategorien","Catégories d’examen","Exam categories"],
  ega:["EGA","BGA","Gaz du sang","Blood gas"],
  lab:["Laboratorio","Labor","Laboratoire","Laboratory"],
  ecg:["ECG a 12 derivazioni","12-Kanal-EKG","ECG à 12 dérivations","12-lead ECG"],
  rx:["Radiologia","Radiologie","Radiologie","Radiology"],
  eco:["Sonografia","Sonografie","Échographie","Ultrasound"],
  other:["Altri esami","Weitere Untersuchungen","Autres examens","Other exams"],
  history:["Storico esami","Befundverlauf","Historique des examens","Exam history"],
  empty:["Nessun reperto di questo tipo associato allo scenario.","Kein Befund dieses Typs mit dem Szenario verknüpft.","Aucun examen de ce type associé au scénario.","No finding of this type is linked to the scenario."],
  noHistory:["Nessun esame acquisito in questa esercitazione.","Für diese Übung sind keine Untersuchungen erfasst.","Aucun examen acquis pendant cet exercice.","No exams acquired in this exercise."],
  loading:["Caricamento…","Wird geladen…","Chargement…","Loading…"],
  failed:["Storico non disponibile. Riprova.","Verlauf nicht verfügbar. Erneut versuchen.","Historique indisponible. Réessayez.","History unavailable. Try again."],
  offline:["Connessione necessaria per pubblicare e aggiornare lo storico.","Verbindung für Veröffentlichung und Verlauf erforderlich.","Connexion requise pour publier et actualiser l’historique.","A connection is needed to publish and refresh history."],
  acquireEcg:["Acquisisci ECG","EKG aufnehmen","Acquérir un ECG","Acquire ECG"],
  finding:["Reperto del caso","Fallbefund","Examen du scénario","Case finding"],
  electrodes:["Attiva la misurazione FC per acquisire l’ECG.","Aktiviere die HF-Messung, um das EKG aufzunehmen.","Activez la mesure de la FC pour acquérir l’ECG.","Enable HR measurement to acquire the ECG."],
  acquiring:["Acquisizione ECG…","EKG wird aufgenommen…","Acquisition de l’ECG…","Acquiring ECG…"],
  captureFailed:["Acquisizione ECG non riuscita.","EKG-Aufnahme fehlgeschlagen.","Échec de l’acquisition de l’ECG.","ECG acquisition failed."],
  audience:["Destinatario","Empfänger","Destinataire","Recipient"],
  monitor:["Monitor","Monitor","Moniteur","Monitor"],
  schermo:["Schermo partecipanti","Teilnehmerbildschirm","Écran des participants","Participant display"],
  tutti:["Monitor e schermo","Monitor und Bildschirm","Moniteur et écran","Monitor and display"],
  publish:["Mostra ai partecipanti","Teilnehmenden anzeigen","Afficher aux participants","Show participants"],
  published:["Pubblicato","Veröffentlicht","Publié","Published"],
  withdraw:["Ritira referto","Befund ausblenden","Retirer le compte rendu","Withdraw report"],
  ready:["Acquisito","Erfasst","Acquis","Acquired"],
  unavailable:["Il reperto non è disponibile nell’archivio.","Der Befund ist im Archiv nicht verfügbar.","L’examen est indisponible dans les archives.","The finding is unavailable in the archive."],
  refresh:["Aggiorna","Aktualisieren","Actualiser","Refresh"]
 };
 const categories=["ega","lab","ecg","rx","eco","other","history"];
 const targets=["monitor","schermo","tutti"];
 const languageIndex={it:0,de:1,fr:2,en:3};
 function node(tag,className,text){
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(text!==undefined)element.textContent=text;
  return element;
 }
 function button(text,action,primary=false){
  const element=node("button",primary?"btn primary":"btn",text);
  element.type="button";element.onclick=action;return element;
 }
 function mount({host,ega,language,getState,getCase,getMedia,renderMedia,renderEcg,getTarget,setTarget,
  send,canSend,publish,withdraw,selectEga,session,facility}){
  if(!host||!ega)return null;
  const lang=languageIndex[language]??0;
  const t=key=>words[key]?.[lang]??key;
  const time=Intl.DateTimeFormat(["it-CH","de-CH","fr-CH","en-GB"][lang],{timeStyle:"medium"});
  const nav=node("nav","dr-exam-nav");
  nav.setAttribute("aria-label",t("categories"));
  const findings=node("section","dr-exam-content");
  findings.id="rmExamFindings";
  const history=node("section","dr-exam-content");
  history.id="rmExamHistory";
  const tasks=node("div","dr-exam-actions");
  const preview=node("section","dr-exam-preview");
  preview.id="rmExamPreview";
  let group="ega",draft=null,selectedMedia=null,scope="",listKey="",previewKey="",historyKey="";
  let generation=null,run=null,requests=null,timer,refreshTimer,unavailable=false;
  let capture=null,captureTimer,captureError=false;
  const controls=Object.fromEntries(categories.map(key=>{
   const control=button(t(key),()=>choose(key));
   control.dataset.exam=key;
   control.setAttribute("aria-controls",key==="ega"?ega.id:key==="history"?history.id:findings.id);
   nav.append(control);return [key,control];
  }));
  const acquire=button(t("acquireEcg"),()=>{
   if(capture||!canSend()||getState()?.leadsOff)return;
   const id=crypto.randomUUID();
   if(!send("history",{type:"exam-ecg",id})){captureError=true;refresh();return;}
   capture={id,scope};
   captureError=false;
   captureTimer=setTimeout(()=>{capture=null;captureError=true;refresh();},8000);
   refresh();
  });
  acquire.id="rmDrawEcg";
  const hint=node("p","note");
  tasks.append(acquire,hint);
  const resultList=node("div","dr-findings-list");
  findings.append(tasks,resultList,preview);
  const historyRefresh=button(t("refresh"),loadHistory);
  const historyStatus=node("p","note");
  historyStatus.setAttribute("role","status");
  const historicalResults=node("ol","dr-exam-history");
  const historicalPreview=node("section","dr-exam-preview");
  history.append(historyRefresh,historyStatus,historicalResults,historicalPreview);
  host.prepend(nav);
  host.append(findings,history);

  function choose(key){
   if(!Object.hasOwn(controls,key))return;
   const changed=group!==key;
   group=key;
   if(changed){
    selectedMedia=null;previewKey="";listKey="";
    historicalPreview.replaceChildren();
   }
   refresh();
   if(key==="history"&&changed)loadHistory();
  }
  function caption(stamp){
   return Number.isFinite(stamp)?time.format(stamp):"";
  }
  function sameGroup(kind){
   return group==="other"?["foto","doc"].includes(kind):group===kind;
  }
  function renderFindingChoices(state){
   const current=state.caseId?getCase(state.caseId):null;
   const associated=new Set([...(current?.media??[]),...(current?.fasi??[]).map(phase=>phase.mostra).filter(Boolean)]);
   const items=[...associated].map(getMedia).filter(item=>item&&sameGroup(item.kind));
   if(!items.some(item=>item.id===selectedMedia))selectedMedia=null;
   const key=JSON.stringify([group,items.map(item=>[item.id,item.name]),selectedMedia]);
   if(key===listKey)return;
   listKey=key;
   resultList.replaceChildren(...items.map(item=>{
    const control=button(item.name,()=>{
     selectedMedia=item.id;refresh();
     preview.scrollIntoView({block:"nearest"});
    });
    control.setAttribute("aria-pressed",String(item.id===selectedMedia));
    return control;
   }));
   if(!items.length&&group!=="ecg")resultList.append(node("p","note",t("empty")));
  }
  function renderPreview(state){
   const selection=selectedMedia?getMedia(selectedMedia):group==="ecg"?draft:null;
   const key=JSON.stringify([selection?.id,getTarget(),canSend(),state.show?.id,state.show?.to]);
   if(key===previewKey)return;
   previewKey=key;
   preview.hidden=!selection;
   preview.replaceChildren();
   if(!selection)return;
   const selectedId=selection.id, isShared=selectedId===state.show?.id;
   const result=selection.ecg?renderEcg(selection.ecg):renderMedia(selection);
   const heading=node("h4","",selection.name||t("ecg"));
   const target=node("select");
   for(const to of targets){
    const option=node("option","",t(to));option.value=to;target.append(option);
   }
   target.value=targets.includes(getTarget())?getTarget():"tutti";
   target.onchange=()=>{
    // Keep focus on the recipient when updating the shared selection.
    previewKey=JSON.stringify([selection.id,target.value,canSend(),state.show?.id,state.show?.to]);
    setTarget(target.value);
   };
   const label=node("label","dr-field",t("audience"));label.append(target);
   const publishButton=button(t("publish"),()=>publish(selection,target.value),true);
   publishButton.disabled=!canSend();
   const row=node("div","dr-fields");
   row.append(label,publishButton);
   if(isShared){
    const remove=button(t("withdraw"),withdraw);remove.disabled=!canSend();row.append(remove);
   }
   preview.append(heading);
   if(result)preview.append(result);
   preview.append(row);
   if(isShared)preview.append(node("p","note",t("published")+" · "+t(state.show.to)));
  }
  function refresh(){
   const state=getState()??{};
   const nextScope=[state.caseId,state.scenario?.generation,state.phaseIdx].join(":");
   if(scope!==nextScope){
    scope=nextScope;selectedMedia=null;draft=null;captureError=false;previewKey="";listKey="";
   }
   for(const [key,control] of Object.entries(controls))control.setAttribute("aria-pressed",String(key===group));
   ega.hidden=group!=="ega";
   findings.hidden=group==="ega"||group==="history";
   history.hidden=group!=="history";
   tasks.hidden=group!=="ecg";
   if(group==="ecg"){
    const reason=state.leadsOff?t("electrodes"):!canSend()?t("offline"):
     capture?t("acquiring"):captureError?t("captureFailed"):"";
    acquire.disabled=!!capture||state.leadsOff||!canSend();
    hint.hidden=!reason;
    if(hint.textContent!==reason)hint.textContent=reason;
   }
   if(!findings.hidden){renderFindingChoices(state);renderPreview(state);}
   if(group==="history")renderHistory(state);
  }

  function loadHistory(){
   if(!canSend()){unavailable=true;renderHistory(getState()??{});return;}
   if(requests)return;
   unavailable=false;
   const id=crypto.randomUUID();
   if(!send("history",{type:"list",id})){unavailable=true;renderHistory(getState()??{});return;}
   requests={id};
   clearTimeout(timer);
   timer=setTimeout(()=>{requests=null;unavailable=true;renderHistory(getState()??{});},8000);
   renderHistory(getState()??{});
  }
  function receive(type,data){
   if(capture&&data?.id===capture.id&&(type==="history-exam-ecg"||type==="history-rejected")){
    clearTimeout(captureTimer);
    if(capture.scope===scope){
     const ecg=type==="history-exam-ecg"?root.SimtactEcgReport.cleanSample(data.ecg):null;
     captureError=!ecg;
     if(ecg){draft={id:data.id,ecg};selectedMedia=null;previewKey="";}
    }
    capture=null;refresh();return;
   }
   if(type==="history-recent"){
    if(group==="history"&&host.getClientRects().length&&
       (data?.active&&data.active!==generation||data?.events?.some(entry=>entry.category==="diagnostics"))){
     clearTimeout(refreshTimer);
     refreshTimer=setTimeout(loadHistory,250);
    }
    return;
   }
   if(!requests||data?.id!==requests.id)return;
   if(type==="history-list"){
    generation=data.active??data.runs?.[0]?.generation??null;
    if(generation){
     const id=crypto.randomUUID();
     if(send("history",{type:"get",id,generation})){requests={id};return;}
     unavailable=true;
    }
    run=null;
   }else if(type==="history-run"){
    run=data.run?.generation===generation?data.run:null;
   }else if(type==="history-rejected"){
    unavailable=true;
   }else return;
   requests=null;clearTimeout(timer);renderHistory(getState()??{});
  }
  function renderHistory(state){
   const {bloodGases,findings}=root.SimtactDebriefingData.collectDiagnostics(run?.events);
   const aggregates=new Map(bloodGases.map(row=>[row.sampleId,row]));
   for(const sample of state.egaSamples??[]){
    const retained=aggregates.get(sample.id);
    aggregates.set(sample.id,{...retained,sampleId:sample.id,collectedAt:sample.sampledDate,report:sample});
   }
   const reports=[...aggregates.values()].map(item=>({
    id:item.sampleId,date:item.collectedAt??item.registeredAt,name:t("ega"),
    detail:item.published?t("published"):t("ready"),
    render:()=>root.SimtactDiagnosticReports.render(item.report,{language,session,facility}),
    selected:()=>selectEga(item.sampleId)
   }));
   for(const item of findings){
    const media=getMedia(item.mediaId);
    reports.push({id:item.mediaId,date:item.registeredAt,name:media?.name||t("finding"),
     detail:t("published"),render:media?()=>renderMedia(media):()=>node("p","note",t("unavailable"))});
   }
   const ecgs=new Map();
   for(const record of run?.events??[]){
    if(record.category!=="diagnostics"||!["ecg12","ecg12-publish"].includes(record.type))continue;
    const ecg=record.data?.ecg;
    const id=record.data?.ecgId??record.id;
    ecgs.set(id,{id,date:ecg?.sampledDate??record.registeredAt,name:t("ecg"),
     detail:t(record.type==="ecg12-publish"?"published":"ready"),render:ecg?()=>renderEcg(ecg):null});
   }
   reports.push(...ecgs.values());
   if(draft&&!run?.events?.some(event=>event.data?.ecgId===draft.id)){
    const snapshot=draft.ecg;
    reports.push({id:draft.id,date:snapshot.sampledDate,name:t("ecg"),detail:t("ready"),render:()=>renderEcg(snapshot)});
   }
   reports.sort((a,b)=>b.date-a.date);
   historyRefresh.disabled=!canSend()||!!requests;
   const status=requests?t("loading"):unavailable?t(canSend()?"failed":"offline"):!reports.length?t("noHistory"):"";
   if(historyStatus.textContent!==status)historyStatus.textContent=status;
   const key=JSON.stringify([generation,reports.map(item=>[item.id,item.date,item.name,item.detail])]);
   if(key===historyKey)return;
   historyKey=key;
   historicalResults.replaceChildren(...reports.map(item=>{
    const row=node("li");
    const text=[caption(item.date),item.name,item.detail].filter(Boolean).join(" · ");
    if(item.render){
     row.append(button(text,()=>{
      if(item.selected?.()){choose("ega");controls.ega.focus();return;}
      const view=item.render();
      historicalPreview.replaceChildren(view??node("p","note",t("unavailable")));
     }));
    }else row.textContent=text;
    return row;
   }));
  }
  choose("ega");
  return Object.freeze({refresh,receive});
 }
 root.SimtactExamWorkspace=Object.freeze({mount});
})(globalThis);
