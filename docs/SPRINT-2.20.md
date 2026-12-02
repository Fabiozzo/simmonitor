# Sprint 2.20-dev — telemetria dei monitor

## Baseline

La 2.19-dev era allineata al branch remoto al commit `c4649fd`. Le correzioni emerse dalla revisione 2.18-dev erano già registrate e pubblicate su DEV. I 26 test della baseline sono passati prima delle modifiche alla telemetria.

## Raccolta, trasporto e identità

- Il monitor ricava i campioni dai valori che usa per il proprio rendering, dopo l’interpolazione locale e l'applicazione delle maschere dei sensori. Per il monitor spot, frequenza respiratoria e temperatura arrivano dai comandi e dalla misurazione del dispositivo. EtCO₂ viaggia nell'unità visualizzata. `null` distingue un valore assente da zero.
- NIBP trasmette fase del bracciale, pressione corrente del bracciale, ultimo esito disponibile, MAP, ora di completamento ed eventuale fallimento. ART trasmette valori e stato/ora dell’azzeramento. Allarmi e priorità usano codici a lista chiusa. Si trasmettono inoltre audio disattivato, muto o sospeso, derivazione, tracciati abilitati, layout, unità, stato dei sensori e altre impostazioni necessarie all’anteprima.
- Il browser conserva l’UUID in `sessionStorage`, con chiave per sessione e contesto tenant. Una ricarica o riconnessione nello stesso tab riusa l’identità. Un secondo socket già attivo con quell’UUID riceve un nuovo ID. Il Durable Object attribuisce anche un identificativo di connessione. Sequenze, epoche di connessione e notifiche di chiusura impediscono che pacchetti vecchi ripristinino una vista già sostituita.
- Sul WebSocket esistente, `telemetry` è distinto da `state` ed `evt`. Il Durable Object accetta pacchetti di massimo 3 KiB dal ruolo monitor e inoltra solo alle Regie del proprio oggetto sessione. In multi-tenant l’oggetto è risolto dal tenant autenticato e dal codice sessione, con demo separata. Il Worker rifiuta l’upgrade se l’header Origin è presente e differisce dall’origine richiesta.
- Le variazioni numeriche sono coalescenti a circa 2 Hz per dispositivo. Una modifica significativa, per esempio esito NIBP, allarme, audio o configurazione, può essere inviata dopo almeno 200 ms. Campioni identici fanno da heartbeat circa ogni secondo. Il Worker verifica frequenza, sequenza, schema, dimensione e ruolo. Nel socket hibernation attachment conserva solo metadati scalari di identità e deduplicazione.
- Il percorso di telemetria non legge o scrive lo stato paziente e non programma allarmi del Durable Object. I campioni restano effimeri in memoria nella Regia e non vengono scritti in D1, R2 o nello storage di sessione. Il payload non include note, dati anagrafici, identificativi clinici, immagini o video.

## Presentazione

Il selettore mostra i monitor con campioni freschi e distingue il dispositivo con un ID breve. Il badge LIVE e l'età del campione si riferiscono ai numeri ricevuti. I tracciati sono ricostruiti localmente con le funzioni esistenti a partire dai dati disponibili. Fasi, artefatti, filtri e geometria del display non sono acquisiti.

La Regia scarta campioni ritardati e dati fuori ordine. Dopo tre secondi senza dati freschi, o alla chiusura del flusso selezionato, passa alla proiezione dei target con un avviso e nasconde i dettagli remoti. La selezione resta disponibile al ritorno dello stesso dispositivo. L’anteprima si può anche impostare direttamente sui target. Regia e monitor precedenti continuano a usare i messaggi esistenti.

## Limiti

- La separazione tra tenant usa l’autorizzazione al momento dell’upgrade. Su DEV a sito singolo e in demo, l’accesso segue la modalità preesistente basata sul codice di sessione. Non sono stati verificati ambienti o binding di produzione.
- L’età usa l'orologio monotono della Regia ancorato al tempo server dell’handshake. Si tratta di una stima sensibile a ritardi di rete e allo scheduling del browser. Un tab inattivo può rallentare o interrompere la pubblicazione.
- Gli UUID identificano istanze di tab per sessione e non rappresentano l'hardware. La chiusura definitiva del tab può assegnare un nuovo ID. I monitor precedenti sono conteggiati dalla presenza, ma non hanno campioni selezionabili.
- I tempi delle misure NIBP e dell’azzeramento ART provengono dall’orologio del dispositivo. I campioni riflettono le letture del simulatore, inclusi i suoi comportamenti preesistenti. Il modello emodinamico resta soggetto alla revisione clinica della 2.19-dev.

## Verifiche

- `node --test tests/*.test.mjs` e `node --test --test-isolation=none tests/*.test.mjs`. Tutti i 38 test passati. Copertura di validazione, routing, frequenza, deduplicazione, sequenze, freschezza, letture e maschere del monitor, NIBP, ART, allarmi e regressioni fisiologiche e ventilatorie già presenti.
- `node --test tests/device-telemetry.integration.mjs`. Test passato con Worker locale in Miniflare e D1 sintetico in memoria. Due tenant con lo stesso codice, secondo codice nello stesso tenant, demo e ruoli dispositivo sono stati isolati. Sono stati rifiutati un upgrade senza autorizzazione, un Origin differente, pacchetti non autorizzati o malformati e una sequenza fuori ordine. Collisione di ID e riconnessione sono coperte. Con il baroriflesso attivo, la telemetria ha lasciato invariato lo snapshot paziente tra due tick autorizzati.
- Chromium headless con Playwright contro il Worker locale. Provati monitor singolo, ICU e defibrillatore simultanei, selezione, corrispondenza delle letture mostrate durante una rampa, NIBP prima e durante gonfiaggio e sgonfiaggio, esito positivo e fallimento. Provati ART e azzeramento, pausa audio, allarmi e priorità, sensori scollegati, cambio derivazione, timeout, disconnessione, ricarica con lo stesso ID e fallback con HTML client 2.19-dev. Il monitor spot è stato provato separatamente per frequenza manuale, temperatura misurata e cancellazione.
- Chromium a 360, 390, 768 e 1440 px, più 667 × 375 px in orizzontale. Ingrandimento, Esc, ripristino del focus e assenza di overflow sono passati. Le quattro lingue sono state provate con la telemetria attiva a 360 px. Baroriflesso e takeover manuale sono stati riprovati mentre il monitor trasmetteva. Restano da verificare Safari/Firefox, dispositivi touch fisici e carico prolungato.
- Il dry-run di `npx wrangler deploy --config wrangler.dev.jsonc` ha risolto esclusivamente `ASSETS`, `SESSION` e `LIBRARY`. I file di configurazione di deploy DEV e produzione sono rimasti invariati.

## Pubblicazione DEV

Il 2 dicembre 2026 il commit applicativo `5a55338` è stato pubblicato su `simtact-dev` con `npx wrangler deploy --config wrangler.dev.jsonc`. Versione Cloudflare `485a3f31-7a02-4b0c-9cf3-749f904201f1`. Lo smoke test remoto ha confrontato byte per byte i quattro asset aggiornati e verificato la modalità sito singolo, l’assenza dell’API media e il flusso WebSocket di telemetria, inclusa la notifica di disconnessione. [SIMTACT DEV](https://simtact-dev.fabiolanzi.workers.dev)
