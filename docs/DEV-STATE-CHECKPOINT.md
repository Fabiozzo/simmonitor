# Checkpoint dello stato DEV · 2.28.1-dev

## Esito del gate

Il 5 dicembre 2026 l'inventario in sola lettura del Worker `simtact-dev` ha rilevato 37 oggetti nel binding `SESSION`, 35 segnalati con dati persistiti, e 2 oggetti senza dati nel binding `LIBRARY`. Il conteggio `SESSION` include oggetti che possono servire all'allocazione dei codici. Non stabilisce quante siano le esercitazioni da recuperare. L'inventario conserva questo dato aggregato e non contiene identificativi di stanze. [API Cloudflare per l'inventario](https://developers.cloudflare.com/api/resources/durable_objects/)

Il Worker scrive stato e cronologia tramite l'API key-value interna dei Durable Objects SQLite. La REST API elenca gli oggetti senza esportarne il contenuto. Data Studio legge i dati persistiti tramite SQL, mentre questi dati sono persistiti con l'API key-value. Il Worker pubblicato permette l'export dei report alle regie con invito privato, ma non offre un export completo di stato, clock, ricevute e libreria per il ripristino. I bookmark PITR sono accessibili nel contesto dell'oggetto. Non è stato acquisito un backup remoto ripristinabile. **Il gate resta aperto e il deploy è sospeso.** [Data Studio](https://developers.cloudflare.com/durable-objects/observability/data-studio/) · [Storage SQLite e PITR](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)

## Ripristino sintetico verificabile

1. Preparare un archivio della build 2.28 pubblicata e generare il candidato protetto 2.15.1 a partire da `55050f2`. Usare un archivio separato e directory temporanee fuori dal repository. La 2.15 originale cancella dati sullo storage recente quando scatta il suo allarme.
2. Avviare le fixture in Miniflare su loopback, con i binding locali `SESSION` e `LIBRARY`. Arrestare Miniflare prima di copiare l'intera directory di persistenza. Conservare il checkpoint pre-aggiornamento separato dalla copia di lavoro. Riaprire le due copie e confrontare stato, generazione, annotazione e report.
3. Sulla copia aggiornata, interrompere una sessione attiva e provarne la riapertura con il fallback protetto. L'upgrade deve essere rifiutato dal fallback. Tornando alla build corrente, verificare generazione e cronologia, stato in pausa e ripresa esplicita sullo stesso tempo simulato.

[Fixture di aggiornamento e recupero](../tests/history-upgrade.integration.mjs) · [Candidato protetto e procedura](INDEPENDENT-AUDIT-2.28.1.md)

## Condizioni per chiudere il gate remoto

- Concordare la finestra senza scritture e identificare le stanze da conservare. Dalle regie già autorizzate esportare JSON/CSV e verificare la presenza delle annotazioni e degli interventi attesi. Conservare gli export con accesso riservato. Gli inviti e gli export non entrano in Git.
- Per ripristinare anche lo stato operativo, predisporre un percorso amministrativo limitato al DEV con accesso al contenuto key-value oppure un meccanismo PITR invocato dai DO. Una build preparatoria, se autorizzata, deve mantenere il codec e la semantica di scrittura della 2.28 pubblicata, usare un accesso amministrativo riservato ed evitare migrazioni durante la cattura. L'approvazione del candidato di rilascio è distinta dalla modifica preparatoria.
- Verificare su una destinazione isolata il contenuto del checkpoint, la generazione e la presenza degli eventi campionati. Registrare il perimetro effettivamente protetto e l'esito del ripristino. Risolvere esplicitamente le stanze senza riscontro prima di dichiarare il gate superato.
- A gate superato, rivedere branch, diff e binding e usare soltanto `npx wrangler deploy --config wrangler.dev.jsonc`. Lo smoke test su una nuova stanza sintetica verifica versione, invito regia, collegamento monitor, pausa e ripresa, persistenza di un'annotazione e accesso al debrief. Una verifica HTTP della versione precedente non è uno smoke test del rilascio.

[Gate di rilascio](PRODUCTION-READINESS.md)
