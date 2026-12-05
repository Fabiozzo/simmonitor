"use strict";
const $=id=>document.getElementById(id);
const pages={
 regia:["Shock emorragico","Controllo della causa"],
 esami:["Esami","Campione e pubblicazione"],
 debrief:["Debrief","Riepilogo, cronologia e note"],
 revisione:["Revisione UX 2.29","Percorso per il responsabile del progetto"],
};
let manual=false,paused=false,finished=false;
const notes=[],events=[];
let sampledManually=false;
const announce=message=>{$("feedback").textContent=message;};
function routeFromHash(focus=false){
 const key=location.hash.slice(1);
 const route=Object.hasOwn(pages,key)?key:"regia";
 for(const view of document.querySelectorAll(".view")) view.hidden=view.id!==route;
 for(const link of document.querySelectorAll("[data-route]")){
   if(link.dataset.route===route)link.setAttribute("aria-current","page");
   else link.removeAttribute("aria-current");
 }
 const [title,subtitle]=pages[route];
 $("page-title").textContent=title;
 $("subtitle").textContent=subtitle;
 $("session-controls").hidden=route!=="regia";
 if(route==="regia")draw();
 if(focus)$("page-title").focus();
}
function showState(){
 $("status").textContent=finished?"Concluso":paused?"Connesso · In pausa":manual?"Connesso · Manuale":"Connesso · Fisiologia";
 $("pause").textContent=paused?"Riprendi":"Pausa";
 $("mode").textContent=manual?"Riprendi fisiologia":"Passa a manuale";
 $("sample-source").textContent=manual?"Referto impostato dal formatore · Esempio":"Campione calcolato · Esempio";
 $("sample").textContent=manual?"Apri referto di esempio":"Preleva campione";
 $("debrief-status").textContent=finished?"Esercitazione conclusa":"Esempio di debrief";
}
$("pause").onclick=()=>{paused=!paused;showState();announce(paused?"Esercitazione in pausa.":"Esercitazione ripresa.");};
$("mode").onclick=()=>{manual=!manual;if(!manual)paused=false;showState();announce(manual?"Controllo manuale attivo.":"Modalità fisiologica ripresa.");};
function targetChanged(){
 manual=true;
 showState();
 announce("Target aggiornato. La misura di esempio del monitor resta separata.");
}
for(const id of ["hr","spo"]){
 const slider=$(id),number=$(id+"-value");
 slider.oninput=()=>{number.value=slider.value;targetChanged();};
 number.onchange=()=>{
   number.value=Math.min(Number(number.max),Math.max(Number(number.min),Number(number.value)||Number(slider.value)));
   slider.value=number.value;
   targetChanged();
 };
}
for(const id of ["sys","dia"])$(id).onchange=()=>{
 const el=$(id);
 if(!el.value)return;
 el.value=Math.min(Number(el.max),Math.max(Number(el.min),Number(el.value)));
 targetChanged();
};
$("device").onchange=()=>{
 const backup=$("device").value==="backup";
 $("measured-hr").textContent=backup?"106":"108";
 $("measured-spo").textContent=backup?"94":"95";
 $("measured-bp").textContent=backup?"110/68":"112/70";
 draw();
};
$("toggle-wave").onclick=()=>{
 const pane=$("waveforms");
 pane.hidden=!pane.hidden;
 $("toggle-wave").textContent=pane.hidden?"Apri tracciati":"Chiudi tracciati";
 $("toggle-wave").setAttribute("aria-expanded",String(!pane.hidden));
 if(!pane.hidden)draw();
};
function draw(){
 const canvas=$("wave"),{width,height}=canvas.getBoundingClientRect();
 if(!width||!height)return;
 const scale=Math.min(devicePixelRatio,2);
 canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
 const ctx=canvas.getContext("2d");ctx.scale(scale,scale);
 ctx.strokeStyle="#1c393e";ctx.lineWidth=1;
 for(let x=0;x<width;x+=16){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();}
 for(let y=0;y<height;y+=16){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();}
 for(const [index,label,color] of [[0,"ECG II","#73e8a7"],[1,"Pletismografia","#76dcf1"],[2,"Respirazione","#f6cb82"]]){
   const baseline=(index+.64)*height/3;
   ctx.fillStyle=color;ctx.font="12px system-ui";ctx.fillText(label,8,index*height/3+18);
   ctx.strokeStyle=color;ctx.lineWidth=1.6;ctx.beginPath();
   for(let x=0;x<=width;x++){
     const phase=(x%105)/105;
     const pulse=(position,spread)=>Math.exp(-((phase-position)**2)/spread);
     const offset=index===0?2*pulse(.2,.006)-7*pulse(.35,.0004)+25*pulse(.39,.00035)-8*pulse(.44,.001)+6*pulse(.68,.007)
       :index===1?17*pulse(.38,.022)+6*pulse(.65,.018):6*Math.sin(x/22);
     if(x===0)ctx.moveTo(x,baseline-offset);else ctx.lineTo(x,baseline-offset);
   }
   ctx.stroke();
 }
}
$("sample").onclick=()=>{
 sampledManually=manual;
 $("report").hidden=false;
 $("sample-source").textContent=sampledManually?"Referto impostato dal formatore · Esempio":"Campione calcolato · Esempio";
 $("published").textContent="Referto pronto per la pubblicazione.";
};
$("publish").onclick=()=>{
 const destination=$("destination").value;
 $("published").textContent="Referto dimostrativo pubblicato su: "+destination+".";
 $("timeline-report").textContent=(sampledManually?"Referto impostato":"Campione calcolato")+" pubblicato su "+destination+".";
 events.push({type:"ega",destination});
};
for(const button of document.querySelectorAll("[data-tab]")){
 button.onclick=()=>{
   for(const tab of document.querySelectorAll("[data-tab]"))tab.setAttribute("aria-pressed",String(tab===button));
   for(const pane of document.querySelectorAll("[data-pane]"))pane.hidden=pane.id!==button.dataset.tab;
 };
}
$("note-form").onsubmit=event=>{
 event.preventDefault();
 const value=$("note").value.trim();
 if(!value)return;
 notes.push(value);
 const li=document.createElement("li");li.textContent=value;$("notes-list").append(li);
 $("note").value="";announce("Nota aggiunta al debrief.");
};
for(const button of document.querySelectorAll("[data-export]")){
 button.onclick=()=>{
   const format=button.dataset.export;
   const safeCsv=value=>'"'+(/^[=+\-@\t\r]/.test(value)?"'":"")+value.replaceAll('"','""')+'"';
   const text=format==="json"?JSON.stringify({prototype:true,events,notes},null,2):["tipo,testo",...events.map(event=>safeCsv(event.type)+","+safeCsv(event.destination??"Esempio")),...notes.map(note=>"nota,"+safeCsv(note))].join("\n");
   const url=URL.createObjectURL(new Blob([text],{type:format==="json"?"application/json":"text/csv;charset=utf-8"}));
   const link=document.createElement("a");link.href=url;link.download="simtact-esempio."+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 };
}
for(const button of document.querySelectorAll("[data-dialog]")){
 button.onclick=()=>{const dialog=$(button.dataset.dialog);dialog.returnValue="";dialog.showModal();};
}
$("therapy").onclose=()=>{if($("therapy").returnValue==="add"){events.push({type:"intervento-esempio"});announce("Intervento dimostrativo aggiunto al debrief.");}};
$("scenario").onclose=()=>{if($("scenario").returnValue==="reset")location.reload();};
$("finish").onclose=()=>{
 if($("finish").returnValue==="end"){finished=true;paused=true;showState();location.hash="#debrief";}
};
addEventListener("hashchange",()=>routeFromHash(true));
addEventListener("resize",draw);
routeFromHash();
showState();
