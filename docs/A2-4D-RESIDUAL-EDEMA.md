# A2.4d · Congestione emodinamica e liquido polmonare residuo

Quattro tranche sperimentali, con validazione software e confronto quantitativo. Il modello precedente collegava compliance e shunt al solo indice rapido di congestione. Questo confonde riduzione della pressione idrostatica con riassorbimento del liquido già presente.

## Meccanismo

- Il circuito precedente di congestione, tono vascolare, postcarico, redistribuzione e bilancio renale resta invariato.
- Un indice adimensionale `edemaFluid` segue lo stesso carico di formazione; la riduzione ha una costante di tempo nominale di 14 400 s. A carico nullo equivale a una riduzione di circa il 22% in un'ora.
- Il 35% della differenza positiva fra indice lento e indice rapido contribuisce alla penalità respiratoria preesistente di compliance e shunt. Non viene contato come volume circolante e non modifica direttamente i gas ematici o i vitali.
- Il reclutamento da pressione segue il modello precedente. Il nuovo indice non è una misura di EVLW, né una quantità conservata di liquido. Nei salvataggi precedenti parte dal valore di congestione già presente; nessuna migrazione obbligatoria.
- La prima tranche non modifica il rapporto V/Q né il reclutamento: questi vengono trattati separatamente nelle tranche successive.

## Riferimenti

- [Verghese et al., clearance del liquido alveolare nell'edema idrostatico](https://pubmed.ncbi.nlm.nih.gov/10517756/): clearance misurata variabile; nei pazienti con clearance massimale, media 25 ± 12%/h. Non giustifica una costante universale o la frazione 35%.
- [Resolution of Pulmonary Edema: Thirty Years of Progress](https://pmc.ncbi.nlm.nih.gov/articles/PMC4098087/): distingue il riassorbimento dalla formazione persistente.
- [ESC 2021](https://doi.org/10.1093/eurheartj/ehab368): distingue accumulo di volume e redistribuzione polmonare nei fenotipi di scompenso.
- [Noninvasive respiratory support in the emergency department](https://pmc.ncbi.nlm.nih.gov/articles/PMC10920951/): la PEEP non elimina direttamente tutto il liquido alveolare.

## Verifica

`node scripts/a2-scape-ventilation.mjs --json` registra anche indice residuo, compliance, shunt e lowVq nelle 192 osservazioni. `node --test tests/a2-edema.test.mjs tests/left-heart.test.mjs` controlla separazione dei meccanismi, regressioni e serializzazione. Il workflow fisiologico ripete l'intera suite. Esito quantitativo e taratura dei coefficienti da verificare sui risultati della CI; nessuna validazione clinica o autorizzazione al rilascio implicita.

## A2.4d.2 — Reclutamento e dereclutamento

Il bersaglio dipendente da PEEP e auto-PEEP resta invariato. Nei profili sinistri viene raggiunto con un filtro esponenziale, 12 s in apertura e 6 s in chiusura, usando il campione precedente. Nessun avanzamento a tempo zero. La serializzazione conserva lo stato meccanico; un nuovo caso riparte senza memoria del precedente. Il reclutamento modifica lo shunt, non applica una seconda correzione diretta al volume corrente o alla PaO2. La compliance continua a dipendere dalla congestione e dall'indice residuo. Le costanti sono scelte sperimentali informate qualitativamente da [Albert et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC2660249/) e [dinamica EELV dopo variazione PEEP](https://pmc.ncbi.nlm.nih.gov/articles/PMC4574463/) in polmone lesionato/ARDS, non misurazioni specifiche dello SCAPE.

## A2.4d.3 — Shunt e low V/Q

Il 15% della sola componente patologica di shunt non reclutata viene spostato a un surrogato di low V/Q. Il parametro `lowVq` preesistente è un deficit di pressione endocapillare in mmHg a FiO2 0,21, non un rapporto V/Q misurabile né una frazione perfusa. La conversione sperimentale è 300 mmHg per unità della quota trasferita, con limite legacy 60 mmHg. La FiO2 non modifica direttamente lo shunt; la dinamica dei gas e del distress può cambiarlo indirettamente. Non si modifica il bilancio di massa del metabolismo. Riferimenti: [Petersson e Glenny](https://doi.org/10.1183/09031936.00037014), [fisiopatologia dell'edema cardiogeno](https://pmc.ncbi.nlm.nih.gov/articles/PMC12842350/). Nessuna taratura quantitativa dei coefficienti deriva direttamente da questi lavori.

## A2.4d.4 — Confronto dei fenotipi

Il nuovo banco `node scripts/a2-edema-validation.mjs --json` produce 225 campioni: quattro profili nativi più il riferimento sintetico 3CPO, sei bracci di ossigeno/pressione, due bracci di prosecuzione/sospensione e un campione iniziale per profilo. Il workflow verifica completezza, valori finiti, intervalli degli indici e archivia i JSON insieme alle 192 osservazioni del banco precedente. Risultati del motore al commit a4f96f1, run [49913779318](https://github.com/Fabiozzo/simmonitor/actions/runs/49913779318), a 60 minuti dopo il minuto comune, senza farmaci aggiunti. NIV PEEP 8/ΔPS 8/FiO2 40%.

| Fenotipo | PaO2 kPa O2 40% | PaO2 kPa CPAP | PaO2 kPa NIV | CO NIV L/min | Congestione NIV | Fluido residuo NIV | Lattato NIV mmol/L |
|---|---:|---:|---:|---:|---:|---:|---:|
| SCAPE | 13,56 | 22,43 | 23,59 | 6,15 | 0,014 | 0,429 | 1,18 |
| Edema cardiogeno | 7,73 | 11,21 | 13,04 | 3,77 | 0,386 | 0,583 | 1,43 |
| Scompenso congestizio | 5,93 | 7,02 | 11,75 | 3,92 | 0,525 | 0,593 | 1,43 |
| Shock sinistro | 5,46 | 6,52 | 6,80 | 1,74 | 1,000 | 1,000 | 6,16 |
| 3CPO sintetico | 7,99 | 11,60 | 13,34 | 3,80 | 0,360 | 0,570 | 1,40 |

A 5 minuti dalla sospensione della NIV, a FiO2 invariata, la PaO2 nello SCAPE è 13,38 contro 22,55 kPa in prosecuzione; nello shock è 5,50 contro 6,82. Con PEEP 20 nello shock PaO2 8,51 kPa e CO 1,45 L/min: l'ossigenazione non equivale a perfusione. Nel congestizio persistono indice di volume 119,77 e congestione 0,525 dopo un'ora di NIV; nello SCAPE indice 99,52. L'unità dell'indice di volume non è mL. 

### Limiti e criterio di chiusura

Nel riferimento 3CPO a un'ora PaCO2 ossigeno 5,927, CPAP 6,296, bilevel 5,079 kPa. La media aritmetica dei due supporti migliora di 0,24 kPa rispetto all'ossigeno (pH +0,016); il [trial](https://pubmed.ncbi.nlm.nih.gov/18614781/) osserva circa 0,70 kPa e +0,03. La direzione aggregata è corretta, ma il confronto non riproduce l'effetto quantitativo e maschera il peggior risultato CPAP. I gruppi di uno studio clinico non sono i rami di un singolo caso sintetico. Non considerare la taratura clinica conclusa, non introdurre vincoli artificiali per pareggiare i dati. La successiva priorità clinica è il lavoro respiratorio e il bilancio di ventilazione alveolare in CPAP, con confronti a parità di FiO2 e pressione. Compliance dipendente direttamente dal reclutamento e distribuzione multicompartmentale V/Q non sono ancora modellate.

La prima CI dopo d.3 ha rilevato una differenza di un mmHg nel test del vecchio fit SCAPE (163 anziché 162). Il test conserva un intervallo strettissimo 162 ± 2 mmHg, una caduta >30 mmHg e la risposta di portata prevista; non è una riproduzione bitwise di un motore storico. Il commit 0b8d9fe contiene solo questa modifica del test. La CI completa va verificata sul relativo run, prima di dichiarare chiusura tecnica. Nessun merge o deploy automatico.
