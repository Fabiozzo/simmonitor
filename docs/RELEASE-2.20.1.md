# SIMTACT Medical 2.20.1-dev · verifica di rilascio

**Data di rilascio:** 3 dicembre 2026.

La base tecnica era la 2.20-dev con la correzione di sincronizzazione `0afd92e`. I 47 test automatici della base sono passati prima di intervenire sul modello. Il nuovo rilascio include quella correzione. [Prerequisiti della 2.21](REVIEW-2.21-PREREQUISITES.md)

La nuova attivazione dinamica usa il modello v2 con riferimento nominale indipendente dalle condizioni iniziali, riserve globali e per effettore e riempimento continuo. Le corse v1 già salvate proseguono o riprendono nella versione originale. La Regia mostra la riserva globale e rende disponibili le riserve individuali in una sezione espandibile. Una Regia con asset in cache della 2.20-dev non interpreta il modello v2 e richiede l’aggiornamento. I monitor precedenti continuano a ricevere i target HR e PA.

Le traiettorie e le ipotesi sono indirizzate a Fabio per la revisione clinica che precede il Resuscitation Engine. [Dossier clinico](REVIEW-BAROREFLEX-2.20.1.md)

## Verifiche

- `node --test tests/*.test.mjs` e `node --test --test-isolation=none tests/*.test.mjs`. Passati tutti i 54 test. Copertura del riferimento fisso anche in condizioni iniziali patologiche, delle riserve indipendenti, della tachicardia non obbligatoria, del riempimento, della saturazione, della stabilità, del ripristino, delle transizioni e della serializzazione v1/v2. Resta coperta la precedenza dell'override e dei casi sul clock.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs`. Passato in Miniflare con D1 esclusivamente sintetico. Verificate attivazione v2 con volemia già ridotta, modifiche concorrenti da due Regie, solo tick del proprietario, sospensione e ripresa fedele. Passata anche la matrice di isolamento per origine, tenant, sessione e ruolo.
- Chromium headless tramite Playwright con Wrangler locale. Verificati due Regie e un monitor con telemetria, campi sincronizzati anche con focus su un altro controllo, attivazione con riferimento 89 mmHg e volemia già ridotta, vasocostrizione con FC stabile a riserva cronotropa zero, modifiche live dei tre canali, sospensione e ripresa, override diretto FC/PAS, due fasi del caso PNX e ricezione target da un monitor 2.20-dev con HTML e motore precedenti. Verificati 360, 390, 768 e 1440 px, 667 × 375 px in orizzontale, e accesso da tastiera ai controlli nelle quattro lingue a 360 px.
- `node scripts/review-baroreflex.mjs` e `node scripts/review-baroreflex.mjs --compare` hanno rigenerato le tabelle v1 e comparative. Entrambi gli output coincidono con i rispettivi blocchi nei dossier. Nessuna risorsa di produzione è stata usata per le simulazioni.
- `npx wrangler deploy --config wrangler.dev.jsonc --dry-run --outdir /tmp/simtact-201-bundle` ha risolto esclusivamente `ASSETS`, `SESSION` e `LIBRARY`. I file di configurazione di deploy DEV e produzione sono rimasti invariati.

Restano aperte la revisione clinica delle nuove traiettorie e le prove su Safari, Firefox e dispositivi fisici. Il gate multi-tenant per `main` resta descritto nel [piano di staging](STAGING-MULTI-TENANT.md).

## Pubblicazione DEV

Pubblicato il 3 dicembre 2026 il commit applicativo `97c20a4` con `npx wrangler deploy --config wrangler.dev.jsonc`. Versione Cloudflare `b0d59374-f0c0-4675-8618-4133cb498e34`. Lo smoke test remoto ha confrontato byte per byte i quattro asset aggiornati e verificato modalità sito singolo, assenza dell’API media, attivazione v2 da una condizione ipovolemica, risposta vasocostrittrice con riserva cronotropa a zero e precedenza dell’override manuale. [SIMTACT DEV](https://simtact-dev.fabiolanzi.workers.dev)
