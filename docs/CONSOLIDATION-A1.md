# A1 · Isolamento dei casi tradizionali

12 dicembre 2026 · Candidato locale basato su [2.33-dev](https://github.com/Fabiozzo/simmonitor/commit/7ed418bbfa07615d9a581c0619eb801e2a3eb765). Nessun deploy. [Registro di partenza](https://github.com/Fabiozzo/simmonitor/blob/dd5bde0/docs/CONSOLIDATION_01.md) · [17 profili da approvare](A1-PROFILES.md)

## Risultati

| Confronto con una stanza nuova, 342 cambi di caso | Prima | Dopo |
|---|---:|---:|
| Profilo respiratorio discordante senza ventilatore | 50 | 0 |
| Memoria di ventilazione precedente dopo standby | 342 | 0 |
| Almeno un valore tra SpO₂, EtCO₂ e FR diverso dopo standby | 324 | 0 |

Il test f-tachi-ps → ventilazione → standby → b-resp torna a 86% e 54 invece di 96% e 30. La sonda originale verifica la regia locale. La nuova suite confronta anche l'aggiornamento filtrato da liveEdit e applicato da applySessionEdit e la proiezione deviceState per il ventilatore.

## Comportamento e punti di manutenzione

- A1.1 · In public/index.html, startCase segnala l'avvio esplicito a applyPhase. La fase risolve il profilo dichiarato, poi quello di apertura se necessario, infine i valori tecnici DEF. Il drive segue la FR di fase se manca un profilo esplicito. Si azzerano gli effetti del ventilatore e i trend per parametro, preservando le manopole. Il copione resta prioritario al caricamento. Le impostazioni identiche ritrasmesse non causano un ricalcolo.
- A1.2 · startPatient viaggia solo nella modifica della regia. Il Worker accetta il comando all'indice zero con ID del caso, fuori dagli scenari gestiti. clearPatient è condivisa con gli scenari dinamici. L'avvio elimina i dati clinici attivi e termina il clock precedente. patientRevision distingue i riavvii dello stesso caso dalle fasi. Il monitor cancella la NIBP precedente, le pulsazioni residue e l'interpolazione. SessionHistory chiude il vecchio esercizio e apre un nuovo archivio anche al riavvio.
- A1.3 · Tornare alla fase zero ripristina il profilo di fase senza riavviare l'esercizio. Le modifiche reali successive al ventilatore usano il calcolo storico. Non sono stati ritarati i coefficienti. La pubblicazione dei media di fase è ora in applyPhase per evitare che un wrapper perda il segnale di riavvio.
- A1.4 · Il profilo neutro provvisorio elimina l'eredità accidentale ma non caratterizza clinicamente la BPCO. I 17 profili richiedono una decisione separata.

## Riproduzione e limiti

Node 24.24.0, dipendenze da lockfile. Le quattro nuove prove sui pazienti fallivano sulla base. Aggiornata l'aspettativa precedente che imponeva il ricalcolo immediato della fase BPCO. Aggiunta una prova di archiviazione al riavvio.

- 288/288 con `node --test tests/*.test.mjs`. La matrice include 19 × 19 × 3 sequenze, comprese le ripetizioni, senza dispositivo, in standby e acceso. Il confronto usa campi selezionati e non simula il trasporto per tutte le 1.083 sequenze.
- 8/8 con `node --test --test-isolation=none tests/{dev-room,device-telemetry,staging-multi,observer-access,presentation-access}.integration.mjs` in Bash con Miniflare. La suite separata di aggiornamento da archivi storici non è stata ripetuta.
- Wrangler locale con wrangler.dev-229.jsonc, loopback, Chromium headless 158.0.8127.0. Eseguire tests/instructor-browser.integration.mjs con Node e SIMTACT_BROWSER_A1=1 per le sequenze f-pnx → b-resp, cambio FiO₂, standby, riavvio e f-anafilassi 4 → 1 su T1 ed EM7. Tre client e WebSocket reali locali, comandi inviati tramite metodi del client. Verificati bersagli, display, cancellazione NIBP e continuità della revisione tra fasi.
- Ripetere separatamente con SIMTACT_BROWSER_PILOT=1 per il percorso generale. Superato in IT, DE, FR, EN con viewport da 360 a 1440 px. Corretto il test preesistente dell'ematocrito per controllare il valore predefinito SI della sessione in kPa, poi la selezione convenzionale e il ritorno a SI. Nessuna modifica ai referti. Per avviare Wrangler in questo ambiente il rilevamento delle interfacce Node è stato limitato a loopback.

Nessun dispositivo fisico né verifica remota. Usare insieme client e Worker aggiornati nelle prove successive. Un client storico non invia il nuovo comando. A2 rimane aperta per la distinzione tra drive mancante e apnea esplicita. Nessuna autorizzazione al rilascio. Per scartare il candidato conservare la base di sviluppo invariata. Nessuna migrazione di dati remoti.
