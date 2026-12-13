(function(root){
"use strict";

function mount({regia,readoutRows,after,manualAfter,tr}){
 const settings=[
  ["ecg","hr","leadsOff",true,"ECG",tr("Misurazione ECG e frequenza cardiaca","EKG- und Herzfrequenzmessung","Mesure ECG et fréquence cardiaque","ECG and heart rate measurement")],
  ["spo2","spo2","probeOff",true,"SpO₂",tr("Misurazione SpO₂","SpO₂-Messung","Mesure de SpO₂","SpO₂ measurement")],
  ["nibp","sys","nibpOff",true,"NIBP",tr("Pressione non invasiva (NIBP)","Nichtinvasiver Blutdruck (NIBP)","Pression non invasive (PNI)","Noninvasive blood pressure (NIBP)")],
  ["art","sys","artOn",false,"ART",tr("Pressione invasiva (ART)","Invasiver Blutdruck (ART)","Pression invasive (ART)","Arterial pressure (ART)")],
  ["rr","rr","respOff",true,tr("FR","AF","FR","RR"),tr("Misurazione della frequenza respiratoria","Messung der Atemfrequenz","Mesure de la fréquence respiratoire","Respiratory rate measurement")],
  ["co2","etco2","co2On",false,"CO₂",tr("Misurazione con capnografia","Kapnografiemessung","Mesure par capnographie","Capnography measurement")],
  ["temp","temp10","tempOff",true,"T",tr("Misurazione della temperatura","Temperaturmessung","Mesure de la température","Temperature measurement")]
 ];
 const manualRows=Object.fromEntries(Object.entries(regia.pEls).map(([key,{w}])=>[key,w]));
 const groups=new Map();
 const controls=settings.map(([channel,key,field,inverted,short,label])=>{
  if(!groups.has(key)){
   const group=document.createElement("div");
   group.className="cc-measure-controls";
   groups.set(key,group);
  }
  const control=document.createElement("button"),stateText=document.createElement("span");
  control.className="btn cc-measure-switch";
  control.type="button";
  control.dataset.measureChannel=channel;
  control.setAttribute("role","switch");
  control.setAttribute("aria-label",label);
  control.title=label;
  control.append(short+" ",stateText);
  control.onclick=()=>regia.set({[field]:!regia.s[field]});
  groups.get(key).append(control);
  return {control,stateText,field,inverted};
 });
 for(const id of ["rLeads","rProbe","rArtOn","rCo2On"]){
  document.getElementById(id)?.closest("label")?.setAttribute("hidden","");
 }
 const select=document.getElementById("rIsch");
 const ischemia=select.closest("label");
 ischemia.classList.add("cc-ischemia");
 ischemia.querySelector("span").textContent=tr("Ischemia miocardica","Myokardischämie","Ischémie myocardique","Myocardial ischemia");
 after.after(ischemia);
 const needsRespiratorySignal=tr("Collega gli elettrodi ECG o la capnografia per misurare la FR.",
  "EKG-Elektroden oder Kapnografie anschließen, um die Atemfrequenz zu messen.",
  "Connectez les électrodes ECG ou la capnographie pour mesurer la fréquence respiratoire.",
  "Connect ECG electrodes or capnography to measure respiratory rate.");
 const rrControl=controls.find(({control})=>control.dataset.measureChannel==="rr").control;
 const rrLabel=rrControl.getAttribute("aria-label");

 function sync(state,{editable,connected}){
  const anchor=editable&&manualAfter?manualAfter:after;
  if(anchor.nextElementSibling!==ischemia)anchor.after(ischemia);
  for(const [key,group] of groups){
   const row=(editable?manualRows:readoutRows)[key];
   if(group.parentNode!==row)row.append(group);
  }
  for(const {control,stateText,field,inverted} of controls){
   const enabled=inverted ? !state[field] : !!state[field];
   control.setAttribute("aria-checked",String(enabled));
   const status=enabled?"ON":"OFF";
   if(stateText.textContent!==status)stateText.textContent=status;
   control.disabled=!connected;
  }
  const gasOnly=root.SimtactRespiratory?.egaOnlyCO2(state)??false;
  manualRows.etco2.hidden=gasOnly;
  readoutRows.etco2.hidden=gasOnly;
  const pressureOn=!state.nibpOff||state.artOn;
  const active={
   hr:!state.leadsOff,spo2:!state.probeOff,sys:pressureOn,dia:pressureOn,
   rr:respiratoryMeasurementAvailable(state),etco2:!!state.co2On,temp10:!state.tempOff
  };
  for(const [key,enabled] of Object.entries(active)){
   for(const rows of [manualRows,readoutRows])rows[key].dataset.measureActive=String(enabled);
  }
  const missingSignal=!state.respOff&&state.leadsOff&&!state.co2On;
  rrControl.title=missingSignal?needsRespiratorySignal:rrLabel;
  if(missingSignal)rrControl.setAttribute("aria-description",needsRespiratorySignal);
  else rrControl.removeAttribute("aria-description");
  select.disabled=!connected;
 }
 return {sync};
}

root.SimtactRegiaMeasurements=Object.freeze({mount});
})(globalThis);
