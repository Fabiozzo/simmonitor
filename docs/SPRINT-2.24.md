# SIMTACT Medical 2.24-dev · Metabolism, Oxygen Transport & Dynamic Blood Gas

Baseline rilasciata `cf8ea87`, documentata da `66da7d3`. La 2.23-dev approvata per la prosecuzione ha superato i 135 test automatici prima delle modifiche.

## Incrementi

1. Nucleo puro per bilanci di ossigeno e anidride carbonica, principio di Fick, deficit cumulativo, lattato ed equilibrio acido-base.
2. Integrazione con la meccanica respiratoria, la perfusione e il clock esistenti. Distinzione tra SaO₂ del paziente e misura SpO₂ del monitor. Resuscitation Engine e terapie mantengono autorità e continuità di stato.
3. Prelievo EGA arterioso nel pannello Esami, con archivio di sessione, supplementi manuali con provenienza ed esplicita pubblicazione. Formati SIMTACT e POCT locale su un unico risultato canonico.
4. Traiettorie riproducibili, prove di compatibilità, browser e verifica del rilascio DEV.

Il formatore trova un solo comando per il prelievo in una sessione integrata. Emoglobina, fabbisogno metabolico, riserva, FRC, ossigenazione apneica e impostazioni iniziali sono disponibili nei dettagli. Compartimenti interni, coefficienti, DO₂ e VO₂ fanno parte della documentazione e del dossier.

[Modello e fonti](METABOLISM.md) · [Dossier per la revisione](REVIEW-METABOLISM-2.24.md)

## Verifiche

- `node --test --test-isolation=none tests/*.test.mjs` ha superato 158 test. Anche `node --test tests/*.test.mjs` ha superato tutti i 17 file. La prova d'integrazione `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato le verifiche di concorrenza, isolamento tra tenant e sessioni, ruoli, pausa e riconnessione, disponibilità simulata, immutabilità dei risultati e pubblicazione selettiva.
- `node scripts/review-metabolism.mjs --check` riproduce 19 prove, con bilanci di massa e confronto appaiato. `node scripts/review-cardiopulmonary.mjs --check` riproduce le 15 traiettorie della 2.23. Il dossier farmacologico si rigenera con le stesse tabelle, e i 2.400 campioni neutri coincidono con la 2.21.1. In apnea in aria ambiente, dopo 75 s la PaCO₂ passa da 107,0 mmHg nella 2.23 a 48,2 mmHg nella 2.24 nella stessa sessione sintetica.
- Chromium 158 su Worker DEV locale con due regie a 390×844 touch e 1024×768, monitor ICU e T1. Verificati infusione, no-flow con SaO₂ arteriosa e SpO₂ indisponibile, ripresa del trasporto in RCP, ROSC, primo campione di raccordo identico nei compartimenti e riconnessione della regia. La prova riprende dalla fotografia congelata dopo riapertura e riacquisizione esplicita del clock.
- Chromium 158 ha verificato prelievo a un comando, due campioni a Hb 13 e 7 g/dL, attesa, storia, confronto, Na⁺ aggiunto manualmente, segnalazione fuori riferimento, template POCT con unità SI e pubblicazione selettiva verso monitor e schermo partecipanti. Verificati ritiro del referto e riconnessione del dispositivo. Matrice responsive IT 360×800, DE 390×844, FR 768×1024, EN 1440×900. Nessun errore JavaScript, di console o HTTP nelle prove concluse.
- `git diff --check`, sintassi JavaScript e dry run con `wrangler.dev.jsonc` verificati. Binding DEV `SESSION`, `LIBRARY` e `ASSETS`.

## Limiti residui

Compartimenti efficaci e coefficienti sperimentali richiedono revisione clinica. I tracciati ventilatori conservano la generazione 2.23. Gli analiti di metabolismo non implementato sono omessi o inseribili manualmente con provenienza distinta. Campioni venosi, emoderivati, funzione renale, elettroliti dinamici e personalizzazione completa e stampa dei template restano pianificati. Le prove touch usano viewport emulati.

## Rilascio DEV · 2026-12-04

Il commit `5495d94` è sul branch `simtact/physiology-command-center`. Il deployment è stato eseguito con `npx wrangler deploy --config wrangler.dev.jsonc`. Cloudflare ha pubblicato `simtact-dev` con versione `096b74ad-0724-462e-99e4-0e3a561cec41` e soli binding `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Dopo la pubblicazione, l'HTML e i tre asset metabolici e diagnostici verificati corrispondevano byte per byte al commit. In una nuova sessione sintetica sul Worker pubblicato, due regie hanno condiviso il clock e osservato un EGA passare da pendente a disponibile. Il tentativo di pubblicazione anticipata è stato respinto. Il referto POCT in unità SI è arrivato allo schermo partecipanti selezionato. Il monitor collegato ha continuato a ricevere soltanto lo stato previsto per il proprio ruolo.
