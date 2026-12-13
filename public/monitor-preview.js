/* Instructor preview of remote numeric telemetry with locally reconstructed traces.
 * Falls back to the local target projection. Uses waveform functions without starting a device.
 */
(function(root){
"use strict";
function create(regia,tr){
 const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
 const el=make("section","cc-preview cc-panel");el.id="ccPreview";
 const header=make("div","cc-panel-head");
 const title=make("h3","",tr("Anteprima monitor","Monitorvorschau","Aperçu du moniteur","Monitor preview"));title.id="ccPreviewTitle";
 const toggle=make("button","btn cc-expand");toggle.type="button";
 const collapse=make("button","btn cc-preview-collapse");collapse.type="button";
 const previewControls=make("div","cc-preview-toggle-group");
 header.append(title,previewControls);
 const chooser=make("div","cc-monitor-source");
 const select=make("select","cc-device-select");select.id="ccPreviewDevice";
 select.setAttribute("aria-label",tr("Seleziona monitor","Monitor auswählen","Sélectionner un moniteur","Select monitor"));
 const status=make("span","cc-telemetry-status");status.setAttribute("role","status");
 const age=make("span","cc-telemetry-age");
 previewControls.append(status,collapse,toggle);
 chooser.append(select,age);
 const notice=make("p","cc-preview-notice");notice.id="ccPreviewNotice";
 const panel=make("div","cc-monitor");panel.id="ccPreviewContent";panel.setAttribute("aria-describedby",notice.id);
 collapse.setAttribute("aria-controls",panel.id);
 const signals=make("div","cc-signals"),numbers=make("div","cc-numbers");panel.append(signals,numbers);
 const rows={}, vals={};
 const ecg=tr("ECG","EKG","ECG","ECG");
 const arterial=tr("PAI","IBD","PAI","ABP");
 const mean=tr("PAM","MAD","PAM","MAP");
 const hrLabel=tr("FC","HF","FC","HR");
 const pulseLabel=tr("FP","PF","FP","PR");
 const targetBp=tr("PA obiettivo","Ziel-BD","PA cible","Target BP");
 const projection=tr("Proiezione locale","Lokale Vorschau","Projection locale","Local projection");
 const traces=[
  ["ecg",ecg+" II","#39ef67"],
  ["pleth","SpO₂","#43d8ff"],
  ["art",arterial,"#ff6565"],
  ["resp",tr("Resp.","Atmung","Resp.","Resp."),"#ffe04d"],
  ["co2","CO₂","#ff75b8"]
 ];
 for(const [id,label,color] of traces){
  const row=make("div","cc-trace");row.style.color=color;row.dataset.trace=id;
  const lab=make("span","",label),canvas=make("canvas");canvas.setAttribute("aria-hidden","true");
  row.append(lab,canvas);signals.append(row);rows[id]={row,lab,canvas,ctx:canvas.getContext("2d"),last:null};
 }
 const readings=[
  ["hr",hrLabel,"#39ef67"],
  ["spo2","SpO₂","#43d8ff"],
  ["pa",targetBp,"#f5f6f8"],
  ["map",mean,"#ff8181"],
  ["rr",tr("FR","AF","FR","RR"),"#ffe04d"],
  ["co2","EtCO₂","#ff75b8"],
  ["temp","Temp. °C","#f3dbb7"]
 ];
 for(const [id,label,color] of readings){
  const tile=make("div","cc-number");tile.style.color=color;
  const lab=make("small","",label),value=make("strong","","—");value.dataset.reading=id;
  tile.append(lab,value);numbers.append(tile);vals[id]={tile,lab,value};
 }
 const remoteDetails=make("div","cc-remote-details");
 const pressures=make("div","cc-device-pressures");
 const cuff=make("div","cc-device-pressure");
 const cuffTitle=make("strong","",tr("PNI","NIBD","PNI","NIBP"));
 const cuffValue=make("span","cc-pressure-reading");cuffValue.dataset.reading="nibp";
 const cuffState=make("span","cc-pressure-state");cuffState.dataset.reading="nibp-state";
 const cuffTime=make("time","cc-pressure-time");cuffTime.dataset.reading="nibp-time";
 cuff.append(cuffTitle,cuffValue,cuffState,cuffTime);
 const art=make("div","cc-device-pressure");
 const artTitle=make("strong","",arterial);
 const artValue=make("span","cc-pressure-reading");artValue.dataset.reading="art";
 const artState=make("span","cc-pressure-state");artState.dataset.reading="art-state";
 const artTime=make("time","cc-pressure-time");artTime.dataset.reading="art-time";
 art.append(artTitle,artValue,artState,artTime);
 pressures.append(cuff,art);
 const warnings=make("div","cc-device-warnings");
 const sound=make("p","cc-device-audio");sound.dataset.reading="alarm-audio";
 const alarmList=make("ul","cc-device-alarms");alarmList.setAttribute("aria-label",tr("Allarmi attivi","Aktive Alarme","Alarmes actives","Active alarms"));
 const noAlarms=make("p","cc-device-no-alarms",tr("Nessun allarme attivo","Keine aktiven Alarme","Aucune alarme active","No active alarms"));
 warnings.append(sound,alarmList,noAlarms);
 const deviceInfo=make("p","cc-device-info");
 remoteDetails.append(pressures,warnings,deviceInfo);
 const foot=make("div","cc-preview-foot");
 el.append(header,chooser,notice,panel,remoteDetails,foot);

 const dialog=make("dialog","cc-preview-dialog");dialog.setAttribute("aria-labelledby",title.id);
 // Keep one renderer and move the panel between the workspace and dialog.
 const anchor=document.createComment("preview");
 let collapsed=root.matchMedia("(max-width: 600px)").matches;
 function syncDisclosure(){
  const expanded=dialog.open;
  el.dataset.collapsed=String(collapsed&&!expanded);
  panel.hidden=collapsed&&!expanded;
  status.hidden=collapsed&&!expanded;
  collapse.hidden=expanded;
  toggle.hidden=collapsed&&!expanded;
  chooser.hidden=notice.hidden=foot.hidden=!expanded;
  remoteDetails.hidden=!expanded||status.dataset.status!=="live";
  collapse.textContent=collapsed?tr("Mostra","Anzeigen","Afficher","Show"):tr("Riduci","Ausblenden","Réduire","Collapse");
  collapse.setAttribute("aria-expanded",String(!collapsed||expanded));
 }
 collapse.onclick=()=>{collapsed=!collapsed;syncDisclosure();};
 const setExpanded=open=>{
  toggle.textContent=open?tr("Chiudi","Schließen","Fermer","Close"):tr("Espandi","Vergrößern","Agrandir","Expand");
  toggle.setAttribute("aria-expanded",String(open));
  syncDisclosure();
 };
 setExpanded(false);
 dialog.addEventListener("close",()=>{anchor.after(el);setExpanded(false);toggle.focus();});
 toggle.onclick=()=>{
  if(dialog.open){dialog.close();return;}
  if(!anchor.parentNode)el.before(anchor);
  dialog.append(el);dialog.showModal();setExpanded(true);toggle.focus();
 };
 document.body.append(dialog);

 const locale=typeof LANG==="string"?LANG:"it";
 const decimal=new Intl.NumberFormat(locale,{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false});
 const time=new Intl.DateTimeFormat(locale,{hour:"2-digit",minute:"2-digit",second:"2-digit"});
 const fmt=(value,unit="",digits=false)=>value==null?"—":(digits?decimal.format(value):String(value))+unit;
 const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
 const setNumber=(key,value)=>text(vals[key].value,value);
 const setTime=(node,at,label)=>{
  const date=at==null?null:new Date(at);
  node.hidden=!date||!Number.isFinite(date.getTime());
  if(node.hidden){node.removeAttribute("datetime");text(node,"");return;}
  node.dateTime=date.toISOString();
  text(node,label+" "+time.format(date));
 };
 const labels={
  defib:tr("Defibrillatore","Defibrillator","Défibrillateur","Defibrillator"),
  icu:tr("Posto letto","Bettplatz","Moniteur de chevet","Bedside"),
  spot:tr("Rilevazione puntuale","Stichprobenmessung","Mesure ponctuelle","Spot check")
 };
 const deviceLabel=id=>tr("Monitor","Monitor","Moniteur","Monitor")+" "+id.slice(0,8).toUpperCase();
 function pressureReading({s,d,m}){
  if(s==null&&d==null&&m==null)return "—";
  const pair=s!=null&&d!=null?s+"/"+d:"";
  const average=m==null?"":mean+" "+m;
  return [pair,average].filter(Boolean).join(" · ")+" mmHg";
 }
 function paintPressures(snapshot){
  const {nibp}=snapshot;
  text(cuffValue,pressureReading(nibp));
  const measuring=nibp.phase!=="idle";
  const current=nibp.phase==="infl"?tr("Gonfiaggio","Aufpumpen","Gonflage","Inflating"):
   nibp.phase==="defl"?tr("Misurazione","Messung läuft","Mesure en cours","Measuring"):"";
  const failed=tr("Misura non riuscita","Messung fehlgeschlagen","Échec de mesure","Measurement failed");
  const unavailable=tr("Nessuna misura","Keine Messung","Aucune mesure","No measurement");
  const switchedOff=tr("Disattivata","Ausgeschaltet","Désactivée","Off");
  const previous=snapshot.config.nibpOff?switchedOff:nibp.failed?failed:nibp.s==null?unavailable:"";
  text(cuffState,measuring?current+(nibp.cuff==null?"":" · "+nibp.cuff+" mmHg")+(nibp.failed?" · "+tr("Ultimo esito","Letztes Ergebnis","Dernier résultat","Last result")+" "+failed:""):previous);
  setTime(cuffTime,nibp.at,tr("Ultimo esito","Letztes Ergebnis","Dernier résultat","Last result"));

  const arterialReading=snapshot.art;
  text(artTitle,arterial+(snapshot.config.artLabel&&snapshot.config.artLabel!==arterial?" · "+snapshot.config.artLabel:""));
  text(artValue,arterialReading?pressureReading(arterialReading):"—");
  text(artState,arterialReading?.zeroing?tr("Azzeramento","Nullabgleich","Mise à zéro","Zeroing"):
   arterialReading?"" : tr("Non disponibile","Nicht verfügbar","Indisponible","Unavailable"));
  setTime(artTime,arterialReading?.zeroAt,tr("Azzeramento","Nullabgleich","Mise à zéro","Zeroed"));
 }
 const priorityLabels={
  hi:tr("Alta","Hoch","Haute","High"),
  med:tr("Media","Mittel","Moyenne","Medium"),
  low:tr("Bassa","Niedrig","Basse","Low")
 };
 function alarmText(code,config){
  const source=/^ART (Sist\.|Diast\.|Media) (alta|bassa)$/.exec(code);
  return source?(config.artLabel||arterial)+" "+T(source[1])+" "+T(source[2]):T(code);
 }
 let alarmsKey="";
 function paintAlarms({audio,alarms,config}){
  const pause=audio.silencedUntil!=null;
  const state=!audio.enabled?tr("Audio allarmi disattivato","Alarmton deaktiviert","Son des alarmes désactivé","Alarm audio off"):
   pause?tr("Audio allarmi sospeso","Alarmton pausiert","Son des alarmes suspendu","Alarm audio paused"):
   audio.muted?tr("Audio allarmi muto","Alarmton stumm","Son des alarmes coupé","Alarm audio muted"):
   tr("Audio allarmi attivo","Alarmton aktiviert","Son des alarmes activé","Alarm audio on");
  text(sound,state);
  const key=JSON.stringify([alarms,config.artLabel]);
  if(key!==alarmsKey){
   alarmsKey=key;
   alarmList.replaceChildren(...alarms.map(alarm=>{
    const item=make("li","cc-device-alarm",alarmText(alarm.code,config));item.dataset.priority=alarm.priority;
    item.prepend(make("strong","",priorityLabels[alarm.priority]));
    return item;
   }));
  }
  noAlarms.hidden=alarms.length>0;
  alarmList.hidden=alarms.length===0;
 }
 function configText(config,circulation,values){
  const parts=[labels[config.skin]];
  if(circulation){
   const source={
    none:tr("Perfusione simulata assente","Keine simulierte Perfusion","Perfusion simulée absente","No simulated perfusion"),
    compressions:tr("Perfusione simulata da compressioni","Simulierte Perfusion durch Kompressionen","Perfusion simulée par compressions","Simulated perfusion from compressions"),
    residual:tr("Perfusione residua simulata","Simulierte Restperfusion","Perfusion résiduelle simulée","Simulated residual perfusion"),
    spontaneous:tr("Perfusione spontanea simulata","Simulierte spontane Perfusion","Perfusion spontanée simulée","Simulated spontaneous perfusion")
   }[circulation.source];
   parts.push(source);
   if(config.skin!=="spot"){
    if(!config.traces.includes("co2"))parts.push(tr("Capnografia assente","Keine Kapnographie","Capnographie absente","No capnography signal"));
    else if(values.rr===0)parts.push(tr("Assenza di atti respiratori","Keine Atemzüge","Absence de cycles respiratoires","No breaths"));
   }
  }
  if(config.skin==="defib"&&config.layout)parts.push(DEFIB_LAYOUTS[config.layout]?.nome);
  if(config.lead)parts.push(ecg+" "+config.lead);
  if(config.freeze)parts.push(tr("Tracciati congelati sul dispositivo","Kurven am Gerät eingefroren","Courbes gelées sur l’appareil","Traces frozen on device"));
  if(config.leadsOff&&config.skin!=="spot")parts.push(T("Derivazione staccata"));
  if(config.probeOff)parts.push(T("SpO2 controllare sensore"));
  else if(config.spo2Bad)parts.push(T("SpO2 segnale debole"));
  return parts.filter(Boolean).join(" · ");
 }

 const model=Object.create(Monitor);
 Object.assign(model,{s:null,disp:{},beats:[],nextBeat:0,respPhase0:0,respT0:0,leadIdx:0,pace:{on:false},fx:null,avI:0});
 let lastTime=0,lastDraw=0,waveSource=null,frozen=false,zeroing=false;
 function resetTraces(now){
  model.beats=[];model.nextBeat=now;model.avI=0;lastTime=0;
  for(const row of Object.values(rows)){row.last=null;row.ctx?.clearRect(0,0,row.canvas.width,row.canvas.height);}
 }
 function setWaves(source,s,d,ids,{lead="II",freeze=false,zero=false,localFx=null}={}){
  const now=performance.now()/1000;
  const switched=source!==waveSource;
  const reset=switched||model.s?.rhythm!==s.rhythm||model.s?.isch!==s.isch||model.s?.leadsOff!==s.leadsOff||LEADS[model.leadIdx]!==lead;
  const phase=Number.isFinite(s.breathPhase)&&s.variationTime!==model.s?.variationTime?s.breathPhase:switched||!model.s?0:model.respAt(now);
  if(reset){resetTraces(now);model.fx=null;}
  if(localFx?.type&&localFx.count!==model.s?.fxN&&!switched){
   model.fx={k:localFx.type,t0:now,until:now+(localFx.type==="shock"?2.4:6.5)};
   model.beats=[];model.nextBeat=model.fx.until;
  }
  waveSource=source;frozen=freeze;zeroing=zero;
  model.s=s;model.disp=d;model.leadIdx=Math.max(0,LEADS.indexOf(lead));model.respT0=now;model.respPhase0=phase??0;
  text(rows.ecg.lab,ecg+" "+lead);
  for(const [id,row] of Object.entries(rows)){
   const index=ids.indexOf(id);
   if(index<0&&!row.row.hidden){row.last=null;row.ctx?.clearRect(0,0,row.canvas.width,row.canvas.height);}
   row.row.hidden=index<0;row.row.style.order=String(index);
  }
  panel.classList.toggle("cc-monitor-numbers-only",ids.length===0);
 }
 function paintRemote(snapshot,source){
  const {values,config,art,nibp,circulation}=snapshot;
  text(vals.hr.lab,config.skin==="spot"?pulseLabel:hrLabel);
  setNumber("hr",fmt(values.hr));setNumber("spo2",fmt(values.spo2,"%"));
  setNumber("rr",fmt(values.rr));setNumber("co2",fmt(values.etco2," "+config.co2Unit,config.co2Unit==="kPa"));
  setNumber("temp",fmt(values.temp,"",true));
  const pressure=art&&!art.zeroing&&art.s!=null&&art.d!=null?art:
   !nibp.failed&&nibp.s!=null&&nibp.d!=null?nibp:null;
  text(vals.pa.lab,pressure===art&&pressure?arterial:cuffTitle.textContent);
  setNumber("pa",pressure?pressure.s+"/"+pressure.d:"—");
  setNumber("map",fmt(pressure?.m));
  paintPressures(snapshot);paintAlarms(snapshot);text(deviceInfo,configText(config,circulation,values));

  const s={rhythm:config.rhythm,isch:config.isch,vtPulse:config.vtPulse,pacerSpikes:config.pacerSpikes,
   leadsOff:config.leadsOff,probeOff:config.probeOff,spo2Bad:config.spo2Bad,respOff:config.respOff,
   pulseOxUsable:values.spo2!=null,circulation};
  const pulse=hasPulse(s);
  // No waveform rate is inferred from targets when its remote numeric input is unavailable.
  const capnographyRate=config.capnographyRate??values.rr;
  const available={
   ecg:values.hr!=null||config.leadsOff||["vf","asys"].includes(s.rhythm),
   pleth:values.hr!=null||config.probeOff||config.spo2Bad||!pulse,
   art:art?.zeroing||!!art&&(circulation
    ? art.s!=null&&art.d!=null&&(values.hr!=null||circulation.source==="none"||circulation.source==="compressions")
    : (art.s!=null&&art.d!=null&&values.hr!=null)||!pulse),
   resp:values.rr!=null||config.respOff||config.leadsOff,
   co2:capnographyRate!=null&&(values.etco2!=null||!!circulation&&capnographyRate===0)
  };
  const ids=config.traces.filter(id=>available[id]);
  setWaves(source,s,{hr:values.hr??0,rr:values.rr??capnographyRate??0,sys:art?.s??0,dia:art?.d??0,
   etco2:(values.etco2??0)*(config.co2Unit==="kPa"?KPA:1)},ids,{lead:config.lead??"II",freeze:config.freeze,zero:art?.zeroing});
  return ids.length>0;
 }
 function paintProjection(s){
  const pulse=hasPulse(s);
  const pressureAvailable=(pulse||s.resus)&&(!s.nibpOff||s.artOn);
  text(vals.hr.lab,hrLabel);
  text(vals.pa.lab,targetBp);
  setNumber("hr",s.leadsOff||["vf","asys"].includes(s.rhythm)?"—":s.hr.toString());
  setNumber("spo2",s.probeOff||s.spo2Bad||!pulseOximetryAvailable(s)?"—":s.spo2+"%");
  setNumber("pa",pressureAvailable?s.sys+"/"+s.dia:"—");
  setNumber("map",pressureAvailable?Math.round(s.dia+(s.sys-s.dia)/3).toString():"—");
  setNumber("rr",respiratoryMeasurementAvailable(s)?s.rr.toString():"—");
  setNumber("temp",s.tempOff?"—":fmt(s.temp10/10,"",true));
  setNumber("co2",capnographyStatus(s)==="measured"?fmt(s.co2u==="kPa"?s.etco2/KPA:Math.round(s.etco2)," "+s.co2u,s.co2u==="kPa"):"—");
  const ids=["ecg","pleth"];
  if(s.artOn)ids.push("art");
  ids.push(s.co2On?"co2":"resp");
  setWaves("projection",{...s},Object.fromEntries(model.DKEYS.map(k=>[k,s[k]])),ids,{localFx:{type:s.fxK,count:s.fxN}});
 }
 let selected,optionsKey="",painted=null,hasTraces=false;
 function refreshSelection(devices){
  if(selected===undefined&&devices.length>0)selected=devices[0].id;
  const options=devices.map(({id,snapshot})=>[id,deviceLabel(id)+" · "+labels[snapshot.config.skin]])
   .sort(([left],[right])=>left.localeCompare(right));
  if(selected&&!devices.some(device=>device.id===selected))
   options.push([selected,deviceLabel(selected)+" · "+tr("non disponibile","nicht verfügbar","indisponible","unavailable")]);
  const key=JSON.stringify(options);
  if(optionsKey!==key){
   optionsKey=key;
   select.replaceChildren(...[["",projection],...options].map(([value,label])=>{
    const option=make("option","",label);option.value=value;return option;
   }));
  }
  if(select.value!==(selected??""))select.value=selected??"";
  select.hidden=options.length===0;
 }
 function peerStatus(){
  const st=Sync.status(),online=!!(st.ws||st.db||st.room);
  if(!online)text(foot,tr("Server non connesso","Server nicht verbunden","Serveur déconnecté","Server disconnected"));
  else if(st.monitors===1)text(foot,tr("1 monitor collegato","1 Monitor verbunden","1 moniteur connecté","1 monitor connected"));
  else if(st.monitors>1)text(foot,tr(`${st.monitors} monitor collegati`,`${st.monitors} Monitore verbunden`,`${st.monitors} moniteurs connectés`,`${st.monitors} monitors connected`));
  else text(foot,tr("Nessun monitor collegato","Kein Monitor verbunden","Aucun moniteur connecté","No monitor connected"));
  return online;
 }
 function sync(){
  if(!regia.s)return;
  const online=peerStatus();
  const devices=Sync.telemetryDevices?.()??[];
  refreshSelection(devices);
  const active=online?devices.find(device=>device.id===selected):null;
  const kind=active?"live":"local";
  if(status.dataset.status!==kind)status.dataset.status=kind;
  text(status,active?"LIVE":projection);
  age.hidden=!active;
  remoteDetails.hidden=!active||!dialog.open;
  if(active){
   if(painted!==active){
    painted=active;hasTraces=paintRemote(active.snapshot,active.id+":"+active.connection);
   }
   const seconds=Math.max(0,Math.floor((performance.now()-active.receivedAt)/1000));
   text(age,seconds===0?tr("Aggiornato ora","Gerade aktualisiert","Actualisé à l’instant","Updated just now"):
    tr(`Aggiornato ${seconds} s fa`,`Vor ${seconds} s aktualisiert`,`Actualisé il y a ${seconds} s`,`Updated ${seconds} s ago`));
   text(notice,hasTraces?tr("Valori ricevuti dal monitor · tracciati ricostruiti.","Empfangene Monitorwerte · rekonstruierte Kurven.","Valeurs reçues du moniteur · courbes reconstruites.","Received monitor values · reconstructed traces."):
    tr("Valori ricevuti dal monitor.","Empfangene Monitorwerte.","Valeurs reçues du moniteur.","Received monitor values."));
  } else {
   const reason=selected?tr("Telemetria del monitor non disponibile. ","Monitortelemetrie nicht verfügbar. ","Télémétrie du moniteur indisponible. ","Monitor telemetry unavailable. "):"";
   text(notice,reason+tr("Proiezione locale dei valori obiettivo.","Lokale Vorschau der Zielwerte.","Projection locale des valeurs cibles.","Local projection of target values."));
   if(painted){
    for(const node of [age,cuffValue,cuffState,artValue,artState,sound,deviceInfo])text(node,"");
    setTime(cuffTime,null,"");setTime(artTime,null,"");alarmList.replaceChildren();alarmsKey="";
    setNumber("temp","—");
   }
   painted=null;paintProjection(regia.s);
  }
 }
 select.onchange=()=>{selected=select.value;sync();};
 Sync.onTelemetry=sync;

 function draw(ms){
  requestAnimationFrame(draw);
  if(document.hidden||!model.s||frozen||panel.hidden||!el.getClientRects().length||ms-lastDraw<32){return;}
  lastDraw=ms;const now=ms/1000;const from=lastTime&&now-lastTime<.3?lastTime:now-.04;
  if(now-lastTime>.3)resetTraces(now-.05);
  lastTime=now;model.scheduleBeats(now);
  for(const [id,r] of Object.entries(rows)){
   if(r.row.hidden||!r.ctx)continue;
   const w=Math.round(r.canvas.clientWidth*Math.min(devicePixelRatio||1,2)),h=Math.round(r.canvas.clientHeight*Math.min(devicePixelRatio||1,2));if(!w||!h)continue;
   if(r.canvas.width!==w||r.canvas.height!==h){r.canvas.width=w;r.canvas.height=h;r.last=null;}
   const fn=id==="ecg"?t=>model.ecgVal(t):id==="pleth"?t=>model.plethVal(t):id==="art"?t=>zeroing?0:model.artVal(t)/180:id==="co2"?t=>model.co2Val(t)/80:t=>model.respVal(t);
   const ctx=r.ctx;ctx.strokeStyle=r.row.style.color;ctx.lineWidth=Math.max(1,h/35);
   for(let t=from+.004;t<=now;t+=.004){
    const x=(t*w/5)%w,v=fn(t),y=Math.max(1,Math.min(h-1,id==="ecg"?h*.62-v*h*.34:h*(.92-.8*v)));
    if(r.last&&x>=r.last.x){ctx.clearRect(r.last.x+.5,0,Math.min(w-r.last.x,x-r.last.x+8),h);ctx.beginPath();ctx.moveTo(r.last.x,r.last.y);ctx.lineTo(x,y);ctx.stroke();}
    else{ctx.clearRect(0,0,10,h);}
    r.last={x,y};
   }
  }
 }
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync();});
 sync();requestAnimationFrame(draw);setInterval(sync,250);
 return {el,sync};
}
root.SimtactMonitorPreview=Object.freeze({create});
})(globalThis);
