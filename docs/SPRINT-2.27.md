# SIMTACT Medical 2.27-dev — Session History, Debriefing & CRM

Baseline `bf3623c` sul branch `simtact/physiology-command-center` e runtime DEV 2.26 verificato a `8428a36`. Lo sprint aggiunge un registro condiviso delle esercitazioni e un debriefing riservato alla regia. I domini fisiologici continuano a usare lo stato e il clock precedenti.

## Incrementi

1. Il core puro `event-core.js` definisce il contratto versione 1, la sequenza, i limiti, le metriche e i formati di esportazione con test deterministici.
2. `history-capture.js` seleziona le azioni significative dallo stato confermato, dai journal di dominio e dalla telemetria già validata. `session-history.js` coordina le esecuzioni; il Worker salva le mutazioni della cronologia insieme agli aggiornamenti autorevoli pertinenti.
3. Live aggiunge il flusso recente e una nota CRM rapida. Debriefing presenta durata, filtri, cursore, campioni, interventi, diagnostica, note, esportazioni e stampa in IT/DE/FR/EN.
4. La validazione copre percorsi classici e fisiologici, più regie e dispositivi, isolamento, riconnessione e una sessione sintetica prolungata.

## Decisioni

- Sequenze attribuite dal Durable Object entro l'esecuzione. Il tempo reale di registrazione viene dal server, il tempo simulato dallo stato autorevole quando disponibile. Le sessioni manuali hanno durata reale anche senza un tempo simulato.
- Registrazione condivisa dei comandi accettati e delle osservazioni, con fonti separate. Diagnostica e rianimazione usano ricevute per le ritrasmissioni identificate. Import di terapie iniziali dal journal e accesso ai reperti attraverso il percorso diagnostico esistente.
- Campioni canonici ogni circa 5 s quando c'è un aggiornamento utile, con campioni aggiuntivi per azioni significative. Telemetria campionata fino a ogni 10 s e tre monitor per esecuzione. Pressioni memorizzate dai canali ART validi o dalla NIBP valida. I campioni mancanti e le disconnessioni restano lacune. La proiezione temporanea è una serie distinta dai dati canonici e dalle misure dei dispositivi.
- Fino a cinque esecuzioni per sessione e sette giorni dalla chiusura, entro la durata residua della sessione. Fino a 180 eventi, 240 punti trend e 90 KiB per esecuzione. Il troncamento è visibile, gli shock mantengono contatori aggregati e la regia può eliminare le esecuzioni concluse.
- Metriche espresse come contatori dell'esercitazione, con esiti elettrico e meccanico separati. I report identificano la simulazione e le note sono riservate alle regie. La possibilità di riuso del contratto per LIVE richiede un progetto separato con requisiti e percorsi propri.

## Verifiche

- `node --test tests/*.test.mjs` ha superato tutti i 26 file. `node --test --test-isolation=none tests/*.test.mjs` ha confermato 221 test individuali. Il test di esercitazione prolungata ha eseguito 3.600 aggiornamenti in 30 minuti simulati con telemetria, mantenendo il limite di 240 punti e il budget di 90 KiB. È una prova deterministica in memoria.
- I controlli `--check` dei dossier patologia, RSI, metabolismo prolungato, metabolismo e cardiopolmonare hanno riprodotto i riferimenti esistenti.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato un test WebSocket end-to-end con Miniflare, in 47,4 s. Ha esercitato scenari tradizionali, dinamici e ibridi, sessione libera, due regie, isolamento ruolo/tenant/sessione, riconnessione, terapia con infusione, rianimazione, ventilazione, diagnostica, archiviazione e cancellazione. Lo stesso identificativo di shock inviato da entrambe le regie ha prodotto una sola revisione e un solo evento. I campioni non disponibili e la disconnessione sono rimasti nulli.
- Chromium 158.0.8127.0 ha verificato la scheda alle larghezze IT 360, DE 390, FR 768 ed EN 1440 px. Il percorso ha incluso due regie, monitor ICU e ventilatore T1, nota CRM dal Live, fluidi, controllo della causa, diagnostica pubblicata, filtri, cursore, nota retrospettiva ed esportazioni JSON e CSV. Smartphone e tablet erano emulati con viewport e touch. La prima prova ha rilevato che il Debriefing poteva riaprire una sessione libera precedente. Dopo il fix, il candidato finale ha selezionato correttamente l'esercitazione appena conclusa e ha completato il percorso senza errori JavaScript o HTTP.
- Il dry run di Wrangler con `wrangler.dev.jsonc` ha esposto esclusivamente i Durable Objects `SESSION` e `LIBRARY` e gli asset. I file di configurazione sono identici alla baseline.

## Limiti

I campioni conservati danno un contesto temporale approssimativo. Una sessione lunga può perdere la parte iniziale delle serie e delle annotazioni. Gli intervalli tra somministrazioni e l'elenco dei reperti dipendono dagli eventi ancora presenti. Le ricevute per la deduplicazione sono limitate e i vecchi client che inviano comandi senza identificativo mantengono le garanzie disponibili nei domini originali. I referti e le note fungono da supporto al debriefing di simulazione.

## Rilascio DEV · 2026-12-05

Il commit applicativo `3c2f8f3` è sul branch `simtact/physiology-command-center`. Il comando `npx wrangler deploy --config wrangler.dev.jsonc` ha pubblicato `simtact-dev` con ID Cloudflare `7e3b7eb0-51e8-4ac4-bc98-1e92dcdb78e2` e i soli binding `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Lo smoke test remoto ha verificato `multi:false` e l'identità byte per byte dei cinque asset aggiornati rispetto al commit. In una nuova sessione sintetica, due regie e un monitor hanno ricevuto i vitali aggiornati. La seconda regia ha ricevuto l'annotazione CRM e il Worker ha deduplicato la ritrasmissione. Il trend canonico è stato conservato. Il monitor è rimasto privo della cronologia e delle note anche dopo una richiesta esplicita. Al termine è stata cancellata la cronologia dell'esecuzione di prova.

[Guida per il formatore](DEBRIEFING.md) · [Contratto, clock e policy](EVENT-ENGINE.md)
