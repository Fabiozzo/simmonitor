# Audit tecnico 2.28

## Perimetro

Confronto fra il codice precedente alla 2.16, verificato al commit di integrazione `55050f2` con applicazione 2.15, e la baseline 2.27-dev `b8d8039`. Il delta tocca 112 file, con 20.119 inserimenti e 288 rimozioni. La 2.16–2.19 ha introdotto primitive deterministiche, proiezione e autorità emodinamica. La 2.20 ha separato la telemetria dallo stato. La 2.21–2.25 ha integrato rianimazione, terapie, respirazione, metabolismo e patologie. La 2.26–2.27 ha aggiunto scenari con revisione di fase e storia delle esecuzioni.

Il controllo del grafo di import locali del candidato ha rilevato zero cicli statici. La pagina e i moduli pubblici condividono ancora globali che dipendono dall'ordine di caricamento. `index.html` supera le 5.600 righe e il Worker superava 1.250 righe già nella 2.27. Le modifiche di questo sprint mantengono le API dei domini e isolano il filtro di accesso per i dispositivi. Il punto di ingresso del Worker conserva il routing esistente.

## Rilievi

| Classificazione | Rilievo e riproducibilità | Impatto ed esito |
| --- | --- | --- |
| Bloccante per la 2.28 | Regia DEV accessibile dal codice breve. Il ramo di demo accettava anche un nuovo client regia senza credenziali. | Separati invito privato e codice dispositivi. Il DO associa la credenziale alla stanza e la verifica all'upgrade. |
| Bloccante per la 2.28 | Proiezione partecipante basata su esclusioni. La baseline WebSocket esponeva `resus`, `hemoRun` e l'intero stato cardiopolmonare. | Proiezioni per ruolo con campi ammessi. Monitor e ventilatore ricevono la circolazione e le meccaniche necessarie allo strumento. Test distinti per fisiologia autorevole e risultato sul dispositivo. |
| Bloccante per il multi-tenant | Allegati leggibili dal ruolo dispositivo conoscendo l'identificativo nello stesso tenant. | Il Worker verifica la pubblicazione corrente, sessione, destinatario e oggetto del tenant. Gli allegati pubblicati perdono note e autore nella vista partecipante. |
| Bloccante per il multi-tenant | Inizializzazione D1 a freddo su schema precedente. Sei richieste concorrenti generavano cinque errori con colonna `email` duplicata. | Promise condivisa nell'isolate e verifica dopo ALTER concorrente. Ripetizione con sei risposte 200 e record originario conservato. |
| Da risolvere prima della produzione | D1 e R2 aggiornati in operazioni separate per upload, cancellazione e quote. Due richieste simultanee possono usare la stessa lettura di quota. | Rischio di divergenza fra quota, oggetto e metadati in errori parziali. Servono riconciliazione verificabile, riserva quota e prove di iniezione dei guasti. |
| Da risolvere prima della produzione | Dipendenze runtime dai servizi D1/R2 e revoca delle sessioni già aperte. | Controllo periodico, blocco delle operazioni e rilascio del clock alla revoca aggiunti in DEV. Verificare anche la propagazione dietro routing e TLS reali di staging. |
| Accettabile temporaneamente | Timer di UI e ultimo snapshot potevano lasciare visibile un'etichetta di evoluzione quando la regia risultava scollegata. | Lo stato della fisiologia è visibile in testata, con pausa confermata distinta dallo stato offline. |
| Accettabile temporaneamente | Il primo limite uniforme dei messaggi faceva perdere conferme nella sequenza di avvio e chiusura dei sei preset. | Limiti distinti per regia e dispositivi, verificati ripetendo la stessa sequenza. I burst sono applicativi e si ripristinano con la connessione. |
| Accettabile temporaneamente | Finestra 2.27 a coda unica, riprodotta con sessioni sintetiche lunghe. | La 2.28 conserva fonti ed eventi separatamente, comprime i dati più vecchi e rende esplicita la perdita per categoria. |
| Accettabile temporaneamente | Il service worker usava la stessa chiave per tutte le navigazioni e cache di shell non versionata. | Cache della sola shell e dei suoi asset. API, WebSocket e pagine amministrative restano fuori dalla cache. |
| Miglioramento futuro | Il percorso alternativo Claude e le utility globali convivono con WebSocket e nuovi moduli. Il client può ancora mostrare pannelli di editing classici separati. | Fissare prima una matrice di compatibilità con i formatori. Procedere per estrazioni verificate del router, della sincronizzazione e delle autorizzazioni. |

## Autorità e recupero

L'identità dell'owner e la generazione del clock continuano a appartenere alla sessione. La frequenza nominale è un tick ogni 500 ms. Tick di una seconda regia o di una generazione precedente vengono ignorati. Uno stallo di quattro secondi sospende l'evoluzione; la singola integrazione è limitata a 0,5 s. Gli allarmi del DO usano una scadenza pianificata per timeout, autorizzazioni e retention. Un heartbeat successivo evita di riscrivere un allarme già previsto prima del suo nuovo limite. Una sospensione lascia invariati i compartimenti fino alla ripresa esplicita.

Le prove di serializzazione verificano la cronologia in una nuova istanza di adattatore. I test WebSocket verificano owner, pausa, ripresa, scarto late e override. Il test locale di staging riapre una copia del database e dei dati DO/R2. Il comportamento di un deploy o di una migrazione durante una sessione su Cloudflare richiede una prova controllata in staging remoto. [Esecuzione degli scenari](SCENARIO-ENGINE.md) · [Gate](PRODUCTION-READINESS.md)

## Rilievi 2.28.1

- **Corretto localmente** — La quota media è riservata con una sola istruzione D1 e conta gli upload in corso e gli oggetti in cancellazione. Il journal precede l'I/O R2. Una risposta persa lascia una transizione ispezionabile. D1 pubblica il record solo dopo il completamento R2 e rimuove la visibilità prima della cancellazione. Test di concorrenza, fault injection e ripristino di staging eseguiti con dati sintetici. [Operazioni e ripristino](STAGING-MULTI-TENANT.md)
- **Corretto localmente** — I blocchi della cronologia si aggiornano insieme a stato e clock. La prova usa la 2.28 pubblicata prima dell'aggiornamento, interrompe la runtime dopo migrazione, recupera i dati aggiornati e avvia la baseline su una copia precedente. Il ritorno in-place a binari precedenti resta bloccato. [Contratto](EVENT-ENGINE.md)
- **Ridotto** — Il volume JSON scritto è diminuito con blocchi separati. Più chiavi possono essere necessarie per un singolo commit. Solo lo schermo salta tick privi di cambiamenti di pubblicazione sul socket già aggiornato. [Misure](PERFORMANCE-REVIEW.md)
- **Aperto** — Recupero remoto, player e parser di file non attendibili, costi e limiti di storage effettivi, MFA e isolamento dietro TLS. [Gate](PRODUCTION-READINESS.md)

## Revisione indipendente di d71eaf2

La revisione ha confermato i quattro bloccanti già corretti nella 2.28 e ha identificato difetti su rollback reale alla 2.15, deriva temporale, capacità della regia, retention delle esercitazioni e idempotenza delle scariche. Quota e persistenza incrementale risultavano già parzialmente coperte dal primo candidato 2.28.1. La risposta distingue le correzioni provate, i limiti residui e le decisioni rinviate. [Matrice R1–R14](INDEPENDENT-AUDIT-2.28.1.md)
