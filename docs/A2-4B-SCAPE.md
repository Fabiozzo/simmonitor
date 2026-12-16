# A2.4b · Ingresso dello SCAPE ipertensivo

Il [banco A2.4](A2-4-EDEMA-SCAPE.md) aveva rilevato una perdita spontanea di 40 mmHg di sistolica in un minuto. Confronto con il commit 080542c, stesso caso, aria ambiente, modulazione respiratoria disattivata. La portata è espressa in L/min.

| Tempo | PA precedente (mmHg) | PA aggiornata (mmHg) | Portata precedente | Portata aggiornata |
|---|---|---|---|---|
| 0 | 202/116 | 202/116 | 6,91 | 6,91 |
| 5 s | 177/110 | 204/118 | 4,94 | 6,93 |
| 30 s | 163/101 | 209/123 | 4,49 | 6,98 |
| 60 s | 162/101 | 207/121 | 4,46 | 6,97 |
| 2 min | 160/101 | 202/116 | 4,40 | 6,96 |
| 5 min | 154/99 | 196/109 | 4,19 | 6,95 |
| 10 min | 151/98 | 190/103 | 4,07 | 6,97 |

## Cosa cambia nel motore

Il calcolo precedente ricostruiva i vitali con un circolo neutro. Ai primi passi si aggiungevano simultaneamente pressione intratoracica, alterazioni della malattia e baroriflesso. In [session-physiology.js](../src/session-physiology.js) la funzione fitScape cerca frequenza intrinseca, contrattilità e resistenze che riproducano i vitali di ingresso con questi contributi già presenti. Conserva volume, ostruzione e compliance arteriosa della stima di partenza. La soluzione è una scelta modellistica fra più combinazioni compatibili con la stessa PA.

Le iterazioni locali mantengono fissi gas, meccanica spontanea e gravità della malattia. I coefficienti di rilassamento regolano la convergenza numerica. Nessun tempo di scenario viene consumato. Dopo l'ingresso agisce il motore ordinario. Il residuo aumento iniziale e la discesa successiva restano misurabili.

Il calcolo riguarda nuovi avvii e riavvii SCAPE gestiti con respirazione spontanea. Una sessione ripresa conserva lo stato salvato. In presenza di impostazioni emodinamiche vincolate, terapie già registrate, ventilazione manuale, ostruzione, apnea o mancata convergenza entro 450 iterazioni resta disponibile il percorso precedente. Il ventilatore acceso agisce dal primo passo effettivo. Le riserve metaboliche iniziali si calcolano prima del supporto.

## Confronti appaiati

Ogni ramo parte dallo stesso stato dopo 60 s in aria. Tempi dalla modifica. FiO₂ 40% per tutti i rami assistiti e per l'ossigeno libero. Pressioni delle vie aeree in cmH₂O. Parametri sintetici per prove software.

| Ramo | PAS a 1 min | PAS a 5 min | Portata a 5 min | PaO₂ a 5 min (kPa) |
|---|---:|---:|---:|---:|
| Aria | 202 | 194 | 6,95 | 9,01 |
| Ossigeno libero | 198 | 190 | 6,95 | 12,52 |
| Maschera NIV 0/0 | 196 | 187 | 6,87 | 12,59 |
| CPAP 8 | 183 | 173 | 6,45 | 21,06 |
| NIV PEEP 8 e ΔPS 8 | 166 | 162 | 6,18 | 25,79 |
| Stessa NIV con nitroglicerina simulata 60 µg/min | 160 | 143 | 5,90 | 25,86 |

Il passaggio alla maschera a pressioni nulle cambia la PAS di 3 mmHg a cinque minuti. La CPAP aggiunge una riduzione di 14 mmHg e il supporto inspiratorio di altri 11 mmHg. Con input di nitroglicerina 0, 60 e 120 µg/min sulla stessa NIV le PAS a cinque minuti sono 162, 143 e 134 mmHg. Le differenze dipendono da questo scenario e dall'ordine dei confronti.

## Limiti e riproducibilità

Nel test a FiO₂ 21% la portata con NIV moderata scende da 6,95 a 6,19 L/min rispetto al controllo contemporaneo. A PEEP 20 scende a 4,71. Il [test sul cuore sinistro](../tests/left-heart.test.mjs) distingue questo comportamento dall'aumento osservato con la vecchia inizializzazione ricostruita. [Chadda et al.](https://pubmed.ncbi.nlm.nih.gov/12441754/) in sei pazienti con edema cardiogeno acuto hanno osservato riduzione delle pressioni di riempimento senza variazione significativa dell'indice cardiaco. Il dato invita a evitare un vincolo universale di aumento della portata. Direzione ed entità specifiche della simulazione richiedono verifica clinica indipendente.

A un'ora di NIV 8 + 8 con FiO₂ 40% persistono alcalemia (pH 7,517), PaCO₂ 3,64 kPa e PaO₂ 28,17 kPa. La risposta degli scambi e la velocità di decongestione restano da tarare. Le soglie dei test sono limiti di regressione software.

```sh
node scripts/a2-scape-admission.mjs
node scripts/a2-edema.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```
