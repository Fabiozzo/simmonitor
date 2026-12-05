# SIMTACT Medical 2.25-dev · Integrated Disease Engine

Baseline DEV 2.24.1 `4821f41`, documentata da `ed9d49e`. La 2.25 introduce profili fisiopatologici per la sessione libera adulta, con esercitazioni sintetiche riproducibili.

## Incrementi

1. Substrati deterministici per emorragia, shock distributivo a fenotipo settico, disfunzione ventricolare sinistra e destra, embolia polmonare e pneumotorace iperteso. Gravità, riserva, durata pregressa e progressione sono impostazioni distinte. [Modelli e fonti](DISEASE-MODELS.md)
2. Innesto sul clock e sugli ingressi dell'emodinamica, della ventilazione e del metabolismo. La pressione può rispondere al supporto mentre il substrato continua a evolvere. Il controllo della causa è esplicito. Arresto e ROSC restano comandi della regia.
3. Metabolismo V2 con proxy della perfusione microcircolatoria e dell'utilizzo tissutale, washout e clearance distinti. Gli equivalenti acidi accumulati nei tessuti sono una variabile esplicita, separata dal lattato arterioso. Le EGA riportano la qualità emodinamica al tempo del prelievo. I percorsi senza patologia conservano il modello precedente. [Metabolismo](METABOLISM.md)
4. Pannello Patologie con selezione, gravità, progressione e azioni causali. Durata, compensazione, riserva e tasso emorragico sono espandibili. Il comando Manuale cede subito l'autorità fisiologica. La regia mantiene le quattro lingue.

## Casi e autorità

Il profilo è eseguibile nella sessione libera adulta. La libreria conserva e valida il contratto versionato dei futuri casi dinamici e ibridi. In questa versione le fasi dei casi mantengono autorità sui propri vitali e reperti, anche se il documento include già il nuovo contratto. [Contratto dati](DISEASE-MODELS.md#contratto-opzionale-dei-casi)

## Verifiche

- `node --test --test-isolation=none tests/*.test.mjs` ha superato 198 test. Il comando standard `node --test tests/*.test.mjs` ha superato 22 file.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato la suite Miniflare/WebSocket. Verificati due regie sullo stesso clock, ruoli, isolamento di sessione e tenant, rifiuto di payload sovradimensionati o non validi, run e generazioni obsoleti, riconnessione, override e riservatezza della patologia. Il contratto ibrido si salva nel catalogo con D1 sintetico e conserva il comportamento delle fasi.
- `node scripts/review-disease.mjs --check` riproduce 16 traiettorie integrate, 6 campioni EGA e 5 prove metaboliche appaiate. I dossier storici cardiopolmonare, metabolico, metabolico prolungato e RSI si rigenerano senza differenze.
- Chromium su Worker DEV locale ha verificato IT 360 px, DE 390 px, FR 768 px ed EN 1440 px, due regie, monitor ICU e ventilatore T1. Il percorso emorragico comprende impostazioni avanzate, controllo della fonte da seconda regia, clock preservato, riconnessione, override e scenario legacy. I dispositivi mobili sono emulati.
- Sul candidato finale Chromium 158.0.8127.0 ha ripetuto i percorsi nelle quattro lingue. La prova con pneumotorace ha verificato il calo di compliance sul T1, la continuità del profilo durante arresto, RCP e ROSC, il recupero della compliance dopo l'azione causale e la nota sul campione EGA a flusso nullo in regia e ICU. Le prove completate si sono concluse senza errori JavaScript, di console o HTTP.
- Sul candidato finale, Chromium a 390 px ha verificato il passaggio da sepsi con metabolismo V2 a un caso tradizionale, con rilascio del clock e ripristino del percorso legacy. Il normalizzatore usato dal salvataggio conserva il contratto ibrido e la sua azione causale.
- Controllo sintattico dei JavaScript, `git diff --check` e dry run con `wrangler.dev.jsonc` superati. Il Worker DEV espone soltanto i binding `SESSION`, `LIBRARY` e `ASSETS`.

## Limiti

La 2.25 usa proxy didattici della microcircolazione, della funzione ventricolare e dell'acidosi. Emoderivati, compartimenti ventricolari indipendenti, cause immunologiche della sepsi e associazione operativa del motore alle fasi richiedono incrementi dedicati. I confronti con studi sperimentali servono alla revisione del modello. [Dossier riproducibile](REVIEW-DISEASE-MODELS-2.25.md)

## Rilascio DEV · 2026-12-05

Il commit applicativo `e797e7a` è sul branch `simtact/physiology-command-center`. Il comando `npx wrangler deploy --config wrangler.dev.jsonc` ha pubblicato `simtact-dev` con ID Cloudflare `93e8673d-4a08-43fb-b61d-4b02bd965807` e i soli binding `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Lo smoke test remoto ha verificato l'identità byte per byte dei dieci asset pubblicati. In una nuova sessione sintetica due regie hanno condiviso il clock e osservato la progressione emorragica. La seconda ha controllato la fonte con la perdita pregressa conservata. Il Worker ha respinto una generazione obsoleta, limitato i dati del monitor ai campi del dispositivo e sospeso il clock all'uscita della regia proprietaria.
