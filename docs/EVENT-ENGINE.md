# SIMTACT Medical 2.27-dev · Registro eventi e trend

Il modulo `public/event-core.js` definisce il contratto versione 1, con funzioni deterministiche per aggiornare un'esecuzione, filtrare i campi registrati, ricavare le metriche e preparare le esportazioni. `src/history-capture.js` seleziona gli eventi dopo l'accettazione dei comandi e osserva le transizioni dei dispositivi convalidate. `src/session-history.js` gestisce la persistenza e l'accesso alla cronologia. [Debriefing](DEBRIEFING.md) · [Motore degli scenari](SCENARIO-ENGINE.md)

## Identità dell'esecuzione e riferimenti temporali

| Campo | Significato |
| --- | --- |
| `version` | Versione del contratto dell'esecuzione. |
| `session`, `generation` | Identificativo opaco del Durable Object e identificativo dell'esecuzione. Il riavvio del caso apre una nuova generazione. |
| `scenario` | Identificativo facoltativo del caso, titolo disponibile e modalità. |
| `startedAt`, `endedAt`, `updatedAt` | Timestamp di registrazione del server in millisecondi UTC. `endedAt` è `null` durante l'esecuzione. |
| `simulatedSeconds` | Ultimo massimo osservato sul tempo della simulazione, `null` se assente. |
| `events`, `trends` | Sequenza degli eventi e serie campionate. |
| `dropped` | Contatori degli eventi e dei punti trend rimossi per rientrare nei limiti. |
| `conclusion` | Nota conclusiva della regia, con timestamp di registrazione. |

L'identificativo dell'evento combina `generation` e `sequence`. La sequenza cresce nella sezione serializzata del Durable Object e conserva l'ordine di registrazione anche quando più operazioni condividono un timestamp. `registeredAt` è il tempo UTC del server. `simulatedAt` è il tempo in secondi già disponibile nello stato autorevole. Nelle sessioni manuali prive di modello il tempo simulato è assente, mentre la durata dell'esercitazione resta leggibile dai timestamp del server. Le pause e le riprese sono eventi del registro. La cronologia legge il clock già in uso e può campionare durante una pausa senza avanzare la fisiologia.

## Eventi e provenienza

Ogni riga indica `id`, `session`, `generation`, `sequence`, `registeredAt`, `simulatedAt`, `category`, `type`, `kind`, `source`, `role`, `data` e l'eventuale `note`. La categoria distingue scenario, rianimazione, terapia, respirazione, patologia, diagnostica, vitali, dispositivi, allarmi, CRM e fisiologia.

| `kind` | Origine | Esempi |
| --- | --- | --- |
| `accepted` | Operazione applicata allo stato della sessione dopo le verifiche di dominio. | Dose confermata nel journal terapeutico, cambio di fase, shock della regia. |
| `observed` | Segnale ricevuto attraverso una connessione con ruolo convalidato. | Shock emesso da un monitor, modifica del ventilatore, connessione o allarme. |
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

Un punto contiene `at`, `simulatedAt`, `stream`, `deviceId` per il monitor e un sottoinsieme dei valori ammessi. Le unità di archiviazione sono bpm, mmHg, %, atti/min, °C, L/min e mmol/L. Il pH è adimensionale. L'EtCO₂ del monitor espressa in kPa è convertita in mmHg durante l'acquisizione. Portata, perfusione, PaCO₂, PaO₂, lattato e pH compaiono dove disponibili. L'assenza di un canale è rappresentabile con un valore `null` o un campo omesso. La disconnessione di un monitor già campionato produce un punto con canali nulli per delimitare l'interruzione. Il grafico mostra i singoli campioni, lasciando visibili le lacune. I tracciati ECG e ventilatori, l'audio, il video e il replay completo dei dispositivi restano fuori dal formato.

## Conservazione e accesso

Il Durable Object della sessione conserva al massimo cinque esecuzioni. Una conclusa scade dopo sette giorni dalla chiusura. Il codice applica la scadenza tramite l'allarme del Durable Object e agli accessi. Alla scadenza della sessione inattiva viene eliminato anche il relativo storico residuo. La regia può cancellare esplicitamente le esecuzioni concluse. Una nuova esecuzione oltre la capienza rimuove la più vecchia.

Un'esecuzione conserva fino a 180 eventi, 240 punti trend, 180 chiavi di deduplicazione recenti e 90 KiB di JSON UTF-8. Il limite complessivo può anticipare la rimozione dei campioni più vecchi. I dati strutturati di un evento sono limitati a 1.200 byte, con profondità, chiavi e dimensioni delle stringhe limitate. I contatori e la numerazione restano disponibili dopo il troncamento. Sessioni lunghe possono perdere le prime annotazioni e parti di contesto. La deduplicazione storica è limitata alla finestra di ricevute conservate e alle garanzie già offerte dal dominio del comando.

L'accesso passa dal WebSocket della sessione e dal ruolo regia autorizzato dal routing esistente. Tenant e sessioni sono isolati nello spazio dei Durable Objects. Solo le regie ricevono cronologia, annotazioni e riepiloghi. La pubblicazione di un reperto ai partecipanti passa dalla diagnostica esistente e conserva la selezione del destinatario. DEV usa il binding di sessione indicato in `wrangler.dev.jsonc`.

## Rapporti e metriche

L'esportazione JSON `simtact-simulation-report` versione 1 include dati dello scenario, durata, metriche, eventi, trend, interventi, diagnostica, osservazioni e conclusione. Il CSV comprende gli eventi con date UTC ISO, testo tra virgolette e protezione contro l'interpretazione delle formule da parte dei fogli di calcolo. Entrambi riportano la destinazione d'uso di simulazione. Gli allegati diagnostici sono riferimenti già associati alla sessione e continuano a dipendere dalla loro disponibilità nell'archivio. I campioni generati riportano strutturalmente i risultati conservati.

Le metriche rianimatorie derivano dai contatori autorevoli in secondi di no-flow, low-flow e compressioni. La frazione divide il tempo di compressione per la somma di no-flow e low-flow. Il tempo al ROSC usa la stessa somma nell'episodio concluso con ROSC. Il dettaglio conserva fino a 12 episodi e mantiene i contatori aggregati per gli episodi rimossi. Gli shock accettati dalla regia e quelli osservati sui monitor hanno due contatori distinti. Gli intervalli fra dosi dello stesso farmaco usano i punti conservati sul clock simulato quando entrambi lo riportano, altrimenti il tempo di registrazione. I risultati descrivono l'esercitazione e la provenienza delle azioni. La valutazione delle decisioni e il feedback ai partecipanti spettano al formatore.

## Confine con un futuro modulo LIVE

Il contratto di sequenza, sorgente e timestamp può essere un punto di partenza tecnico per un progetto futuro con requisiti propri. Questa implementazione è destinata alle esercitazioni e ai dati sintetici. Un eventuale modulo LIVE richiede un prodotto e contratti dati separati, fonti e autorizzazioni specifiche, una politica di conservazione dedicata e un processo di verifica appropriato. La fisiologia sperimentale, il clock simulato e i report di questo sprint restano nel contesto didattico.
