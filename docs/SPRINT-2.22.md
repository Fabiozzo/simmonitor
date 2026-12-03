# SIMTACT Medical 2.22-dev · Pharmacodynamics Engine

La revisione progettuale della 2.21.1-dev ha autorizzato questa integrazione. Le tarature del baroriflesso e della rianimazione restano congelate. [Modello e fonti](PHARMACOLOGY.md) · [Dossier sperimentale](REVIEW-PHARMACODYNAMICS-2.22.md)

## Architettura e continuità

- `public/pharmacology-core.js` è deterministico. Separa registro, conversione dimensionale, depositi di somministrazione, compartimento centrale, sito d'effetto e modulazione degli effettori. Il catalogo copre adrenalina, noradrenalina, dobutamina, atropina, amiodarone, adenosina e cristalloidi.
- Il Durable Object applica i comandi validati della regia autorizzata per ruolo, tenant, sessione e run. Gli ID di somministrazione vengono deduplicati nel registro. I partecipanti ricevono la fisiologia e la telemetria già previste. Registro e metadati terapeutici restano nella regia autorizzata.
- La farmacologia avanza sul clock fisiologico già esistente. Nel modello convenzionale la terapia modifica gli effettori una volta e il feedback usa la pressione risultante. Durante arresto e RCP l'arrivo dipende dall'ultimo campione simulato di perfusione polmonare. Il ritorno al modello convenzionale mantiene il raccordo dopo ROSC. La terapia resta attiva fra fasi e il riferimento meccanico pre-arresto conserva i driver senza ricontare gli effetti presenti.
- Il pannello Terapie è disponibile nella regia in IT/DE/FR/EN, con scorciatoia mobile, dose e unità esplicite, stato e cronologia. Boli e nuove infusioni richiedono un clock attivo. Con socket connesso le infusioni possono essere modificate o fermate anche con il clock sospeso. L'override esplicito azzera il contributo terapeutico e conserva il registro. Le azioni e gli scenari preesistenti mantengono la priorità manuale e funzionano senza registrare una seconda dose.
- Gli effetti elettrici sono reversibili e distinguono frequenza sinusale, conduzione AV e ritmi ventricolari. Il formatore può escludere l'applicazione dell'effetto AV. Il ritmo scelto, il recupero meccanico e l'esito di defibrillazione restano comandi espliciti.

## Verifiche

- Baseline 2.21.1-dev con 83 test superati. Sulla 2.22-dev, `node --test --test-isolation=none tests/*.test.mjs` ha superato tutti i 103 test e `node --test tests/*.test.mjs` tutti gli undici file. Il generatore ha confrontato esattamente 2.400 campioni neutri con la baseline pubblicata. Sono inclusi baroriflesso v1/v2, substrati compromessi, arresto, compressioni, ROSC e rearrest.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato l'integrazione WebSocket del Worker in Miniflare con D1 esclusivamente sintetico. Coperti autenticazione e isolamento di tenant/sessione/ruolo, metadati terapeutici riservati alla regia, unità e comandi malformati, replica di ID, stop infusione, perdita e nuova acquisizione del clock.
- Playwright e Chromium headless con Wrangler locale hanno verificato due regie e un monitor ICU. Il test copre bolo IO in no-flow, deduplicazione, distribuzione durante RCP, terapia conservata in pausa e durante il ROSC e il raccordo convenzionale, e override manuale. Un test indipendente ha esercitato anche la vecchia azione manuale dell'atropina e lo scenario preesistente di bradicardia, con registro senza nuove dosi.
- Otto prove responsive Chromium hanno coperto IT/DE/FR/EN a 360 × 800, oltre a 390 × 844, 768 × 1024, 1440 × 900 e 667 × 375 in orizzontale. A 390 px con tocchi emulati sono stati verificati peso per unità pro kg, bolo IV, infusione IO di cristalloide, variazione e stop con clock sospeso, assenza di doppio bolo alla riconnessione e registro conservato dopo l'override. Controllati focus, overflow e assenza di errori JavaScript. Screenshot mobile e desktop acquisiti.
- Le tabelle del dossier corrispondono al generatore. Verifiche di sintassi e `git diff --check` superate. Il dry-run usa `wrangler.dev.jsonc` e solo i binding `SESSION`, `LIBRARY` e `ASSETS`.

## Pubblicazione DEV · 2026-12-03

Il commit `8926a21` è stato pubblicato su `simtact/physiology-command-center` e distribuito con `npx wrangler deploy --config wrangler.dev.jsonc`. Versione Cloudflare `855583d4-c458-4732-bf1f-fed7b5998df9`. I binding sono `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Controllo post-deploy superato. I sette asset aggiornati coincidono byte per byte con il commit. `/api/me` conferma la modalità DEV standalone e `/api/media` restituisce 404. In una nuova sessione sintetica un bolo IO è rimasto al deposito durante l'arresto a 0/0, un ID ritrasmesso ha ricevuto conferma senza una seconda dose e il sito d'effetto ha iniziato a ricevere farmaco durante RCP. Il monitor ha ricevuto la fisiologia senza registro e la regia ha ripreso il controllo manuale. `main` e le risorse di produzione sono rimasti intatti.

## Limiti

Il compartimento efficace e il proxy di precarico non stimano concentrazioni, volemia clinica o risposta individuale. Dopo arresto dipendono da un modello di perfusione semplificato. Substrati elettrofisiologici, interazioni non additive, farmacologia respiratoria e metabolica restano in backlog. Rimane il precedente limite di rappresentazione della pressione convenzionale a 260/180 mmHg. Se l'uscita supera il campo del simulatore, il clock si arresta e la regia può operare in manuale. È un limite software. Safari, Firefox e dispositivi fisici restano da verificare. I profili numerici sono in attesa di revisione clinica.
