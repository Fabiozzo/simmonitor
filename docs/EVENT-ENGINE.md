# SIMTACT Medical · Registro eventi e trend

Il modulo `public/event-core.js` definisce il contratto versione 1, con funzioni deterministiche per aggiornare un'esecuzione, filtrare i campi registrati, ricavare le metriche e preparare le esportazioni. `src/history-capture.js` seleziona gli eventi dopo l'accettazione dei comandi e osserva le transizioni dei dispositivi convalidate. `src/session-history.js` gestisce la persistenza e l'accesso alla cronologia. [Debriefing](DEBRIEFING.md) · [Motore degli scenari](SCENARIO-ENGINE.md)

## Identità dell'esecuzione e riferimenti temporali

| Campo | Significato |
| --- | --- |
| `version` | Versione del contratto dell'esecuzione. |
| `session`, `generation` | Identificativo opaco del Durable Object e identificativo dell'esecuzione. Il riavvio del caso apre una nuova generazione. |
| `scenario` | Identificativo facoltativo del caso, titolo disponibile e modalità. |
| `startedAt`, `endedAt`, `updatedAt` | Timestamp di registrazione del server in millisecondi UTC. `endedAt` è `null` durante l'esecuzione. |
| `simulatedSeconds` | Ultimo massimo osservato sul tempo della simulazione, `null` se assente. |
| `events`, `trends`, `trendBuckets` | Eventi, campioni originali e finestre storiche aggregate. |
| `dropped` | Contatori degli eventi, delle perdite prioritarie e dei campioni rimossi. Include la compattazione forzata di punti di contesto e di transizioni del segnale. |
| `conclusion` | Nota conclusiva della regia, con timestamp di registrazione. |
| `objectives` | Obiettivi formativi facoltativi per la singola esercitazione, separati dalla conclusione. La Regia può modificarli con timestamp di registrazione. |

L'identificativo dell'evento combina `generation` e `sequence`. La sequenza cresce nella sezione serializzata del Durable Object e conserva l'ordine di registrazione anche quando più operazioni condividono un timestamp. `registeredAt` è il tempo UTC del server. `simulatedAt` è il tempo in secondi già disponibile nello stato autorevole. Nelle sessioni manuali prive di modello il tempo simulato è assente, mentre la durata dell'esercitazione resta leggibile dai timestamp del server. Le pause e le riprese sono eventi del registro. La cronologia legge il clock già in uso e può campionare durante una pausa senza avanzare la fisiologia.

## Eventi e provenienza

Ogni riga indica `id`, `session`, `generation`, `sequence`, `registeredAt`, `simulatedAt`, `category`, `type`, `kind`, `source`, `role`, `data` e l'eventuale `note`. La categoria distingue scenario, rianimazione, terapia, respirazione, patologia, diagnostica, vitali, dispositivi, allarmi, CRM e fisiologia.

| `kind` | Origine | Esempi |
| --- | --- | --- |
| `accepted` | Operazione applicata allo stato della sessione dopo le verifiche di dominio. | Dose confermata nel journal terapeutico, cambio di fase, shock della regia. |
| `observed` | Segnale di un dispositivo convalidato oppure annotazione nel registro con ruolo Observer o Regia. | Shock emesso da un monitor, modifica del ventilatore, intervento riportato da un osservatore. |
| `physiology` | Transizione prodotta dallo stato o dal clock autorevole. | Variazione della sorgente di ventilazione, disponibilità di un EGA, fine di un override a tempo. |
| `note` | Annotazione della regia. | Osservazione CRM con categoria, testo e tono facoltativo. |

L'adattatore riusa le ricevute dei domini che le espongono, il journal terapeutico e gli identificativi delle operazioni dove disponibili. Il core scarta la ripetizione recente di una chiave d'evento. Due regie scrivono nello stesso registro ordinato dal server. Un dispositivo che invia un evento osservato e una regia che impartisce un comando possono produrre due righe con provenienze diverse. Un comando rifiutato si esaurisce nel protocollo di risposta del relativo dominio. L'esito elettrico della rianimazione e la presenza di attività meccanica occupano campi separati quando disponibili.

L'osservazione CRM conserva `observedAt` e `registeredAt` anche se il formatore la inserisce dopo la conclusione. `observedAt` ricade nell'intervallo osservabile dell'esecuzione. Sono disponibili otto categorie, i toni facoltativi `positive`, `discussion` e `neutral`, e un testo di massimo 280 caratteri. La nota conclusiva ammette 600 caratteri. Usare testo, titoli dei casi e reperti sintetici. Le note libere possono comparire nei file esportati.

## Campionamento dei trend

| `stream` | Fonte | Cadenza |
| --- | --- | --- |
| `canonical` | Stato autorevole della sessione e valori disponibili nei modelli. La PAM dei vitali PAS/PAD è una stima calcolata dalla coppia. | Un punto ogni 5 secondi al primo aggiornamento utile, con campioni aggiuntivi per azioni significative e alla chiusura. |
| `projection` | Valori mostrati temporaneamente per override di scenario. L'EGA continua a riferirsi ai compartimenti fisiologici sottostanti. | Ogni 5 secondi al primo aggiornamento utile e in corrispondenza delle azioni significative finché l'override è attivo. |
| `device` | Numeri ricevuti nella telemetria di un monitor identificato per esecuzione. Pressioni da ART disponibile o dall'ultima NIBP valida. | Al massimo un punto ogni 10 secondi per monitor, fino a tre monitor rappresentati nei trend conservati. |

Un punto contiene `at`, `simulatedAt`, `stream`, `deviceId` per il monitor e un sottoinsieme dei valori ammessi. Le unità di archiviazione sono bpm, mmHg, %, atti/min, °C, L/min e mmol/L. Il pH è adimensionale. L'EtCO₂ del monitor espressa in kPa è convertita in mmHg durante l'acquisizione. Portata, perfusione, PaCO₂, PaO₂, lattato e pH compaiono dove disponibili. Il valore `null` indica una misura indisponibile. Un campo omesso indica un canale assente nel campione. La disconnessione di un monitor già campionato e la fine dell'override producono punti con canali nulli. Il grafico mostra i singoli campioni e gli estremi osservati con simboli diversi e lascia visibili le lacune. I tracciati ECG e ventilatori, l'audio, il video e il replay completo dei dispositivi restano fuori dal formato.

La 2.28 usa il tempo UTC già assegnato ai campioni per consolidare i trend, senza intervenire sul clock simulato. Conserva normalmente i campioni originali degli ultimi cinque minuti. Per i più vecchi usa finestre da un minuto e, per i blocchi completi anteriori alla soglia dei 30 minuti, da cinque minuti. Quando il budget si satura, consolida prima i blocchi storici più vecchi già terminati fuori dalla finestra recente, portandoli a cinque e fino a quindici minuti. Le finestre sono allineate all'inizio dell'esecuzione e separate per serie e dispositivo. Per ogni canale conservano `[minimo, tMin, massimo, tMax, conteggioNull]`, con gli istanti originali degli estremi e senza stime intermedie. Ogni finestra indica risoluzione, primi e ultimi timestamp rappresentati, numero di campioni e transizioni della disponibilità aggregate. In intervalli a segnale assente solo i conteggi sono valorizzati. Restano originali i campioni ai confini del segnale e quelli più vicini prima e dopo interventi prioritari, entro 15 secondi quando disponibili. Sotto pressione di budget anche questi punti confluiscono nelle finestre, con contatori espliciti.

## Conservazione e accesso

Il Durable Object della 2.28 originaria conservava al massimo cinque esecuzioni. Una conclusa scade dopo sette giorni dalla chiusura. Il codice applica la scadenza tramite l'allarme del Durable Object e agli accessi. Alla scadenza della sessione inattiva viene eliminato anche il relativo storico residuo. La regia può cancellare esplicitamente le esecuzioni concluse. La 2.28 originaria rimuoveva la prova più vecchia all'avvio oltre la capienza. Il follow-up indipendente descritto sotto ha sostituito questa politica.

Il budget degli eventi è di 384 righe e 112 KiB. Connessioni e disconnessioni ripetute dello stesso monitor e transizioni di allarmi identiche si raggruppano entro lo stesso minuto. Una riga aggregata conserva la prima sequenza e il primo timestamp, la sequenza e il timestamp più recenti e il numero di occorrenze. I gruppi valgono come osservazioni. I comandi conservano righe individuali. Al raggiungimento del limite il registro rimuove prima le osservazioni a bassa priorità. Terapie, shock, ROSC, azioni causali e cambi di fase, insieme agli altri eventi prioritari, mantengono precedenza. Se la saturazione coinvolge anche queste righe, la perdita è riportata separatamente.

Il budget dei trend è indipendente e pari a 192 KiB per campioni originali e finestre, con massimo 600 punti originali (96 KiB) e 360 finestre. Gli estremi e i valori assenti restano rappresentabili durante la compattazione. I limiti possono infine eliminare definitivamente le finestre più vecchie. Le esecuzioni da 30, 60 e 120 minuti del test con tre monitor hanno conservato i primi interventi, gli estremi e le interruzioni impostate. Altri profili di carico possono saturare i budget.

I limiti sulle singole righe, sulle 256 ricevute di deduplicazione, sulle note e sui contatori riservano un budget applicativo complessivo di 384 KiB per esecuzione. La persistenza conserva le chiavi e il contratto versione 1 con campi aggiuntivi. All'aggiornamento di una vecchia esecuzione si inizializzano gli indici a partire dai dati presenti. Le perdite già avvenute con la 2.27 sono identificate come perdite di priorità ignota. Una versione che applica ancora il limite 2.27 può troncare un'esecuzione 2.28 se la modifica. Per valutare un rollback con cronologia esistente, esportare prima i report pertinenti. Questi budget richiedono un Durable Object con backend SQLite come nelle configurazioni di progetto. [Limiti dello storage Durable Objects](https://developers.cloudflare.com/durable-objects/platform/limits/)

L'accesso passa dal WebSocket della sessione. Tenant e sessioni sono isolati nei Durable Objects. La Regia riceve cronologia completa, trend e riepiloghi. Observer riceve il registro dell'esercitazione corrente o dell'ultima conclusa, con una selezione di eventi del simulatore per il confronto. Trend, telemetria e identificativi dei dispositivi restano riservati alla Regia. La pubblicazione di un reperto ai partecipanti passa dalla diagnostica esistente e conserva il destinatario. La 2.30 usa il binding isolato in `wrangler.dev-229.jsonc`.

### Osservazioni dalla 2.30

Le righe del registro hanno categoria e sorgente `logbook`, tipo `observation`, `correction` o `link` e ruolo `observer` o `regia`. Una correzione aggiunge una riga riferita all'originale e alla revisione corrente. L'originale rimane disponibile per verifica. Il registro conserva l'istante osservato, eventualmente retrospettivo, e l'istante di registrazione del server. I collegamenti richiedono una conferma esplicita a un evento compatibile del simulatore. Una vicinanza temporale genera un possibile duplicato, che rimane separato finché non viene verificato. Le osservazioni non concorrono alle metriche fisiologiche, ai contatori dei dispositivi o agli intervalli dei farmaci del simulatore.

### Obiettivi e presentazione dalla 2.31

`objectives` è un campo aggiuntivo del rapporto JSON e del run esistente. Contiene testo e data di registrazione, con un limite di 1200 caratteri Unicode. L'apertura di run precedenti senza questo campo restituisce `null`. La Regia può modificare gli obiettivi anche a esercitazione conclusa. L'Observer continua a ricevere il solo registro delle osservazioni.

Un invito alla presentazione è una credenziale separata per il ruolo di sola lettura. Vale per una singola esercitazione conclusa e il server conserva la sua impronta. All'accesso il server invia una sintesi senza trend, valori EGA, allegati o identificativi dei dispositivi. Revoca, rotazione, rimozione o scadenza dell'esercitazione chiudono anche le connessioni interessate. [Percorso per i formatori](DEBRIEFING.md#proiezione-da-un-secondo-dispositivo)

## Rapporti e metriche

L'esportazione JSON `simtact-simulation-report` versione 1 include dati dello scenario, durata, metriche, eventi, trend, interventi, diagnostica, osservazioni e conclusione. I campi aggiuntivi `trendBuckets` e `retention` riportano le finestre storiche, la risoluzione effettiva, il conteggio delle ripetizioni raggruppate e le perdite. Il CSV comprende gli eventi con date UTC ISO, testo tra virgolette e protezione contro l'interpretazione delle formule da parte dei fogli di calcolo. Le colonne finali riportano l'aggregazione. La riga `retention/coverage` riassume lo stato di conservazione nel campo `data_json`. Chi importa soltanto gli eventi può ignorare la riga di metadati. Entrambi riportano la destinazione d'uso di simulazione. Gli allegati diagnostici sono riferimenti già associati alla sessione e continuano a dipendere dalla loro disponibilità nell'archivio. I campioni generati riportano strutturalmente i risultati conservati.

Le metriche rianimatorie derivano dai contatori autorevoli in secondi di no-flow, low-flow e compressioni. La frazione divide il tempo di compressione per la somma di no-flow e low-flow. Il tempo al ROSC usa la stessa somma nell'episodio concluso con ROSC. Il dettaglio conserva fino a 12 episodi e mantiene i contatori aggregati per gli episodi rimossi. Gli shock accettati dalla regia e quelli osservati sui monitor hanno due contatori distinti. Gli intervalli fra dosi dello stesso farmaco usano i punti conservati sul clock simulato quando entrambi lo riportano, altrimenti il tempo di registrazione. I risultati descrivono l'esercitazione e la provenienza delle azioni. La valutazione delle decisioni e il feedback ai partecipanti spettano al formatore.

## Confine con un futuro modulo LIVE

Il contratto di sequenza, sorgente e timestamp può essere un punto di partenza tecnico per un progetto futuro con requisiti propri. Questa implementazione è destinata alle esercitazioni e ai dati sintetici. Un eventuale modulo LIVE richiede un prodotto e contratti dati separati, fonti e autorizzazioni specifiche, una politica di conservazione dedicata e un processo di verifica appropriato. La fisiologia sperimentale, il clock simulato e i report di questo sprint restano nel contesto didattico.

## Storage incrementale 2.28.1

Il formato logico dei report resta versione 1. Lo storage DO usa `storageVersion: 2` nell'indice e nella radice di ogni run migrato. La radice contiene metadati e lunghezze. Eventi, trend originali, finestre e ricevute sono salvati in blocchi ordinati fino a 32 record. I run preesistenti vengono convertiti quando una modifica li tocca. La lettura accetta entrambi i formati e rifiuta versioni sconosciute e blocchi mancanti o di lunghezza errata. I blocchi rimossi e gli aggiornamenti di stato e cronologia condividono la stessa operazione atomica o transazione DO. La cache in memoria si aggiorna dopo il commit.

La scrittura di un run in formato 2 rende incompatibile il rollback binario sullo stesso storage verso 2.28 o 2.27. Per il recupero, mantenere una copia chiusa e i report esportati prima del passaggio. Per conservare gli eventi successivi, riaprire i dati correnti con una build compatibile con entrambi i formati e riportare la stanza su una nuova sessione se necessario. La 2.28 precedente si può avviare sulla sua copia pre-aggiornamento. Gli eventi successivi restano nel dataset aggiornato e nelle sue esportazioni. [Procedura verificata localmente](SPRINT-2.28.1.md)

## Retention dopo l'audit indipendente

Una stanza conserva fino a quindici esercitazioni. In Debriefing l'avviso anticipa la capacità massima dalle dodici esercitazioni in poi. Il limite richiede esportazione e cancellazione esplicita di una prova conclusa prima di avviarne un'altra. La scadenza temporale già descritta si applica separatamente. Una connessione senza esercitazione non apre un run. Le connessioni occupano al massimo 32 righe e usano ricevute separate; le righe rimosse rientrano nei contatori di perdita. Il campo opzionale `operationId` nei nuovi rapporti identifica il comando logico, per correlazioni successive senza modificarne l'id di sequenza.
