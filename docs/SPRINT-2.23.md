# SIMTACT Medical 2.23-dev · Cardiopulmonary Integration

## Risultato

La fisiologia integrata usa un solo stato paziente e il clock esistente della sessione. Parte dai vitali correnti della 2.22.1-dev e può evolvere con respirazione spontanea, apnea o ventilazione da dispositivo. Le variazioni del ventilatore conservano il profilo cardiovascolare, le terapie e il tempo simulato. Il comando manuale torna prioritario su modifica diretta dei vitali. Gli scenari già registrati conservano il percorso legacy.

## Decisioni architetturali

- `public/respiratory-core.js` contiene meccanica, previsione legacy e scambio gassoso deterministico. `public/index.html` continua a disegnare i dispositivi e gestire le misure e gli allarmi. Il percorso legacy mantiene gli algoritmi ventilatori, i tempi APRV/DuoPAP e il margine di pressione sopra PEEP.
- `public/cardiopulmonary-core.js` calcola un ritorno venoso e carichi ventricolari medi. `src/session-cardiopulmonary.js` collega questi risultati all'attuale solver cardiovascolare e alla proiezione dei gas, integrando un solo campione alla volta. Il Worker applica le impostazioni del ventilatore della sessione e conserva l'ordinamento delle regie.
- In arresto, RCP e ROSC la rianimazione determina il flusso polmonare. Il ventilatore, se in uso, determina gli atti e la ventilazione alveolare. In sua assenza resta il comando semplificato già disponibile. Il baroriflesso convenzionale attende il passaggio esplicito dopo ROSC.
- La regia mantiene i comandi operativi e i preset accessibili. Le stime PaCO₂, PaO₂, SaO₂, ventilazione alveolare e pressione pleurica si trovano nella sezione espandibile della scheda Ventilazione. La Device Telemetry continua a mostrare le osservazioni dei dispositivi collegati.

[Matrice delle responsabilità, approssimazioni e fonti](CARDIOPULMONARY.md) · [Dossier per la revisione clinica](REVIEW-CARDIOPULMONARY-2.23.md)

## Verifiche

- Baseline 2.22.1-dev (`c8de6cd`), 112 test automatici superati prima delle modifiche.
- L’estrazione riproduce 104 combinazioni legacy di modo, evento respiratorio e ossigeno, compreso ASV. Il dossier farmacologico si rigenera con le stesse tabelle, e il confronto neutro con la versione storica mantiene 2.400 campioni identici.
- `node --test --test-isolation=none tests/*.test.mjs` ha superato 135 test. Anche `node --test tests/*.test.mjs` ha superato tutti i file di test. La prova Miniflare `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha verificato WebSocket reali, isolamento di tenant e sessioni, ruoli, messaggi inammissibili, due regie e autorità del ventilatore e del clock.
- `node scripts/review-cardiopulmonary.mjs --check` ha riprodotto le 15 traiettorie salvate. `git diff --check`, la sintassi JavaScript dell'app e il dry run con `wrangler.dev.jsonc` hanno superato le verifiche. La configurazione DEV espone `SESSION`, `LIBRARY` e `ASSETS`.
- In Chromium 158, su schermo touch emulato 390×844, il flusso T1 → infusione dal pannello Terapie → arresto → RCP → ritmo sinusale → ROSC → passaggio alla fisiologia integrata ha preservato ventilazione e infusione. Il primo campione WebSocket dopo il passaggio ha mantenuto esattamente i sei vitali, lo stato dei gas, il flusso e lo stato terapeutico. Nessun errore JavaScript, di console o di caricamento nella prova.
- In Chromium 158 su desktop e Worker DEV locale, due regie hanno mantenuto un unico clock e ricevuto lo stesso stato. Con monitor ICU in telemetria LIVE si sono verificati l'espansione dell'anteprima, il primo campione a FC 50 e PA 96/61, i preset spontaneo e apnea, e le modifiche a PEEP e FiO₂ dal T1 e dall'EM7. Lo standby del T1 e la chiusura del WebSocket dell'EM7 hanno ripristinato l'apnea con drive zero e clock attivo. L'override SpO₂ eseguito dalla seconda regia ha mantenuto il valore su entrambe e rilasciato il clock. Le tre fasi del caso BPCO hanno riprodotto i vitali originali. Zero errori JavaScript o di console nelle prove concluse.
- La verifica responsive in Chromium 158 ha coperto IT 360×800, DE e FR 390×844, FR 768×1024, EN 1440×900 ed EN 667×375. Le sezioni specialistiche partono chiuse, si aprono con touch o mouse e mostrano tutte le etichette e le misure senza tagli o scorrimento orizzontale. Zero errori JavaScript o di console. Le dimensioni touch sono emulazioni Chromium.

## Limiti

La resistenza polmonare, le pressioni pleuriche, l’effetto dell’ipovolemia e i carichi ventricolari sono approssimazioni a valori medi. Il passaggio da compressioni a perfusione spontanea può produrre il calo pressorio di breve durata mostrato nel dossier. Il successivo raccordo al motore convenzionale conserva l'ultimo campione. La calibrazione per singola patologia, i compartimenti ventricolari indipendenti e gli effetti della ventilazione sul flusso generato dalle compressioni rimangono da sviluppare. La 2.24 coprirà metabolismo, trasporto tissutale e acido-base. La libreria terapeutica resta invariata, con ingressi respiratori predisposti per uno sviluppo successivo. Il dossier verifica traiettorie didattiche e richiede revisione clinica.

## Rilascio DEV · 2026-12-04

Il commit `cf8ea87` è sul branch `simtact/physiology-command-center`. Il deployment è stato eseguito con `npx wrangler deploy --config wrangler.dev.jsonc`. Cloudflare ha pubblicato `simtact-dev` con versione `78ef8d2d-caf9-4ac9-9fdc-3481d2b06adf` e soli binding `SESSION`, `LIBRARY` e `ASSETS`.

Dopo la pubblicazione, l'HTML e i tre moduli verificati corrispondevano byte per byte al commit. Uno smoke test in una sessione sintetica nuova ha collegato regia, ventilatore e monitor via WebSocket, confermato il primo campione a 50 bpm e 125/78 mmHg, verificato un tick con ventilazione meccanica a 18 atti/min e rilevato lo scollegamento del ventilatore. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)
