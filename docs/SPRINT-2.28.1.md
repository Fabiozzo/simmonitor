# SIMTACT Medical 2.28.1-dev

Baseline pubblicata `2e576fe` (2.28-dev). Verifiche su dati sintetici, con congelamento funzionale e percorso formatore invariato.

## Matrice dei rilievi

| Rilievo | Stato | Evidenza o gate |
| --- | --- | --- |
| Perdita della cronologia con rollback diretto a 2.27 | Aperto per il rollback binario, ripristino alternativo verificato | Codec v2 con lettura v1, migrazione atomica su prima scrittura, blocco delle versioni future e ripristino con build compatibile. Baseline avviata sulla copia precedente. |
| Quote concorrenti e divergenza D1/R2 | Corretto localmente | Riserva condizionale atomica, stati `uploading`, `deleting`, `deleted`, idempotenza e riconciliazione in quiescenza. |
| Riscrittura dell'intero run | Corretto localmente | 60% in meno di JSON scritto nel profilo da 120 minuti, stessa copertura, più chiavi salvate. |
| Frame WebSocket immutati | Ridotto per schermo | Elisione dei tick privi di cambiamenti di pubblicazione. Stato partecipante e regia completo all'aggancio e regia confermata a ogni comando come prima. |
| MIME dichiarato e corpo del provider e-mail nei log | Corretto per i casi riprodotti | Firma iniziale, flusso a lunghezza fissa, rimozione dei dettagli del provider mail. Verifica del formato completo e scansione allegati rinviate. |
| CSP e dipendenze | Correzioni e follow-up | CSP asset con script e stile inline, aggiornamento Wrangler dopo audit. Estrazione degli handler e revisione policy più stretta rinviate. |
| MFA, rete, revoca e credenziali | Rinviato allo staging approvato | Prove applicative di revoca ripetute localmente. Proposta separata per MFA, rate limiting distribuito e gestione privilegiata. |
| Staging remoto | Aperto, NO-GO | Piano operativo disponibile. Nessun binding remoto o DNS modificato. |
| Pilot e revisione indipendente | Aperto per prova fisica e feedback | Percorso formatore mantenuto. Il candidato non costituisce un rilascio di produzione. |

[Audit](TECHNICAL-AUDIT.md) · [Sicurezza](SECURITY-REVIEW.md) · [Prestazioni](PERFORMANCE-REVIEW.md) · [Piano staging](STAGING-MULTI-TENANT.md) · [Gate](PRODUCTION-READINESS.md)

## Aggiornamento e recupero

1. Prima di abilitare il candidato in un ambiente condiviso, chiudere o sospendere le esercitazioni in fase di aggiornamento. Esportare i rapporti JSON e CSV e verificare che contengano le annotazioni, gli interventi e la copertura attesa. In locale fermare la runtime e copiare la directory completa di persistenza con Wrangler e workspace isolati. Per storage remoto registrare solo checkpoint recuperabili e verificati per le stanze da conservare. I report sono archivi consultabili. La continuità del clock richiede la copia di storage.
2. Avviare il candidato sulla copia di lavoro. Riagganciare la regia, verificare note e cronologia, scrivere un evento sintetico e interrompere la runtime. Riaprire con una build che legge lo storage 2, verificare l'evento e la fisiologia, quindi riprendere esplicitamente se il clock ha perso l'owner. È il recupero che conserva le scritture successive alla migrazione.
3. Per tornare al binario 2.28 avviare separatamente la sua copia pre-aggiornamento. Conservare il dataset più recente, esportare dalla build compatibile con lo storage 2 e allegare i report al debriefing. Il checkpoint precedente conserva quello che era già presente al momento della copia. Le operazioni posteriori si trovano solo nel dataset recente.
4. Vietare il rollback binario in-place verso 2.27 o 2.28. Un binario storico non riconosce le nuove radici e può applicare retention o riscritture sullo stesso storage. Il ripristino di staging remoto, incluso il comportamento del clock e la revoca, resta un collaudo indipendente.

Il test con Miniflare parte dal Worker archiviato, annota, esporta, trasferisce la copia locale alla nuova build, annota di nuovo, interrompe, riapre e verifica entrambi gli eventi. Avvia quindi la build precedente sulla sua copia pre-aggiornamento e verifica l'annotazione preesistente. Un test di storage inietta un errore prima del commit, controlla il checkpoint intatto e verifica il rifiuto di una versione futura. [Contratto](EVENT-ENGINE.md)

## Verifiche e rilascio

- `node --test tests/*.test.mjs` con 29 suite passate per regressioni fisiologiche, legacy, storage e retry upload del browser. La fault injection usa SQLite in memoria per transazioni D1 e un doppio R2, con guasti prima e durante l'I/O, risposta R2 persa e transazione D1 di pubblicazione interrotta.
- `SIMTACT_BASELINE_WORKER=<archivio>/src/worker.js node --test --test-isolation=none tests/dev-room.integration.mjs tests/device-telemetry.integration.mjs tests/staging-multi.integration.mjs tests/history-upgrade.integration.mjs` con sei prove passate su fixture Miniflare in loopback. Il catalogo è provato anche con richieste concorrenti sul D1/R2 emulato e con una copia di persistenza riaperta.
- `node scripts/review-reliability.mjs` su baseline e candidato, stanze da 30, 60 e 120 minuti simulate. [Misure ed estimazioni](PERFORMANCE-REVIEW.md)
- `SIMTACT_BROWSER_PILOT=1 node tests/instructor-browser.integration.mjs` su Chromium, Firefox e WebKit contro il profilo DEV locale, viewport 360, 390, 768 e 1440 px, IT/DE/FR/EN. Nessuna prova fisica o feedback reale acquisito.
- `npm audit --json` con zero vulnerabilità note dopo l'aggiornamento. Dry run Wrangler con `wrangler.dev.jsonc` e `wrangler.staging-multi.jsonc`. Solo il profilo locale multi-tenant risolve i binding sintetici `DB` e `MEDIA`.

**Rilascio pubblico sospeso alla verifica del checkpoint delle stanze DEV da conservare.** Il dry run verifica il bundle e l'isolamento della configurazione. Il collaudo di recupero ha riguardato copie locali. Il rollback da console Cloudflare sullo stesso storage resta incompatibile. Produzione e staging remoto rimangono NO-GO. [Gate](PRODUCTION-READINESS.md)

## Integrazione della revisione indipendente

Il candidato di remediation aggiunge clock server con sottopassi, rollback protetto verso il comportamento legacy 2.15, riserva di capacità regia, retention esplicita, protezioni delle ricevute e correzioni per le sessioni amministrative e i DO registrati. I test originali di Claude sono stati recuperati e ripetuti su copie locali. L'analisi del lattato conferma il rilievo senza modificare i coefficienti. Il piano 2.29 si ferma a workflow e mockup. [Risposta ed evidenze](INDEPENDENT-AUDIT-2.28.1.md) · [Mockup 2.29](UX-2.29.md)

## Chiusura del candidato

Il checkpoint Git include la remediation indipendente. Per i dati, l'inventario DEV in sola lettura ha rilevato 35 oggetti `SESSION` con dati persistiti. Il ripristino sintetico è stato verificato separatamente. La verifica del backup dello stato remoto resta aperta, quindi il deploy DEV è sospeso. [Procedura e blocco verificato](DEV-STATE-CHECKPOINT.md)
