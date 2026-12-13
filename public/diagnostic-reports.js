/* Session diagnostic results are canonical data. The registry only changes their presentation. */
(function(root){
 "use strict";
 const words={
  title:["Emogasanalisi arteriosa","Arterielle Blutgasanalyse","Gazométrie artérielle","Arterial blood gas"],
  arterial:["Sangue arterioso","Arterielles Blut","Sang artériel","Arterial blood"],
  facility:["Struttura","Einrichtung","Établissement","Facility"],
  simulator:["Referto di simulazione didattica","Befund für die Trainingssimulation","Compte rendu de simulation pédagogique","Training simulation report"],
  patient:["Paziente simulato","Simulierter Patient","Patient simulé","Simulated patient"],
  requestId:["Richiesta","Auftrag","Demande","Request"],
  collection:["Prelievo","Entnahme","Prélèvement","Collected"],
  release:["Emissione","Ausgabe","Émission","Issued"],
  sampleType:["Campione","Probe","Échantillon","Sample"],
  origin:["Provenienza","Herkunft","Provenance","Source"],
  simulatedMetabolism:["Metabolismo simulato","Simulierter Stoffwechsel","Métabolisme simulé","Simulated metabolism"],
  programmed:["Risultato previsto dallo scenario","Im Szenario hinterlegtes Ergebnis","Résultat prévu dans le scénario","Scenario-authored result"],
  synthetic:["Risultato sintetico didattico","Synthetisches Trainingsergebnis","Résultat synthétique pédagogique","Synthetic training result"],
  stagnant:["Il campione riflette il sangue arterioso stagnante. Il metabolismo dei tessuti può evolvere separatamente.","Die Probe zeigt stehendes arterielles Blut. Der Gewebestoffwechsel kann sich unabhängig davon verändern.","Le prélèvement représente le sang artériel stagnant. Le métabolisme des tissus peut évoluer séparément.","The sample reflects stagnant arterial blood. Tissue metabolism may evolve independently."],
  "low-flow":["La perfusione ridotta limita la rappresentatività del campione per l’intero organismo.","Bei geringer Perfusion ist die Probe nur eingeschränkt für den Gesamtorganismus repräsentativ.","La faible perfusion réduit la représentativité du prélèvement pour l’ensemble de l’organisme.","Low perfusion limits how well this sample represents the whole body."],
  simulatedTime:["Tempo simulato","Simulationszeit","Temps simulé","Simulated time"],
  test:["Analisi","Analyse","Analyse","Analyte"],
  result:["Risultato","Ergebnis","Résultat","Result"],
  unit:["Unità","Einheit","Unité","Unit"],
  reference:["Riferimento","Referenzbereich","Intervalle de référence","Reference range"],
  high:["Sopra il riferimento","Über dem Referenzbereich","Au-dessus de la référence","Above reference range"],
  low:["Sotto il riferimento","Unter dem Referenzbereich","Au-dessous de la référence","Below reference range"],
  manual:["Inserito dal formatore","Vom Ausbilder eingegeben","Saisi par le formateur","Entered by the instructor"],
  baseline:["Valore basale","Ausgangswert","Valeur basale","Baseline value"],
  derived:["Calcolato","Berechnet","Calculé","Calculated"],
  estimated:["Stimato","Geschätzt","Estimé","Estimated"],
  reportMode:["Modello di referto","Befundvorlage","Modèle de compte rendu","Report template"],
  simtact:["SIMTACT","SIMTACT","SIMTACT","SIMTACT"],
  poct:["Laboratorio POCT","POCT-Labor","Laboratoire POCT","POCT laboratory"],
  units:["Unità del referto","Befundeinheiten","Unités du compte rendu","Report units"],
  conventional:["mmHg · g/dL · %","mmHg · g/dL · %","mmHg · g/dL · %","mmHg · g/dL · %"],
  "si-mmHg":Array(4).fill("mmHg · g/L · L/L"),
  "conventional-kPa":Array(4).fill("kPa · g/dL · %"),
  si:["kPa · g/L · L/L","kPa · g/L · L/L","kPa · g/L · L/L","kPa · g/L · L/L"],
  sample:["Preleva EGA","BGA abnehmen","Prélever une gazométrie","Draw blood gas"],
  requesting:["Richiesta di prelievo in corso","Entnahmeanfrage läuft","Demande de prélèvement en cours","Requesting blood gas sample"],
  waiting:["In attesa del risultato","Ergebnis ausstehend","Résultat en attente","Awaiting result"],
  ready:["Risultato disponibile","Ergebnis verfügbar","Résultat disponible","Result ready"],
  history:["Prelievi EGA","Blutgasproben","Prélèvements de gazométrie","Blood gas samples"],
  compare:["Confronta gli ultimi due risultati","Letzte zwei Ergebnisse vergleichen","Comparer les deux derniers résultats","Compare the last two results"],
  publish:["Mostra ai partecipanti","Teilnehmenden anzeigen","Afficher aux participants","Show participants"],
  published:["Mostrato ai partecipanti","Teilnehmenden angezeigt","Affiché aux participants","Shown to participants"],
  audience:["Destinatario","Empfänger","Destinataire","Recipient"],
  monitor:["Monitor","Monitor","Moniteur","Monitor"],
  schermo:["Schermo partecipanti","Teilnehmerbildschirm","Écran des participants","Participant display"],
  tutti:["Monitor e schermo partecipanti","Monitor und Teilnehmerbildschirm","Moniteur et écran des participants","Monitor and participant display"],
  extras:["Correggi gli analiti di questo prelievo","Analyte dieser Probe korrigieren","Corriger les analytes de ce prélèvement","Correct this sample’s analytes"],
  extrasHint:["I campi vuoti usano il valore acquisito al prelievo, se disponibile.","Leere Felder verwenden den bei der Entnahme erfassten Wert, falls vorhanden.","Un champ vide reprend la valeur au prélèvement si elle est disponible.","Empty fields use the value captured at sampling when available."],
  save:["Salva integrazioni","Ergänzungen speichern","Enregistrer les ajouts","Save additions"],
  saved:["Integrazioni salvate","Ergänzungen gespeichert","Ajouts enregistrés","Additions saved"],
  offline:["Connessione necessaria per il prelievo","Für die Entnahme ist eine Verbindung nötig","Connexion requise pour le prélèvement","Connection required to draw a sample"],
  paused:["La preparazione di questo prelievo precedente riprende con la fisiologia.","Die Verarbeitung dieser älteren Probe wird mit der Physiologie fortgesetzt.","La préparation de ce prélèvement antérieur reprend avec la physiologie.","Processing this earlier sample resumes when physiology resumes."],
  capacity:["Registro EGA pieno di prelievi in attesa.","Das BGA-Register ist voll mit ausstehenden Proben.","Le registre de gazométrie est rempli de prélèvements en attente.","The blood gas register is full of pending samples."],
  failed:["Comando EGA non accettato. Controlla lo stato della sessione.","BGA-Befehl abgelehnt. Sitzungsstatus prüfen.","Commande de gazométrie refusée. Vérifiez la session.","Blood gas command declined. Check the session status."],
  lactate:["Lattato","Laktat","Lactate","Lactate"],
  hb:["Emoglobina","Hämoglobin","Hémoglobine","Haemoglobin"],
  hct:["Ematocrito (Hct)","Hämatokrit (Hct)","Hématocrite (Hct)","Haematocrit (Hct)"],
  ica:["Ca²⁺ ionizzato","Ionisiertes Ca²⁺","Ca²⁺ ionisé","Ionized Ca²⁺"],
  anionGap:["Anion gap","Anionenlücke","Trou anionique","Anion gap"],
  anionGapFormula:["Anion gap = Na⁺ − (Cl⁻ + HCO₃⁻)","Anionenlücke = Na⁺ − (Cl⁻ + HCO₃⁻)","Trou anionique = Na⁺ − (Cl⁻ + HCO₃⁻)","Anion gap = Na⁺ − (Cl⁻ + HCO₃⁻)"],
  hctFormula:["Hct stimato (%) ≈ 3 × Hb (g/dL)","Geschätzter Hct (%) ≈ 3 × Hb (g/dL)","Hct estimé (%) ≈ 3 × Hb (g/dL)","Estimated Hct (%) ≈ 3 × Hb (g/dL)"],
  glucose:["Glucosio","Glukose","Glucose","Glucose"],
  chemistrySettings:["Elettroliti e glicemia basali","Basale Elektrolyt- und Glukosewerte","Électrolytes et glycémie de base","Baseline electrolytes and glucose"],
  chemistryHint:["I prossimi prelievi usano questi valori del paziente.","Künftige Proben verwenden diese Patientenwerte.","Les prochains prélèvements utilisent ces valeurs du patient.","Future samples use these patient values."],
  saveChemistry:["Salva valori basali","Ausgangswerte speichern","Enregistrer les valeurs de base","Save baseline values"],
  settings:["Impostazioni metaboliche","Stoffwechseleinstellungen","Paramètres métaboliques","Metabolic settings"],
  saveSettings:["Applica impostazioni","Einstellungen anwenden","Appliquer les paramètres","Apply settings"],
  settingsOffline:["Connessione necessaria per salvare i valori","Zum Speichern ist eine Verbindung nötig","Connexion requise pour enregistrer les valeurs","Connection required to save values"],
  settingsSaved:["Impostazioni applicate","Einstellungen angewendet","Paramètres appliqués","Settings applied"],
  settingsFailed:["Impostazioni respinte. Controlla i valori e lo stato della sessione.","Einstellungen abgelehnt. Werte und Sitzungsstatus prüfen.","Paramètres refusés. Vérifiez les valeurs et la session.","Settings declined. Check the values and session status."],
  demand:["Fabbisogno metabolico (% del basale)","Stoffwechselbedarf (% des Grundwerts)","Besoins métaboliques (% de la valeur basale)","Metabolic demand (% of baseline)"],
  extraction:["Estrazione massima di ossigeno (%)","Maximale Sauerstoffextraktion (%)","Extraction maximale d'oxygène (%)","Maximum oxygen extraction (%)"],
  frc:["Capacità funzionale residua (L)","Funktionelle Residualkapazität (L)","Capacité résiduelle fonctionnelle (L)","Functional residual capacity (L)"],
  clearance:["Capacità di clearance del lattato (%)","Laktat-Clearance-Kapazität (%)","Capacité d’élimination du lactate (%)","Lactate clearance capacity (%)"],
  apneicFio2:["Ossigeno durante apnea (%)","Sauerstoff bei Apnoe (%)","Oxygène pendant l’apnée (%)","Oxygen during apnoea (%)"],
  airwayObstructed:["Vie aeree completamente ostruite","Atemwege vollständig verlegt","Obstruction complète des voies aériennes","Completely obstructed airway"],
  phPreset:["Condizione acido-base iniziale","Säure-Basen-Ausgangslage","État acido-basique initial","Initial acid–base state"],
  pCO2Initial:["PaCO₂ iniziale (mmHg)","Initiale PaCO₂ (mmHg)","PaCO₂ initiale (mmHg)","Initial PaCO₂ (mmHg)"],
  hco3Initial:["Bicarbonato iniziale (mmol/L)","Initiales Bikarbonat (mmol/L)","Bicarbonate initial (mmol/L)","Initial bicarbonate (mmol/L)"],
  lactateInitial:["Lattato iniziale (mmol/L)","Initiales Laktat (mmol/L)","Lactate initial (mmol/L)","Initial lactate (mmol/L)"],
  custom:["Personalizzata","Benutzerdefiniert","Personnalisé","Custom"],
  normal:["Standard","Standard","Standard","Standard"],
  hypercapnia:["Ipercapnia cronica con compenso","Kompensierte chronische Hyperkapnie","Hypercapnie chronique compensée","Compensated chronic hypercapnia"],
  metabolicAcidosis:["Acidosi metabolica","Metabolische Azidose","Acidose métabolique","Metabolic acidosis"],
  mixed:["Acidosi mista","Gemischte Azidose","Acidose mixte","Mixed acidosis"],
  baseExcess:["Eccesso di basi","Basenüberschuss","Excès de base","Base excess"],
  simulatedFacility:["Centro di simulazione SIMTACT","SIMTACT-Simulationszentrum","Centre de simulation SIMTACT","SIMTACT simulation centre"]
 };
 const locales={it:"it-CH",de:"de-CH",fr:"fr-CH",en:"en-GB"};
 const index={it:0,de:1,fr:2,en:3};
 const translate=(language,key)=>words[key]?.[index[language]??0]??key;
 const dateFormat=language=>new Intl.DateTimeFormat(locales[language]??locales.it,{
  dateStyle:"short",timeStyle:"medium"
 });
 function numberFormat(language,digits){
  const formatter=new Intl.NumberFormat(locales[language]??locales.it,{
   maximumFractionDigits:digits,minimumFractionDigits:digits,useGrouping:false
  });
  return value=>formatter.format(Math.abs(value)<0.5*10**-digits?0:value);
 }
 const unitSets=Object.freeze(["conventional","si","si-mmHg","conventional-kPa"]);
 const samplingTypes=["stagnant","low-flow","perfused"];
 const sampleSources=["physiological","programmed","synthetic"];
 const analyteSources=["programmed","synthetic","baseline","derived","generated"];
 const templates=Object.freeze({
  simtact:{className:"dr-report--simtact"},
  poct:{className:"dr-report--poct"}
 });
 // The added Cl, iCa and Hct teaching intervals follow the UChicago arterial EPOC table.
 // https://uchicagomedlabs.testcatalog.org/show/POCBGAS
 const usesKPa=system=>system==="si"||system==="conventional-kPa";
 const pressureSystem=(system,kpa)=>system==="si"||system==="si-mmHg"
  ?(kpa?"si":"si-mmHg"):(kpa?"conventional-kPa":"conventional");
 let preferred="kPa";
 try{if(root.localStorage?.getItem("simtact-gas-pressure")==="mmHg")preferred="mmHg";}catch{}
 const pressureUnit=()=>preferred;
 const pressureValue=(value,unit=preferred)=>unit==="kPa"?value*pressureSI.factor:value;
 function pressureSwitch(label,onChange){
  const group=node("div","dr-pressure");
  group.setAttribute("role","group");group.setAttribute("aria-label",label+" · PaO₂ / PaCO₂");
  for(const unit of ["mmHg","kPa"]){
   const control=node("button","",unit);control.type="button";
   control.onclick=()=>onChange(unit);
   group.append(control);
  }
  group.update=unit=>{
   for(const button of group.children)button.setAttribute("aria-pressed",String(button.textContent===unit));
  };
  return group;
 }
 const pressureSI={unit:"kPa",factor:0.133322368};
 const analyses=Object.freeze({
  ph:{label:"pH",unit:"",limits:[7.35,7.45],digits:2},
  paco2:{label:"PaCO₂",unit:"mmHg",limits:[35,45],digits:1,si:pressureSI},
  pao2:{label:"PaO₂",unit:"mmHg",limits:[80,100],digits:1,si:pressureSI},
  hco3:{label:"HCO₃⁻",unit:"mmol/L",limits:[22,26],digits:1},
  baseExcess:{label:"baseExcess",unit:"mmol/L",limits:[-2,2],digits:1},
  sao2:{label:"SaO₂",unit:"%",limits:[95,100],digits:1},
  lactate:{label:"lactate",unit:"mmol/L",limits:[0.5,2],digits:1},
  hb:{label:"hb",unit:"g/dL",limits:[12,17],digits:1,si:{unit:"g/L",factor:10,digits:0}},
  hct:{label:"hct",unit:"%",limits:[36,53],digits:1,derived:true,si:{unit:"L/L",factor:0.01,digits:3}},
  na:{label:"Na⁺",unit:"mmol/L",limits:[135,145],digits:1,chemistry:true},
  k:{label:"K⁺",unit:"mmol/L",limits:[3.5,5],digits:1,chemistry:true},
  cl:{label:"Cl⁻",unit:"mmol/L",limits:[98,108],digits:1,chemistry:true},
  ica:{label:"ica",unit:"mmol/L",limits:[1.15,1.35],digits:2,chemistry:true},
  glucose:{label:"glucose",unit:"mmol/L",limits:[3.9,6.1],digits:1,chemistry:true},
  anionGap:{label:"anionGap",unit:"mmol/L",digits:1,derived:true}
 });
 const targets=["monitor","schermo","tutti"];
 const sampleId=/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
 const numeric=(value,min,max)=>typeof value==="number"&&Number.isFinite(value)&&value>=min&&value<=max;
 const simSeconds=value=>numeric(value,0,1e9);
 const calendarStamp=value=>Number.isSafeInteger(value)&&numeric(value,0,8.64e15);
 const langOf=options=>options.language||"it";
 const canonicalTemplate=template=>typeof template==="string"&&Object.hasOwn(templates,template)?template:"simtact";
 const canonicalUnits=units=>unitSets.includes(units)?units:"conventional";

 function takeAnalyses(data,chemistry=false){
  const values={};
  for(const [key,model] of Object.entries(analyses)){
   if(Boolean(model.chemistry)===chemistry&&numeric(data?.[key],-1e4,1e4))values[key]=data[key];
  }
  return values;
 }
 function cleanSample(input){
  if(!input||typeof input.id!=="string"||!sampleId.test(input.id)||input.sampleType!=="arterial"||
    !simSeconds(input.sampledAt)||!simSeconds(input.availableAt)||input.availableAt<input.sampledAt||
    !calendarStamp(input.sampledDate)||!numeric(input.fio2,0.2,1))return null;
  const issuedDate=calendarStamp(input.issuedDate)&&input.issuedDate>=input.sampledDate?input.issuedDate:null;
  const baseline=takeAnalyses(input.baseline,true);
  const sources=Object.fromEntries(Object.keys(analyses).filter(key=>analyteSources.includes(input.sources?.[key]))
   .map(key=>[key,input.sources[key]]));
  return {id:input.id,sampleType:input.sampleType,sampledAt:input.sampledAt,availableAt:input.availableAt,
   ...(sampleSources.includes(input.source)?{source:input.source}:{}),
   ...(Object.keys(sources).length?{sources}:{}),
   ...(samplingTypes.includes(input.samplingQuality)?{samplingQuality:input.samplingQuality}:{}),
   sampledDate:input.sampledDate,issuedDate,fio2:input.fio2,results:takeAnalyses(input.results),manual:takeAnalyses(input.manual,true),
   ...(Object.keys(baseline).length?{baseline}:{})};
 }
 function cleanPublication(show){
  const sample=cleanSample(show?.report);
  if(!sample||sample.issuedDate===null||sample.id!==show.id||!targets.includes(show.to)||!calendarStamp(show.n))return null;
  const report={...sample,template:canonicalTemplate(show.report.template),units:canonicalUnits(show.report.units)};
  return {id:sample.id,to:show.to,n:show.n,report};
 }
 function modelRows(sample,units="conventional"){
  const useSi=units==="si"||units==="si-mmHg";
  const out=[];
  for(const [key,model] of Object.entries(analyses)){
   const manual=model.chemistry&&numeric(sample.manual?.[key],-1e4,1e4);
   const defined=sample.sources?.[key];
   const sampleOrigin=sample.source==="programmed"||sample.source==="synthetic"?sample.source:"generated";
   const source=manual?"manual":model.derived?"derived":analyteSources.includes(defined)?defined:model.chemistry?"baseline":sampleOrigin;
   const value=(model.chemistry?(manual?sample.manual:sample.baseline):sample.results)?.[key];
   if(!numeric(value,-1e4,1e4))continue;
   const [low,high]=model.limits??[];
   const flag=value<low?"low":value>high?"high":"";
   const conversion=(model.si===pressureSI?usesKPa(units):useSi)?model.si:undefined;
   const factor=conversion?.factor??1;
   out.push({key,label:model.label,value:value*factor,...(model.limits?{low:low*factor,high:high*factor}:{}),source,flag,
    unit:conversion?.unit??model.unit,digits:conversion?.digits??model.digits});
  }
  return out;
 }
 function formatTime(seconds){
  const units=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,Math.floor(seconds)%60];
  return units.slice(units[0]?0:1).map(value=>String(value).padStart(2,"0")).join(":");
 }
 function orderSamples(samples){
  return (Array.isArray(samples)?samples:[]).map(cleanSample).filter(Boolean).sort((a,b)=>a.sampledAt-b.sampledAt||a.sampledDate-b.sampledDate);
 }
 function activeMetabolism(state){
  return state.cardioPulmonary?.metabolic===true&&state.metabolism?.version===1;
 }
 function node(tag,className,text){
  const result=document.createElement(tag);
  if(className)result.className=className;
  if(text!==undefined)result.textContent=text;
  return result;
 }
 function definition(list,label,value){
  list.append(node("dt","",label),node("dd","",value));
 }
 function option(select,key,label){
  const opt=node("option","",label);opt.value=key;select.append(opt);
 }
 function column(row,label){
  const heading=node("th","",label);heading.scope="col";row.append(heading);
 }
 function annotateSource(cell,result,t){
  if(!result||result.source==="generated")return;
  cell.append(node("small","dr-analyte-source",t(result.key==="hct"?"estimated":result.source)));
 }
 function render(raw,options={}){
  const sample=cleanSample(raw);
  const lang=langOf(options), t=key=>translate(lang,key);
  if(!sample||sample.issuedDate===null)return null;
  const template=templates[canonicalTemplate(raw.template)];
  const report=node("article","dr-report "+template.className);
  const header=node("header","dr-report-head");
  header.append(node("div","dr-facility",options.facility||t("simulatedFacility")),node("h4","",t("title")),node("p","dr-training",t("simulator")));
  report.append(header);
  const meta=node("dl","dr-report-meta");
  const formatter=dateFormat(lang);
  const patient=typeof options.session==="string"&&/^\d{4}$/.test(options.session)?`SIM-${options.session}`:"SIM";
  definition(meta,t("patient"),patient);
  definition(meta,t("requestId"),sample.id);
  definition(meta,t("collection"),formatter.format(sample.sampledDate));
  definition(meta,t("release"),formatter.format(sample.issuedDate));
  const collectedAt=formatTime(sample.sampledAt);
  if(!sample.source||sample.source==="physiological"){
   definition(meta,t("simulatedTime"),sample.sampledAt===sample.availableAt ? collectedAt : `${collectedAt} → ${formatTime(sample.availableAt)}`);
  }
  definition(meta,t("sampleType"),t(sample.sampleType));
  definition(meta,t("origin"),t(sample.source==="programmed"||sample.source==="synthetic"?sample.source:"simulatedMetabolism"));
  definition(meta,"FiO₂",Intl.NumberFormat(locales[lang]??locales.it,{style:"percent",maximumFractionDigits:1}).format(sample.fio2));
  report.append(meta);
  if(sample.samplingQuality==="stagnant"||sample.samplingQuality==="low-flow"){
   report.append(node("p","dr-sampling-quality",t(sample.samplingQuality)));
  }
  const table=node("table","dr-table"), head=table.createTHead().insertRow();
  table.setAttribute("aria-label",t("title"));
  for(const key of ["test","result","unit","reference"])column(head,t(key));
  const body=table.createTBody();
  const rows=modelRows(sample,raw.units??pressureSystem("si",preferred==="kPa"));
  for(const result of rows){
   const row=body.insertRow(), label=node("th","",t(result.label));label.scope="row";
   annotateSource(label,result,t);
   row.append(label);
   const format=numberFormat(lang,result.digits);
   const amount=row.insertCell();amount.textContent=format(result.value);
   if(result.flag){
    row.dataset.flag=result.flag;
    const flag=node("span","dr-flag",result.flag==="high"?"↑":"↓");
    flag.setAttribute("aria-label",t(result.flag));flag.title=t(result.flag);amount.append(flag);
   }
   row.insertCell().textContent=result.unit||"—";
   row.insertCell().textContent=result.low===undefined?"—":`${format(result.low)}–${format(result.high)}`;
  }
  report.append(table);
  for(const [key,description] of [["anionGap","anionGapFormula"],["hct","hctFormula"]]){
   if(rows.some(result=>result.key===key))report.append(node("p","dr-formula",t(description)));
  }
  return report;
 }

 function comparison(samples,units,lang){
  const t=key=>translate(lang,key);
  const table=node("table","dr-table dr-comparison"), heading=table.createTHead().insertRow();
  table.setAttribute("aria-label",t("compare"));
  column(heading,t("test"));
  samples.forEach(sample=>column(heading,formatTime(sample.sampledAt)));
  const values=samples.map(sample=>new Map(modelRows(sample,units).map(result=>[result.key,result])));
  const body=table.createTBody();
  for(const key of Object.keys(analyses)){
   if(values.every(set=>!set.has(key)))continue;
   const row=body.insertRow(), label=node("th","",t(analyses[key].label));label.scope="row";row.append(label);
   for(const set of values){
    const result=set.get(key), cell=row.insertCell();
    cell.textContent=result?`${numberFormat(lang,result.digits)(result.value)} ${result.unit}`.trim():"—";
    annotateSource(cell,result,t);
   }
  }
  return table;
 }
 function selectField(label,control){
  const field=node("label","dr-field",label);field.append(control);return field;
 }
 function button(label,primary=false){
  const item=node("button",primary?"btn primary":"btn",label);item.type="button";return item;
 }
 function section(label){
  const detail=node("details","dr-options");detail.append(node("summary","",label));return detail;
 }
 function mount(options){
  const {host,getState,send,canSend,getTarget,setTarget,facility,session}=options;
  if(!host)return null;
  const lang=langOf(options), t=key=>translate(lang,key);
  host.classList.add("dr-panel");
  const heading=node("h3","",t("title"));
  const draw=button(t("sample"),true);draw.id="rmDrawEga";
  const guidance=node("p","note dr-guidance");
  const feedback=node("p","note dr-feedback");feedback.setAttribute("role","status");feedback.hidden=true;
  const history=node("section","dr-history");
  const select=node("select");select.id="rmEgaHistory";
  const display=node("div","dr-rendered");
  const publish=button(t("publish"),true);publish.id="rmPublishEga";
  const publishStatus=node("span","note dr-published",t("published"));
  const target=node("select");target.id="rmEgaTarget";
  for(const key of targets)option(target,key,t(key));
  target.value="tutti";
  const publicationFields=node("div","dr-fields");
  publicationFields.append(selectField(t("audience"),target),publish);
  const publishActions=node("div","dr-history");publishActions.append(publicationFields,publishStatus);
  const presentation=section(t("reportMode"));
  const template=node("select");template.id="rmEgaTemplate";
  for(const key of Object.keys(templates))option(template,key,t(key));
  template.value=canonicalTemplate(options.defaultTemplate);
  const units=node("select");units.id="rmEgaUnits";
  for(const key of unitSets)option(units,key,t(key));
  units.value=options.defaultUnits?canonicalUnits(options.defaultUnits):pressureSystem("si",preferred==="kPa");
  const toggle=pressureSwitch(t("units"),unit=>{
   units.value=pressureSystem(units.value,unit==="kPa");
   units.onchange();
  });
  toggle.id="rmGasPressure";
  const titleBar=node("div","dr-gas-title");titleBar.append(heading,toggle);
  const formatFields=node("div","dr-fields");
  formatFields.append(selectField(t("reportMode"),template),selectField(t("units"),units));
  presentation.append(formatFields);
  const additions=section(t("extras")), form=node("form","dr-fields");
  const manualFields={};
  for(const [key,range] of Object.entries(root.SimtactMetabolism?.bloodChemistryLimits??{})){
   const input=node("input");input.type="number";input.step="any";input.inputMode="decimal";[input.min,input.max]=range;
   input.id="rmEgaSupplement-"+key;
   manualFields[key]=input;
   form.append(selectField(`${t(analyses[key].label)} (${analyses[key].unit})`,input));
  }
  const save=button(t("save"));save.type="submit";form.append(save);additions.append(node("p","note dr-fields-help",t("extrasHint")),form);
  const compare=section(t("compare")), comparative=node("div","dr-comparison-body");compare.append(comparative);
  history.append(selectField(t("history"),select),presentation,display,publishActions,additions,compare);
  host.replaceChildren(titleBar,draw,guidance,feedback,history);

  let records=[], selectedId="", pending=null, requestedId="", announcedSample="", reportKey="", choicesKey="", extrasKey="", compareKey="";
  let sharedTarget;
  const message=value=>{feedback.textContent=value;feedback.hidden=!value;};
  function dispatch(type,id,fields={}){
   if(pending)return false;
   if(!canSend()||!send("ega",{type,id,...fields})){message(t("offline"));return false;}
   pending={type,id};
   if(type==="sample")requestedId=id;
   message(type==="sample"?t("requesting"):"");
   refresh();
   return true;
  }
  function status(reply,accepted){
   if(settings?.status(reply,accepted))return;
   if(!pending||pending.id!==reply?.id||pending.type!==reply.type)return;
   const {type}=pending;pending=null;
   if(type==="sample"){
    if(accepted)announcedSample=reply.id;else requestedId="";
   }
   const outcome=accepted ? (type==="sample"?"ready":type==="publish"?"published":"saved")
    : reply.reason==="capacity" ? "capacity" : "failed";
   message(t(outcome));
   refresh();
  }
  function refresh(){
   const state=getState()||{}, online=canSend();
   toggle.update(usesKPa(units.value)?"kPa":"mmHg");
   if(!online&&pending){pending=null;message(t("offline"));}
   const blocked=!online?"offline":"";
   records=orderSamples(state.egaSamples);
   history.hidden=!records.length;
   if(!records.some(sample=>sample.id===selectedId))selectedId=records.at(-1)?.id??"";
   if(records.some(sample=>sample.id===requestedId)){
    selectedId=requestedId;requestedId="";
    announcedSample=selectedId;
    if(pending?.type==="sample"&&pending.id===selectedId)pending=null;
   }
   if(announcedSample&&records.some(sample=>sample.id===announcedSample&&sample.issuedDate!==null)){
    announcedSample="";
    message(t("ready"));
   }
   const nextChoices=JSON.stringify(records.map(sample=>[sample.id,sample.sampledAt,sample.issuedDate]));
   if(choicesKey!==nextChoices){
    choicesKey=nextChoices;select.replaceChildren();
    for(const sample of records)option(select,sample.id,`${formatTime(sample.sampledAt)} · ${t(sample.issuedDate===null?"waiting":"ready")}`);
   }
   select.value=selectedId;
   const selected=records.find(sample=>sample.id===selectedId);
   const ready=!!selected&&selected.issuedDate!==null;
   const reason=blocked||(selected?.issuedDate===null&&!state.hemoRun?"paused":"");
   guidance.hidden=!reason;
   guidance.textContent=reason?t(reason):"";
   draw.disabled=!!pending||!!blocked;
   publishActions.hidden=!ready;presentation.hidden=!ready;additions.hidden=!ready;
   publish.disabled=!!pending||!online;save.disabled=!!pending||!online;
   publishStatus.hidden=!state.show?.report||state.show.id!==selectedId;
   if(!publishStatus.hidden)publishStatus.textContent=`${t("published")} · ${t(state.show.to)}`;
   const currentTarget=getTarget?.();
   if(currentTarget!==sharedTarget){
    sharedTarget=currentTarget;
    target.value=targets.includes(currentTarget)?currentTarget:"tutti";
   }
   const cleanOptions={...selected,template:template.value,units:units.value};
   const nextReport=JSON.stringify(cleanOptions);
   if(reportKey!==nextReport){
    reportKey=nextReport;
    const content=ready?render(cleanOptions,{language:lang,facility:facility?.(),session:session?.()}):selected?
     node("p","note",t("waiting")):null;
    if(content)display.replaceChildren(content);else display.replaceChildren();
   }
   const nextExtras=JSON.stringify([selectedId,selected?.manual,selected?.baseline]);
   if(extrasKey!==nextExtras){
    extrasKey=nextExtras;
    for(const [key,input] of Object.entries(manualFields)){
     input.value=selected?.manual?.[key]??"";
     input.placeholder=selected?.baseline?.[key]===undefined?"":numberFormat(lang,analyses[key].digits)(selected.baseline[key]);
    }
   }
   const pair=records.filter(sample=>sample.issuedDate!==null).slice(-2);
   const authorized=pair.length===2;compare.hidden=!authorized;
   const nextCompare=JSON.stringify([units.value,pair]);
   if(authorized&&compareKey!==nextCompare){
    compareKey=nextCompare;comparative.replaceChildren(comparison(pair,units.value,lang));
   }
   settings?.refresh(state,online);
  }
  function drawSample(){
   if(!canSend()){message("");refresh();return false;}
   const id=root.crypto?.randomUUID?.();
   if(!id){message(t("failed"));return false;}
   return dispatch("sample",id,{sampleType:"arterial",immediate:true});
  }
  draw.onclick=drawSample;
  target.onchange=()=>setTarget?.(target.value);
  publish.onclick=()=>dispatch("publish",selectedId,{to:target.value,template:template.value,units:units.value});
  form.onsubmit=event=>{
   event.preventDefault();
   const existing=records.find(sample=>sample.id===selectedId)?.manual??{};
   const values=Object.fromEntries(Object.entries(manualFields).map(([key,input])=>[key,input.value===""?null:input.valueAsNumber])
    .filter(([key,value])=>value!==(existing[key]??null)));
   if(Object.keys(values).length)dispatch("supplement",selectedId,{values});
  };
  select.onchange=()=>{selectedId=select.value;message("");refresh();};
  template.onchange=refresh;
  units.onchange=()=>{
   preferred=usesKPa(units.value)?"kPa":"mmHg";
   try{root.localStorage?.setItem("simtact-gas-pressure",preferred);}catch{}
   refresh();
  };
  const settings=mountSettings({...options,host:options.settingsHost??host,chemistryHost:host,chemistryAnchor:history});
  refresh();
  return Object.freeze({refresh,status,draw:drawSample,selectSample:id=>{
   if(!records.some(sample=>sample.id===id))return false;
   selectedId=id;message("");refresh();return true;
  }});
 }

 function mountSettings({host,chemistryHost,chemistryAnchor,getState,send,canSend,language}){
  const model=root.SimtactMetabolism;
  if(!model)return null;
  const t=key=>translate(language,key);
  const details=section(t("settings"));details.classList.add("dr-settings");
  const form=node("form","dr-fields");
  const chemistry=section(t("chemistrySettings"));chemistry.id="rmBloodChemistry";
  const chemistryForm=node("form","dr-fields");
  const definitions={
   hemoglobin:{label:t("hb")+" (g/dL)"},metabolicDemand:{label:t("demand")},
   extractionLimit:{label:t("extraction"),scale:100},frc:{label:t("frc")},
   clearance:{label:t("clearance"),scale:100},apneicFio2:{label:t("apneicFio2"),scale:100,range:[0.21,1],value:0.21}
  };
  const initialDefinitions={paco2:{label:t("pCO2Initial")},bicarbonate:{label:t("hco3Initial")},lactate:{label:t("lactateInitial")}};
  const chemistryDefinitions=Object.fromEntries(Object.entries(model.bloodChemistryLimits??{}).map(([key,range])=>
   [key,{label:`${t(analyses[key].label)} (${analyses[key].unit})`,range,value:model.bloodChemistryDefaults[key]}]));
  const chemistryKeys=Object.keys(chemistryDefinitions);
  const initialKeys=Object.keys(initialDefinitions);
  const acidBaseKeys=["paco2","bicarbonate"];
  const allDefinitions={...definitions,...initialDefinitions,...chemistryDefinitions};
  const dirty=new Set(), inputs={};
  const acidBasePresets={normal:[null,model.defaultSettings.bicarbonate],hypercapnia:[60,32],metabolicAcidosis:[40,16],mixed:[60,16]};
  const preset=node("select");preset.id="rmMetabolicPreset";
  for(const key of [...Object.keys(acidBasePresets),"custom"])option(preset,key,t(key));
  preset.options[preset.options.length-1].disabled=true;
  const discrete=node("label","dr-checkbox");
  const airway=node("input");airway.type="checkbox";airway.id="rmMetabolicAirway";
  discrete.append(airway,t("airwayObstructed"));
  const areaForInitial=node("div","dr-settings-initial dr-fields");
  areaForInitial.append(selectField(t("phPreset"),preset));
  const feedback=node("p","note");feedback.hidden=true;feedback.setAttribute("role","status");
  const chemistryFeedback=node("p","note");chemistryFeedback.hidden=true;chemistryFeedback.setAttribute("role","status");
  for(const [key,def] of Object.entries(allDefinitions)){
   const factor=def.scale??1, range=def.range??model.limits[key];
   const input=node("input");input.type="number";input.step="any";input.inputMode="decimal";input.required=key!=="paco2";
   input.id="rmMetabolic-"+key;
   [input.min,input.max]=range.map(value=>value*factor);
   const area=initialKeys.includes(key)?areaForInitial:chemistryKeys.includes(key)?chemistryForm:form;
   area.append(selectField(def.label,input));inputs[key]=input;
   input.oninput=()=>{
    if(key==="paco2")exactCO2=undefined;
    dirty.add(key);
    if(acidBaseKeys.includes(key))selectPreset();
    updateControls();
   };
  }
  form.append(discrete,areaForInitial);
  const save=button(t("saveSettings"));save.type="submit";save.id="rmSaveMetabolism";
  form.append(save,feedback);details.append(form);host.append(details);
  const saveChemistry=button(t("saveChemistry"));saveChemistry.type="submit";saveChemistry.id="rmSaveBloodChemistry";
  chemistryForm.append(saveChemistry,chemistryFeedback);
  chemistry.append(node("p","note dr-fields-help",t("chemistryHint")),chemistryForm);
  chemistryHost.insertBefore(chemistry,chemistryAnchor);
  let pending=null,liveState=getState()||{},online=canSend();
  const notice=(output,value)=>{output.textContent=value;output.hidden=!value;};
  // Keep the unrounded input while changing the display unit or selecting a preset.
  let fieldUnit="mmHg",exactCO2;
  const read=(key,input)=>input.value===""?null:key==="paco2"&&exactCO2!==undefined?exactCO2:
   key==="paco2"?Math.min(model.limits.paco2[1],Math.max(model.limits.paco2[0],input.valueAsNumber/(initialDefinitions.paco2.scale??1))):
   Number((input.valueAsNumber/(allDefinitions[key].scale??1)).toPrecision(12));
  function writeCO2(value){
   exactCO2=value;
   inputs.paco2.value=value==null?"":Number(pressureValue(value,fieldUnit).toFixed(3));
  }
  function syncPressure(){
   if(fieldUnit===preferred)return;
   const input=inputs.paco2,stored=read("paco2",input);
   fieldUnit=preferred;
   initialDefinitions.paco2.scale=pressureValue(1,fieldUnit);
   input.parentElement.firstChild.textContent=t("pCO2Initial").replace("mmHg",fieldUnit);
   [input.min,input.max]=model.limits.paco2.map(value=>Number(pressureValue(value,fieldUnit).toFixed(3)));
   writeCO2(stored);
  }
  function selectPreset(){
   const values=acidBaseKeys.map(key=>read(key,inputs[key]));
   preset.value=Object.entries(acidBasePresets).find(([,candidate])=>candidate.every((value,i)=>value===values[i]))?.[0]??"custom";
  }
  function updateControls(){
   const available=liveState.pz==="ADULTO"&&!liveState.caseId;
   const chemistryAvailable=chemistryKeys.length>0&&liveState.pz==="ADULTO"&&
    (!liveState.caseId||liveState.scenario?.caseId===liveState.caseId);
   const initialLocked=activeMetabolism(liveState);
   details.hidden=!available;
   chemistry.hidden=!chemistryAvailable;
   areaForInitial.hidden=initialLocked;
   save.disabled=!available||!online||!!pending||![...dirty].some(key=>!chemistryKeys.includes(key));
   saveChemistry.disabled=!chemistryAvailable||!online||!!pending||!chemistryKeys.some(key=>dirty.has(key));
   for(const [key,input] of Object.entries(inputs)){
    const editable=chemistryKeys.includes(key)?chemistryAvailable:available&&!(initialLocked&&initialKeys.includes(key));
    input.disabled=!editable||!online||!!pending;
   }
   airway.disabled=!available||!online||!!pending;
   preset.disabled=!available||!online||!!pending||initialLocked;
  }
  preset.onchange=()=>{
   const picked=acidBasePresets[preset.value];
   if(!picked)return;
   acidBaseKeys.forEach((key,i)=>{if(key==="paco2")writeCO2(picked[i]);else inputs[key].value=picked[i]??"";dirty.add(key);});
   updateControls();
  };
  airway.onchange=()=>{dirty.add("airwayObstructed");updateControls();};
  function submit(event,group,output){
   event.preventDefault();
   if(!online||pending||!event.currentTarget.checkValidity())return;
   const keys=[...dirty].filter(key=>chemistryKeys.includes(key)===group);
   if(!keys.length)return;
   const settings=Object.fromEntries(keys.map(key=>[key,key==="airwayObstructed"?airway.checked:read(key,inputs[key])]));
   if(!send("metabolism",{settings})){notice(output,t("settingsOffline"));return;}
   pending={keys,output};notice(output,"");updateControls();
  }
  form.onsubmit=event=>submit(event,false,feedback);
  chemistryForm.onsubmit=event=>submit(event,true,chemistryFeedback);
  function refresh(state,connected){
   const changedPatient=state.caseId!==liveState.caseId||state.scenario?.generation!==liveState.scenario?.generation;
   liveState=state;online=connected;
   if(changedPatient){
    dirty.clear();
    notice(feedback,"");notice(chemistryFeedback,"");
   }
   if(!online&&pending){
    notice(pending.output,t("settingsOffline"));
    pending=null;
   }
   if(activeMetabolism(state))initialKeys.forEach(key=>dirty.delete(key));
   syncPressure();
   const canonical=state.metabolismSettings??{};
   for(const [key,input] of Object.entries(inputs)){
    if(!changedPatient&&(dirty.has(key)||document.activeElement===input))continue;
    const def=allDefinitions[key];
    const stored=Object.hasOwn(canonical,key)?canonical[key]:def.value??model.defaultSettings[key];
    if(key==="paco2"){writeCO2(stored);continue;}
    const value=stored===null?"":String(Number((stored*(def.scale??1)).toPrecision(12)));
    if(input.value!==value)input.value=value;
   }
   if(!dirty.has("airwayObstructed"))airway.checked=canonical.airwayObstructed===true;
   selectPreset();updateControls();
  }
  function status(reply,accepted){
   if(!pending||(reply?.type&&reply.type!=="metabolism"))return false;
   const {keys,output}=pending;pending=null;
   if(accepted)for(const key of keys)dirty.delete(key);
   notice(output,t(accepted?"settingsSaved":"settingsFailed"));refresh(getState()||{},canSend());
   return true;
  }
  return {refresh,status};
 }

 root.SimtactDiagnosticReports=Object.freeze({pressureUnit,pressureValue,pressureSwitch,pressureSystem,usesKPa,cleanPublication,orderSamples,modelRows,render,mount});
})(globalThis);
