# Gate 2.28 · DEV, pilot, staging e produzione

| Destinazione | Esito | Perimetro e condizione |
| --- | --- | --- |
| DEV pubblico | GO, pubblicato e verificato | Worker isolato, dati sintetici, invito privato per la regia. Rilascio e smoke test registrati nel resoconto dello sprint. |
| Pilot formatori | GO per una prova accompagnata con soli dati sintetici | Usare la scheda del pilot e raccogliere riscontri sulle azioni standard. Le prove su dispositivi fisici restano una parte del pilot. |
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

## Gate 2.28.1

| Destinazione | Esito | Condizione |
| --- | --- | --- |
| Candidato locale | Verifiche sintetiche registrate nello sprint | Aggiornamento dalla baseline, continuità del registro e ripristino da checkpoint verificati con Miniflare. |
| DEV condiviso | Gate di migrazione aperto | Prima di aggiornare stanze con cronologia esistente, esportare i report e verificare una copia recuperabile o completare le esercitazioni e conservare i report. Vietare rollback binario in-place con run migrati. La riesecuzione locale è indipendente dallo stato del Worker pubblico. |
| Pilot accompagnato | Percorso esistente, dati sintetici | Eseguito il percorso automatico dove riportato nello sprint. Feedback del formatore e hardware fisico sono ancora da raccogliere. |
| Staging remoto | NO-GO | Approvazione risorse, verifica TLS, quiescenza, riconciliazione e prova di backup/ripristino con i binding isolati effettivi. |
| Produzione | NO-GO | Oltre alle condizioni preesistenti, servono staging remoto, revisione indipendente, pilot fisico e approvazioni. |

[Sprint 2.28.1](SPRINT-2.28.1.md) · [Piano staging](STAGING-MULTI-TENANT.md)

## Gate dopo la revisione indipendente

- **DEV condiviso** — Restano obbligatori export e checkpoint recuperabile dei debrief prima della migrazione. I limiti dei dispositivi, lo spazio regia e il clock sono verificati localmente.
- **Pilot accompagnato** — Usare soltanto dati sintetici e una build verificata. Segnalare il limite del lattato nei tre casi R9 e concordare quali scenari usare. Confermare in prova che un formatore sa leggere la pausa, esportare il debrief e gestire l'esito incerto di un intervento.
- **Staging remoto e produzione** — NO-GO. Servono verifica remota autorizzata del rollback protetto e roll-forward, guasti e revoca D1 reali, recupero dei DO storici, revisione clinica del lattato e comunicazione sui link. Il downgrade binario diretto a 2.15 è incompatibile.
- **3.0** — L'usabilità del percorso standard da parte di un formatore non esperto è un gate bloccante. La 2.29 prepara workflow e mockup per approvazione. [Matrice indipendente](INDEPENDENT-AUDIT-2.28.1.md) · [Criteri UX](UX-2.29.md)
