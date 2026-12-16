# A2.4 · Edema polmonare cardiogeno e SCAPE

**Esito.** Prima revisione del controllo ventilatorio e della risposta emodinamica. Migliorano l’eccesso di ventilazione in bilevel e la risposta della frequenza cardiaca nel confronto sintetico. Restano due limiti prioritari, la pressione iniziale nello SCAPE e la divergenza fra CPAP e bilevel. I coefficienti sono sperimentali. Tutte le impostazioni descrivono prove didattiche.

## Meccanismi

- Nei quattro profili sinistri la PaCO₂ arteriosa del passo precedente modifica frequenza e profondità del respiro spontaneo. Il riferimento è il valore iniziale limitato a 35–45 mmHg, oppure 40 se assente. Il segnale tanh((PaCO₂ − riferimento)/12) è filtrato con costante di 20 secondi. La variazione massima è ±35% sulla frequenza e ±22% sul contributo spontaneo al volume. Sono scelte di modellizzazione, prive di taratura individuale.
- Il volume spontaneo di riferimento varia in modo continuo fra 5 e 7 mL/kg di peso predetto. Il ventilatore collegato riceve il fattore applicato dal motore. La componente erogata a pressione resta separata. Il drive esplicitamente nullo e l’arresto mantengono la precedenza.
- Alla frequenza intrinseca si aggiunge la variazione del distress rispetto al valore iniziale di riferimento, moltiplicata per 15 e per la riserva di compensazione disponibile. Il baroriflesso continua ad agire. La prima prova senza dipendenza dalla riserva annullava il beneficio sulla portata nello SCAPE. La correzione mantiene il test precedente.
- La pressione pleurica modifica il ritorno venoso e il postcarico sinistro. Il volume sotto tensione e il carico a monte del ventricolo modulano la congestione. Si tratta di indici relativi. Non vengono misurati pressione di incuneamento o volume telediastolico. Dettagli in [A1](A1-LEFT-HEART.md) e nel [modello renale](A1-RENAL.md).

## Confronto con 3CPO

Il [caso sintetico](../scripts/a2-3cpo.mjs) riprende dalla tabella 5 del [rapporto 3CPO](https://pubmed.ncbi.nlm.nih.gov/19615296/) FC 113, PA 162/88, FR 32, SpO₂ 92%, PaCO₂ 7,60 kPa e pH 7,22. Bicarbonato ricavato dall’equazione del motore. Si imposta la saturazione, senza imporre anche la PaO₂ mediana. I tre rami hanno FiO₂ 0,40, senza farmaci aggiunti. La CPAP è simulata con NIV a ΔPS zero. PEEP 8 in entrambi i rami in maschera e ΔPS 8 nel bilevel. Valori a 60 minuti.

| Ramo | PaCO₂ prima → dopo A2.4, kPa | pH prima → dopo | FC prima → dopo | PaO₂ finale kPa | Pressione pleurica finale cmH₂O |
|---|---:|---:|---:|---:|---:|
| Ossigeno | 6,61 → 6,14 | 7,267 → 7,292 | 111 → 114 | 7,21 | −9,00 |
| CPAP | 8,32 → 6,50 | 7,189 → 7,273 | 115 → 114 | 11,12 | −3,34 |
| Bilevel | 3,47 → 4,59 | 7,481 → 7,389 | 118 → 112 | 13,56 | −0,61 |

[Gray et al.](https://doi.org/10.1056/NEJMoa0707992) riportano a un’ora, rispetto all’ossigeno, un vantaggio medio della ventilazione non invasiva aggregata di 0,70 kPa sulla riduzione della PaCO₂, 0,03 sul pH e 4/min sulla riduzione della FC. Con una media semplice dei due rami simulati si ottengono 0,60 kPa, 0,039 e 1/min. La media nasconde la CO₂ ancora superiore di 0,36 kPa con CPAP e inferiore di 1,55 kPa con bilevel. La coorte, le co-terapie e la titolazione dello studio non sono replicate. [Chadda et al.](https://pubmed.ncbi.nlm.nih.gov/12441754/) supportano una differenza nell’assistenza ai muscoli inspiratori fra le due modalità. Non giustificano da soli questa differenza emogasanalitica.

## SCAPE e shock

La [matrice](../scripts/a2-edema.mjs) confronta quattro profili e sette rami per profilo, con osservazioni a 1, 5, 15 e 60 minuti. Variabilità disattivata e riserva renale 100. La PEEP 20 è una prova estrema del modello.

| Profilo a 60 min | PEEP | Portata L/min | PAS mmHg | PaO₂ kPa | Congestione 0–1 |
|---|---:|---:|---:|---:|---:|
| SCAPE | 8 | 4,28 | 142 | 18,87 | 0,194 |
| SCAPE | 20 | 3,34 | 119 | 19,31 | 0,050 |
| Shock sinistro | 8 | 1,73 | 71 | 6,35 | 1,000 |
| Shock sinistro | 20 | 1,46 | 63 | 8,00 | 0,852 |

A parità di ΔPS e FiO₂, migliorano gli scambi mentre si riduce la portata. Nello SCAPE con PEEP 8 il pH a un’ora passa da 7,566 a 7,502 e la PaCO₂ da 3,14 a 3,81 kPa. Persiste alcalemia.

### Nitrati e diuretici

La PAS dello SCAPE passa spontaneamente da 202 a 162 mmHg nel primo minuto. La versione precedente raggiungeva 161 mmHg. Questo transitorio precede la modifica e confonde qualsiasi confronto rispetto alla pressione all’ingresso. Il test delayedScape parte perciò da un unico stato dopo 60 secondi. A cinque minuti di NIV identica le PAS sono 142, 127 e 120 mmHg con input di nitroglicerina rispettivamente 0, 60 e 120 µg/min. I postcarichi relativi sono 1,38, 1,25 e 1,14. Il test verifica la direzione della risposta. Gli studi [SCAPE](https://pubmed.ncbi.nlm.nih.gov/38050078/) e [sull’edema ipertensivo del 2026](https://www.sciencedirect.com/science/article/pii/S0019483226001045) valutano risoluzione clinica nell’arco di ore con protocolli diversi. Le simulazioni non stimano quella probabilità.

Con l’input di furosemide di 40 mg del banco A1, la diuresi cumulativa a un’ora nello scompenso congestizio passa da 50 a 447 mL e nello shock da 7 a 63 mL. Il controllo automatico verifica che il volume eliminato sia contabilizzato una sola volta. [DOSE](https://doi.org/10.1056/NEJMoa1005419) non fornisce una taratura per questi specifici valori a un’ora.

## Riproduzione con Node 24

```sh
node scripts/a2-3cpo.mjs
node scripts/a2-edema.mjs
node scripts/a2-edema.mjs --json
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

Il formato JSON produce una riga per profilo. Confronto precedente sul commit 119d2eb1a0b08ea9332c437cfe78ab4fe4642e10 usando gli stessi script. [Sei nuove prove](../tests/a2-edema.test.mjs), 422 test superati, 5 integrazioni riuscite e 5 verifiche storiche saltate per archivi mancanti. Nessuna verifica grafica o pubblicazione.

**Priorità successiva.** Verificare l’inizializzazione congiunta di portata, resistenze, contrattilità e pressione pleurica nello SCAPE con un periodo senza interventi. Ripetere poi i confronti a parità di stato iniziale e separare il contributo della maschera dal supporto inspiratorio.
