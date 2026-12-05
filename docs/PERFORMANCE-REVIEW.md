# SIMTACT Medical 2.28-dev · Prestazioni e stima di costo

## Carico misurato

`node scripts/review-reliability.mjs` riproduce esercitazioni da 30, 60 e 120 minuti simulati. Il comando usa Node e carica il codice di `Session` dal Worker, con clock di prova e sostituti in memoria per socket e storage. Le tre stanze avanzano in parallelo logico sullo stesso processo. Sono attive due regie, un ventilatore e tre monitor per stanza. Il clock accetta due tick al secondo. Il test propone due pacchetti telemetrici al secondo per monitor, un tasso di ingresso conservativo perché i client reali possono inviare meno pacchetti in condizioni stabili.

Lo scenario ibrido emorragico evolve fino al controllo della causa. Seguono ventilazione con variazioni di PEEP, infusione con variazioni della velocità, boli sintetici, richieste EGA ripetute con disponibilità e pubblicazione, annotazioni CRM, trend e chiusura dell'esercitazione. Un monitor si ricollega con la stessa identità. Il distacco della regia proprietaria mette in pausa il caso e la ripresa conserva il tempo pregresso. Una ricostruzione dell'oggetto a metà esercizio riusa storage e attachment. Il percorso `alarm()` è invocato alle scadenze stabilite dal Worker.

I byte sono quelli del JSON applicativo, prima di compressione o framing WebSocket. Le operazioni di persistenza sono conteggiate a livello di chiave e distinguono la scrittura dell'allarme. Il carico usa cloni strutturati in memoria. Misura il tempo di esecuzione dei gestori qui descritti, senza includere la rete o la latenza effettiva di SQLite. RSS, heap e CPU si riferiscono all'intero processo Node. Le prove funzionali WebSocket con Miniflare e le verifiche browser sono documentate separatamente nel resoconto di sprint. [Sprint 2.28](SPRINT-2.28.md)

## Misura iniziale con finestre da uno e cinque minuti

Linux x64 con Node 24.22.2. L'esecuzione intercalata ha impiegato 130,3 s reali e 89,9 s di CPU, di cui 88,1 s in user space. L'RSS campionato è passato da 68,0 a un massimo di 257,0 MiB e l'heap usato da 8,6 a un massimo di 111,8 MiB. Si tratta dell'intero processo di prova, con tre sessioni, runtime Node, cloni, parsing dei frame e campionamento delle metriche.

| Durata simulata | Frame in/out | JSON in/out MiB | Letture chiave richieste | Chiavi salvate | `setAlarm` / invocazioni | JSON scritto MiB | Stato/registro massimo KiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 30 min | 14.441 / 33.917 | 6,22 / 88,87 | 19.051 | 9.808 | 516 / 514 | 222,21 | 22,69 / 243,86 |
| 60 min | 28.870 / 67.636 | 12,45 / 203,23 | 38.033 | 19.580 | 1.031 / 1.029 | 667,54 | 36,23 / 302,44 |
| 120 min | 57.728 / 135.020 | 24,90 / 507,48 | 75.990 | 39.138 | 2.060 / 2.057 | 1.773,40 | 63,31 / 309,88 |

| Durata simulata | p95 comandi / tick / telemetria, ms | Distacco, ricollegamento e ripresa, ms gestori | Eventi / punti originali / finestre alla chiusura | Perdite |
| ---: | ---: | ---: | ---: | --- |
| 30 min | 42,62 / 9,77 / 3,95 | 20,67 | 229 / 287 / 99 | Nessuna. |
| 60 min | 42,22 / 24,89 / 7,68 | 35,20 | 231 / 395 / 125 | 396 eventi non prioritari rimossi e 11 campioni d'intervento compattati. |
| 120 min | 38,00 / 15,67 / 5,75 | 83,02 | 214 / 398 / 131 | 1.234 eventi non prioritari rimossi, 274 campioni d'intervento compattati e 41 finestre rimosse, per 1.577 campioni rappresentati. |

Il tempo della colonna di ripresa misura localmente i gestori dell'upgrade e del comando, dopo due secondi virtuali di collegamento interrotto. Nessuno dei profili ha perso eventi prioritari. A 120 minuti il carico intenzionalmente ripetitivo degli allarmi fa raggiungere il budget dei trend. Il registro e le esportazioni lo indicano. Nel test separato di conservazione con meno azioni ripetitive, tutti i campioni ai checkpoint di 30, 60 e 120 minuti restano rappresentati. [Test di conservazione](../tests/session-history.test.mjs)

Nel carico da un'ora il formato più grande per un aggiornamento di stato è 15.029 byte e per il recupero del debriefing 297.035 byte. Due regie e quattro dispositivi fanno crescere il traffico in uscita anche quando l'ingresso rimane sotto 8 frame/s. La 2.27 impostava l'allarme ad ogni salvataggio dello stato. I soli 7.200 tick della stanza da un'ora avrebbero causato altrettante chiamate di scrittura allarme con quella politica. La 2.28 ne ha effettuate 1.031 includendo tutta la stanza. Il confronto con la 2.27 è dedotto dal percorso del codice, senza una misura prestazionale appaiata. La persistenza dello stato e il fanout restano le attività principali da misurare sullo staging, con una durata rappresentativa, quote effettive e tracciamento del runtime.

## Compattazione adattiva sotto pressione

L'uso di finestre da quindici minuti solo per blocchi già più vecchi di 30 minuti ha ridotto le perdite da 41 a una finestra, pari a 189 campioni, nel carico da due ore. Il limite poteva ancora saturarsi prima che il blocco fosse eleggibile. La policy finale usa sotto pressione i blocchi storici completi più vecchi che sono fuori dalla finestra recente di cinque minuti, consolidandoli progressivamente a cinque o quindici minuti.

Il test deterministico del core sotto carico denso rappresenta 7.565 campioni in tre ore sintetiche, con 313 punti originali e 7.252 punti rappresentati nelle finestre del profilo misurato. Gli estremi di FC e SpO₂ conservano i rispettivi istanti originali e tutti e tre i monitor conservano il dato esplicito di misura indisponibile. Il registro eventi ha superato la sua quota indipendente, con contabilizzazione delle perdite prioritarie. [Test di pressione sul budget](../tests/event-core.test.mjs)

Il candidato finale ha completato il carico intercalato in 273,3 s reali e 109,2 s di CPU, mentre sullo stesso host erano in corso altre verifiche. L'RSS campionato ha raggiunto 232,9 MiB e l'heap usato 110,7 MiB. I tempi del primo e dell'ultimo passaggio descrivono condizioni di carico diverse. I contatori e la copertura si confrontano sullo stesso profilo sintetico.

| Durata | p95 comandi / tick / telemetria, ms | Tempo locale di riconnessione, ms | Eventi / punti originali / finestre alla chiusura | Perdite |
| ---: | ---: | ---: | ---: | --- |
| 30 min | 38,45 / 27,60 / 9,78 | 75,59 | 229 / 287 / 99 | Nessuna. |
| 60 min | 106,56 / 55,11 / 11,97 | 42,42 | 231 / 395 / 125 | 396 eventi non prioritari rimossi e 11 campioni d'intervento compattati. |
| 120 min | 59,96 / 37,41 / 9,72 | 143,29 | 214 / 398 / 124 | 1.234 eventi non prioritari rimossi e 274 campioni d'intervento compattati. |

Il candidato finale ha conservato una rappresentazione di tutti i campioni trend e tutti gli eventi prioritari nei tre carichi. La prova da 120 minuti ha scritto 1.854.115.130 byte JSON e ha restituito un debriefing di 296.348 byte sul WebSocket. Numeri di frame, letture, scritture e invocazioni di allarme sono rimasti quelli della tabella precedente. Gli altri volumi applicativi sono invariati a 30 e 60 minuti. Restano possibili perdite nei profili che superano anche i tetti del candidato finale. I report espongono i contatori e la risoluzione raggiunta.

## Modello di costo

Tariffe Workers Paid in USD consultate il 5 dicembre 2026. La base mensile è 5 USD per account, con l'uso normalmente condiviso fra le applicazioni dell'account. Il Worker di routing conta un'operazione per l'upgrade WebSocket. Lato Durable Object si stimano gli upgrade, le invocazioni di allarme e un'unità ogni 20 messaggi applicativi in ingresso. I frame in uscita non concorrono a questo conteggio. Le inclusioni mensili sono 10 milioni di richieste Worker, 30 milioni di millisecondi CPU Worker, un milione di richieste Durable Object e 400.000 GB-s di durata del Durable Object. Gli eccedenti costano rispettivamente 0,30 USD per milione, 0,02 USD per milione di millisecondi, 0,15 USD per milione e 12,50 USD per milione di GB-s. La durata del Durable Object è il tempo attivo a 128 MB di allocazione per oggetto. L'ibernazione può ridurre tale durata. [Prezzi Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Prezzi Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/)

Per lo storage SQLite, la stima conta ogni chiave richiesta come una lettura potenziale, ogni chiave salvata o cancellata come una scrittura e ogni `setAlarm()` come una scrittura. Il piano include 25 miliardi di letture, 50 milioni di scritture e 5 GB-mese. Gli eccedenti costano 0,001 USD per milione di letture, 1 USD per milione di scritture e 0,20 USD per GB-mese. I byte di scrittura osservati descrivono lavoro applicativo. Per la quota dati conta la dimensione conservata, mentre le operazioni usano le righe. Le quantità oltre quota vanno arrotondate alle unità di fatturazione indicate dal fornitore. [Prezzi dello storage SQLite per Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/#sqlite-storage-backend)

La proiezione usa solo stanze da 60 minuti come quella misurata, con 8 upgrade, 1.029 invocazioni d'allarme, 28.870 messaggi in ingresso, 20.611 scritture stimate e 38.033 letture potenziali per stanza. Per la durata si assume un'ora intera attiva per ogni oggetto, pari a 460,8 GB-s. Per lo storage conservato si proiettano 346.793 byte di stato e registro per stanza per sette giorni medi di permanenza. La base e tutte le franchigie si presumono disponibili al progetto, con allocazione Workers Paid Standard. La proiezione somma la durata e le operazioni di tutte le stanze, anche quando si svolgono nello stesso orario. [Prezzi e regole di arrotondamento](https://developers.cloudflare.com/durable-objects/platform/pricing/)

| Stanze da 60 min al mese | Unità richieste DO | Durata DO, GB-s | Scritture stimate | Dati conservati, GB-mese | Scenario stimato, USD/mese |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 248.050 | 46.080 | 2.061.100 | 0,008 | 5,00 |
| 1.000 | 2.480.500 | 460.800 | 20.611.000 | 0,081 | 17,80 |
| 10.000 | 24.805.000 | 4.608.000 | 206.110.000 | 0,809 | 228,10 |

La proiezione comprende il runtime di sessione e le quote indicate, con richieste Worker per upgrade entro la franchigia. Restano da misurare la CPU del Worker di routing, l'occupazione DO effettiva, l'overhead SQLite, il tempo prima e dopo l'esercitazione e gli accessi alla libreria. D1, R2, domini e tasse sono esclusi. Lo staging autenticato include anche le riverifiche dei socket, assenti nella misura DEV senza D1. Sei socket attivi con periodo di 30 secondi corrispondono a circa 720 verifiche di accesso per ora come ordine di grandezza teorico. Le cifre aiutano a calibrare lo staging. La capacità effettiva e l'affidabilità di Cloudflare richiedono le prove in ambiente autorizzato. [Staging multi-tenant](STAGING-MULTI-TENANT.md)

## Confronto appaiato 2.28-dev / 2.28.1-dev

Stesso carico e stesse asserzioni di `node scripts/review-reliability.mjs`, con soli contatori aggiuntivi per classe di chiave. Baseline `2e576fe` da archivio isolato, Node 24.22.2 Linux x64 per entrambi i passaggi. Le misure usano clock virtuale e sostituti in memoria. I byte sono JSON serializzato prima dell'overhead SQLite e WebSocket.

| Durata | JSON scritto prima → dopo, MiB | Chiavi salvate prima → dopo | Letture chiave prima → dopo | Frame in uscita prima → dopo | JSON in uscita, MiB |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 30 min | 222,21 → 84,63 | 9.808 → 13.141 | 19.051 → 19.089 | 33.917 → 33.917 | 88,87 |
| 60 min | 667,54 → 239,06 | 19.580 → 27.811 | 38.033 → 38.080 | 67.636 → 67.636 | 203,23 |
| 120 min | 1.768,22 → 708,31 | 39.138 → 59.818 | 75.990 → 76.046 | 135.020 → 135.020 | 507,48 |

| Durata | p95 comandi, ms | p95 tick, ms | p95 telemetria, ms | Riconnessione locale, ms |
| ---: | ---: | ---: | ---: | ---: |
| 30 min | 13,33 → 8,80 | 16,19 → 15,53 | 5,21 → 1,97 | 20,38 → 11,06 |
| 60 min | 37,57 → 12,47 | 14,31 → 13,10 | 7,66 → 1,70 | 23,98 → 7,41 |
| 120 min | 30,68 → 16,04 | 12,60 → 10,90 | 8,03 → 1,46 | 85,67 → 16,82 |

Il processo ha impiegato circa 121 s e 87 s di tempo reale, con circa 101 s e 65 s di CPU per i due passaggi. I tempi dipendono dal carico dell'host. Entrambi hanno restituito gli stessi conteggi, dimensioni dei report e perdite di conservazione ai tre checkpoint, con **zero eventi prioritari persi**. Il profilo da 120 minuti ha scritto 1.854.115.130 byte prima e 742.712.625 dopo, circa il 60% in meno. I valori iniziali dello sprint precedente (prima del consolidamento finale) restano riportati sopra.

### Provenienza delle scritture a 120 minuti

- Le riscritture monolitiche dei run valevano circa 1.299 MB decimali. I blocchi del candidato scrivono circa 61,2 MB di eventi, 96,8 MB di trend originali, 23,2 MB di finestre, 0,08 MB di ricevute, 5,8 MB di metadati dei run e 6,5 MB di indice.
- Stato paziente e dati diagnostici persistiti nella stessa chiave valgono 547,5 MB in entrambe le versioni. Il clock e gli input aggiungono 1,64 MB. Le scritture allarme restano 2.060 a 120 minuti. Anche le prove da 30 e 60 minuti conservano rispettivamente 516 e 1.031 scritture allarme.
- I frame di telemetria passano per gli attachment e il fanout alle regie. Le osservazioni persistite ricadono nei blocchi trend e negli eventi; le transizioni d'allarme clinico entrano nel registro quando cambiano, con aggregazione e limiti preesistenti. I contatori fisici del backend per attachment e allarmi non sono rappresentati dai byte JSON delle chiavi.
- I blocchi riducono i byte riscritti, mentre più blocchi possono essere aggiornati nello stesso commit. La stima che usa una scrittura fatturabile per chiave più `setAlarm` passa da 20.611 a 28.842 operazioni per ora sintetica. SQLite, rete, fatturazione e contesa D1 devono ancora essere misurati sullo staging.

### Politica di checkpoint e fanout

Stato e clock restano persistiti a ogni tick accettato, nominalmente ogni 500 ms. Eventi prioritari e ricevute vengono conservati nello stesso commit prima di pubblicare conferme. L'intervallo di checkpoint e la finestra applicativa di perdita di dati già confermati restano quelli della 2.28. Un batching futuro ogni cinque secondi ridurrebbe fino a un fattore dieci le scritture periodiche, al prezzo di fino a circa cinque secondi di evoluzione non salvata in caso di interruzione, oltre al tempo del commit. È una stima teorica che richiederebbe una regola separata per i comandi e prove di riavvio e latenza.

Un display di sola diagnostica salta i tick con la stessa pubblicazione già inviata. Riceve snapshot completi all'ingresso, dopo cambiamenti e al primo invio successivo all'ibernazione. Tutti gli altri ruoli mantengono le proiezioni complete e le conferme esistenti. Il carico storico usa due regie, un ventilatore e tre monitor per stanza, quindi il traffico appaiato rimane identico. L'integrazione WebSocket aggiunge uno schermo e verifica l'assenza del frame di solo tick e la consegna della pubblicazione successiva. Nessun formato delta.
