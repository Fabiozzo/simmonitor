# SIMTACT Medical 2.26-dev · Scenario Builder & Instructor Experience

Baseline DEV 2.25 `e797e7a`, verificata in `eedf8ff`. La 2.26 applica il motore esistente agli scenari e concentra la regia sulle operazioni del formatore.

## Incrementi

1. Contratto condiviso versionato e validazione del paziente iniziale, con sei casi sintetici localizzati. Le condizioni pregresse del substrato e i valori metabolici iniziali sono impostazioni distinte. [Contratto e matrice dell'autorità](SCENARIO-ENGINE.md)
2. Esecuzione autorevole nel Durable Object con catalogo di provenienza verificato, una sola autorità sul clock e applicazione singola delle azioni di fase. Avanzamento, ripetizione, pausa, manuale, ripresa, riavvio e conclusione sono comandi distinti.
3. Editor con modalità, configurazione guidata, azioni di fase ibride e impostazioni avanzate espandibili. Live mostra monitor, vitali, fase e autorità corrente, con accesso a terapie, ventilazione, azioni causali, rianimazione, esami e controllo manuale. [Percorsi ed esempi](INSTRUCTOR-WORKFLOWS.md)
4. EGA generate nelle due modalità fisiologiche, con diagnostica associata alle fasi e pubblicazione separata ai partecipanti. I campioni conservano i risultati al momento del prelievo. I formati SIMTACT e POCT condividono i dati.

## Verifiche

- `node --test --test-isolation=none tests/*.test.mjs` ha superato 210 test. Il comando standard `node --test tests/*.test.mjs` ha superato 24 file.
- I dossier di patologie, RSI, metabolismo prolungato, metabolismo e cardiopolmonare si rigenerano senza differenze. L'avvio dei sei esempi è coperto sia dai test di sessione sia dalle prove WebSocket.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato la suite Miniflare/WebSocket. Verificati cataloghi D1 sintetici, isolamento tra tenant e sessioni, ruoli, azioni concorrenti o duplicate, riconnessione, continuità del clock e dei compartimenti, EGA, diagnosi di fase, manuale, rianimazione e riavvio.
- In Chromium 158, su Worker locale, sono state verificate le interfacce IT a 360 px, DE a 390 px, FR a 768 px ed EN a 1440 px, due regie, monitor ICU e ventilatore T1. Il percorso a 360 px parte dalla creazione e dal salvataggio di un caso ibrido, prosegue con riapertura, avvio, terapia, azione causale, prelievo, pubblicazione del referto e conclusione. Le impostazioni avanzate restano chiuse. Sono stati provati anche tutti i preset e il salvataggio e la riapertura di una copia. Le larghezze smartphone usano touch emulato.
- La riconnessione del titolare e la ripresa del preset emorragico sono state verificate in Chromium con la pagina proprietaria in primo piano e con tracciamento dei comandi e delle risposte WebSocket. A 390 px un secondo test ha creato un caso ibrido con FC temporanea, verificato che il timer si fermi durante la pausa e confermato il ripristino del valore fisiologico a scadenza dopo la ripresa. Dopo due timeout nella cattura dello screenshot e nell'interazione con più tab, le prove di matrice e riconnessione sono state eseguite separatamente sul candidato `8428a36`. Le ripetizioni concluse non hanno rilevato errori di browser, console o HTTP.
- Controllo di sintassi, `git diff --check` e dry run con `wrangler.dev.jsonc` verificati. Il Worker di sviluppo usa i binding `SESSION`, `LIBRARY` e `ASSETS`.

## Limiti e verifica con i formatori

L'avvio fisiologico richiede un adulto in ritmo sinusale con vitali rappresentabili. Il temporaneo override di fase cambia la proiezione su regia e dispositivi mentre le EGA campionano i compartimenti del modello. L'editor usa fasi e ramificazioni esistenti, con una sola azione fisiopatologica per fase. Il modello di report del tenant e i domini fisiologici in backlog restano sviluppi separati. [Backlog](ROADMAP.md)

Le prove automatiche verificano i flussi in browser. Restano da osservare con formatori reali la facilità del primo caso su smartphone, la comprensione della cessione del clock e il riconoscimento del destinatario dei referti. [Percorso per il pilot](INSTRUCTOR-WORKFLOWS.md#prova-con-formatori)

## Rilascio DEV · 2026-12-05

Il commit applicativo `8428a36` è sul branch `simtact/physiology-command-center`. Il comando `npx wrangler deploy --config wrangler.dev.jsonc` ha pubblicato `simtact-dev` con ID Cloudflare `852862c4-d5e1-4854-9927-5e6180207979` e i soli binding `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Lo smoke test remoto ha verificato l'identità byte per byte degli otto asset aggiornati. In una nuova sessione sintetica due regie e un monitor hanno condiviso il preset ibrido emorragico. La seconda regia ha controllato la fonte e il Worker ha riconosciuto la ritrasmissione senza riapplicarla. Clock, compartimenti e prelievo EGA pendente sono rimasti coerenti. La prova ha verificato anche la proiezione per il monitor, la pausa alla disconnessione e la conclusione del caso.
