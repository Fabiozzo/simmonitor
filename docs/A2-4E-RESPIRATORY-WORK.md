# A2.4e · Lavoro respiratorio e ventilazione alveolare

Tranche sperimentale sui quattro fenotipi sinistri e sul riferimento 3CPO. La precedente revisione A2.4d lasciava un beneficio aggregato della ventilazione non invasiva sulla PaCO2 inferiore a quello osservato nello studio, soprattutto nel braccio CPAP. Non si usa il risultato del trial come bersaglio imposto ai gas.

## Interventi

1. Il bilancio per singolo tipo di respiro, già utilizzato nella BPCO, viene applicato anche ai fenotipi sinistri in respirazione spontanea e NIV. Si distinguono volume inspirato stimato dopo perdita, spazio morto anatomico, strumentale, alveolare e ventilazione alveolare efficace. La ventilazione espirata del dispositivo rimane la grandezza precedente; i due valori non sono necessariamente identici in presenza di perdita.
2. Per una interfaccia NIV nominale, una pressione espiratoria positiva riduce progressivamente la quota di spazio morto strumentale da 30 a 15 mL fra 0 e 8 cmH2O. Non rappresenta il volume geometrico della maschera. La relazione è sperimentale; posizione della porta espiratoria, circuito e perdite possono cambiare la risposta.
3. Il reclutamento del passo precedente recupera una parte della perdita di compliance attribuita all'edema. Il coefficiente è 0,35 moltiplicato per la frazione reclutata (massimo 35% della perdita recuperabile). Il valore non supera la compliance di riferimento; nessuna modifica diretta dell'indice di liquido residuo o del carico vascolare. Il dispositivo riceve gli stessi parametri meccanici del server.
4. Si registra un indice di carico inspiratorio `muscleLoad`, pressione muscolare residua moltiplicata per frazione del tempo dedicata ai respiri spontanei. Non è una misura di lavoro in joule o di pressione esofagea. Il supporto mandatorio non viene attribuito al paziente. Per questa tranche il costo metabolico e la dinamica del distress conservano le equazioni esistenti.

## Riferimenti

- [Chadda et al. 2002](https://pubmed.ncbi.nlm.nih.gov/12441754/): confronto dell'unloading respiratorio fra CPAP e supporto inspiratorio in edema cardiogeno.
- [Dynamic dead space in face masks used with noninvasive ventilators](https://publications.ersnet.org/content/erj/23/1/129): ruolo della pressione espiratoria, della porta espiratoria e dell'interfaccia nello spazio morto dinamico.
- [Clinical guide to non-invasive respiratory support](https://pmc.ncbi.nlm.nih.gov/articles/PMC12625427/): meccanica, interfacce e ottimizzazione tecnica.
- [Gray et al., 3CPO](https://doi.org/10.1056/NEJMoa0707992): riferimento clinico aggregato, non replica di un paziente.

## Verifica

Il workflow ripete 192 campioni di ventilazione e 225 campioni comparativi; il secondo archivio include ora carico muscolare, swing, ventilazione minuto e bilancio ventilatorio. Due test aggiuntivi controllano chiusura del bilancio, effetto del supporto, apnea, recupero della compliance e serializzazione. Nessun coefficiente costituisce una taratura clinica convalidata. Esito numerico da confrontare con A2.4d prima di chiudere la tranche; in particolare controllare SCAPE e il braccio CPAP 3CPO, senza imporre normalizzazione.

## Primo confronto quantitativo

Motore al commit 77ae62f, [CI riuscita](https://github.com/Fabiozzo/simmonitor/actions/runs/49914926301): 434 test unitari, 5 integrazioni, 5 verifiche storiche saltate. Confronto a 60 minuti, FiO2 40%, PEEP 8 e ΔPS 8 nel bilevel, dopo un minuto comune.

| Fenotipo / braccio | PaCO2 A2.4d kPa | PaCO2 A2.4e kPa | pH A2.4e | PaO2 A2.4e kPa |
|---|---:|---:|---:|---:|
| 3CPO / ossigeno | 5,927 | 5,927 | 7,304 | 7,988 |
| 3CPO / CPAP | 6,296 | 6,182 | 7,290 | 11,842 |
| 3CPO / bilevel | 5,079 | 4,995 | 7,361 | 13,383 |
| SCAPE / bilevel | 4,165 | 4,120 | 7,475 | 23,634 |
| Congestizio / CPAP | 7,325 | 6,345 | 7,351 | 9,260 |
| Shock / bilevel | 4,928 | 4,516 | 7,319 | 7,030 |

Il vantaggio aggregato dei due supporti nel riferimento 3CPO sale da 0,24 a 0,34 kPa e da 0,016 a 0,022 unità di pH rispetto all'ossigeno. Rimane una lieve penalità della CPAP rispetto all'ossigeno per PaCO2/pH, a fronte di miglioramento della PaO2. Il confronto non replica i gruppi clinici; nessun coefficiente viene calibrato forzando la corrispondenza. Ulteriore revisione: carico elastico e resistivo, relazione con pattern respiratorio e consumo metabolico, sensibilità a maschere e perdite. I nuovi test specifici sono nel commit 118777b; la CI del motore precedente non include questi due test.
