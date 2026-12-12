# SIMTACT Medical · Revisione indipendente 01

## Incarico

Agisci come revisore tecnico indipendente. Rispondi in italiano. Usa il codice di Fabiozzo/simmonitor al commit `a9625d14d2fb71f62a2065aa3785abf1a2ba3c21`. Il ramo documentale simtact/docs-medical-3-roadmap contiene il rapporto da consultare solo nella seconda fase. Verifica le revisioni con Git. Se il ramo di sviluppo è avanzato, separa il giudizio sul riferimento dalle modifiche successive.

Lavora in una copia temporanea pulita, con casi sintetici, esclusivamente su loopback. Preserva il checkout di Fabio. Niente modifiche ai sorgenti originali, commit, push, deploy o accessi a dati remoti. Usa le istruzioni AGENTS.md. Una sola sessione, senza deleghe. Limita la lettura ai percorsi pertinenti e registra i comandi realmente eseguiti. Se il tempo è limitato, privilegia A1 e A2.

## Fase 1 · Prima osservazione

Prima di aprire i rapporti di audit o le sonde del primo revisore, annota le tue ipotesi e salva una sintesi locale della prima analisi. Il criterio di prodotto è che un nuovo paziente parta da un profilo riproducibile. Il cambio di fase dello stesso paziente può avere semantica diversa. Le impostazioni intenzionali del ventilatore devono restare distinguibili dalle misure.

1. **A1 · Cambio paziente.** Censisci i casi tradizionali predefiniti. Confronta la prima fase di ciascuno in stanza nuova e dopo un caso diverso. Includi f-pnx, f-ps3 e b-resp. Confronta anche cambio di fase, riavvio, ventilatore assente e già acceso. Indica denominatore, campi discordanti, prima funzione coinvolta e un controllo negativo. Distingui stato locale, stato accettato dal Worker e dati esposti al ventilatore.
2. **A2 · Avvio.** Inverti l'ordine fra attivazione cardiopolmonare con metabolismo e ventilazione. Usa profilo BPCO, NIV, FiO₂ 21%, PEEP 5, supporto 10. Prova drive non impostato, 14 e apnea intenzionale. Separa inizializzazione e tempo di trattamento, confrontando i gas prima del passaggio e a identico tempo simulato. Evita conclusioni causali dai soli tempi reali del browser.
3. **Se resta margine.** Segui FiO₂ 21→40 con controllo invariato, annotando comando, meccanica, gas e misura. Verifica modifica della sola sistolica, ritorno alla dinamica e acquisizione di un profilo nell'editor con e senza dispositivo. Identifica quali esiti derivano da scelte esplicite di prodotto.

Punti di ingresso suggeriti per ridurre il contesto: cerca Regia.startCase, applyPhase, ventHook, currentPhaseState in public/index.html. Segui receiveVentilator e withObservedVentilator in src/worker.js e startCardiopulmonary e applySessionEdit nei moduli di sessione. Usa tests/ventilator.test.mjs per prove isolate e tests/instructor-browser.integration.mjs per il trasporto. Non leggere l'intero HTML nel contesto.

## Fase 2 · Confronto critico

Ora leggi docs/TECHNICAL_AUDIT_01.md al commit e620ddc55a40dfcdb1a499f0bfb51cb0aac77664 e docs/AUDIT_01_CASE_MATRIX.md nel ramo documentale. Cerca attivamente spiegazioni concorrenti, falsi positivi ed eventuali errori nei test. Segnala differenze fra copione, dinamica e ibrido. Non estendere la validità delle prove locali ai dispositivi fisici o alla validazione clinica.

## Consegna

Restituisci in chat un rapporto Markdown sintetico. Per ogni rilievo indica confermato, parziale, smentito oppure non verificato, con commit, file e riga, prova minima, esito atteso e osservato, limite della prova. Chiudi con l'ordine raccomandato delle correzioni, il primo test di regressione e le decisioni di prodotto che richiedono Fabio. Nessuna implementazione in questa fase.
