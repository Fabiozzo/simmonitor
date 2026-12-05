# Staging multi-tenant · SIMTACT Medical 2.28

## Configurazione locale

`wrangler.staging-multi.jsonc` punta solo all'emulazione locale del Worker `simtact-staging-multi-local`. Il profilo usa un account fittizio, un UUID D1 a zero e un nome R2 specifico per fixture. Entrambi i binding hanno `remote: false`. Non sono configurati route, Workers.dev, preview URL o credenziali remote. Il listener resta su loopback. Durables SQLite `Session` e `Library` usano la migrazione `v1` e uno spazio di persistenza distinto dal DEV. [Configurazione](../wrangler.staging-multi.jsonc) · [Sviluppo locale Cloudflare](https://developers.cloudflare.com/workers/local-development/)

```sh
npx wrangler dev --config wrangler.staging-multi.jsonc --persist-to .wrangler/staging-multi
node --test --test-isolation=none tests/staging-multi.integration.mjs
```

Il test usa istanze Miniflare indipendenti e caratteristiche ricavate dalla configurazione locale. Genera due tenant, utenti admin, formatore e dispositivo, password casuali in memoria, un caso con lo stesso ID in entrambe le strutture, un codice sessione comune e due allegati PNG sintetici. Usa `alpha.clients.simtact.test` e `beta.clients.simtact.test` per i sottodomini e `formation.simtact.test` per il percorso con codice struttura. Le chiamate di test sono indirizzate dalla stessa runtime locale, senza DNS esterno. TLS della rete Cloudflare e cookie di un Safari fisico richiedono un collaudo distinto.

Lo schema D1 è inizializzato dal Worker. La prova copre l'avvio da D1 vuoto e il passaggio dalla tabella `users` storica alla colonna `email` con sei richieste concorrenti sullo stesso avvio. Il valore esistente rimane intatto. Sulla baseline 2.27 si è riprodotto il conflitto `duplicate column name: email` con cinque HTTP 500 su sei richieste. [Test locale](../tests/staging-multi.integration.mjs)

Il dry run di Wrangler ha risolto esclusivamente i binding del profilo locale. Anche il processo avviato con `wrangler dev` ha riportato `SESSION`, `LIBRARY`, `DB`, `MEDIA` e `ASSETS` locali. `GET /api/me` su loopback ha risposto 200 in modalità multi-tenant.

La suite locale ha superato **3 test su 3** in 54 s. Dopo il logout, la prova con socket TCP ha verificato il rifiuto di un nuovo upgrade, l'assenza di aggiornamenti inviati al dispositivo revocato e lo scarto del suo evento residuo. [Suite ripetibile](../tests/staging-multi.integration.mjs)

## Matrice di isolamento locale

| Percorso | Esito atteso |
| --- | --- |
| Sottodominio del cliente | Login legato al tenant del sottodominio. Il tag tenant fornito nel corpo della richiesta non prevale sull'host. Cookie host-only con `HttpOnly`, `SameSite=Lax` e `Secure` nelle verifiche con URL HTTPS. |
| Alias indipendente | Login con codice struttura. L'alias non assegna automaticamente un tenant. |
| Cookie di un tenant sull'host dell'altro | API o WebSocket negati. |
| Origin di un altro sottodominio | Upgrade negato anche per un cliente con cookie valido. La suite WebSocket copre anche schema e porta diversi. |
| Admin e formatore | L'admin gestisce gli utenti della propria struttura. Il formatore gestisce i propri casi e allegati. Due tenant possono riusare i medesimi identificativi di caso e sessione. |
| Dispositivo | La regia e l'elenco della libreria non sono disponibili. Un allegato diretto richiede codice sessione, destinatario compatibile e pubblicazione corrente. Si controllano anche la revoca, il codice diverso e il riuso dell'indirizzo da un altro tenant. |
| DO della sessione | Vitali, cronologia e proiezioni rispettano sessione, tenant e ruolo. L'integrazione WebSocket verifica separatamente il namespace demo, la telemetria, i diagnostici dinamici e il clock. |
| D1 e R2 | Ogni tenant elenca e scarica il proprio allegato. Conoscere l'ID dell'altro tenant non permette di accedervi. |
| Logout su socket esistente | Il client TCP di prova riceve la revoca senza inviare un nuovo frame. Un nuovo upgrade con lo stesso cookie viene negato. Il percorso di chiusura del browser usa anche la notifica applicativa, poiché l'emulatore può trattenere il frame Close. |
| Reset password concorrente | Di due richieste concorrenti sullo stesso token sintetico una sola riesce. Funziona solo la nuova password accettata e il cookie precedente perde autenticazione. |

[Integrazione locale del profilo](../tests/staging-multi.integration.mjs) · [Integrazione WebSocket](../tests/device-telemetry.integration.mjs) · [Revisione sicurezza](SECURITY-REVIEW.md)

## Backup e ripristino

In locale, fermare Wrangler e copiare la directory completa passata a `--persist-to` verso una nuova directory. Avviare la stessa versione di Wrangler/Miniflare, con gli stessi binding e la nuova directory. Il test esegue il ciclo dopo la chiusura della runtime e controlla caso D1, blob R2 identico, segregazione, stato del DO e annotazione CRM restaurata. È una copia coerente dello storage emulato, specifica della versione dello strumento.

Prima di un collaudo remoto approvato, fissare un checkpoint e il commit, sospendere le scritture, esportare logicamente il solo D1 sintetico e registrare il bookmark Time Travel. D1 Time Travel conserva fino a sette giorni su Free e trenta su Paid. Preparare una copia del solo bucket sintetico con credenziali R2 dedicate. Verificare chiave, dimensione, SHA-256 e tipo MIME degli oggetti. Conservare il manifesto D1/R2 nella stessa revisione. Eseguire il ripristino dapprima su destinazioni di recupero isolate, ripetere la matrice, invalidare le sessioni ripristinate e registrare RPO e RTO osservati. Lo stato delle esercitazioni attive resta effimero secondo la policy. Esportare i rapporti di revisione necessari prima di un ripristino. Verificare l'eventuale ripristino di DO SQLite separatamente prima di promettere continuità del clock o ripristino puntuale per una sessione ospitata. [Time Travel D1](https://developers.cloudflare.com/d1/reference/time-travel/) · [Import/export D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [R2 S3 API](https://developers.cloudflare.com/r2/api/s3/api/)

## Piano remoto da approvare

| Risorsa | Proposta |
| --- | --- |
| Worker | `simtact-staging-multi`, configurazione remota dedicata da creare solo dopo approvazione, con account e ID effettivi esplicitamente separati. Tenere DEV su `wrangler.dev.jsonc`. |
| D1 | Un database staging nuovo, binding `DB`. Applicare schema e migrazione a dati sintetici e collaudare un ripristino indipendente. |
| R2 | Un bucket Standard dedicato e privato, binding `MEDIA`, e una destinazione di backup separata. Identità e token limitati al perimetro di staging. |
| Durable Objects | Binding `SESSION` e `LIBRARY` nella nuova applicazione, SQLite `v1`, con identificativi da registrare al collaudo. |
| Domini | Due Custom Domains sintetici nella zona approvata, ad esempio `alpha.<base-staging>` e `beta.<base-staging>`, più un alias indipendente per la prova con codice struttura. Impostare `BASE_DOMAIN` su `<base-staging>`. Verificare TLS, host, porta e `wss://` a parità di origine. |
| Identità e osservabilità | Due tenant con credenziali distinte per ruoli di prova, separati da DEV e produzione. Usare secret del Worker e token operativi dedicati. Tenere email disabilitata finché il percorso di test non è autorizzato. Registrare contatori e risultato dei gate con dati sintetici. |

Un alias indipendente consente la selezione della struttura tramite login. Per legare automaticamente un hostname personalizzato al tenant servirebbe una mappa esplicita, fuori dal collaudo corrente. [Custom Domains Cloudflare](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

Per una prima finestra di test ipotizziamo due tenant sintetici e un margine di 1 GB-mese R2 Standard, 10.000 operazioni classe A e 100.000 classe B. Queste ipotesi sono inferiori alle franchigie R2 pubblicate. Con D1 di 0,1 GB e un database aggiuntivo, anche lo storage e il numero di database rientrano nella franchigia Paid ipotizzata. Ipotizzando un conto Workers Paid dedicato, la base mensile è 5 USD mentre il costo incrementale può essere nullo entro le quote effettivamente residue. CPU, durata attiva DO, traffico e operazioni storage delle esercitazioni vanno proiettati dalle misure dello sprint e confrontati con le quote effettive prima dell'approvazione. Dominio, eventuali prodotti di accesso, tasse e condivisione delle quote con altre applicazioni restano fuori dalla stima. [Misure e stima](PERFORMANCE-REVIEW.md) · [Prezzi Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Prezzi Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Prezzi D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Prezzi R2](https://developers.cloudflare.com/r2/pricing/)

**Gate staging remoto — NO-GO.** Servono approvazione delle risorse e dei domini, dry run della configurazione remota distinta, verifica degli identificativi, collaudo TLS con binding realmente isolati, prova di recupero e accettazione del progetto. Le prove dello sprint usano solo risorse locali e dati sintetici. [Gate di produzione](PRODUCTION-READINESS.md)

## Procedura operativa proposta per 2.28.1

1. Approvare zona, proprietario del servizio, durata, budget, operatori e data di dismissione. Preparare separatamente il profilo remoto con `name: simtact-staging-multi`, `main: src/worker.js`, data di compatibilità del profilo locale, `workers_dev: false`, `preview_urls: false`, tre Custom Domains e `BASE_DOMAIN` della zona staging. Il profilo proposto associa `ASSETS` a `public` con `run_worker_first` per `/api/*` e `/ws/*`, `SESSION` e `LIBRARY` a classi SQLite con migrazione iniziale `v1`, `DB` a un nuovo D1 e `MEDIA` a un nuovo bucket privato. Conservare gli ID reali esclusivamente nella configurazione approvata. Il profilo locale con ID fittizi resta dedicato all'emulazione.
2. Assegnare al deployer autorizzazioni Workers e di configurazione limitate all'account di staging. Delegare la gestione della zona a un operatore DNS. Limitare le credenziali S3 al bucket staging e all'eventuale destinazione di backup. Usare un secret `SUPERADMIN_PASSWORD` di staging solo per il bootstrap. Tenere disabilitati `RESEND_API_KEY` e `MAIL_FROM` fino a un test approvato. Usare identità distinte e MFA per operatori e amministratori. [Proposta di sicurezza amministrativa](ADMIN-SECURITY-PROPOSAL.md)
3. Controllare config e binding nel dry run prima del deploy approvato. Inizializzare lo schema tramite una richiesta a `/api/me`, verificare anche due cold start concorrenti. Creare due tenant con ruoli admin, formatore e dispositivo distinti. Caricare dati e file sintetici, verificare gli URL dei due sottodomini e dell'alias, quindi chiudere l'accesso di bootstrap. Conservare manifest di risorse e comandi senza valori segreti.
4. Prima di ogni cambio incompatibile, fermare gli autori, esportare i report, salvare bookmark ed export D1, copiare il bucket privato e verificare hash, tipi e dimensioni. Ripristinare la copia in ambienti di recupero isolati. Registrare RTO e RPO osservati, cancellare le sessioni autenticate della copia e controllare i mismatch del catalogo. Il recupero DO remoto richiede una procedura indipendente. L'API di ripristino puntuale DO SQLite richiede accesso dal DO e una prova autorizzata, poiché l'emulatore non conserva quel log. [Cloudflare SQLite PITR](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
5. Ripetere la matrice locale con TLS/DNS effettivi. Aggiungere quiescenza e ripristino della coda media, quote concorrenti, interruzione tra i due servizi, rinnovo/revoca del cookie mentre il socket è aperto, flush del backup, prova di deploy durante sessione sintetica e conferma della destinazione degli asset. Registrare risultati e costo effettivo per servizio. La stima base sopra assume 5 USD/mese di Workers Paid più eventuali costi del dominio e del prodotto Access. [Prezzi Workers](https://developers.cloudflare.com/workers/platform/pricing/)
6. Alla chiusura bloccare login e scritture, esportare le evidenze senza credenziali, revocare token S3/CI e secret, staccare domini e regole Access, eliminare Worker e namespace di staging con gli operatori autorizzati, quindi eliminare D1, oggetti R2 e bucket. Conservare le sole copie sintetiche richieste per la durata approvata. Verificare assenza di route, risorse e addebiti residui.

### Ripristino catalogo media su copia locale

Fermare Wrangler, copiare la directory completa di persistenza e invocare `node scripts/reconcile-media-local.mjs /percorso/assoluto/copia` per l'inventario. Ripetere con `--apply` sulla copia dopo aver verificato gli esiti. La routine pubblica gli upload completi, libera le riserve senza oggetto e conclude le cancellazioni. Riporta oggetti orfani, mancanti o incongruenti per decisione manuale. Un esito `quarantine` mantiene l'oggetto invisibile e la quota riservata fino alla decisione dell'operatore. Dopo la riconciliazione verificare catalogo, quote, hash dei file, due tenant e una seconda esecuzione. Il comando usa soltanto configurazione ed emulatore locali. Fermare tutti gli autori per evitare che una riparazione scambi un upload in corso per un upload interrotto. Programmare riconciliazione e retention dei tombstone nello staging remoto prima di usarlo con un carico continuativo.

**Staging remoto 2.28.1 — NO-GO.** Il piano richiede approvazione e collaudo con risorse separate. [Gate](PRODUCTION-READINESS.md)

### Follow-up per guasti D1 e tenant cancellati

Verificare mancata risposta D1 temporanea, risposta di revoca, scadenza simultanea di più socket e assenza di accesso per nuovi upgrade non verificati. La cancellazione tenant revoca gli accessi, percorre il catalogo `tenant_rooms` e svuota i DO registrati prima di concludere il cleanup D1/R2. Ripetere con il catalogo incompleto e annotare le stanze precedenti mai riagganciate: serve un inventario o una procedura di scadenza verificabile prima di prometterne la cancellazione immediata. Provare isolamento, riavvio a metà purge e rotazione di `SUPERADMIN_SESSION_EPOCH` con credenziali di staging. [Matrice indipendente](INDEPENDENT-AUDIT-2.28.1.md)
