/* Read-only projections of retained simulation history for the Debriefing. */
(function(root){
 "use strict";

 const words={
  therapies:["Farmaci e infusioni","Medikamente und Infusionen","Médicaments et perfusions","Medicines and infusions"],
  procedures:["Procedure e interventi","Massnahmen und Interventionen","Procédures et interventions","Procedures and interventions"],
  noInterventions:["Nessun intervento registrato.","Keine Interventionen erfasst.","Aucune intervention enregistrée.","No interventions recorded."],
  applied:["Comando applicato","Angewendeter Befehl","Commande appliquée","Applied command"],
  observed:["Osservazione umana","Menschliche Beobachtung","Observation humaine","Human observation"],
  deviceEvent:["Evento del dispositivo","Geräteereignis","Événement du dispositif","Device event"],
  recorded:["Registrato","Erfasst","Enregistré","Recorded"],
  observer:["Observer","Observer","Observateur","Observer"],
  regia:["Regia","Regie","Régie","Instructor"],
  linked:["Osservazione collegata","Verknüpfte Beobachtung","Observation rapprochée","Linked observation"],
  iv:["EV","IV","IV","IV"],io:["IO","IO","IO","IO"],im:["IM","IM","IM","IM"],sc:["SC","SC","SC","SC"],
  po:["Orale","Oral","Orale","Oral"],in:["Intranasale","Intranasal","Intranasale","Intranasal"],
  inh:["Inalatoria","Inhalativ","Inhalée","Inhaled"],et:["Endotracheale","Endotracheal","Endotrachéale","Endotracheal"],
  sl:["Sublinguale","Sublingual","Sublinguale","Sublingual"],rectal:["Rettale","Rektal","Rectale","Rectal"],
  other:["Altra via","Anderer Weg","Autre voie","Other route"],
  comparison:["Confronto EGA","BGA-Vergleich","Comparaison des gaz du sang","Blood gas comparison"],
  analyte:["Analita","Analyt","Analyte","Analyte"],
  units:["Unità di confronto","Vergleichseinheiten","Unités de comparaison","Comparison units"],
  conventional:["mmHg · g/dL · %","mmHg · g/dL · %","mmHg · g/dL · %","mmHg · g/dL · %"],
  "si-mmHg":Array(4).fill("mmHg · g/L · L/L"),
  "conventional-kPa":Array(4).fill("kPa · g/dL · %"),
  si:["kPa · g/L · L/L","kPa · g/L · L/L","kPa · g/L · L/L","kPa · g/L · L/L"],
  sample:["Prelievo","Entnahme","Prélèvement","Sample"],
  published:["Pubblicato","Veröffentlicht","Publié","Published"],
  unpublished:["Disponibile in regia","In der Regie verfügbar","Disponible en régie","Available to instructor"],
  generated:["Dal modello","Aus dem Modell","Issu du modèle","From the model"],
  synthetic:["Sintetico didattico","Synthetischer Trainingswert","Synthétique pédagogique","Synthetic training value"],
  programmed:["Previsto dallo scenario","Im Szenario vorgegeben","Prévu dans le scénario","Scenario-authored"],
  derived:["Calcolato","Berechnet","Calculé","Calculated"],
  estimated:["Stimato","Geschätzt","Estimé","Estimated"],
  manual:["Inserito dal formatore","Vom Ausbilder eingegeben","Saisi par le formateur","Entered by instructor"],
  baseline:["Valore basale","Ausgangswert","Valeur basale","Baseline"],
  lactate:["Lattato","Laktat","Lactate","Lactate"],
  hb:["Emoglobina","Hämoglobin","Hémoglobine","Haemoglobin"],
  hct:["Ematocrito (Hct)","Hämatokrit (Hct)","Hématocrite (Hct)","Haematocrit (Hct)"],
  ica:["Ca²⁺ ionizzato","Ionisiertes Ca²⁺","Ca²⁺ ionisé","Ionized Ca²⁺"],
  glucose:["Glucosio","Glukose","Glucose","Glucose"],
  anionGap:["Anion gap","Anionenlücke","Trou anionique","Anion gap"],
  baseExcess:["Eccesso di basi","Basenüberschuss","Excès de base","Base excess"],
  recordedSamples:["Campioni intorno all’evento","Messpunkte rund um das Ereignis","Échantillons autour de l’événement","Samples around the event"],
  parameter:["Parametro","Parameter","Paramètre","Parameter"],
  before:["Prima","Vorher","Avant","Before"],
  simultaneous:["Allo stesso orario","Zur selben Zeit","Au même moment","At the same time"],
  after:["Dopo","Nachher","Après","After"],
  canonical:["Stato simulato","Simulierter Zustand","État simulé","Simulated state"],
  modelSource:["Impostazioni manuali o valori del modello, secondo la modalità attiva al campionamento.","Manuelle Einstellungen oder Modellwerte je nach aktivem Modus bei der Erfassung.","Réglages manuels ou valeurs du modèle selon le mode actif au moment de la mesure.","Manual settings or model values according to the active mode at sampling."],
  projection:["Valori proiettati da modifica temporanea","Projizierte Werte der vorübergehenden Änderung","Valeurs projetées par une modification temporaire","Projected values from a temporary change"],
  device:["Misure del monitor","Monitormesswerte","Mesures du moniteur","Monitor measurements"],
  noSamples:["Nessun campione grezzo vicino all’evento.","Keine Rohmesspunkte in der Nähe des Ereignisses.","Aucun échantillon brut à proximité de l’événement.","No raw samples near the event."],
  archived:["In questa finestra sono conservati estremi storici. Sono consultabili nei trend.","Für dieses Zeitfenster sind historische Extremwerte verfügbar. Sie stehen in den Trends.","Les extrêmes conservés pour cette période sont consultables dans les tendances.","Retained extremes for this period are available in the trends."],
  unavailable:["Lettura non disponibile","Messwert nicht verfügbar","Mesure indisponible","Reading unavailable"],
  emptyCell:["Dato assente","Kein Wert","Valeur absente","Missing value"],
  hr:["FC","HF","FC","HR"],sys:["PAS","SBD","PAS","SBP"],dia:["PAD","DBD","PAD","DBP"],
  map:["PAM","MAD","PAM","MAP"],rr:["FR","AF","FR","RR"],spo2:["SpO₂","SpO₂","SpO₂","SpO₂"],
  etco2:["EtCO₂","EtCO₂","EtCO₂","EtCO₂"],temp:["Temperatura","Temperatur","Température","Temperature"],
  co:["Portata cardiaca","Herzzeitvolumen","Débit cardiaque","Cardiac output"],
  perfusion:["Perfusione","Perfusion","Perfusion","Perfusion"],
  paco2:["PaCO₂","PaCO₂","PaCO₂","PaCO₂"],pao2:["PaO₂","PaO₂","PaO₂","PaO₂"],ph:["pH","pH","pH","pH"]
 };
 const languages={it:0,de:1,fr:2,en:3};
 const locales={it:"it-CH",de:"de-CH",fr:"fr-CH",en:"en-GB"};
 const translate=language=>key=>words[key]?.[languages[language]??0]??key;
 const stamp=value=>Number.isSafeInteger(value)&&value>=0&&value<=8.64e15;
 const rawWindows={canonical:30_000,projection:10_000,device:20_000};
 const procedureGroups=new Set(["vascular","oxygen","ventilation","airway","cpr","rhythm","defibrillation","assessment","procedure","help"]);
 const resuscitationActions=new Set(["arrest","cpr","stop-cpr","analysis","shock","rosc","pace","rhythm"]);

 function node(tag,className,text){
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(text!==undefined)element.textContent=text;
  return element;
 }
 function offset(at,startedAt){
  const delta=at-startedAt;
  const seconds=Math.floor(Math.abs(delta)/1000);
  return (delta<0?"−":"")+[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].slice(seconds>=3600?0:1)
   .map(value=>String(value).padStart(2,"0")).join(":");
 }
 function elapsedTime(at,startedAt){
  const time=node("time","",offset(at,startedAt));
  time.dateTime=new Date(at).toISOString();
  return time;
 }
 function eventAt(event){
  const observed=event.note?.observedAt??(event.category==="logbook"?event.data?.observedAt:null);
  return stamp(observed)?observed:event.registeredAt;
 }

 function interventions(events){
  const rows=[];
  for(const event of events??[]){
   const data=event.data??{};
   const observation=event.category==="logbook"&&event.type==="observation"?data.event:null;
   const accepted=event.kind==="accepted";
   const device=event.kind==="observed"&&event.source==="device";
   const therapy=event.category==="therapy"&&(accepted||device)||
    ["medication","infusion"].includes(observation?.category);
   const procedure=procedureGroups.has(observation?.category)||
    (accepted||device)&&(event.category==="respiration"||event.category==="disease"||
     event.category==="resuscitation"&&resuscitationActions.has(event.type)||
     device&&event.category==="devices"&&["shock","defibrillation","cpr","stop-cpr","pace"].includes(event.type));
   const at=eventAt(event);
   if((!therapy&&!procedure)||!stamp(at))continue;
   rows.push({event,at,section:therapy?"therapies":"procedures",source:observation?"observed":accepted?"applied":"deviceEvent",
    drug:observation?.medication??data.drug,dose:observation?.dose??data.dose,unit:observation?.unit??data.unit,
    route:observation?.route??data.route,note:observation?.text,linked:event.observation?.confirmed?event.observation:null});
  }
  return rows.sort((a,b)=>a.at-b.at||(a.event.sequence??0)-(b.event.sequence??0));
 }

 function renderInterventions({run,events,language,onSelect,formatEvent,drugName}){
  const t=translate(language),number=new Intl.NumberFormat(locales[language]??locales.it,{maximumFractionDigits:6});
  const container=node("div","dbr-interventions");
  const rows=interventions(events);
  for(const section of ["therapies","procedures"]){
   const group=node("section","dbr-intervention-group");
   const list=node("ol","dbr-intervention-list");
   group.append(node("h4","",t(section)));
   for(const row of rows.filter(item=>item.section===section)){
    const item=node("li","dbr-intervention");
    const title=formatEvent?.(row.event)??root.SimtactLogbook?.describe(row.event,language)??t(row.source);
    const heading=node(onSelect?"button":"div",onSelect?"btn dbr-intervention-event":"dbr-intervention-event");
    if(onSelect){heading.type="button";heading.onclick=()=>onSelect(row.event);}
    heading.append(elapsedTime(row.at,run.startedAt),node("strong","",title));
    item.append(heading,node("small","dbr-source",t(row.source)));
    const detail=(drug,dose,unit,route)=>[
     drug,
     Number.isFinite(dose)?[number.format(dose),unit].filter(Boolean).join(" "):null,
     route?t(route):null
    ].filter(Boolean).join(" · ");
    const name=row.source==="observed"?row.drug:(drugName?.(row.drug)??row.drug);
    const medicines=detail(name,row.dose,row.unit,row.route);
    if(medicines)item.append(node("p","",medicines));
    if(row.note)item.append(node("p","dbr-note",row.note));
    if(row.linked){
     const linked=row.linked.event??{};
     const value=[t("linked"),t(row.linked.role),offset(row.linked.observedAt,run.startedAt),
      detail(linked.medication,linked.dose,linked.unit,linked.route),linked.text].filter(Boolean).join(" · ");
     item.append(node("p","dbr-link",value));
    }
    list.append(item);
   }
   group.append(list.childElementCount?list:node("p","note",t("noInterventions")));
   container.append(group);
  }
  return container;
 }

 function reportFrom(data){
  const report=data.report??data.sample;
  if(report&&typeof report==="object")return report;
  if(!data.results||!stamp(data.sampledDate)||!stamp(data.issuedDate))return null;
  const {sampleId:id,sampledDate,issuedDate,fio2,sampledAt,availableAt,results,manual,baseline,samplingQuality,source,sources,template,units}=data;
  return {id,sampleType:"arterial",sampledDate,issuedDate,fio2,sampledAt,availableAt,results,manual,baseline,samplingQuality,source,sources,template,units};
 }

 function collectDiagnostics(events){
  const bloodGases=new Map(),findings=new Map();
  for(const event of events??[]){
   if(event.category!=="diagnostics")continue;
   const data=event.data??{};
   const report=reportFrom(data);
   const sampleId=report?.id??data.sampleId;
   if(sampleId){
    const previous=bloodGases.get(sampleId)??{};
    const published=event.type==="publish";
    const result=data.results??report?.results;
    const supplement=event.type==="supplement"&&!previous.published&&previous.report;
    const replaceReport=report&&(published||!previous.published)&&(!previous.report||stamp(report.issuedDate));
    const actualReport=replaceReport?report:supplement?
     {...previous.report,manual:data.manual??previous.report.manual,results:result??previous.report.results}:previous.report;
    bloodGases.set(sampleId,{
     ...previous,sampleId,report:actualReport,
     results:previous.published&&!published?previous.results:(result??previous.results),
     collectedAt:stamp(report?.sampledDate)?report.sampledDate:event.type==="sample"?event.registeredAt:previous.collectedAt,
     registeredAt:previous.published&&!published?previous.registeredAt:event.registeredAt,
     published:published||Boolean(previous.published),audience:published?(data.audience??previous.audience):previous.audience,
     publishedAt:published?event.registeredAt:previous.publishedAt,
     manual:previous.published&&!published?previous.manual:(data.manual??report?.manual??previous.manual),
     baseline:previous.published&&!published?previous.baseline:(data.baseline??report?.baseline??previous.baseline)
    });
   }
   if(data.mediaId&&event.type==="show"){
    findings.set(data.mediaId,{mediaId:data.mediaId,audience:data.audience,published:true,authored:data.authored===true,
     publishedAt:event.registeredAt,registeredAt:event.registeredAt});
   }
  }
  return {
   bloodGases:[...bloodGases.values()].sort((left,right)=>
    (left.collectedAt??left.registeredAt)-(right.collectedAt??right.registeredAt)),
   findings:[...findings.values()].sort((left,right)=>left.registeredAt-right.registeredAt)
  };
 }

 function bloodGasRows(entries,units,reports=root.SimtactDiagnosticReports){
  if(!reports)return [];
  return (entries??[]).flatMap(entry=>{
   const raw=entry.report??entry;
   if(raw.issuedDate===null)return [];
   const results=raw.results??{};
   const aliased=Number.isFinite(results.bicarbonate)&&!Number.isFinite(results.hco3);
   const input=aliased?{...raw,results:{...results,hco3:results.bicarbonate}}:raw;
   const validated=entry.report&&reports.orderSamples([input])[0];
   const source=validated??input;
   const analyses=reports.modelRows(source,units).map(analysis=>({
    ...analysis,
    source:analysis.source==="generated"&&!validated?"recorded":analysis.key==="hct"&&analysis.source==="derived"?"estimated":analysis.source
   }));
   return analyses.length?[{entry,analyses}]:[];
  });
 }

 function dataTable(title,columns){
  const wrapper=node("div","dbr-table-wrap");
  wrapper.tabIndex=0;
  wrapper.setAttribute("role","region");
  wrapper.setAttribute("aria-label",title);
  const table=node("table","dbr-data-table");
  const header=table.createTHead().insertRow();
  const caption=table.createCaption();caption.textContent=title;
  for(const label of columns){
   const cell=node("th");cell.scope="col";cell.append(label);header.append(cell);
  }
  wrapper.append(table);
  return {wrapper,body:table.createTBody()};
 }
 function reading(row,text,label){
  const value=node("td","",text);
  if(label&&text==="—")value.setAttribute("aria-label",label);
  row.append(value);
  return value;
 }

 function renderBloodGasComparison({entries,language,startedAt,expand=false}){
  const t=translate(language);
  const reports=root.SimtactDiagnosticReports;
  const preferred=reports.pressureSystem(entries?.find(entry=>entry.report?.units)?.report?.units??"si",reports.pressureUnit()==="kPa");
  if(bloodGasRows(entries,preferred).length<2)return null;
  const disclosure=node("details","dbr-comparison");
  disclosure.open=expand;
  const field=node("label","dbr-units");
  const units=node("select");
  for(const key of ["conventional","si","si-mmHg","conventional-kPa"]){
   const option=node("option","",t(key));option.value=key;units.append(option);
  }
  units.value=preferred;
  field.append(t("units"),units);
  const content=node("div","dbr-comparison-tables");
  const formatters=new Map();
  function format(value,digits){
   if(!formatters.has(digits))formatters.set(digits,new Intl.NumberFormat(locales[language]??locales.it,{
    minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:false
   }));
   return formatters.get(digits).format(value);
  }
  function draw(){
   content.replaceChildren();
   const samples=bloodGasRows(entries,units.value);
   for(let first=0;first<samples.length;first+=4){
    const section=samples.slice(first,first+5);
    const headings=section.map(({entry},index)=>{
     const title=node("span");
     const collected=stamp(entry.collectedAt)?entry.collectedAt:null;
     const at=collected??entry.registeredAt;
     const type=collected!==null?"sample":"recorded";
     title.append(t(type)+" "+String(first+index+1));
     if(stamp(at))title.append(node("br"),elapsedTime(at,startedAt));
     title.append(node("small","dbr-source",t(entry.published?"published":"unpublished")));
     return title;
    });
    const label=section.length===samples.length?t("comparison"):
     t("comparison")+" · "+(first+1)+"–"+(first+section.length);
    const {wrapper,body}=dataTable(label,[t("analyte"),...headings]);
    const analytes=new Map(section.flatMap(sample=>sample.analyses.map(result=>[result.key,result.label])));
    for(const [key,name] of analytes){
     const row=body.insertRow(),title=node("th","",t(name));
     title.scope="row";row.append(title);
     for(const sample of section){
      const analyte=sample.analyses.find(result=>result.key===key);
      if(!analyte){reading(row,"—",t("emptyCell"));continue;}
      const text=[format(analyte.value,analyte.digits),analyte.unit].filter(Boolean).join(" ");
      const cell=reading(row,text);
      cell.append(node("small","dbr-source",t(analyte.source)));
     }
    }
    content.append(wrapper);
    if(first+section.length===samples.length)break;
   }
  }
  const toggle=reports.pressureSwitch(t("units"),unit=>{
   units.value=reports.pressureSystem(units.value,unit==="kPa");
   units.onchange();
  });
  units.onchange=()=>{toggle.update(reports.usesKPa(units.value)?"kPa":"mmHg");draw();};
  toggle.update(reports.usesKPa(preferred)?"kPa":"mmHg");
  disclosure.append(node("summary","",t("comparison")),toggle,field,content);
  draw();
  return disclosure;
 }

 function sampleContext(run,at,deviceId){
  if(!stamp(at))return [];
  const sources=["canonical","projection",...(deviceId?["device"]:[])];
  return sources.map(stream=>{
   const sameSeries=point=>point.stream===stream&&(stream!=="device"||point.deviceId===deviceId);
   const window=rawWindows[stream];
   const result={stream,before:null,simultaneous:null,after:null,archived:false};
   for(const point of run.trends??[]){
    if(!sameSeries(point)||!stamp(point.at)||Math.abs(point.at-at)>window)continue;
    if(point.at===at)result.simultaneous=point;
    else if(point.at<at&&(!result.before||point.at>=result.before.at))result.before=point;
    else if(point.at>at&&(!result.after||point.at<result.after.at))result.after=point;
   }
   result.archived=(run.trendBuckets??[]).some(bucket=>sameSeries(bucket)&&
    (bucket.firstAt??bucket.at)<=at+window&&(bucket.lastAt??bucket.at+bucket.resolutionMs)>=at-window);
   return result;
  });
 }

 function renderEventSamples({run,at,deviceId,language}){
  const t=translate(language);
  const number=new Intl.NumberFormat(locales[language]??locales.it,{maximumFractionDigits:3});
  const units=root.SimtactEvents?.units??{};
  const host=node("section","dbr-sample-context");
  host.append(node("h4","",t("recordedSamples")));
  const sources=sampleContext(run,at,deviceId);
  let usable=false;
  for(const source of sources){
   const {stream,archived}=source;
   const points=["before",...(source.simultaneous?["simultaneous"]:[]),"after"].map(key=>[key,source[key]]);
   if(!points.some(([,point])=>point)&&!archived&&stream!=="device")continue;
   usable=true;
   const heading=t(stream)+(stream==="device"?" · "+deviceId.slice(-6):"");
   const group=node("section","dbr-sample-source");
   group.append(node("h5","",heading));
   if(stream==="canonical")group.append(node("p","note",t("modelSource")));
   const columns=points.map(([key,point])=>{
    const label=node("span","",t(key));
    if(point)label.append(node("br"),elapsedTime(point.at,run.startedAt));
    return label;
   });
   const {wrapper,body}=dataTable(heading,[t("parameter"),...columns]);
   const available=new Set(points.flatMap(([,point])=>Object.keys(point?.values??{})));
   for(const key of Object.keys(units).filter(item=>available.has(item))){
    const pressure=["paco2","pao2"].includes(key)?root.SimtactDiagnosticReports:null;
    const row=body.insertRow(),label=node("th","",[t(key),pressure?.pressureUnit()??units[key]].filter(Boolean).join(" · "));
    label.scope="row";row.append(label);
    for(const [,point] of points){
     const value=point?.values?.[key];
     const cell=reading(row,Number.isFinite(value)?number.format(pressure?.pressureValue(value)??value):"—",t(value===null?"unavailable":"emptyCell"));
     if(value===null)cell.append(node("small","dbr-source",t("unavailable")));
    }
   }
   group.append(body.rows.length?wrapper:node("p","note",t("noSamples")));
   if(archived&&(!source.before||!source.after))group.append(node("p","note",t("archived")));
   host.append(group);
  }
  if(!usable)host.append(node("p","note",t("noSamples")));
  return host;
 }

 root.SimtactDebriefingData=Object.freeze({
  interventions,collectDiagnostics,bloodGasRows,sampleContext,renderInterventions,renderBloodGasComparison,renderEventSamples
 });
})(globalThis);
