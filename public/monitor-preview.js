/* Passive local monitor projection. Uses the participant waveform model without
 * calling Monitor.start(), opening a socket, sending events or playing audio.
 * This is NOT telemetry from the participant device. */
(function(root){
"use strict";
function create(regia,tr){
 const el=document.createElement("section");el.className="cc-preview cc-panel";el.id="ccPreview";
 const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
 const header=make("div","cc-panel-head");
 const title=make("h3","",tr("Anteprima monitor","Monitorvorschau","Aperçu du moniteur","Monitor preview"));title.id="ccPreviewTitle";
 const toggle=make("button","btn cc-expand",tr("Espandi","Vergrößern","Agrandir","Expand"));toggle.type="button";toggle.setAttribute("aria-expanded","false");
 header.append(title,toggle);
 const notice=make("p","cc-preview-notice",tr("Proiezione locale dei valori obiettivo.","Lokale Vorschau der Zielwerte.","Projection locale des valeurs cibles.","Local projection of target values."));
 const panel=make("div","cc-monitor");
 const signals=make("div","cc-signals"),numbers=make("div","cc-numbers");panel.append(signals,numbers);
 const rows={}, vals={};
 const decimalMark=tr(",",",",",",".");
 const traces=[
  ["ecg",tr("ECG II","EKG II","ECG II","ECG II"),"#39ef67"],
  ["pleth","SpO₂","#43d8ff"],
  ["art",tr("PAI","IBD","PAI","ABP"),"#ff6565"],
  ["resp",tr("Resp.","Atmung","Resp.","Resp."),"#ffe04d"],
  ["co2","CO₂","#ff75b8"]
 ];
 for(const [id,label,color] of traces){
  const row=make("div","cc-trace");row.style.color=color;const lab=make("span","",label);const canvas=make("canvas");canvas.setAttribute("aria-hidden","true");row.append(lab,canvas);signals.append(row);rows[id]={row,canvas,ctx:canvas.getContext("2d"),last:null};
 }
 const readings=[
  ["hr",tr("FC","HF","FC","HR"),"#39ef67"],
  ["spo2","SpO₂","#43d8ff"],
  ["pa",tr("PA obiettivo","Ziel-BD","PA cible","Target BP"),"#f5f6f8"],
  ["map",tr("PAM","MAD","PAM","MAP"),"#ff8181"],
  ["rr",tr("FR","AF","FR","RR"),"#ffe04d"],
  ["co2","EtCO₂","#ff75b8"]
 ];
 for(const [id,label,color] of readings){
  const v=make("div","cc-number");v.style.color=color;v.append(make("small","",label));const n=make("strong","","—");v.append(n);numbers.append(v);vals[id]=n;
 }
 const foot=make("div","cc-preview-foot");
 el.append(header,notice,panel,foot);
 const dialog=make("dialog","cc-preview-dialog");
 dialog.setAttribute("aria-labelledby",title.id);
 // Keep one renderer; move the same panel temporarily into the modal.
 const anchor=document.createComment("preview");el.before(anchor);
 const mount=()=>{if(!anchor.parentNode)el.before(anchor);};
 function restore(){if(anchor.parentNode)anchor.after(el);toggle.textContent=tr("Espandi","Vergrößern","Agrandir","Expand");toggle.setAttribute("aria-expanded","false");toggle.focus();}
 dialog.addEventListener("close",restore);
 toggle.onclick=()=>{if(dialog.open){dialog.close();return;}mount();dialog.append(el);dialog.showModal();toggle.textContent=tr("Chiudi","Schließen","Fermer","Close");toggle.setAttribute("aria-expanded","true");toggle.focus();};
 document.body.append(dialog);
 // Independent model instance with only fields consumed by the waveform functions.
 const model=Object.create(Monitor);
 Object.assign(model,{s:null,disp:{},rate:{},beats:[],nextBeat:0,respPhase0:0,respT0:0,leadIdx:0,pace:{on:false},fx:null,avI:0});
 let lastTime=0,lastDraw=0,prev=null;
 function sync(){
  if(!regia.s)return;
  const s=regia.s,now=performance.now()/1000;
  if(!prev){model.s=s;model.disp=Object.fromEntries(model.DKEYS.map(k=>[k,s[k]]));model.nextBeat=now;model.respT0=now;}
  else{
   if(s.rhythm!==prev.rhythm){model.beats=[];model.nextBeat=now;model.avI=0;}
   if(s.fxN!==prev.fxN&&s.fxK){model.fx={k:s.fxK,t0:now,until:now+(s.fxK==="shock"?2.4:6.5)};model.beats=[];model.nextBeat=model.fx.until;}
   if(s.rr!==prev.rr){const phase=model.respAt(now);model.respT0=now;model.respPhase0=phase||0;}
   model.s=s;
   // Preview displays targets, not per-device interpolation or NIBP history.
   for(const k of model.DKEYS)model.disp[k]=s[k];
  }
  prev={...s};
  const pulse=hasPulse(s);vals.hr.textContent=s.leadsOff||["vf","asys"].includes(s.rhythm)?"—":s.hr;vals.spo2.textContent=s.probeOff||s.spo2Bad||!pulse?"—":s.spo2+"%";vals.pa.textContent=pulse?s.sys+"/"+s.dia:"—";vals.map.textContent=pulse?Math.round(s.dia+(s.sys-s.dia)/3):"—";vals.rr.textContent=s.rr;
  vals.co2.textContent=s.co2On?co2Fmt(s.etco2,s.co2u).replace(",",decimalMark)+" "+s.co2u:"—";
  rows.art.row.hidden=!s.artOn;rows.co2.row.hidden=!s.co2On;rows.resp.row.hidden=!!s.co2On;
 }
 function peerStatus(){
  const st=Sync.status(),online=!!(st.ws||st.db||st.room);
  if(!online)foot.textContent=tr("Server non connesso","Server nicht verbunden","Serveur déconnecté","Server disconnected");
  else if(st.monitors===1)foot.textContent=tr("1 monitor collegato","1 Monitor verbunden","1 moniteur connecté","1 monitor connected");
  else if(st.monitors>1)foot.textContent=tr(`${st.monitors} monitor collegati`,`${st.monitors} Monitore verbunden`,`${st.monitors} moniteurs connectés`,`${st.monitors} monitors connected`);
  else foot.textContent=tr("Nessun monitor collegato","Kein Monitor verbunden","Aucun moniteur connecté","No monitor connected");
 }
 function draw(ms){
  requestAnimationFrame(draw);
  if(document.hidden||!model.s||!el.getClientRects().length||ms-lastDraw<32){return;}
  lastDraw=ms;const now=ms/1000;const from=lastTime&&now-lastTime<.3?lastTime:now-.04;
  if(now-lastTime>.3){model.beats=[];model.nextBeat=now-.05;for(const r of Object.values(rows)){r.last=null;if(r.ctx)r.ctx.clearRect(0,0,r.canvas.width,r.canvas.height);}}
  lastTime=now;model.scheduleBeats(now);
  for(const [id,r] of Object.entries(rows)){
   if(r.row.hidden||!r.ctx)continue;
   const w=Math.round(r.canvas.clientWidth*Math.min(devicePixelRatio||1,2)),h=Math.round(r.canvas.clientHeight*Math.min(devicePixelRatio||1,2));if(!w||!h)continue;
   if(r.canvas.width!==w||r.canvas.height!==h){r.canvas.width=w;r.canvas.height=h;r.last=null;}
   const fn=id==="ecg"?t=>model.ecgVal(t):id==="pleth"?t=>model.plethVal(t):id==="art"?t=>model.artVal(t)/180:id==="co2"?t=>model.co2Val(t)/80:t=>model.respVal(t);
   const ctx=r.ctx;ctx.strokeStyle=r.row.style.color;ctx.lineWidth=Math.max(1,h/35);
   for(let t=from+.004;t<=now;t+=.004){
    const x=(t*w/5)%w,v=fn(t),y=Math.max(1,Math.min(h-1,id==="ecg"?h*.62-v*h*.34:h*(.92-.8*v)));
    if(r.last&&x>=r.last.x){ctx.clearRect(r.last.x+.5,0,Math.min(w-r.last.x,x-r.last.x+8),h);ctx.beginPath();ctx.moveTo(r.last.x,r.last.y);ctx.lineTo(x,y);ctx.stroke();}
    else{ctx.clearRect(0,0,10,h);}
    r.last={x,y};
   }
  }
 }
 sync();peerStatus();requestAnimationFrame(draw);setInterval(peerStatus,2000);
 return {el,sync};
}
root.SimtactMonitorPreview=Object.freeze({create});
})(globalThis);
