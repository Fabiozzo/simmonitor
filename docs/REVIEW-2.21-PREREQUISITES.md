# Revisione indipendente di Claude · prerequisiti 2.21

**Baseline:** SIMTACT Medical 2.20-dev, commit `3ba654f`. Claude ha riportato 38 test automatici e un test di integrazione superati, tre monitor differenti, ventilatore EM7 e nessun errore JavaScript.

## A · Sincronizzazione della Regia

Claude ha osservato un breve ritorno a uno stato precedente durante l’evoluzione fisiologica. Il caso è stato riprodotto in Chromium con un Worker locale della 2.20-dev. In una sessione con baroriflesso attivo, è stata ritardata la consegna di un override manuale a FC 101 e PAS 131. Un tick valido arrivato nel frattempo ha riportato la Regia a FC 75 e PAS 114 e rimostrato il collegamento fisiologico attivo. Dopo la conferma manuale, la consegna dello stesso tick in ritardo ha fatto arretrare anche la revisione mostrata.

Il Durable Object serializza aggiornamenti manuali e tick e attribuisce revisioni alle proprie scritture. Un tick può quindi avere una revisione server più recente dell'ultimo snapshot noto al browser e precedere comunque l’applicazione dell’intento manuale già mostrato in locale. Nella 2.20-dev la Regia rimpiazzava sia la vista sia la base delle modifiche locali a ogni snapshot WebSocket, senza confrontare la revisione. Anche la revoca client dell'autorità del clock veniva valutata sul messaggio prima di controllarne la validità. La telemetria del monitor viaggia su un tipo di messaggio separato e non partecipa alla regressione.

La correzione conserva lo snapshot canonico più recente per il socket attuale. Durante l’attesa di conferma riapplica l’ultimo intento locale per ciascun campo modificato, con gestione separata delle singole transizioni. Il server inserisce la conferma nello snapshot già salvato e la invia solo al socket che ha richiesto la modifica. Una conferma tardiva può rimuovere gli intenti corrispondenti senza cambiare revisione canonica o autorità. Il token del clock continua a essere controllato dal Durable Object. La chiusura del socket scarta gli intenti in attesa. La Regia adotta lo snapshot della nuova connessione e la fisiologia sospesa richiede la riattivazione esplicita. Un Worker precedente resta compatibile e non negozia la protezione degli intenti in volo.

### Evidenze di regressione

- Gli stessi test deterministici di `tests/regia-sync.test.mjs`, eseguiti con la 2.20-dev originale, hanno prodotto sette fallimenti su nove. Includevano la perdita temporanea dell’override, la conferma di una modifica più vecchia, la regressione delle transizioni e la revoca dell’autorità da parte di uno snapshot obsoleto.
- `node --test tests/*.test.mjs` e `node --test --test-isolation=none tests/*.test.mjs`. Tutti i 47 test individuali passati sulla correzione. Nove prove mirate coprono sovrapposizione tick e override, modifiche multiple, conferme indirizzate al mittente, pacchetti obsoleti, clock, riconnessione e compatibilità.
- Chromium con Worker locale sulla correzione ha mantenuto FC 101 e PAS 131 mentre l’override era in volo. Il monitor ha poi ricevuto i target manuali. La consegna tardiva del tick non ha cambiato FC, revisione o stato del collegamento. Verificata anche la riconnessione su WebSocket diretto con sospensione del riflesso e assenza di riavvio implicito. Controllate Regia a 360, 390 e 1440 px e assenza di eccezioni JavaScript nella prova.
- Ripetuto lo smoke test Chromium della telemetria sulla correzione. Passati monitor multipli, valori dopo interpolazione, NIBP riuscita e fallita, azzeramento ART, allarmi e sensori, fallback per dati obsoleti, ricarica con lo stesso ID, monitor precedente e ingrandimento a cinque viewport.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs`. Test di integrazione locale passato su Worker, D1 sintetico, regole di origine e ruoli. L’integrazione verifica anche che la telemetria lasci invariata la revisione fisiologica tra due tick autorizzati.

## B · Risposta baroriflessa

Claude ha giudicato debole la compensazione della 2.19. Il dossier per Fabio separa cronotropismo, inotropismo, vasocostrizione, tempi, saturazione, riserva e interazione FC–riempimento–SV–CO. Confronta le traiettorie con e senza riflesso a parità di andamento degli ingressi, compreso il ripristino di volume. I coefficienti della 2.19 restano quelli del modello pubblicato. L'approvazione clinica è aperta. [Dossier di revisione per Fabio](REVIEW-BAROREFLEX-2.21.md)

## C · Multi-tenant e prerequisito al merge

La verifica locale usa il Worker effettivo con D1 sintetico e controlla login su hostname personalizzato e sottodominio cliente, origine esatta e isolamento tra tenant, codici, demo e ruoli. Il piano di collaudo futuro prevede un Worker di staging, D1 e R2 separati e dati esclusivamente sintetici. Il gate per `main` resta aperto fino al collaudo di staging con routing e binding isolati. [Esito e piano di staging](STAGING-MULTI-TENANT.md)

La revisione è stata eseguita sul branch di sviluppo. Le prove hanno usato Worker e dati locali. Non è stato avviato il Resuscitation Engine.
