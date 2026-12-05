# Gate 2.28 · DEV, pilot, staging e produzione

| Destinazione | Esito | Perimetro e condizione |
| --- | --- | --- |
| DEV pubblico | GO al termine del collaudo di questo candidato | Worker isolato, dati sintetici, invito privato per la regia, configurazione DEV esistente. Rilascio e smoke test registrati nel resoconto dello sprint. |
| Pilot formatori | GO per una prova accompagnata con soli dati sintetici dopo la verifica DEV | Usare la scheda del pilot e raccogliere riscontri sulle azioni standard. Le prove su dispositivi fisici restano una parte del pilot. |
| Staging multi-tenant | GO locale. NO-GO remoto | D1, R2 e DO sintetici verificati in loopback. Account, domini, costi e binding remoti da approvare esplicitamente prima di attivarli. |
| Produzione | NO-GO | Staging remoto, verifica indipendente e approvazioni mancanti. Mantenere il blocco del merge. |

## Condizioni prima di una futura produzione

1. Approvare e collaudare lo staging remoto con TLS, sottodomini e alias. Ripetere autenticazione, revoca attiva, allegati con pubblicazione e ritiro, failover del clock e isolamento su due tenant.
2. Provare rollout e rollback con una sessione in corso. Verificare che un aggiornamento non provochi recupero automatico del clock o perdita dei dati conservati. La 2.27 non interpreta i nuovi aggregati dei trend e una scrittura post-rollback può ridurre la cronologia.
3. Eseguire backup, ripristino e verifica dell'integrità con accessi separati. Definire obiettivi di ripristino, riconciliazione D1/R2 e budget operativi.
4. Chiudere i rilievi su autenticazione amministrativa, protezione contro abusi a livello di zona, CSP e materiale caricato. Verificare rotazione dei secret, minimizzazione della telemetria operativa, log di accesso e policy privacy.
5. Condurre il pilot con formatori indipendenti e la prova fisica su iPhone, iPad, Android e desktop. Ripetere i flussi in caso di blocco schermo, sospensione e connessione intermittente.
6. Completare la revisione dei diritti d'uso e di rappresentazione degli asset. Definire la comunicazione agli utilizzatori sui limiti didattici della fisiologia e delle metriche.

[Sprint ed evidenze](SPRINT-2.28.md) · [Audit](TECHNICAL-AUDIT.md) · [Sicurezza](SECURITY-REVIEW.md) · [Pilot](PILOT-INSTRUCTORS.md) · [Inventario](DEVICE-ASSET-INVENTORY.md)
