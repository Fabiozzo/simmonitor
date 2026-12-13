# Tre fenotipi di insufficienza cardiaca sinistra

In regia aprire **Casi** e scegliere uno dei tre esempi dinamici. Per una variante usare **Duplica e modifica**. I tre profili sono selezionabili anche in **Patologie**. Sono disponibili in italiano, tedesco, francese e inglese. I casi precedenti «Shock cardiogeno sinistro» ed «Edema polmonare cardiogeno · dinamico» conservano i loro parametri.

| Caso | Indizio iniziale | Meccanismo prevalente | Domanda per il debriefing |
|---|---|---|---|
| SCAPE · edema polmonare ipertensivo | Ortopnea improvvisa, sudorazione, peso stabile | Il distress aumenta il tono arterioso e venoso. Una quota maggiore del volume esistente è sotto tensione. | Come cambia la pressione quando si riduce lo sforzo? |
| Scompenso cardiaco congestizio | Dispnea da giorni, edemi e aumento ponderale | Il volume efficace è elevato. La congestione si riduce lentamente. | Quanto persiste la congestione dopo il sollievo respiratorio? |
| Shock cardiogeno con edema polmonare | Polso debole, estremità fredde, oliguria riferita | Marcata perdita di contrattilità e bassa portata | Ossigenazione e perfusione migliorano insieme? |

I reperti iniziali sono narrativi. Peso e diuresi non sono misurazioni calcolate. Le presentazioni cliniche possono sovrapporsi. Per il contesto fisiopatologico vedere [ESC 2021, §11.2, tabella 21](https://academic.oup.com/eurheartj/article/42/36/3599/6358045) e [Grübler et al., 2017](https://doi.org/10.4414/smw.2017.14491). La selezione dei tre esempi e tutti i coefficienti sono scelte didattiche di SIMTACT.

## Modello e riproducibilità

I profili `scape`, `hf-congestion` e `lv-shock` usano il [circuito della congestione](A1-EDEMA.md). In `public/disease-core.js` la gravità scala la perdita di contrattilità e il carico emodinamico. La riserva scelta dal formatore resta indipendente. In `src/session-disease.js` si aggiornano congestione e distress dal passo precedente. I tempi di accumulo e riduzione sono rispettivamente 40/135, 240/600 e 105/300 secondi. Gli indici di volume sono relativi. Il valore 120,16 nello scompenso non è ricavato dai 4 kg del testo clinico. Mancano diuresi dinamica e bilancio idrico completo.

Eseguire `node scripts/left-heart.mjs` e `node --test tests/left-heart.test.mjs`. Ogni caso usa un minuto iniziale comune alle sue repliche. Segue un confronto software a FiO₂ 21% fra respirazione spontanea e NIV con PEEP 8 e supporto 8 cmH₂O. Il valore 20 per la PEEP è una prova di stress. Al minuto 6 si confrontano inoltre prosecuzione e sospensione fino al minuto 11. Gli ingressi sono condizioni di test e non indicazioni terapeutiche. Durante NIV la CO₂ è disponibile tramite EGA. La tabella usa lo stato di base al minuto 6 prima delle oscillazioni visualizzate.

| Profilo | Supporto | PA mmHg | Portata L/min | PaO₂ kPa | Congestione 0–1 |
|---|---|---:|---:|---:|---:|
| SCAPE | Spontaneo | 154/98 | 4,14 | 5,42 | 0,92 |
| SCAPE | NIV | 142/86 | 4,31 | 10,70 | 0,30 |
| Congestizio | Spontaneo | 101/73 | 4,01 | 5,38 | 0,87 |
| Congestizio | NIV | 97/70 | 3,93 | 8,42 | 0,59 |
| Shock | Spontaneo | 74/55 | 1,82 | 4,92 | 0,99 |
| Shock | NIV | 71/54 | 1,74 | 6,09 | 0,98 |

## Consolidamento del modello

- **Avvio dello shock.** Prima il calcolo inverso attribuiva la PA di 82/57 a una pompa normale con basse resistenze e compliance arteriosa elevata. Ora prova a riprodurre la stessa pressione usando la contrattilità ridotta del caso. Sottrae gli effetti della patologia dai bersagli di base per contarli una sola volta. Se vi sono vincoli espliciti o la soluzione è irrealizzabile, resta disponibile il calcolo precedente. La pressione differenziale a sei minuti con NIV passa da 8 a 17 mmHg.
- **Carico ventricolare.** Nei tre fenotipi la congestione limita il beneficio del riempimento extra e aumenta la sensibilità al postcarico. La risposta considera la contrattilità effettiva, compresi compenso e inotropia. A carico elevato la curva si raccorda gradualmente al limite inferiore. Si tratta di una curva relativa, senza stima diretta dei volumi ventricolari.
- **Congestione.** Al carico precedente si aggiunge un contributo limitato dalla riduzione del fattore di gittata del passo precedente. Il volume totale resta invariato durante la redistribuzione nello SCAPE. Lo scompenso conserva il suo sovraccarico durante la ventilazione. La congestione resta un indice, privo di corrispondenza diretta in litri.
- **Metabolismo.** Il contributo dello sforzo inspiratorio spontaneo alla domanda di ossigeno è limitato al 20% aggiuntivo. Il trasporto limita il consumo effettivo. La produzione di lattato, il passaggio dai tessuti al sangue e la clearance seguono le equazioni preesistenti. Il debito riportato è il deficit cumulato di ossigeno, senza una fase di rimborso.

Al minuto 6 nello shock con NIV, la domanda è 248,44 mL/min e il consumo stimato è 174,31 mL/min. Il lattato arterioso parte da 4,00 mmol/L, scende lievemente nel primo minuto, poi raggiunge 4,01 al minuto 6 e 4,20 al minuto 11. Nel frattempo il compartimento tissutale accumula lattato. Le prove verificano il bilancio dei due compartimenti e dell'ossigeno ogni 0,5 s e la ripresa dopo pausa e serializzazione.

## Sensibilità alle pressioni

Eseguire `node scripts/left-heart.mjs --sweep`. Portata simulata al minuto 6 in L/min, mantenendo il supporto inspiratorio differenziale e la FiO₂ costanti.

| Profilo / PEEP in cmH₂O | 4 | 6 | 8 | 10 | 12 | 16 | 20 |
|---|---:|---:|---:|---:|---:|---:|---:|
| SCAPE | 4,33 | 4,32 | 4,31 | 4,17 | 4,04 | 3,67 | 3,31 |
| Congestizio | 4,01 | 4,02 | 3,93 | 3,86 | 3,78 | 3,52 | 3,26 |
| Shock | 1,77 | 1,75 | 1,74 | 1,74 | 1,73 | 1,60 | 1,46 |

## Revisione clinica ancora necessaria

Verificare il calo pressorio spontaneo nello SCAPE, la saturazione dell'indice di congestione nello shock e i tempi di comparsa del lattato nel sangue. La curva di carico e i coefficienti di consumo respiratorio sono ipotesi didattiche. Le prove comparative non stabiliscono pressioni ottimali né indicazioni all'uso della NIV in un paziente reale.

Riferimenti qualitativi per [interazione fra ventilazione, precarico, postcarico e lavoro respiratorio](https://pmc.ncbi.nlm.nih.gov/articles/PMC11032173/) e [perfusione e cinetica del lattato nello shock cardiogeno](https://pmc.ncbi.nlm.nih.gov/articles/PMC11148863/).
