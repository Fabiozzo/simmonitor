# Revisione sicurezza 2.28

Perimetro locale con tenant, credenziali e reperti sintetici. Il Worker di sviluppo pubblico è isolato e destinato alla simulazione didattica.

| Superficie | Risultato e limite |
| --- | --- |
| Login e ruoli | Ruoli admin, formatore e dispositivo verificati sul tenant attivo. Password PBKDF2 SHA-256 con sale casuale e 100.000 iterazioni. I tentativi falliti sono limitati per account e indirizzo, il recupero per indirizzo. Valutare MFA per amministratori, distribuzione degli attacchi, enumerazione dei tenant e rate limits di zona prima della produzione. |
| Cookie e invalidazione | Cookie host-only, HttpOnly, SameSite=Lax e Secure su HTTPS. Token casuale e hash sul server. L'upgrade istituzionale verifica ruolo e hostname; le connessioni aperte vengono ricontrollate ogni 30 s. La revoca blocca input e output, rilascia il clock e il ventilatore di proprietà e notifica il client. L'attivazione, il downgrade o la scadenza vanno provati anche sul routing remoto di staging. |
| Recupero password | Il token è memorizzato come hash e consumato una volta in una batch condizionata. I nuovi link usano il frammento, rimosso dalla barra una volta letto. Il client conserva il supporto ai link precedenti in query. La prova locale copre due richieste concorrenti con un solo successo. La consegna reale e-mail resta da collaudare con una configurazione autorizzata. |
| Origin e isolamento | Le mutazioni API richiedono `x-sm` e, se presente, un Origin corrispondente; il WebSocket rifiuta schema, host o porta diversi. I client senza Origin passano comunque dai controlli di ruolo e credenziali. Lo spazio dei DO comprende tenant e codice sessione. Il routing istituzionale mantiene il codice breve come selettore all'interno di un tenant già autenticato. |
| Stato e WebSocket | Il monitor vede numeri, configurazione grafica e circolazione necessaria ai tracciati. Il ventilatore riceve input ridotti per calcolo e rappresentazione; lo schermo riceve solo il reperto pubblicato e revisione. Terapie, patologie, compartimenti, clock, note CRM e debriefing sono riservati alle regie. Le osservazioni accettate sono tipizzate, la telemetria segue il suo schema e i messaggi live sono limitati a 8 KiB UTF-8 prima del parsing. Gli ingressi ammettono burst di 20 messaggi e 8/s per dispositivo, 48 messaggi e 12/s per regia, con 24 socket complessivi e 4 regie per stanza. I limiti dei domini più restrittivi continuano ad applicarsi. |
| Diagnostica e libreria | Lettura dell'archivio completo per admin e formatore. Il dispositivo vede metadati e file soltanto per la pubblicazione corrente nel tenant, stanza e destinatario indicati. Dopo ritiro la successiva richiesta è negata. I file usano `no-store`, `nosniff` e sandbox. Una copia già ricevuta rimane sotto il controllo di chi la detiene. L'identificativo del file può circolare solo nel perimetro di pubblicazione. |
| Esportazioni e input | WebSocket di cronologia solo regia. Rendering dei valori e delle note come testo, query D1 parametrizzate e celle CSV protette dall'interpretazione di formule. I limiti distinguono eventi, trend e input. Analisi statica di sinks applicativi, con CSP completa, scansione dipendenze/asset e revisione di upload PDF/video richieste prima della produzione. |
| Secret e dati | Il repository contiene nomi dei binding e configurazioni DEV/locali. L'uso remoto dei secret istituzionali è fuori dal collaudo di questo sprint. Conservare solo dati e annotazioni sintetici nel DEV e nei test. Il formatore governa ogni eventuale condivisione delle esportazioni. |

## Superficie DEV pubblica

Il codice a quattro cifre collega monitor, schermo e ventilatore a una stanza sintetica. La regia richiede la credenziale casuale da 256 bit prodotta quando si crea la stanza. L'invito compare separato dal codice. Il frammento viene rimosso dopo l'apertura e la chiave è inviata nel sottoprotocollo WebSocket, senza query. Nel DO resta il digest. Il browser conserva la chiave per riprendere la stessa stanza. Un secondo formatore apre l'invito su un altro browser. La libreria privata della stanza usa la stessa autorizzazione, fino a 32 casi; il vecchio archivio DEV è consultabile in sola lettura. I casi istituzionali continuano a usare D1 per tenant. Un indirizzo può richiedere fino a 30 nuove stanze in 15 minuti.

Le vecchie stanze DEV hanno conservato il loro stato durante il passaggio, ma l'accesso regia richiede una nuova stanza con invito. Le schermate dei dispositivi DEV restano pubbliche a chi conosce il codice di una stanza attiva. Un invito inoltrato concede pieno controllo della relativa regia. Il DEV va quindi usato con soli dati sintetici e condivisione mirata dell'invito. I limiti applicativi locali non equivalgono a una protezione di zona contro abuso distribuito. [Contratto del registro](EVENT-ENGINE.md) · [Staging](STAGING-MULTI-TENANT.md)

## Classificazione residua

- **Da risolvere prima della produzione**. Verifica di cookie, revoca e allegati dietro TLS e DNS reali, consegna del reset con credenziali di staging, gestione degli upload non attendibili, protezione contro abuso distribuito e revisione del ruolo amministrativo. D1 e R2 richiedono una procedura verificata di riconciliazione per aggiornamenti parziali.
- **Accettabile temporaneamente**. Accesso pubblico ai dispositivi DEV con il codice breve, inviti trasferibili, limiti per connessione e per indirizzo. Vale il perimetro di sola simulazione sintetica.
- **Miglioramento futuro**. Telemetria operativa degli errori con codici di correlazione e rimozione progressiva delle dipendenze globali utili a rendere più stretta la policy dei contenuti.

[Rilievi bloccanti riprodotti e corretti](TECHNICAL-AUDIT.md#rilievi) · [Gate](PRODUCTION-READINESS.md)

## Evidenze 2.28.1

| Superficie | Risultato |
| --- | --- |
| Asset | CSP applicata da `public/_headers` agli asset. Script da stessa origine e inline esistenti, oggetti plugin bloccati, base URL e annidamento esterno bloccati. Gli stili inline e i font Google esistenti restano consentiti. Le risposte media del Worker hanno una sandbox separata. |
| Upload | Tipi espliciti, firma iniziale coerente, streaming a lunghezza fissa e tetto 95 MiB, riserva quota D1 e oggetti privati. Il controllo della firma respinge le incongruenze più semplici. Parser strutturale, scanner e limiti di decodifica sono aperti. |
| Log | Rimosso il corpo restituito dal provider e-mail e sostituiti i dettagli delle eccezioni di trasporto con la categoria dell'errore. Verificare campionamento, retention e accessi in staging per i log della piattaforma. |
| Dipendenze | `npm audit` ha rilevato una vulnerabilità alta nella dipendenza transitiva `ws` dell'emulatore, con segnalazioni propagate a Miniflare e Wrangler. Wrangler aggiornato a 4.171.0 con `ws` 8.23.1. La scansione dopo l'aggiornamento ha riportato zero vulnerabilità note. |
| Accesso, revoca e limitazione | Ripetuti isolamento, Origin, cookie, annullamento password, disconnessione alla revoca e protezioni dei socket in locale. Revisione di MFA, sessioni superadmin, rate limiting distribuito e secret nel piano separato. [Proposta](ADMIN-SECURITY-PROPOSAL.md) |

[Staging](STAGING-MULTI-TENANT.md) · [Sprint 2.28.1](SPRINT-2.28.1.md)

## Follow-up indipendente

La finestra di verifica delle sessioni live resta 30 s. Le verifiche dovute sono raggruppate per sessione e tenant in una batch. Solo socket già verificati con scadenza nota possono tollerare fino a 10 s di errore D1 oltre la verifica prevista. Una risposta negativa revoca subito al controllo, con rilascio del clock e del ventilatore. I socket legacy senza scadenza conosciuta falliscono chiusi in caso di errore D1.

Una sessione superadmin dura otto ore e richiede una prova legata al segreto corrente e al token del cookie. Al cambio del segreto o dell'epoca `SUPERADMIN_SESSION_EPOCH`, le sessioni precedenti perdono validità. Durante la rotazione usare un'epoca nuova e non ripristinare coppie di credenziali precedenti. Una sessione priva della prova richiede un nuovo login. MFA, protezioni di zona e provisioning remoto sono decisioni separate. [Risposta R7 e R12](INDEPENDENT-AUDIT-2.28.1.md)
