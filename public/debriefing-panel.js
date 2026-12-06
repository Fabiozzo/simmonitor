/* Instructor-only session history. The Worker owns all recorded times and events. */
(function(root){
 "use strict";
 const words={
  debrief:["Debriefing","Debriefing","Débriefing","Debriefing"],
  exercise:["Esecuzione","Durchlauf","Exercice","Run"],
  free:["Sessione libera","Freie Sitzung","Session libre","Free session"],
  mode:["Modalità","Modus","Mode","Mode"],
  legacy:["Tradizionale","Traditionell","Traditionnel","Traditional"],
  traditional:["Tradizionale","Traditionell","Traditionnel","Traditional"],
  dynamic:["Dinamica","Dynamisch","Dynamique","Dynamic"],
  hybrid:["Ibrida","Hybrid","Hybride","Hybrid"],
  manual:["Manuale","Manuell","Manuel","Manual"],
  active:["In corso","Aktiv","En cours","In progress"],
  finished:["Conclusa","Beendet","Terminée","Finished"],
  offline:["Riconnetti la regia per aggiornare la cronologia.","Regie verbinden, um den Verlauf zu aktualisieren.","Reconnectez la régie pour actualiser l’historique.","Reconnect the instructor console to refresh the history."],
  loading:["Caricamento della cronologia…","Verlauf wird geladen…","Chargement de l’historique…","Loading session history…"],
  empty:["La sessione non contiene ancora esercitazioni registrate.","Für diese Sitzung sind noch keine Durchläufe erfasst.","Aucun exercice enregistré dans cette session.","This session has no recorded runs yet."],
  refresh:["Aggiorna","Aktualisieren","Actualiser","Refresh"],
  duration:["Durata reale","Reale Dauer","Durée réelle","Wall-clock duration"],
  sim:["Tempo simulato","Simulationszeit","Temps simulé","Simulated time"],
  events:["Eventi","Ereignisse","Événements","Events"],
  training:["Documentazione di simulazione didattica","Dokumentation einer Trainingssimulation","Documentation de simulation pédagogique","Training simulation record"],
  timeline:["Cronologia","Chronologie","Chronologie","Timeline"],
  trends:["Trend campionati","Erfasste Trends","Tendances échantillonnées","Sampled trends"],
  noTrend:["Nessun campione per il parametro selezionato.","Keine Messpunkte für den ausgewählten Parameter.","Aucun échantillon pour ce paramètre.","No samples for the selected parameter."],
  context:["Contesto","Kontext","Contexte","Context"],
  chooseEvent:["Seleziona un evento o sposta il cursore.","Wähle ein Ereignis oder bewege den Zeitregler.","Sélectionnez un événement ou déplacez le curseur.","Select an event or move the time cursor."],
  noContext:["Nessun campione vicino a questo momento.","Keine Messpunkte in zeitlicher Nähe.","Aucun échantillon à proximité de cet instant.","No samples near this time."],
  missingValues:["Segnali non disponibili in questo campione.","In dieser Stichprobe liegen keine Signale vor.","Signaux indisponibles dans cet échantillon.","Signals unavailable in this sample."],
  category:["Categoria","Kategorie","Catégorie","Category"],
  all:["Tutte","Alle","Toutes","All"],
  search:["Cerca negli eventi","Ereignisse durchsuchen","Rechercher dans les événements","Search events"],
  noEvents:["Nessun evento corrispondente.","Keine passenden Ereignisse.","Aucun événement correspondant.","No matching events."],
  cursor:["Cursore del tempo reale","Zeitregler für die reale Zeit","Curseur du temps réel","Wall-clock time cursor"],
  parameter:["Parametro","Parameter","Paramètre","Parameter"],
  canonical:["Fisiologia canonica","Kanonische Physiologie","Physiologie canonique","Canonical physiology"],
  projection:["Override temporaneo","Temporäre Vorgabe","Valeur temporaire","Temporary override"],
  device:["Misure visualizzate dal dispositivo","Am Gerät angezeigte Messwerte","Mesures affichées par le dispositif","Device-displayed measurements"],
  monitor:["Monitor","Monitor","Moniteur","Monitor"],
  stream:["Serie","Reihe","Série","Series"],
  noDevice:["Nessun dispositivo campionato","Kein Gerät erfasst","Aucun dispositif échantillonné","No sampled device"],
  chartNote:["I punti indicano campioni registrati. I marcatori indicano gli eventi della cronologia.","Punkte zeigen erfasste Messwerte. Markierungen zeigen Ereignisse der Chronologie.","Les points représentent les échantillons enregistrés. Les marqueurs indiquent les événements de la chronologie.","Points show recorded samples. Markers show timeline events."],
  diagnostic:["EGA e reperti pubblicati","BGA und veröffentlichte Befunde","Gaz du sang et examens publiés","Blood gases and published findings"],
  noDiagnostic:["Nessun reperto o referto registrato.","Keine Befunde erfasst.","Aucun examen ou compte rendu enregistré.","No findings or reports recorded."],
  bloodGas:["Emogasanalisi","Blutgasanalyse","Gazométrie","Blood gas"],
  finding:["Reperto del caso","Fallbefund","Examen du cas","Case finding"],
  unavailable:["Reperto non disponibile.","Befund nicht verfügbar.","Examen indisponible.","Finding unavailable."],
  openFinding:["Apri il reperto","Befund öffnen","Ouvrir l’examen","Open finding"],
  quick:["Annota CRM","CRM notieren","Noter en CRM","Add CRM note"],
  observations:["Osservazioni CRM","CRM-Beobachtungen","Observations CRM","CRM observations"],
  note:["Osservazione","Beobachtung","Observation","Observation"],
  tone:["Classificazione","Einordnung","Classification","Classification"],
  noTone:["Facoltativa","Optional","Facultative","Optional"],
  positive:["Punto positivo","Positiver Punkt","Point positif","Positive point"],
  discussion:["Punto da discutere","Diskussionspunkt","Point à discuter","Discussion point"],
  neutral:["Neutra","Neutral","Neutre","Neutral"],
  observedAt:["Momento osservato","Beobachtungszeit","Moment observé","Observed at"],
  recordedAt:["Registrato","Erfasst","Enregistré","Recorded"],
  useCursor:["Usa il momento del cursore","Zeitreglerposition nutzen","Utiliser le moment du curseur","Use the cursor time"],
  privacy:["Annotazioni riservate alla regia. Usa solo dati sintetici.","Notizen nur für die Regie. Verwende nur synthetische Daten.","Notes réservées à la régie. Utilisez uniquement des données synthétiques.","Instructor-only notes. Use synthetic data only."],
  save:["Salva","Speichern","Enregistrer","Save"],
  saved:["Salvato.","Gespeichert.","Enregistré.","Saved."],
  rejected:["Modifica respinta. Verifica la connessione e l’esecuzione selezionata.","Änderung abgelehnt. Prüfe Verbindung und gewählten Durchlauf.","Modification refusée. Vérifiez la connexion et l’exercice sélectionné.","Change rejected. Check the connection and selected run."],
  conclusion:["Note conclusive","Abschlussnotizen","Notes de conclusion","Concluding notes"],
  export:["Esporta","Exportieren","Exporter","Export"],
  csv:["Eventi CSV","Ereignisse CSV","Événements CSV","Events CSV"],
  print:["Stampa","Drucken","Imprimer","Print"],
  remove:["Elimina esecuzione","Durchlauf löschen","Supprimer l’exercice","Delete run"],
  finish:["Concludi esecuzione","Durchlauf abschliessen","Terminer l’exercice","Finish run"],
  removeConfirm:["Eliminare definitivamente la cronologia di questa esecuzione?","Den Verlauf dieses Durchlaufs endgültig löschen?","Supprimer définitivement l’historique de cet exercice ?","Permanently delete this run’s history?"],
  droppedEvents:["Eventi rimossi","Entfernte Ereignisse","Événements supprimés","Events removed"],
  droppedPriority:["Eventi prioritari rimossi","Entfernte prioritäre Ereignisse","Événements prioritaires supprimés","Priority events removed"],
  droppedTrend:["Campioni rimossi","Entfernte Messpunkte","Échantillons supprimés","Samples removed"],
  foldedAnchors:["Campioni d’intervento compattati","Zusammengefasste Messpunkte bei Interventionen","Échantillons autour des interventions condensés","Intervention samples compacted"],
  foldedBoundaries:["Cambi di disponibilità compattati","Zusammengefasste Signalwechsel","Changements de disponibilité condensés","Availability transitions compacted"],
  legacyLoss:["La versione precedente non classificava le perdite.","Die Vorversion hat Verluste nicht klassifiziert.","La version précédente ne classait pas les pertes.","The earlier version did not classify losses."],
  repeated:["Ripetizioni raggruppate","Gruppierte Wiederholungen","Répétitions regroupées","Grouped repeats"],
  firstOccurrence:["Prima occorrenza","Erstes Auftreten","Première occurrence","First occurrence"],
  sampleCadence:["Campioni originali ogni 5 s dal modello e ogni 10 s dai monitor, quando disponibili.","Originalmesspunkte alle 5 s vom Modell und alle 10 s vom Monitor, soweit verfügbar.","Échantillons d’origine toutes les 5 s pour le modèle et 10 s pour les moniteurs, si disponibles.","Original samples every 5 s from the model and every 10 s from monitors, when available."],
  archivedRanges:["I cerchi vuoti indicano gli estremi registrati in finestre di","Leere Kreise markieren erfasste Extremwerte in Fenstern von","Les cercles vides indiquent les extrêmes relevés par fenêtres de","Hollow circles mark recorded extrema in windows of"],
  archivedWindow:["Finestra storica","Historisches Zeitfenster","Fenêtre historique","Historical window"],
  unavailableSamples:["Misure mancanti registrate","Erfasste fehlende Messwerte","Mesures manquantes enregistrées","Unavailable readings recorded"],
  modelled:["Contatori del modello di simulazione","Zähler aus dem Simulationsmodell","Compteurs du modèle de simulation","Simulation model counters"],
  intervention:["Intervento","Massnahme","Intervention","Intervention"],
  explanations:["Provenienza e dettagli","Herkunft und Details","Provenance et détails","Source and details"],
  role:["Ruolo","Rolle","Rôle","Role"],
  source:["Sorgente","Quelle","Source","Source"],
  accepted:["Comando accettato","Befehl angenommen","Commande acceptée","Accepted command"],
  observed:["Evento osservato","Beobachtetes Ereignis","Événement observé","Observed event"],
  physiology:["Variazione simulata","Simulierte Veränderung","Variation simulée","Simulated change"],
  manualNote:["Annotazione della regia","Notiz der Regie","Annotation de la régie","Instructor annotation"],
  regia:["Regia","Regie","Régie","Instructor"],
  observer:["Observer","Observer","Observateur","Observer"],
  logbook:["Registro osservazioni","Beobachtungsprotokoll","Journal d’observation","Observation log"],
  observation:["Evento osservato","Beobachtetes Ereignis","Événement observé","Observed event"],
  correction:["Correzione","Korrektur","Correction","Correction"],
  link:["Collegamento","Verknüpfung","Rapprochement","Link"],
  unlinked:["Collegamento rimosso","Verknüpfung aufgehoben","Rapprochement supprimé","Link removed"],
  matched:["Osservazione collegata","Verknüpfte Beobachtung","Observation rapprochée","Linked observation"],
  original:["Registrazione originale","Ursprünglicher Eintrag","Saisie d’origine","Original entry"],
  audit:["Cronologia delle correzioni","Korrekturverlauf","Historique des corrections","Revision history"],
  vent:["Ventilatore","Beatmungsgerät","Ventilateur","Ventilator"],
  screen:["Schermo partecipanti","Teilnehmerbildschirm","Écran des participants","Participant screen"],
  system:["Sistema","System","Système","System"],
  scenario:["Scenario","Szenario","Scénario","Scenario"],
  therapy:["Terapie","Therapien","Thérapies","Therapies"],
  respiration:["Respirazione","Atmung","Respiration","Breathing"],
  resuscitation:["Rianimazione","Reanimation","Réanimation","Resuscitation"],
  disease:["Patologia","Erkrankung","Pathologie","Disease"],
  diagnostics:["Diagnostica","Diagnostik","Diagnostic","Diagnostics"],
  vitals:["Vitali","Vitalwerte","Constantes","Vital signs"],
  devices:["Dispositivi e connessioni","Geräte und Verbindungen","Dispositifs et connexions","Devices and connections"],
  alarms:["Allarmi","Alarme","Alarmes","Alarms"],
  crm:["CRM","CRM","CRM","CRM"],
  "leadership":["Leadership","Führung","Leadership","Leadership"],
  "communication":["Comunicazione","Kommunikation","Communication","Communication"],
  "closed-loop":["Comunicazione a circuito chiuso","Closed-Loop-Kommunikation","Communication en boucle fermée","Closed-loop communication"],
  "task-distribution":["Distribuzione dei compiti","Aufgabenverteilung","Répartition des tâches","Task distribution"],
  "situational-awareness":["Consapevolezza della situazione","Situationsbewusstsein","Conscience de la situation","Situational awareness"],
  "decision-making":["Processo decisionale","Entscheidungsfindung","Prise de décision","Decision-making"],
  "resource-use":["Uso delle risorse","Einsatz der Ressourcen","Utilisation des ressources","Resource use"],
  "safety":["Sicurezza","Sicherheit","Sécurité","Safety"],
  arrestDuration:["Durata dell’arresto","Stillstandsdauer","Durée de l’arrêt","Arrest duration"],
  noFlow:["No-flow","No-Flow","No-flow","No-flow"],
  lowFlow:["Low-flow","Low-Flow","Low-flow","Low-flow"],
  fraction:["Frazione di compressione","Kompressionsanteil","Fraction de compression","Compression fraction"],
  interruptions:["Interruzioni","Unterbrechungen","Interruptions","Interruptions"],
  acceptedShocks:["Shock confermati dalla regia","Von der Regie bestätigte Schocks","Chocs confirmés par la régie","Instructor-confirmed shocks"],
  observedShocks:["Shock osservati dal dispositivo","Am Gerät beobachtete Schocks","Chocs observés sur le dispositif","Device-observed shocks"],
  timeToRosc:["Tempo al ROSC","Zeit bis ROSC","Délai avant ROSC","Time to ROSC"],
  intervals:["Intervalli tra somministrazioni","Intervalle zwischen Gaben","Intervalles entre administrations","Administration intervals"],
  provenance:["Le azioni di regia e gli eventi osservati hanno provenienze distinte.","Regieaktionen und beobachtete Ereignisse haben unterschiedliche Quellen.","Les actions de la régie et les événements observés ont des sources distinctes.","Instructor actions and observed events have distinct sources."],
  dose:["Dose","Dosis","Dose","Dose"],
  route:["Via","Applikationsweg","Voie","Route"],
  drug:["Farmaco o fluido","Medikament oder Flüssigkeit","Médicament ou soluté","Drug or fluid"],
  phase:["Fase","Phase","Phase","Phase"],
  rhythm:["Ritmo","Rhythmus","Rythme","Rhythm"],
  electrical:["Esito elettrico","Elektrisches Ergebnis","Résultat électrique","Electrical result"],
  mechanical:["Esito meccanico","Mechanisches Ergebnis","Résultat mécanique","Mechanical result"],
  compressionFlow:["Flusso da compressioni","Kompressionsfluss","Débit des compressions","Compression-generated flow"],
  spontaneousFlow:["Flusso spontaneo","Spontanfluss","Débit spontané","Spontaneous flow"],
  controls:["Impostazioni","Einstellungen","Paramètres","Settings"],
  audience:["Destinatario","Empfänger","Destinataire","Audience"],
  alertsEntered:["Allarmi attivati","Ausgelöste Alarme","Alarmes déclenchées","Alarms raised"],
  alertsCleared:["Allarmi rientrati","Zurückgesetzte Alarme","Alarmes résolues","Alarms cleared"],
  capture:["Cattura","Capture","Capture","Capture"],
  profile:["Profilo","Profil","Profil","Profile"],
  remaining:["Frazione residua","Restanteil","Fraction résiduelle","Remaining fraction"],
  action:["Azione","Aktion","Action","Action"],
  reason:["Motivo","Grund","Motif","Reason"],
  energyJ:["Energia (J)","Energie (J)","Énergie (J)","Energy (J)"],
  sync:["Sincronizzato","Synchronisiert","Synchronisé","Synchronized"],
  result:["Esito","Ergebnis","Résultat","Result"],
  phaseChange:["Transizione","Übergang","Transition","Transition"],
  modeCode:["Modalità","Modus","Mode","Mode"],
  weight:["Peso usato (kg)","Verwendetes Gewicht (kg)","Poids utilisé (kg)","Weight used (kg)"],
  simulatedDose:["Quantità canonica","Kanonische Menge","Quantité canonique","Canonical amount"],
  intervalRate:["Frequenza","Frequenz","Fréquence","Rate"],
  spontaneous:["Spontaneo","Spontan","Spontané","Spontaneous"],
  mechanicalSupport:["Ventilazione dal dispositivo","Beatmung durch das Gerät","Ventilation par le dispositif","Ventilator support"],
  backupBreathing:["Ventilazione manuale","Manuelle Beatmung","Ventilation manuelle","Manual ventilation"],
  apnea:["Apnea","Apnoe","Apnée","Apnea"],
  none:["Assente","Keine","Absente","None"],
  residual:["Residua","Restfluss","Résiduelle","Residual"],
  from:["Prima","Vorher","Avant","Before"],
  to:["Dopo","Nachher","Après","After"],
  initialTherapy:["Terapia iniziale del caso","Ausgangstherapie des Falls","Traitement initial du cas","Authored initial therapy"],
  caseSource:["Impostazioni del caso","Falleinstellungen","Paramètres du cas","Authored case settings"],
  observationTimeError:["Scegli un momento compreso nell’esecuzione.","Wähle einen Zeitpunkt innerhalb des Durchlaufs.","Choisissez un moment compris dans l’exercice.","Choose a time within the run."],
  yes:["Sì","Ja","Oui","Yes"],
  no:["No","Nein","Non","No"]
 };
 const verbs={
  'scenario:start':["Avvio","Start","Démarrage","Started"],
  'scenario:phase':["Cambio fase","Phasenwechsel","Changement de phase","Phase changed"],
  'scenario:repeat':["Ripetizione fase","Phase wiederholt","Phase répétée","Phase repeated"],
  'scenario:pause':["Pausa","Pause","Pause","Paused"],
  'scenario:resume':["Ripresa","Fortsetzung","Reprise","Resumed"],
  'scenario:manual':["Controllo manuale","Manuelle Steuerung","Contrôle manuel","Manual control"],
  'scenario:restart':["Riavvio","Neustart","Redémarrage","Restarted"],
  'scenario:end':["Conclusione","Abschluss","Conclusion","Ended"],
  'scenario:override':["Vitali temporanei","Temporäre Vitalwerte","Constantes temporaires","Temporary vital values"],
  'scenario:override-expired':["Fine override temporaneo","Ende der temporären Vorgabe","Fin des valeurs temporaires","Temporary override ended"],
  'resuscitation:arrest':["Arresto","Kreislaufstillstand","Arrêt circulatoire","Cardiac arrest"],
  'resuscitation:cpr':["Compressioni","Kompressionen","Compressions","Compressions"],
  'resuscitation:stop-cpr':["Interruzione delle compressioni","Kompressionspause","Interruption des compressions","Compressions stopped"],
  'resuscitation:shock':["Defibrillazione","Defibrillation","Défibrillation","Defibrillation"],
  'resuscitation:pace':["Pacing","Stimulation","Stimulation","Pacing"],
  'resuscitation:rosc':["ROSC","ROSC","ROSC","ROSC"],
  'resuscitation:settings':["Impostazioni RCP","HLW-Einstellungen","Paramètres RCP","CPR settings"],
  'resuscitation:analysis':["Analisi del ritmo","Rhythmusanalyse","Analyse du rythme","Rhythm analysis"],
  'resuscitation:pause':["Rianimazione in pausa","Reanimation pausiert","Réanimation en pause","Resuscitation paused"],
  'resuscitation:resume':["Rianimazione ripresa","Reanimation fortgesetzt","Réanimation reprise","Resuscitation resumed"],
  'therapy:dose':["Somministrazione","Verabreichung","Administration","Administration"],
  'therapy:start':["Avvio infusione","Infusion gestartet","Début de perfusion","Infusion started"],
  'therapy:rate':["Velocità di infusione","Infusionsrate","Débit de perfusion","Infusion rate"],
  'therapy:stop':["Fine infusione","Infusion beendet","Fin de perfusion","Infusion stopped"],
  'therapy:clear':["Azzeramento terapie","Therapien zurückgesetzt","Réinitialisation des thérapies","Therapies cleared"],
  'therapy:weight':["Peso impostato","Gewicht eingestellt","Poids défini","Weight set"],
  'diagnostics:sample':["Prelievo EGA","BGA entnommen","Prélèvement de gaz du sang","Blood gas sampled"],
  'diagnostics:ready':["EGA disponibile","BGA verfügbar","Gaz du sang disponibles","Blood gas ready"],
  'diagnostics:publish':["Referto pubblicato","Befund veröffentlicht","Compte rendu publié","Report published"],
  'diagnostics:show':["Reperto mostrato","Befund angezeigt","Examen affiché","Finding shown"],
  'diagnostics:hide':["Reperto ritirato","Befund ausgeblendet","Examen masqué","Finding hidden"],
  'diagnostics:supplement':["Referto integrato","Befund ergänzt","Compte rendu complété","Report supplemented"],
  'disease:start':["Patologia avviata","Erkrankung gestartet","Pathologie activée","Disease started"],
  'disease:control':["Causa controllata","Ursache kontrolliert","Cause contrôlée","Cause controlled"],
  'disease:relieve':["Ostruzione ridotta","Obstruktion gelindert","Obstruction levée","Obstruction relieved"],
  'disease:clear':["Patologia rimossa","Erkrankung entfernt","Pathologie retirée","Disease cleared"],
  'disease:replace-disease':["Profilo patologico sostituito","Erkrankungsprofil gewechselt","Profil pathologique remplacé","Disease profile replaced"],
  'devices:connected':["Connessione","Verbunden","Connexion","Connected"],
  'devices:disconnected':["Disconnessione","Getrennt","Déconnexion","Disconnected"],
  'alarms:transition':["Stato degli allarmi","Alarmstatus","État des alarmes","Alarm state"],
  'vitals:manual':["Vitali impostati manualmente","Vitalwerte manuell eingestellt","Constantes réglées manuellement","Manual vital settings"],
  'vitals:override-start':["Vitali temporanei","Temporäre Vitalwerte","Constantes temporaires","Temporary vital values"],
  'vitals:override-end':["Fine override temporaneo","Ende der temporären Vorgabe","Fin des valeurs temporaires","Temporary override ended"],
  'respiration:ventilator':["Impostazioni del ventilatore","Beatmungsgeräteeinstellungen","Réglages du ventilateur","Ventilator settings"],
  'respiration:airway':["Supporto respiratorio","Atemunterstützung","Assistance respiratoire","Breathing support"],
  'respiration:source':["Cambio della ventilazione","Wechsel der Beatmung","Changement de ventilation","Ventilation changed"],
  'respiration:capnography':["Capnografia","Kapnographie","Capnographie","Capnography"],
  'physiology:circulation':["Cambio della perfusione","Wechsel der Perfusion","Changement de perfusion","Perfusion changed"],
  'physiology:start':["Fisiologia attivata","Physiologie aktiviert","Physiologie activée","Physiology started"],
  'physiology:resume':["Fisiologia ripresa","Physiologie fortgesetzt","Physiologie reprise","Physiology resumed"],
  'physiology:settings':["Impostazioni fisiologiche","Physiologieeinstellungen","Paramètres physiologiques","Physiology settings"]
 };
 const metrics={hr:["FC","HF","FC","HR","/min"],sys:["PAS","SBD","PAS","SBP","mmHg"],
  dia:["PAD","DBD","PAD","DBP","mmHg"],map:["PAM","MAD","PAM","MAP","mmHg"],spo2:["SpO₂","SpO₂","SpO₂","SpO₂","%"],
  rr:["FR","AF","FR","RR","/min"],etco2:["EtCO₂","EtCO₂","EtCO₂","EtCO₂","mmHg"],temp:["Temperatura","Temperatur","Température","Temperature","°C"],
  co:["Portata cardiaca","Herzzeitvolumen","Débit cardiaque","Cardiac output","L/min"],perfusion:["Perfusione","Perfusion","Perfusion","Perfusion","L/min"],
  paco2:["PaCO₂","PaCO₂","PaCO₂","PaCO₂","mmHg"],pao2:["PaO₂","PaO₂","PaO₂","PaO₂","mmHg"],
  lactate:["Lattato","Laktat","Lactate","Lactate","mmol/L"],ph:["pH","pH","pH","pH",""]};
 const drugs={
  epinephrine:["Adrenalina","Adrenalin","Adrénaline","Epinephrine"],norepinephrine:["Noradrenalina","Noradrenalin","Noradrénaline","Norepinephrine"],
  dobutamine:["Dobutamina","Dobutamin","Dobutamine","Dobutamine"],atropine:["Atropina","Atropin","Atropine","Atropine"],
  amiodarone:["Amiodarone","Amiodaron","Amiodarone","Amiodarone"],adenosine:["Adenosina","Adenosin","Adénosine","Adenosine"],
  crystalloid:["Cristalloidi","Kristalloide","Cristalloïdes","Crystalloids"],ketamine:["Ketamina","Ketamin","Kétamine","Ketamine"],
  etomidate:["Etomidato","Etomidat","Étomidate","Etomidate"],fentanyl:["Fentanil","Fentanyl","Fentanyl","Fentanyl"],
  rocuronium:["Rocuronio","Rocuronium","Rocuronium","Rocuronium"],succinylcholine:["Succinilcolina","Succinylcholin","Succinylcholine","Succinylcholine"],
  naloxone:["Naloxone","Naloxon","Naloxone","Naloxone"]
 };
 const settingsLabels={mode:"modeCode",fio2:"FiO₂",peep:"PEEP (cmH₂O)",f:"intervalRate",vt:"VT (mL)",dpc:"ΔPC (cmH₂O)",
  ps:"PS (cmH₂O)",ti:"Ti (s)",te:"Te (s)",ie:"I:E",pHi:"P.high (cmH₂O)",plim:"P.limit (cmH₂O)",rate:"intervalRate"};
 const crm=["leadership","communication","closed-loop","task-distribution","situational-awareness","decision-making","resource-use","safety"];
 const palette={canonical:"#4bd5bd",projection:"#eec475",device:"#92b9ff"};
 const sampleAgeMs={canonical:30_000,projection:10_000,device:20_000};
 const languageIndex={it:0,de:1,fr:2,en:3};
 const scalar=value=>typeof value==="boolean"||typeof value==="string"||Number.isFinite(value);
 const by=id=>document.getElementById(id);
 function node(tag,className,text){
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(text!==undefined)element.textContent=text;
  return element;
 }
 function button(id,text,action){
  const element=node("button","btn",text);
  element.type="button";
  if(id)element.id=id;
  element.onclick=action;
  return element;
 }
 function select(id,options){
  const element=node("select");element.id=id;
  options.forEach(([key,label])=>{const option=node("option","",label);option.value=key;element.append(option);});
  return element;
 }
 function field(label,element){
  const wrapper=node("label","deb-field",label);wrapper.append(element);return wrapper;
 }
 function box(title,cls=""){
  const section=node("section","deb-card "+cls);section.append(node("h3","",title));return section;
 }
 function listEntry(list,key,value){
  const group=node("div");group.append(node("dt","",key),node("dd","",value));list.append(group);
 }
 function date(value){return Number.isSafeInteger(value)&&value>=0&&value<=8.64e15;}
 function seconds(value){
  const whole=Math.floor(Math.max(0,value));
  const parts=[Math.floor(whole/3600),Math.floor(whole/60)%60,whole%60];
  return parts.slice(parts[0]?0:1).map(unit=>String(unit).padStart(2,"0")).join(":");
 }
 function download(filename,value,type){
  const url=URL.createObjectURL(new Blob([value],{type}));
  const link=node("a");link.href=url;link.download=filename;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 }

 function observationComposer(prefix,retro,t){
  const form=node("form","deb-note-form");
  const crmCategory=select(prefix+"Category",crm.map(key=>[key,t(key)]));
  crmCategory.value="communication";
  const tone=select(prefix+"Tone",[["",t("noTone")],...["positive","discussion","neutral"].map(key=>[key,t(key)])]);
  const input=node("textarea");input.id=prefix+"Text";input.rows=2;input.required=true;input.maxLength=280;
  const settings=node("div","deb-controls");settings.append(field(t("category"),crmCategory),field(t("tone"),tone));
  const save=button(prefix+"Save",t("save"));save.type="submit";
  const feedback=node("p","note");feedback.setAttribute("role","status");
  form.append(settings,field(t("note"),input));
  const useTime=node("input");useTime.type="checkbox";useTime.id=prefix+"ObservedAt";useTime.checked=false;
  const stamp=node("output","deb-observed-at");
  if(retro){
   const check=node("label","deb-note-check");check.append(useTime,document.createTextNode(t("useCursor")),stamp);
   form.append(check);
  }
  form.append(node("p","note",t("privacy")),save,feedback);
  return {form,save,input,feedback,stamp,useTime,crmCategory,tone};
 }
 function mount({host,tab,quickHost,language,session,send,canSend,getSocket,getState,getMedia,renderMedia,loadMedia,notify}){
  const core=root.SimtactEvents;
  if(!host||!quickHost||!core)return null;
  const locale={it:"it-CH",de:"de-CH",fr:"fr-CH",en:"en-GB"}[language]??"it-CH";
  const index=languageIndex[language]??0;
  const t=key=>words[key]?.[index];
  const tr=(...labels)=>labels[index];
  if(tab)tab.textContent=t("debrief");
  const number=Intl.NumberFormat(locale,{maximumFractionDigits:2});
  const calendar=Intl.DateTimeFormat(locale,{dateStyle:"short",timeStyle:"short"});
  const metricLabel=key=>metrics[key][index]+(metrics[key][4]?" · "+metrics[key][4]:"");
  const drugName=key=>drugs[key]?.[index]??(typeof key==="string"?key.charAt(0).toUpperCase()+key.slice(1):"");
  function formatEvent(event){
   if(event.category==="logbook"){
    const description=root.SimtactLogbook?.describe(event,language);
    if(event.type==="observation")return description||t("observation");
    if(event.type==="correction")return [t("correction"),description].filter(Boolean).join(" · ");
    if(event.type==="link")return t(event.data.related?"matched":"unlinked");
   }
   return verbs[event.category+":"+event.type]?.[index]??
    (event.note?t(event.note.category):null)??t(event.type)??t(event.kind)??t("events");
  }
  const categoryLabel=key=>t(key)??t("events");
  const displayValue=value=>Number.isFinite(value)?number.format(value):typeof value==="boolean"?t(value?"yes":"no"):
   t(value)??String(value);
  let visible=false, socket=null, requests=new Map(), pending=null, active=null, runs=[], selected=null, run=null, timelineEvents=[], followLatest=true,
      selectedEventId=null, cursorAt=0, followCursor=true, changedNotice=false, selectedDevice=null, refreshTimer, logbookTimer, diagnosticKey;

  const header=node("header","deb-header");
  const headline=node("div");headline.append(node("h2","",t("debrief")),node("p","deb-purpose",t("training")));
  const runSelect=select("debRun",[]);
  runSelect.onchange=()=>{
   followLatest=runSelect.value===(active??runs[0]?.generation);
   openRun(runSelect.value);
  };
  const refresh=button("debRefresh",t("refresh"),()=>request("list"));
  const headerControls=node("div","deb-header-controls");headerControls.append(field(t("exercise"),runSelect),refresh);
  header.append(headline,headerControls);
  const message=node("p","deb-status");message.setAttribute("role","status");
  const body=node("div","deb-body");body.hidden=true;
  host.replaceChildren(header,message,body);

  const overview=node("section","deb-card deb-overview");
  const overviewHeading=node("h3"),overviewList=node("dl","deb-summary");
  const dropped=node("p","note");dropped.hidden=true;
  const tools=node("div","deb-export");
  const exportJson=button("debJson","JSON",()=>saveExport("json"));
  const exportCsv=button("debCsv",t("csv"),()=>saveExport("csv"));
  const print=button("debPrint",t("print"),()=>root.print());
  const finish=button("debFinish",t("finish"),()=>{if(run)mutate("finish",{generation:run.generation});});
  const remove=button("debDelete",t("remove"),()=>{
   if(run?.endedAt&&root.confirm(t("removeConfirm")))mutate("delete",{generation:run.generation});
  });
  remove.classList.add("deb-delete");
  tools.append(exportJson,exportCsv,print,finish,remove);
  overview.append(overviewHeading,overviewList,dropped,tools);

  const graph=box(t("trends"));
  const metric=select("debMetric",Object.keys(metrics).map(key=>[key,metricLabel(key)]));
  const series=select("debDevice",[["",t("noDevice")]]);
  const trendControls=node("div","deb-controls");
  trendControls.append(field(t("parameter"),metric),field(t("monitor"),series));
  const legend=node("ul","deb-legend");
  for(const key of Object.keys(palette)){
   const entry=node("li","deb-legend-"+key,t(key));entry.style.setProperty("--series",palette[key]);legend.append(entry);
  }
  const canvas=node("canvas","deb-chart");canvas.width=640;canvas.height=224;
  canvas.setAttribute("role","img");canvas.setAttribute("aria-label",t("trends"));
  const noTrend=node("p","note",t("noTrend"));
  const cursor=node("input");cursor.type="range";cursor.id="debTime";cursor.min=0;cursor.max=0;cursor.step=1;
  const atOutput=node("output","deb-cursor-time");atOutput.setAttribute("for",cursor.id);
  const cursorControls=node("div","deb-cursor");cursorControls.append(field(t("cursor"),cursor),atOutput);
  const resolution=node("p","note");resolution.id="debResolution";
  graph.append(trendControls,legend,canvas,noTrend,cursorControls,node("p","note",t("chartNote")),resolution);

  const timeline=box(t("timeline"));
  const filters=node("div","deb-controls");
  const category=select("debCategory",[["",t("all")]]);
  const search=node("input");search.type="search";search.id="debSearch";search.maxLength=80;
  filters.append(field(t("category"),category),field(t("search"),search));
  const events=node("ol","deb-timeline");events.id="debTimeline";
  const noEvents=node("p","note",t("noEvents"));
  timeline.append(filters,events,noEvents);
  const context=box(t("context"));
  const details=node("div");details.id="debDetails";context.append(details);
  const mainGrid=node("div","deb-grid");mainGrid.append(timeline,context);
  const metricsBox=box(t("resuscitation"));
  const metricsBody=node("div");metricsBox.append(metricsBody);
  const diagnostic=box(t("diagnostic"));
  const reports=node("div","deb-findings");diagnostic.append(reports);
  const notes=box(t("observations"));
  const noteList=node("ul","deb-notes");
  const retrospective=createNoteForm("debNote",true);
  notes.append(retrospective.form,noteList);
  const conclusion=node("details","deb-card deb-conclusion");
  const closing=node("textarea");closing.rows=3;closing.id="debConclusion";closing.maxLength=600;
  const closingSave=button("debConclusionSave",t("save"),()=>{
   if(run)mutate("conclusion",{generation:run.generation,text:closing.value.trim()},()=>{closingDirty=false;});
  });
  let closingDirty=false;
  closing.oninput=()=>{closingDirty=true;syncControls();};
  conclusion.append(node("summary","",t("conclusion")),field(t("conclusion"),closing),closingSave);
  body.append(overview,graph,mainGrid,metricsBox,diagnostic,notes,conclusion);

  const quick=node("details","deb-crm-quick");quick.id="ccCrmQuick";
  const quickNote=createNoteForm("debQuick",false);
  quick.append(node("summary","",t("quick")),quickNote.form);
  const recent=node("ul","deb-recent");recent.hidden=true;
  const emptyRecent=node("p","note deb-recent-empty",t("noEvents"));emptyRecent.hidden=true;
  quickHost.append(recent,emptyRecent,quick);

  function createNoteForm(prefix,retro){
   const {form,save,input,feedback,stamp,useTime,crmCategory,tone}=observationComposer(prefix,retro,t);
   form.onsubmit=event=>{
    event.preventDefault();
    const value=input.value.trim();
    if(!value||retro&&!run)return;
    if(!mutate("note",{category:crmCategory.value,text:value,...(tone.value?{tone:tone.value}:{}),
      ...(retro?{generation:run.generation}:active?{generation:active}:{}),
      ...(retro&&useTime.checked?{observedAt:Math.round(cursorAt)}:{})},()=>{
       if(input.value.trim()===value)input.value="";
       feedback.textContent=t("saved");
       if(!retro&&!quick.closest(".cc-action-panel"))quick.open=false;
      },feedback)) feedback.textContent=t("offline");
   };
   return {form,save,input,feedback,stamp,useTime};
  }

  function request(type,generation){
   if(!canSend())return false;
   const id=root.crypto?.randomUUID?.();
   if(!id)return false;
   for(const [requestId,requestType] of requests)if(requestType===type)requests.delete(requestId);
   if(!send("history",{type,id,...(generation?{generation}:{})}))return false;
   requests.set(id,type);
   return true;
  }
  function mutate(type,fields,commit,notice=message){
   if(pending||!canSend())return false;
   const id=root.crypto?.randomUUID?.();
   if(!id)return false;
   const data={type,id,...fields};
   if(!send("history",data))return false;
   pending={data,commit,notice};notice.textContent="";syncControls();return true;
  }
  function syncControls(){
   const online=canSend();
   refresh.disabled=!online;
   for(const noteForm of [quickNote,retrospective])noteForm.save.disabled=!online||!!pending;
   closingSave.disabled=!online||!!pending||!closingDirty;
   finish.hidden=!(run&&run.generation===active&&run.scenario.mode==="manual"&&!date(run.endedAt)&&!getState?.()?.hemoRun);
   finish.disabled=!online||!!pending;
   remove.hidden=!(run&&date(run.endedAt));
   remove.disabled=!online||!!pending;
  }
  function setVisible(next){
   visible=next;
   clearInterval(refreshTimer);
   if(visible){
    if(!request("list"))message.textContent=t("offline");
    refreshTimer=setInterval(()=>{
     if(canSend()&&selected&&selected===active&&!pending&&document.visibilityState!=="hidden")request("get",selected);
    },8000);
    requestAnimationFrame(draw);
   }
  }
  function logbookChanged(){
   if(!visible||logbookTimer||selected!==(active??runs[0]?.generation))return;
   logbookTimer=setTimeout(()=>{
    logbookTimer=null;
    if(visible&&selected===(active??runs[0]?.generation)&&!pending)request("get",selected);
   },500);
  }
  function connection(){
   const next=canSend()?getSocket():null;
   if(socket===next){syncControls();return;}
   socket=next;requests.clear();
   if(socket){
    if(message.textContent===t("offline"))message.textContent="";
    if(pending&&!send("history",pending.data)){pending.notice.textContent=t("offline");pending=null;}
    if(visible)request("list");
   } else if(visible)message.textContent=t("offline");
   syncControls();
  }
  function latestEvent(entry){
   const observedAt=entry.note?.observedAt??(entry.category==="logbook"&&entry.type==="observation"?entry.data.observedAt:null);
   return date(observedAt)?observedAt:entry.registeredAt;
  }
  function latestTime(){
   if(!run)return 0;
   if(date(run.endedAt))return run.endedAt;
   return Math.max(run.startedAt,run.updatedAt??run.startedAt,
    ...run.events.map(latestEvent),...run.trends.map(item=>item.at));
  }
  function openRun(generation){
   if(!generation)return;
   if(selected!==generation){
    selected=generation;run=null;selectedEventId=null;selectedDevice=null;followCursor=true;closingDirty=false;
    changedNotice=false;body.hidden=true;message.textContent=t("loading");
   }
   request("get",selected);
  }
  let historyWarning="";
  function receive(type,data){
   if(!data)return;
   if(type==="history-capacity"){
    notify?.(tr("Registro pieno. Esporta e rimuovi una prova conclusa in Debriefing.",
     "Verlauf voll. Exportiere und entferne eine abgeschlossene Übung im Debriefing.",
     "Historique plein. Exportez puis retirez un exercice terminé dans le débriefing.",
     "History is full. Export and remove a completed exercise in Debriefing."));
    return;
   }
   if(type==="history-recent"){
    if(typeof data.active==="string"||data.active===null)active=data.active;
    const entries=Array.isArray(data.events)?data.events.slice(-8):[];
    recent.replaceChildren(...entries.reverse().map(entry=>{
     const item=node("li");item.append(node("time","",date(entry.registeredAt)?calendar.format(entry.registeredAt):""),
      node("span","",formatEvent(entry)+(entry.note?(" · "+entry.note.text.slice(0,72)):"")));return item;
    }));
    recent.hidden=!entries.length;emptyRecent.hidden=!!entries.length;
    quickHost.classList.add("deb-authoritative");
    if(visible&&active!==selected&&(followLatest||!runs.some(item=>item.generation===active)))request("list");
    return;
   }
   if(type==="history-ack"||type==="history-rejected"){
    if(pending?.data.id===data.id){
     const mutation=pending;pending=null;
     if(type==="history-ack"){
      mutation.commit?.();
      if(mutation.data.type!=="note")message.textContent=t("saved");
      if(visible)["delete","finish"].includes(mutation.data.type)?request("list"):request("get",selected??data.generation);
     }else mutation.notice.textContent=t(data.reason==="invalid-time"?"observationTimeError":"rejected");
     syncControls();return;
    }
    if(type==="history-rejected"&&requests.delete(data.id))message.textContent=t("unavailable");
    return;
   }
   if(!requests.delete(data.id))return;
   if(type==="history-list"){
    runs=Array.isArray(data.runs)?data.runs:[];active=data.active??null;
    historyWarning=Number.isSafeInteger(data.capacity)&&data.capacity-runs.length<=3
     ? tr(`Registro ${runs.length}/${data.capacity}. Esporta le prove concluse prima di rimuoverle.`,
      `Verlauf ${runs.length}/${data.capacity}. Exportiere abgeschlossene Übungen vor dem Entfernen.`,
      `Historique ${runs.length}/${data.capacity}. Exportez les exercices terminés avant leur retrait.`,
      `History ${runs.length}/${data.capacity}. Export completed exercises before removing them.`)
     : "";
    changedNotice=false;
    const previous=selected;
    if(followLatest||!runs.some(item=>item.generation===selected))selected=active??runs[0]?.generation??null;
    runSelect.replaceChildren(...runs.map(item=>{
     const option=node("option","",[date(item.startedAt)?calendar.format(item.startedAt):null,
      item.scenario?.title||t("free"),item.endedAt?t("finished"):t("active")].filter(Boolean).join(" · "));
     option.value=item.generation;return option;
    }));
    runSelect.disabled=!runs.length;
    if(!selected){run=null;body.hidden=true;message.textContent=t("empty");return;}
    runSelect.value=selected;
    if(previous!==selected){run=null;selectedEventId=null;selectedDevice=null;followCursor=true;closingDirty=false;}
    if(!run)message.textContent=t("loading");
    request("get",selected);return;
   }
   if(type!=="history-run"||data.run?.generation!==selected)return;
   run=data.run;
   runSelect.value=selected;
   body.hidden=false;
   if(!changedNotice){
    message.textContent=historyWarning;
    changedNotice=true;
   }
   if(followCursor)cursorAt=latestTime();
   render();
  }

  function saveExport(format){
   if(!run||!core)return;
   const suffix=String(run.generation).replace(/[^a-zA-Z0-9_-]/g,"").slice(0,40);
   const file="SIMTACT-simulation-"+suffix+"."+format;
   if(format==="json")download(file,JSON.stringify(core.report(run),null,2),"application/json");
   else download(file,core.eventsCsv(run),"text/csv;charset=utf-8");
  }
  function render(){
   const summary=core.summary(run);
   const logbook=new Map(core.logbookGroups(run).map(entry=>[entry.id,entry]));
   const linked=new Map([...logbook.values()].filter(entry=>entry.confirmed).map(entry=>[entry.related,entry]));
   timelineEvents=run.events.flatMap(event=>{
    if(event.category!=="logbook"){
     const observation=linked.get(event.id);
     return [observation?{...event,observation}:event];
    }
    const observation=logbook.get(event.id);
    if(!observation||observation.confirmed)return [];
    return [{...event,data:{event:observation.event,observedAt:observation.observedAt},observation}];
   });
   if(logbook.get(selectedEventId)?.confirmed)selectedEventId=logbook.get(selectedEventId).related;
   overviewHeading.textContent=summary.scenario?.title||t("free");
   overviewList.replaceChildren();
   listEntry(overviewList,t("mode"),t(summary.scenario?.mode)??t("manual"));
   listEntry(overviewList,t("duration"),seconds(summary.durationSeconds));
   if(Number.isFinite(summary.simulatedSeconds))listEntry(overviewList,t("sim"),seconds(summary.simulatedSeconds));
   listEntry(overviewList,t("events"),number.format(summary.eventCount));
   const retention=core.retention(run),loss=retention.losses;
   const warnings=[
    ["droppedEvents",loss.events],["droppedPriority",loss.priorityEvents],["droppedTrend",loss.trends],
    ["foldedAnchors",loss.foldedAnchors],["foldedBoundaries",loss.foldedBoundaries]
   ].filter(([,count])=>count).map(([label,count])=>t(label)+" "+number.format(count));
   if(loss.legacyEvents||loss.legacyTrends)warnings.push(t("legacyLoss"));
   dropped.textContent=warnings.join(" · ");dropped.hidden=!warnings.length;
   if(retention.aggregatedEvents)listEntry(overviewList,t("repeated"),number.format(retention.aggregatedEvents));
   const known=[...new Set(run.events.map(event=>event.category))];
   const previous=category.value;
   category.replaceChildren(...[["",t("all")],...known.map(key=>[key,categoryLabel(key)])].map(([key,title])=>{
    const option=node("option","",title);option.value=key;return option;
   }));
   category.value=known.includes(previous)?previous:"";
   const devices=[...new Set([...run.trends,...(run.trendBuckets??[])]
    .filter(item=>item.stream==="device"&&item.deviceId).map(item=>item.deviceId))];
   if(!devices.includes(selectedDevice))selectedDevice=devices[0]??null;
   series.replaceChildren(...(devices.length?devices:[""]).map(device=>{
    const option=node("option","",device?t("monitor")+" "+device.slice(-6):t("noDevice"));option.value=device||"";return option;
   }));
   series.disabled=devices.length<2;
   series.value=selectedDevice??"";
   if(!closingDirty)closing.value=run.conclusion?.text??"";
   renderTimeline();renderDiagnostics();renderMetrics();renderNotes();renderCursor();syncControls();
  }
  function eventSearch(event){
   const observed=event.observation?.event;
   return [formatEvent(event),categoryLabel(event.category),event.note?.text,event.data?.event?.text,observed?.text,observed?.medication,
    ...Object.values(event.data??{}).filter(scalar)].join(" ").toLocaleLowerCase(locale);
  }
  function filteredEvents(){
   const query=search.value.trim().toLocaleLowerCase(locale);
   return timelineEvents.filter(event=>(!category.value||event.category===category.value||
    category.value==="logbook"&&event.observation)&&(!query||eventSearch(event).includes(query)))
    .sort((left,right)=>latestEvent(left)-latestEvent(right));
  }
  function renderTimeline(){
   if(!run)return;
   const focused=events.contains(document.activeElement)?document.activeElement?.closest("li")?.dataset.eventId:null;
   const matches=filteredEvents();noEvents.hidden=!!matches.length;
   events.replaceChildren(...matches.map(event=>{
    const item=node("li");item.dataset.eventId=event.id;
    const entry=node("button","deb-event");entry.type="button";
    entry.setAttribute("aria-pressed",String(event.id===selectedEventId));
    entry.append(node("time","",seconds((latestEvent(event)-run.startedAt)/1000)),node("span","deb-event-name",formatEvent(event)),
     node("small","",categoryLabel(event.category)));
    if(event.data?.drug)entry.append(node("small","deb-event-note",drugName(event.data.drug)+
     (Number.isFinite(event.data.dose)&&event.data.unit?(" · "+number.format(event.data.dose)+" "+event.data.unit):"")));
    if(event.note)entry.append(node("small","deb-event-note",event.note.text));
    if(event.observation?.confirmed)entry.append(node("small","deb-event-note",t("matched")));
    if(event.aggregate)entry.append(node("small","","×"+number.format(event.aggregate.count)));
    entry.onclick=()=>selectEvent(event);
    item.append(entry);return item;
   }));
   if(focused)Array.from(events.children).find(item=>item.dataset.eventId===focused)?.firstElementChild?.focus({preventScroll:true});
   draw();
  }
  function selectEvent(event){
   selectedEventId=event.id;cursorAt=latestEvent(event);followCursor=false;
   for(const row of events.children)row.firstElementChild.setAttribute("aria-pressed",String(row.dataset.eventId===event.id));
   renderCursor();
  }
  function setCursor(stamp){
   cursorAt=Math.max(run.startedAt,Math.min(latestTime(),stamp));selectedEventId=null;followCursor=false;
   for(const row of events.children)row.firstElementChild.setAttribute("aria-pressed","false");
   renderCursor();
  }
  function renderCursor(){
   const duration=Math.ceil((latestTime()-run.startedAt)/1000);
   cursor.max=duration;cursor.value=Math.round((cursorAt-run.startedAt)/1000);cursor.disabled=duration<=0;
   atOutput.textContent=seconds((cursorAt-run.startedAt)/1000);
   cursor.setAttribute("aria-valuetext",atOutput.textContent);
   retrospective.stamp.textContent=atOutput.textContent;
   renderContext();draw();
  }
  function contextSamples(at){
   const samples=new Map();
   for(const item of run.trends){
    if(item.stream==="device"&&item.deviceId!==selectedDevice)continue;
    const age=at-item.at,current=samples.get(item.stream);
    if(age>=0&&age<=sampleAgeMs[item.stream]&&(!current||item.at>=current.at))samples.set(item.stream,item);
   }
   return samples;
  }
  function renderContext(){
   const event=timelineEvents.find(item=>item.id===selectedEventId);
   details.replaceChildren();
   if(!event)details.append(node("p","note",t("chooseEvent")));
   if(event){
    details.append(node("h4","",formatEvent(event)));
    const info=node("dl","deb-data");
    listEntry(info,t("recordedAt"),date(event.registeredAt)?calendar.format(event.registeredAt):"—");
    if(Number.isFinite(event.simulatedAt))listEntry(info,t("sim"),seconds(event.simulatedAt));
    listEntry(info,t("source"),[t(event.kind)??(event.kind==="note"?t("manualNote"):null),t(event.source)].filter(Boolean).join(" · ")||categoryLabel(event.category));
    if(t(event.role))listEntry(info,t("role"),t(event.role));
    renderEventData(info,event);
    if(event.note){
     if(date(event.note.observedAt))listEntry(info,t("observedAt"),calendar.format(event.note.observedAt));
     if(t(event.note.tone))listEntry(info,t("tone"),t(event.note.tone));
    }
    if(event.aggregate){
     listEntry(info,t("repeated"),number.format(event.aggregate.count));
     listEntry(info,t("firstOccurrence"),calendar.format(event.aggregate.firstAt));
    }
    details.append(info);
    if(event.observation)renderObservation(event.observation,event.category!=="logbook");
    if(event.note?.text)details.append(node("p","deb-note-text",event.note.text));
   }
   const samples=contextSamples(cursorAt);
   const bins=selectedBuckets(metric.value).filter(bucket=>!samples.has(bucket.stream)&&
    cursorAt>=bucket.at&&cursorAt<bucket.at+bucket.resolutionMs);
   if(!samples.size&&!bins.length){details.append(node("p","note",t("noContext")));return;}
   for(const [kind,item] of samples){
    const group=node("section","deb-sample-summary");
    group.append(node("h4","",t(kind)+" · "+seconds((item.at-run.startedAt)/1000)));
    const values=node("dl","deb-data");
    for(const [key,value] of Object.entries(item.values??{}))if(metrics[key]&&Number.isFinite(value))listEntry(values,metricLabel(key),number.format(value));
    group.append(values.childElementCount?values:node("p","note",t("missingValues")));details.append(group);
   }
   for(const bucket of bins){
    const [min,minAt,max,maxAt,missing]=bucket.ranges[metric.value];
    const group=node("section","deb-sample-summary");
    const rangeAt=stamp=>seconds((stamp-run.startedAt)/1000);
    group.append(node("h4","",t(bucket.stream)+" · "+t("archivedWindow")+" "+
     rangeAt(bucket.at)+"–"+rangeAt(bucket.at+bucket.resolutionMs)));
    if(Number.isFinite(min))group.append(node("p","note",metricLabel(metric.value)+" · "+
     number.format(min)+" ("+rangeAt(minAt)+") – "+number.format(max)+" ("+rangeAt(maxAt)+")"));
    if(missing)group.append(node("p","note",t("unavailableSamples")+" "+number.format(missing)));
    details.append(group);
   }
  }
  function renderObservation(observation,linked){
   const description=event=>root.SimtactLogbook?.describe({event},language)??t("observation");
   if(linked){
    const info=node("dl","deb-data");
    listEntry(info,t("matched"),[description(observation.event),t(observation.role)].filter(Boolean).join(" · "));
    renderEventData(info,{category:"logbook",data:observation});
    details.append(info);
   }
   if(!observation.trail.length)return;
   const audit=node("details","deb-sample-summary"),list=node("ul","deb-notes");
   audit.append(node("summary","",t("audit")),list);
   const line=(label,entry)=>node("li","",[label,entry.event&&description(entry.event),entry.event?.text,
    t(entry.role),date(entry.observedAt)?t("observedAt")+" "+seconds((entry.observedAt-run.startedAt)/1000):null,
    date(entry.registeredAt)?t("recordedAt")+" "+calendar.format(entry.registeredAt):null].filter(Boolean).join(" · "));
   list.append(line(t("original"),{...observation.original,role:observation.role,registeredAt:observation.registeredAt}));
   for(const revision of observation.trail){
    const label=revision.type==="correction"?t("correction"):t(revision.related?"matched":"unlinked");
    list.append(line(label,revision));
   }
   details.append(audit);
  }
  function renderEventData(list,{data:raw,category:kind}){
   const data=raw??{};
   if(kind==="logbook"){
    if(date(data.observedAt))listEntry(list,t("observedAt"),calendar.format(data.observedAt));
    if(data.event?.medication)listEntry(list,t("drug"),data.event.medication);
    if(Number.isFinite(data.event?.dose))listEntry(list,t("dose"),[number.format(data.event.dose),data.event.unit].filter(Boolean).join(" "));
    if(data.event?.route)listEntry(list,t("route"),displayValue(data.event.route));
    if(data.event?.text)listEntry(list,t("note"),data.event.text);
    return;
   }
   for(const [name,value] of Object.entries(data)){
    const label=name==="canonicalDose"?t("simulatedDose"):t(name)??(metrics[name]&&metricLabel(name));
    if(!label||!scalar(value)||name==="source")continue;
    const unit=name==="dose"?data.unit:name==="canonicalDose"?data.canonicalUnit:null;
    const valueText=name==="drug"?drugName(value):name==="phase"&&Number.isInteger(value)?String(value+1):
     name==="from"||name==="to"?t(value==="mechanical"?"mechanicalSupport":
      value==="manual"?"backupBreathing":value)??displayValue(value):displayValue(value);
    listEntry(list,label,valueText+(unit?" "+unit:""));
   }
   if(data.values){
    for(const [name,value] of Object.entries(data.values)){
     const label=metrics[name]?metricLabel(name):t(name);
     if(label&&scalar(value))listEntry(list,label,displayValue(value));
     else if(name==="temp10"&&Number.isFinite(value))listEntry(list,metricLabel("temp"),number.format(value/10));
    }
   }
   if(kind==="respiration"&&data.settings){
    for(const [name,value] of Object.entries(data.settings)){
     const label=settingsLabels[name]??(name==="bagging"?t("backupBreathing"):null);
     if(label&&scalar(value))listEntry(list,t(label)??label,displayValue(value));
    }
   }
   if(data.initial)listEntry(list,t("source"),t("initialTherapy"));
   if(data.electrical){
    const {capture,rhythm}=data.electrical;
    listEntry(list,t("electrical"),[typeof capture==="boolean"?t("capture")+" · "+displayValue(capture):null,rhythm].filter(Boolean).join(" · ")||"—");
   }
   if(data.mechanical){
    const {capture,spontaneousFlow}=data.mechanical;
    listEntry(list,t("mechanical"),[typeof capture==="boolean"?t("capture")+" · "+displayValue(capture):null,
     Number.isFinite(spontaneousFlow)?number.format(spontaneousFlow)+" L/min":null].filter(Boolean).join(" · ")||"—");
   }
   for(const [key,label] of [["entered","alertsEntered"],["cleared","alertsCleared"]]){
    if(data[key]?.length)listEntry(list,t(label),data[key].map(item=>item.code).filter(Boolean).join(" · "));
   }
  }

  function renderDiagnostics(){
   const findings=new Map();
   for(const event of run.events){
    if(event.category!=="diagnostics")continue;
    const data=event.data??{};
    const report=data.report??data.sample??(data.results&&date(data.sampledDate)&&date(data.issuedDate)?
     {id:data.sampleId,sampleType:"arterial",sampledDate:data.sampledDate,issuedDate:data.issuedDate,fio2:data.fio2,
      sampledAt:data.sampledAt,availableAt:data.availableAt,results:data.results,manual:data.manual,baseline:data.baseline,
      samplingQuality:data.samplingQuality}:null);
    const id=report?.id??data.sampleId??data.mediaId;
    if(!id)continue;
    const current=findings.get(id)??{};
    const supplement=event.type==="supplement"&&data.manual&&!current.published&&current.report;
    findings.set(id,{...current,report:supplement?{...current.report,manual:data.manual,results:data.results??current.report.results}:report??current.report,
     published:event.type==="publish"||current.published,mediaId:data.mediaId??current.mediaId,
     sampleId:data.sampleId??current.sampleId,results:data.results??current.results,registeredAt:event.registeredAt});
   }
   const key=run.generation+JSON.stringify([...findings]);
   if(key===diagnosticKey)return;
   diagnosticKey=key;
   reports.replaceChildren();
   if(!findings.size){reports.append(node("p","note",t("noDiagnostic")));return;}
   for(const entry of findings.values()){
    const details=node("details","deb-finding");
    const summary=node("summary","",(entry.mediaId?(getMedia?.(entry.mediaId)?.name??t("finding")):t("bloodGas"))+
     " · "+seconds((entry.registeredAt-run.startedAt)/1000));
    details.append(summary);
    if(entry.report){
     const diagnostic=root.SimtactDiagnosticReports?.render(entry.report,{language,session});
     if(diagnostic)details.append(diagnostic);
     else if(entry.results??entry.report.results)appendResultValues(details,entry.results??entry.report.results);
    }else if(entry.results)appendResultValues(details,entry.results);
    else if(entry.mediaId){
     details.ontoggle=async()=>{
      if(!details.open||details.childElementCount>1)return;
      let media=getMedia?.(entry.mediaId);
      if(!media&&loadMedia){
       const loading=node("p","note",t("loading"));details.append(loading);
       try{media=await loadMedia(entry.mediaId);}catch(_){}
       loading.remove();
      }
      if(media&&renderMedia)details.append(renderMedia(media));
      else details.append(node("p","note",t("unavailable")));
     };
    } else details.append(node("p","note",t("noDiagnostic")));
    reports.append(details);
   }
  }
  function appendResultValues(host,results){
   const values=node("dl","deb-data");
   const known={hco3:"HCO₃⁻ (mmol/L)",bicarbonate:"HCO₃⁻ (mmol/L)",baseExcess:"BE (mmol/L)",
    sao2:"SaO₂ (%)",hb:"Hb (g/dL)",hct:"Hct (%)",anionGap:"AG (mmol/L)"};
   for(const [key,value] of Object.entries(results)){
    if(!Number.isFinite(value))continue;
    const label=metrics[key]?metricLabel(key):known[key];
    if(label)listEntry(values,label,number.format(value));
   }
   host.append(values);
  }
  function renderMetrics(){
   const {resuscitation:metrics,therapyIntervals}=core.metrics(run);
   metricsBody.replaceChildren();
   const {episodes,arrestSeconds,noFlow,lowFlow,compressionFraction,interruptions,acceptedShocks,observedShocks}=metrics;
   if(!episodes.length&&!acceptedShocks&&!observedShocks&&!therapyIntervals.length){metricsBox.hidden=true;return;}
   metricsBox.hidden=false;
   const list=node("dl","deb-data");
   for(const [key,value] of [["arrestDuration",arrestSeconds],["noFlow",noFlow],["lowFlow",lowFlow]]){
    if(Number.isFinite(value))listEntry(list,t(key),seconds(value));
   }
   if(Number.isFinite(compressionFraction))listEntry(list,t("fraction"),number.format(compressionFraction*100)+" %");
   if(Number.isFinite(interruptions))listEntry(list,t("interruptions"),number.format(interruptions));
   for(const [key,value] of [["acceptedShocks",acceptedShocks],["observedShocks",observedShocks]]){
    if(value>0)listEntry(list,t(key),number.format(value));
   }
   const rosc=episodes.map(episode=>episode.timeToRosc).filter(Number.isFinite);
   if(rosc.length)listEntry(list,t("timeToRosc"),rosc.map(seconds).join(" · "));
   metricsBody.append(node("p","note",t("modelled")),list,node("p","note",t("provenance")));
   if(therapyIntervals.length){
    metricsBody.append(node("h4","",t("intervals")));
    const intervals=node("ul","deb-notes");
    for(const item of therapyIntervals)intervals.append(node("li","",drugName(item.drug)+" · "+seconds(item.seconds)+" · "+t(item.basis==="simulation"?"sim":"duration")));
    metricsBody.append(intervals);
   }
  }
  function renderNotes(){
   noteList.replaceChildren(...run.events.filter(event=>event.note).map(event=>{
    const item=node("li");item.append(node("strong","",t(event.note.category)),node("small","",[
     date(event.note.observedAt)?t("observedAt")+" "+seconds((event.note.observedAt-run.startedAt)/1000):null,
     t("recordedAt")+" "+calendar.format(event.registeredAt),t(event.note.tone)
    ].filter(Boolean).join(" · ")),node("p","deb-note-text",event.note.text));return item;
   }));
  }

  const chartBounds={left:46,right:15,top:15,bottom:29};
  function selectedBuckets(key){
   return (run.trendBuckets??[]).filter(bucket=>bucket.ranges[key]&&
    (bucket.stream!=="device"||bucket.deviceId===selectedDevice));
  }
  function draw(){
   if(!run||!visible||!body.isConnected)return;
   const width=Math.floor(canvas.clientWidth),height=Math.floor(canvas.clientHeight);
   if(width<100||height<100)return;
   const ratio=Math.min(2,root.devicePixelRatio||1);
   if(canvas.width!==width*ratio||canvas.height!==height*ratio){canvas.width=Math.floor(width*ratio);canvas.height=Math.floor(height*ratio);}
   const context=canvas.getContext("2d");if(!context)return;
   context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);
   const key=metric.value;
   const raw=run.trends.filter(item=>item.stream!=="device"||item.deviceId===selectedDevice);
   const dots=raw.filter(item=>Number.isFinite(item.values[key]));
   const gaps=raw.filter(item=>item.values[key]===null);
   const bins=selectedBuckets(key);
   const extremes=bins.flatMap(({stream,ranges})=>{
    const [min,minAt,max,maxAt]=ranges[key];
    if(min===null)return [];
    const points=[{stream,at:minAt,value:min}];
    if(minAt!==maxAt)points.push({stream,at:maxAt,value:max});
    return points;
   });
   const periods=[...new Set(bins.map(bucket=>bucket.resolutionMs/60000))].sort((a,b)=>a-b);
   const missing=gaps.length+bins.reduce((sum,bucket)=>sum+bucket.ranges[key][4],0);
   resolution.textContent=[t("sampleCadence"),periods.length?t("archivedRanges")+" "+periods.join(" / ")+" min.":"",
    missing?t("unavailableSamples")+" "+number.format(missing)+".":""].filter(Boolean).join(" ");
   const values=[...dots.map(item=>item.values[key]),...extremes.map(item=>item.value)];
   noTrend.hidden=!!values.length;
   canvas.setAttribute("aria-label",t("trends")+" · "+metricLabel(key));
   const lowest=values.length?Math.min(...values):0, highest=values.length?Math.max(...values):1;
   const pad=Math.max((highest-lowest)*0.12,key==="ph"?0.02:0.5);
   const min=lowest-pad,max=highest+pad;
   const {left,right,top,bottom}=chartBounds,w=width-left-right,h=height-top-bottom;
   const interval=Math.max(1000,latestTime()-run.startedAt);
   const px=at=>left+Math.max(0,Math.min(1,(at-run.startedAt)/interval))*w;
   const py=value=>top+(max-value)/(max-min)*h;
   const chartLabel=(label,x,y,align="left")=>{context.fillStyle="#c3d3de";context.textAlign=align;context.fillText(label,x,y);};
   context.font="11px system-ui";
   for(let i=0;i<5;i++){
    const value=max-(max-min)*i/4,y=py(value);
    context.strokeStyle="#324757";context.beginPath();context.moveTo(left,y);context.lineTo(width-right,y);context.stroke();
    if(values.length)chartLabel(number.format(value),left-5,y+4,"right");
   }
   for(let i=0;i<4;i++)chartLabel(seconds(interval*i/3000),left+w*i/3,height-8,i===0?"left":i===3?"right":"center");
   const markers=new Set(filteredEvents().map(event=>Math.round(px(latestEvent(event)))));
   for(const x of markers){
    context.fillStyle="#9eabc733";context.fillRect(x,top,1,h);
    context.fillStyle="#e4edf5";context.beginPath();context.moveTo(x-3,top);context.lineTo(x+3,top);context.lineTo(x,top+6);context.fill();
   }
   for(const item of dots){
    context.fillStyle=palette[item.stream];
    const x=px(item.at),y=py(item.values[key]);
    if(item.stream==="projection")context.fillRect(x-2,y-2,4,4);
    else if(item.stream==="device"){
     context.beginPath();context.moveTo(x,y-3);context.lineTo(x+3,y+3);context.lineTo(x-3,y+3);context.fill();
    }else{context.beginPath();context.arc(x,y,2.4,0,2*Math.PI);context.fill();}
   }
   for(const item of extremes){
    context.strokeStyle=palette[item.stream];
    context.beginPath();context.arc(px(item.at),py(item.value),2.8,0,2*Math.PI);context.stroke();
   }
   context.strokeStyle="#f3f9ff";context.lineWidth=1.5;context.beginPath();
   context.moveTo(px(cursorAt),top);context.lineTo(px(cursorAt),top+h);context.stroke();
  }
  cursor.oninput=()=>{if(run)setCursor(run.startedAt+Number(cursor.value)*1000);};
  canvas.onclick=event=>{
   if(!run)return;
   const {left,right}=chartBounds,bounds=canvas.getBoundingClientRect();
   const position=(event.clientX-bounds.left-left)/(bounds.width-left-right);
   const duration=Math.max(1000,latestTime()-run.startedAt);
   const at=run.startedAt+position*duration;
   const near=filteredEvents().find(item=>Math.abs(latestEvent(item)-at)<=duration*0.012);
   if(near)selectEvent(near);else setCursor(at);
  };
  metric.onchange=renderCursor;
  series.onchange=()=>{selectedDevice=series.value;renderCursor();};
  search.oninput=renderTimeline;category.onchange=renderTimeline;
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(draw).observe(canvas);
  syncControls();
  return {receive,connection,setVisible,logbookChanged};
 }
 root.SimtactObservationComposer=Object.freeze({create:observationComposer});
 root.SimtactDebriefingPanel=Object.freeze({mount});
})(globalThis);
