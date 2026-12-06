(function (root) {
 "use strict";
 const fragment=/^#presentation-(\d{4})-([A-Za-z0-9_-]{1,64})(?:-([0-9a-f]{64}))?$/;
 const credential=/^[0-9a-f]{64}$/;
 const text={
  share:["Invito alla presentazione","Einladung zur Präsentation","Invitation à la présentation","Presentation invitation"],
  help:[
   "Condividi questo invito solo con chi può vedere il debriefing dell’esercitazione. Usa dati sintetici.",
   "Teile die Einladung nur mit Personen, die das Debriefing der Übung sehen dürfen. Verwende synthetische Daten.",
   "Partagez cette invitation uniquement avec les personnes autorisées à voir le débriefing de l’exercice. Utilisez des données synthétiques.",
   "Share this invitation only with people allowed to see the exercise debriefing. Use synthetic data."
  ],
  create:["Genera invito","Einladung erstellen","Créer une invitation","Create invitation"],
  rotate:["Genera nuovo invito","Neue Einladung erstellen","Créer une nouvelle invitation","Create new invitation"],
  revoke:["Revoca invito","Einladung widerrufen","Révoquer l’invitation","Revoke invitation"],
  copy:["Copia invito","Einladung kopieren","Copier l’invitation","Copy invitation"],
  copied:["Invito copiato.","Einladung kopiert.","Invitation copiée.","Invitation copied."],
  active:["Invito attivo.","Einladung aktiv.","Invitation active.","Invitation active."],
  revoked:["Invito revocato.","Einladung widerrufen.","Invitation révoquée.","Invitation revoked."],
  problem:["Verifica la connessione e riprova.","Prüfe die Verbindung und versuche es erneut.","Vérifiez la connexion et réessayez.","Check the connection and try again."],
  unavailable:["Apri un invito valido alla presentazione.","Öffne eine gültige Einladung zur Präsentation.","Ouvrez une invitation valide à la présentation.","Open a valid presentation invitation."],
  connecting:["Connessione…","Verbindung…","Connexion…","Connecting…"],
  reconnect:["Riconnetti","Verbinden","Reconnecter","Reconnect"],
  exit:["Esci","Verlassen","Quitter","Exit"]
 };
 const translate=language=>key=>text[key][["it","de","fr","en"].indexOf(language)]??text[key][0];
 const element=(tag,label="",className="")=>{
  const node=document.createElement(tag);
  node.textContent=label;
  if(className)node.className=className;
  return node;
 };
 const button=label=>{
  const control=element("button",label,"btn");
  control.type="button";
  return control;
 };

 function mountInvite({host,language,session,send,canSend,getRun}){
  if(!host)return null;
  const t=translate(language);
  const details=element("details","","share");
  const summary=element("summary",t("share"));
  const help=element("p",t("help"),"note");
  const commands=element("div","","row");
  const create=button(t("create")),revoke=button(t("revoke")),copy=button(t("copy"));
  const link=element("div","","row");
  const field=element("input");
  field.type="url";field.readOnly=true;field.autocomplete="off";field.setAttribute("aria-label",t("share"));
  const status=element("p","","note");
  status.setAttribute("role","status");
  link.append(field,copy);
  commands.append(create,revoke);
  details.append(summary,help,commands,link,status);
  host.append(details);
  let generation,online=false,active=false,pending,timeout;
  function render(){
   details.hidden=!generation;
   create.textContent=t(active?"rotate":"create");
   create.disabled=!online||!!pending;
   revoke.disabled=!online||!!pending||!active;
   link.hidden=!field.value;
  }
  function clearRequest(){
   pending=null;
   clearTimeout(timeout);
  }
  function request(type){
   if(!generation||!online||pending)return;
   const id=crypto.randomUUID();
   if(send("presentation-invite",{id,type,generation})===false){
    status.textContent=t("problem");
    return;
   }
   pending={id,type};
   timeout=setTimeout(()=>{
    clearRequest();
    status.textContent=t("problem");
    render();
   },12000);
   if(type!=="status")status.textContent="";
   render();
  }
  function refresh(){
   const run=getRun();
   const target=run?.endedAt==null?null:run.generation;
   const available=!!canSend();
   if(target!==generation){
    generation=target;active=false;field.value="";status.textContent="";clearRequest();
    online=available;
    if(details.open)request("status");
   }else if(online!==available){
    online=available;
    clearRequest();
    if(!online)field.value="";
    if(details.open)request("status");
   }
   render();
  }
  details.addEventListener("toggle",()=>{if(details.open)request("status");});
  create.onclick=()=>request("create");
  revoke.onclick=()=>request("revoke");
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(field.value);status.textContent=t("copied");}
   catch{field.focus();field.select();}
  };
  function receive(type,data){
   if(!generation||data?.generation!==generation)return;
   if(type==="presentation-invite-changed"){
    active=data.active===true;
    field.value="";
    status.textContent=t(active?"active":"revoked");
    render();
    return;
   }
   if(data.id!==pending?.id)return;
   const requestType=pending.type;
   clearRequest();
   if(type==="presentation-invite-rejected"){
    status.textContent=t("problem");
   }else{
    active=data.active===true;
    if(!active)field.value="";
    if(requestType==="create"&&credential.test(data.key??"")){
     const url=new URL(location.origin);
     url.pathname=location.pathname;
     const account=typeof Account==="object"?Account:null;
     if(account?.demo)url.searchParams.set("demo","1");
     else if(account?.tenant?.slug)url.searchParams.set("c",account.tenant.slug);
     url.hash="presentation-"+session+"-"+generation+"-"+data.key;
     field.value=url.href;
    }
    status.textContent=active?t("active"):requestType==="revoke"?t("revoked"):"";
   }
   render();
  }
  refresh();
  return {receive,refresh};
 }

 function start({host,status,exit,retry,code,generation,key,language}){
  const t=translate(language);
  const params=new URLSearchParams(location.search);
  const scope=new URLSearchParams({role:"presentation",run:generation});
  if(params.get("demo")==="1")scope.set("demo","1");
  else if(/^[a-z0-9-]{1,32}$/.test(params.get("c")??""))scope.set("c",params.get("c"));
  const storageKey="simtact-presentation:"+scope+":"+code;
  if(key){
   history.replaceState(null,"","#presentation-"+code+"-"+generation);
   try{sessionStorage.setItem(storageKey,key);}catch{}
  }else{
   try{key=sessionStorage.getItem(storageKey);}catch{}
  }
  let socket,timer,stopped=false,attempts=0,connected=false;
  const renderer=root.SimtactDebriefingPanel?.mountPresentation;
  exit.textContent=t("exit");
  retry.textContent=t("reconnect");
  function stop(message){
   stopped=true;key=null;
   clearTimeout(timer);
   try{sessionStorage.removeItem(storageKey);}catch{}
   host.replaceChildren();
   retry.hidden=true;
   status.textContent=message;
   if(socket?.readyState===WebSocket.OPEN||socket?.readyState===WebSocket.CONNECTING)socket.close();
  }
  exit.onclick=()=>stop("");
  function connect(){
   if(stopped||socket?.readyState===WebSocket.OPEN||socket?.readyState===WebSocket.CONNECTING)return;
   clearTimeout(timer);
   retry.hidden=true;
   status.textContent=t("connecting");
   const address=new URL("/ws/"+code,location.origin);
   address.protocol=location.protocol==="https:"?"wss:":"ws:";
   address.search=scope;
   const current=new WebSocket(address,["simtact.v1","simtact.presentation."+key]);
   socket=current;
   current.onmessage=({data})=>{
    if(stopped||current!==socket)return;
    let packet;
    try{packet=JSON.parse(data);}catch{return;}
    if(packet?.t==="access-revoked"){stop(t("revoked"));return;}
    if(packet?.t!=="presentation"||packet.data?.generation!==generation)return;
    connected=true;attempts=0;status.textContent="";
    host.replaceChildren();
    renderer({host,run:packet.data,language});
   };
   current.onclose=({code:closeCode})=>{
    if(stopped||current!==socket)return;
    if(closeCode===1008){stop(t("revoked"));return;}
    status.textContent=connected?t("problem"):t("unavailable");
    retry.hidden=false;
    if(connected&&attempts<6)timer=setTimeout(connect,Math.min(8000,500*2**attempts++));
   };
  }
  retry.onclick=()=>{attempts=0;connect();};
  if(credential.test(key??"")&&typeof renderer==="function")connect();
  else status.textContent=t("unavailable");
 }

 root.SimtactDebriefingShare={fragment,mountInvite,start};
})(globalThis);
