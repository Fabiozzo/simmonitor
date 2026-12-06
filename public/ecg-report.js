/* Transport contract for a published simulated 12-lead ECG. */
(function(root){
 "use strict";
 const rhythms=["sinus","af","vt","vf","asys","pea","svt","bav1","bav2a","bav2b","bav3","tdp","paced"];
 const ischemia=Object.freeze(["","ant","apic","sett","antsett","antlat","lat","inf","post","vd","wellens","dewinter","tronco"]);
 const targets=["monitor","schermo","tutti"];
 const id=/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
 const date=value=>Number.isSafeInteger(value)&&value>=0&&value<=8.64e15;
 function cleanSample(input){
  if(!input||!rhythms.includes(input.rhythm)||!ischemia.includes(input.isch)||
     !Number.isInteger(input.hr)||input.hr<0||input.hr>300||!date(input.sampledDate)||
     typeof input.pacerSpikes!=="boolean")return null;
  const {rhythm,isch,hr,sampledDate,pacerSpikes}=input;
  return {rhythm,isch,hr,sampledDate,pacerSpikes};
 }
 function cleanPublication(input){
  const ecg=cleanSample(input?.ecg);
  if(!ecg||typeof input.id!=="string"||!id.test(input.id)||
     !date(input.n)||!targets.includes(input.to)||Object.hasOwn(input,"report"))return null;
  return {id:input.id,to:input.to,n:input.n,ecg};
 }
 root.SimtactEcgReport=Object.freeze({cleanSample,cleanPublication,ischemia});
})(globalThis);
