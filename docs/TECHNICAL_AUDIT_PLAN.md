# SIMTACT Medical · Piano di audit tecnico e prime evidenze

12 dicembre 2026 · Base [a9625d14](https://github.com/Fabiozzo/simmonitor/commit/a9625d14d2fb71f62a2065aa3785abf1a2ba3c21) · [Visione](VISION.md) · [Roadmap](MASTER_ROADMAP.md)

## Risultati preliminari

| ID | Evidenza sul commit di riferimento | Interpretazione e verifica mancante |
|---|---|---|
| A1 | [Caso b-resp](../public/index.html#L1740-L1746). Le tre fasi definiscono i vitali senza profilo polmonare. Il preset bpco esiste a riga 1803. | Il caso a copione non specifica la meccanica. Verificare separatamente inizializzazione a valori predefiniti e possibile persistenza di quelli precedenti. |
| A2 | [Editor](../public/index.html#L4004). currentPhaseState include VKEYS solo se esiste this.s.vent. | Provare salvataggio e riapertura con profilo impostato prima del collegamento. Possibile perdita di informazioni. |
| A3 | [Client](../public/index.html#L4330-L4342). Prima adozione delle impostazioni e ricalcolo successivo seguono percorsi diversi. A riga 4579 il client può ritrasmettere impostazioni discordanti. | Verificare se il server le accetta dopo un cambio caso. La ritrasmissione da sola non dimostra una sovrascrittura. |
| A4 | [Sessione](../src/worker.js#L1275-L1318). receiveVentilator distingue fisiologia integrata, scenario gestito, blocco manuale e percorso storico. [Regia](../public/index.html#L4174-L4210). ventApply controlla vlink e cardioPulmonary. | Una modifica può essere osservata senza avanzare la fisiologia. Identificare modalità e proprietario del calcolo prima di modificare il codice. |

## Prova locale eseguita · Motore respiratorio isolato

Node 24.24.0, moduli originali del commit. Quattro esecuzioni indipendenti con valori iniziali identici, meccanica costante e perfusione fissata a 5. Ogni esecuzione comprende 120 passi da mezzo secondo. Input sintetici destinati esclusivamente al test software.

| Profilo | FiO₂ | PaO₂ simulata a 60 s | SaO₂ simulata a 60 s |
|---|---:|---:|---:|
| Predefinito | 21% | 92,37 | 97,09% |
| Predefinito | 40% | 177,16 | 99,57% |
| Preset BPCO | 21% | 60,04 | 90,45% |
| Preset BPCO | 40% | 149,68 | 99,30% |

Il motore isolato distingue le due FiO₂. Questi numeri descrivono il comportamento del codice e non costituiscono obiettivi clinici. La prova non attraversa la sessione, il metabolismo integrato, il sensore SpO₂ o il browser. Non prova un cambio di FiO₂ a sessione avviata.

Ripetere dalla radice del repository con Node.

```sh
node <<'END'
require('./public/physiology-core.js')
require('./public/respiratory-core.js')
const R=globalThis.SimtactRespiratory
for(const lung of [{},{lC:60,lR:22,lShunt:5,lRecl:10,lVd:25,lVq:25}]){
 const p={rr:30,spo2:86,etco2:54,...lung}
 for(const fio2 of [21,40]){
  const b=R.mechanics(p,{on:true,mode:'NIV',fio2,peep:5,dps:10,h:174,sex:'m'})
  let g=R.initializeGasExchange(p)
  for(let i=0;i<120;i++)g=R.stepGasExchange(g,b,5,0.5)
  console.log(b.fio2,b.rr,g.pao2,g.sao2)
 }
}
END
```

## Protocollo per la riproduzione locale

Usare una stanza fittizia nuova per ciascun confronto, regia e ventilatore in client separati, terzo client monitor. Annotare commit, browser, dispositivo, modalità, fase, collegamento, override, tempo simulato e ordine degli eventi. Ripetere a parità di stato iniziale su T1 ed EM7. Per il percorso storico registrare anche la presenza della regia. Nessun dato reale.

Seguire il comando dal display del ventilatore al messaggio inviato, ricezione in Session, ventInput osservato, impostazioni effettivamente applicate, meccanica, gas, misura filtrata e display. Campionare prima, al comando, al primo aggiornamento e a 5, 15, 30, 60 e 300 secondi simulati. Segnare il primo scostamento e allegare traccia minima priva di identificativi. Separare target, misura effettiva e anteprima.

| ID | Passaggi | Esito richiesto |
|---|---|---|
| S01 | Caricare un profilo esplicito prima e dopo l'accensione, a pari impostazioni e istante. Ripetere con b-resp storico come controllo. | Stessa meccanica nei due ordini. Il caso storico mantiene la semantica documentata. |
| S02 | Passare da BPCO ad ARDS e a normale, poi ripetere con prescrizione iniziale esplicita. | Nessun residuo di profilo. Distinguere manopole conservate da misure ricalcolate. |
| S03 | Impostare un valore manuale, modificare FiO₂, rilasciare il controllo, mettere in pausa e riprendere. | Priorità leggibile, nessun doppio calcolo, nessun avanzamento durante la pausa. |
| S04 | Ricollegare un client con stato precedente dopo il cambio caso. Provare anche due ventilatori concorrenti e riavvio dello scenario. | Un solo dispositivo attivo autorizzato. Nessuna regressione dopo i reinvii periodici. Riavvio ripetibile. |
| R01 | In dinamica stabilizzare il caso, duplicare lo stato, modificare solo FiO₂ su un ramo e mantenere invariato il controllo. | FiO₂ applicata verificabile. Confrontare PaO₂, SaO₂ e SpO₂ separatamente. Valutare ritardo, saturazione del segnale e possibili blocchi. |
| R02 | Salvare e riaprire un profilo ostruttivo con e senza ventilatore collegato. Confrontare con normale. | Campi conservati per i casi dinamici. Verificare resistenze, costante di tempo, flusso espiratorio e misure pertinenti alla modalità. |
| R03 | Ripetere per cinque minuti con intervento e senza, senza toccare la regia. | Cronologia coerente con dati osservati. Confronto clinico delle traiettorie rispetto ad attese motivate prima del test. |
| V01 | Ripetere con stesso seme e due monitor, poi con seme diverso. | Stessa traiettoria a pari seme e tempo. Cambiando seme restano rispettati i limiti approvati. |
| V02 | Confrontare ART e NIBP per 30 minuti, includendo pausa e riconnessione. | Curva e numeri coerenti. NIBP invariata fino alla nuova misura. Nessuna deriva non prevista. |
| V03 | Confrontare oscillazioni con respiro spontaneo, ventilazione controllata e assenza di pulsazione. | Relazione temporale verificabile e nessuna pulsazione spontanea spuria. |

Tutti i test S, R e V sono pianificati. Le prove V dipendono dall'implementazione della variabilità. Per ogni esito registrare atteso, osservato, versione, evidenza, responsabile e decisione. Un test bloccato rimane aperto.

## Estensione dell'audit

1. Inventariare moduli, dipendenze, schema dei messaggi e scrittori di ogni campo. Documentare priorità e compatibilità dei casi salvati.
2. Confrontare la matrice con i test esistenti. Eseguire unitari e integrazioni locali, segnalando esclusioni, errori e prerequisiti. Aggiungere una regressione minima per difetto.
3. Verificare su dati sintetici isolamento tra stanze, ruoli, conservazione, esportazione, migrazione e recupero. Rispettare il [blocco remoto](DEV-STATE-CHECKPOINT.md).
4. Far ripetere installazione, diagnosi e recupero a un tecnico esterno. Registrare lacune nella guida e ripetere la consegna dopo le correzioni.
