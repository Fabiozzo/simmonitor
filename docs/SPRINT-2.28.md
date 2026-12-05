# SIMTACT Medical 2.28-dev — Reliability, Security & Production Readiness

Baseline `b8d8039` sul branch `simtact/physiology-command-center`, con release 2.27-dev verificata alla versione Cloudflare `7e3b7eb0-51e8-4ac4-bc98-1e92dcdb78e2`. Sprint di consolidamento con modelli fisiologici e scenari esistenti.

## Incrementi

1. Audit dal codice precedente alla 2.16, riproduzione dei casi prioritari e regressioni per autorizzazione, migrazioni e compatibilità di protocollo.
2. Invito regia per sessioni DEV, viste partecipante a campi ammessi, verifica della pubblicazione diagnostica, revoca e payload limitati. Casi DEV privati per stanza, con lettura del precedente archivio condiviso.
3. Eventi prioritari e budget trend distinti, compattazione su più risoluzioni, marcatori di assenza e perdite esplicite nel debriefing e nelle esportazioni.
4. Stato del clock in testata, con pausa confermata distinta dalla perdita di connessione. Nessun recupero automatico del tempo o cambio dei modelli. Cache dell'app versionata.
5. Configurazione staging solo locale e sintetica, verifica di migrazione, isolamento e recupero. Inventario asset e protocollo del pilot.

## Verifiche di rilascio

- `node --test --test-isolation=none tests/*.test.mjs` ha superato 227 test sul candidato. Il comando standard `node --test tests/*.test.mjs` ha superato i 27 file.
- `node --test --test-isolation=none tests/dev-room.integration.mjs tests/device-telemetry.integration.mjs` ha superato entrambe le integrazioni. Copre invito DEV, secondo formatore, libreria riservata, isolamento per ruolo e sessione, telemetria, scenari tradizionali e fisiologici, due regie concorrenti, stop del clock, rianimazione, EGA e debriefing.
- `node --test --test-isolation=none tests/staging-multi.integration.mjs` ha superato tre integrazioni su risorse sintetiche. Verifiche di migrazione concorrente, autenticazione, cookie, host personalizzati, Origin, autorizzazioni per ruolo, pubblicazione e ritiro dei reperti, reset password monouso, revoca su TCP e ripristino di D1, R2 e Durable Objects. [Staging](STAGING-MULTI-TENANT.md)
- I controlli `--check` dei dossier patologia, RSI, metabolismo prolungato, metabolismo e cardiopolmonare hanno riprodotto i riferimenti. Sono stati eseguiti anche i generatori di baroriflesso, rianimazione, confronto rianimazione con il modello 2.21 e farmacodinamica.
- Chrome 158.0.8127.107, Edge 158.0.4370.61, Firefox 159.0 e WebKit GTK 27.2 hanno superato le prove IT a 360 px, DE a 390 px, FR a 768 px ed EN a 1440 px, la prova in orizzontale touch e il percorso di riconnessione, passaggio del clock e ripresa esplicita. In WebKit il touch verticale e orizzontale sono stati verificati con contesti separati; il ridimensionamento e il ripristino del focus da tastiera sono stati verificati a desktop. I primi tentativi avevano focus intermittente nel port GTK.
- La verifica visiva a 360 px ha rilevato un taglio dell'etichetta Debriefing con il font di fallback. La correzione CSS è stata verificata in 32 combinazioni di motore, lingua e larghezza 360 o 390 px, con etichetta intera e target di almeno 44 × 44 px.
- Chrome ha completato anche il pilot sintetico con duplicazione e riapertura del caso, due regie, ICU e T1, fasi, controllo della causa, terapia, CRM, EGA pubblicata ed esportazioni. Verificati anche arresto, compressioni, interruzione, applicazione elettrica e comando ROSC separati. La 2.27 isolata ha riprodotto la vecchia indicazione di fisiologia attiva mentre la seconda regia era offline. [Protocollo e prove fisiche](PILOT-INSTRUCTORS.md)
- Il dry run di `wrangler.dev.jsonc` ha risolto esclusivamente `SESSION`, `LIBRARY` e `ASSETS`. La configurazione di staging separata è stata verificata con binding e avvio locale.
- Le prove da 30, 60 e 120 minuti simulati usano il percorso reale del Durable Object con tempo virtuale e sostituti locali per socket e storage. Nel carico finale di due ore sono rimasti rappresentati tutti i campioni trend e tutti gli eventi prioritari. Il limite indipendente degli eventi ha rimosso 1.234 osservazioni non prioritarie e ne ha esposto il conteggio. Le stime di costo usano tariffe ufficiali e ipotesi documentate; le misure sono locali. [Prestazioni](PERFORMANCE-REVIEW.md)

## Limiti

I report 2.27 restano leggibili. La risoluzione dei punti più vecchi è ridotta e le esportazioni indicano lacune, aggregazioni e perdita di eventi quando si superano i nuovi budget. I dati della demo pubblica devono essere sintetici. Il codice breve identifica i dispositivi della demo; le vecchie sessioni DEV richiedono una nuova stanza per ottenere l'invito privato della regia. I test su dispositivi emulati e lo staging locale lasciano aperti i gate per il collaudo fisico, i domini remoti e la produzione.

## Rilascio DEV · 2026-12-05

Il commit applicativo `d71eaf2` è sul branch `simtact/physiology-command-center`. Il comando `npx wrangler deploy --config wrangler.dev.jsonc` ha pubblicato `simtact-dev` con ID Cloudflare `15ac1496-54c3-42a9-87a9-e30a8e8ee3fb`. Il rilascio usa esclusivamente i binding `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Lo smoke test remoto ha verificato `multi:false`, `privateDemo:true` e otto asset identici al commit. Il Worker ha rifiutato l'accesso regia con il solo codice. Due regie autorizzate e un monitor sintetico hanno verificato deduplicazione delle annotazioni CRM, persistenza del trend e proiezione circoscritta al ruolo. Lo storico dell'esercitazione è stato archiviato, verificato e cancellato al termine della prova.

[Audit tecnico](TECHNICAL-AUDIT.md) · [Sicurezza](SECURITY-REVIEW.md) · [Prestazioni](PERFORMANCE-REVIEW.md) · [Gate](PRODUCTION-READINESS.md) · [Pilot](PILOT-INSTRUCTORS.md)
