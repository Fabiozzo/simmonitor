# A2.5b–d · Ventricolo destro e fisiopatologia ostruttiva

## A2.5a – prerequisito verificato
Il commit 3e741cb ha superato [CI 49980783792](https://github.com/Fabiozzo/simmonitor/actions/runs/49980783792): 441/441 unitari, 5/5 integrazioni, 5 archivi storici non disponibili. Nel confronto a 15 minuti in aria, embolia lieve/moderata/severa: CO 5,26/4,37/3,40 L/min; PaO2 10,57/8,79/7,50 kPa; gradiente PaCO2–EtCO2 0,82/1,20/1,68 kPa. Non sono soglie diagnostiche.

## A2.5b – Ventricolo destro
Il motore originale incorpora la perdita di gittata da ostruzione nella portata non accoppiata. Non si applica nuovamente questo fattore.
- `rvVascularLoad` segue il prodotto carico × fonte residua embolica, con filtro nominale 4,5 s.
- `rvTotalAfterload` è un indice relativo di carico vascolare più meccanico (carico meccanico × (1 + 2 × carico vascolare)). Non è una PVR misurata, non è una PAP e non è moltiplicato di nuovo per la portata.
- La sensibilità all'afterload meccanico aumenta con il carico vascolare. Il riferimento atriale aumenta fino a 3 mmHg; il gradiente di riferimento viene ricalcolato coerentemente.
- `septalConstraint` (0–1, filtro 8 s) dipende da vulnerabilità destra e volume eccedente il riferimento. Riduce al massimo del 25% il fattore di riempimento, senza sottrarre volume. È un surrogato di interdipendenza/pericardio, non una simulazione geometrica del setto, né una curva pressione-volume.
- Il profilo ventricolare destro legacy conserva l'ostruzione efficace esistente; l'assenza di carico vascolare embolico lo distingue dalla PE. Non è ancora un modello completo di infarto destro.
- Nessuna nuova variabile di Regia. I campi opzionali della circolazione sono serializzabili. I profili estranei non sono modificati.
Commit e96819c: [CI 49981435143](https://github.com/Fabiozzo/simmonitor/actions/runs/49981435143), 443 unitari e 5 integrazioni passati. Riferimenti qualitativi: [consenso ESC acute cor pulmonale 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10927027/), [ESC/ERS PE 2019](https://academic.oup.com/eurheartj/article/41/4/543/5556136), [acute RV failure, EHJ 2025](https://academic.oup.com/eurheartj/article/46/26/2520/8117242). Nessuno valida i coefficienti illustrativi scelti.

## A2.5c – Pneumotorace iperteso
Separati il proxy pressorio della tensione e la quota di polmone non funzionante. La fonte resta controllabile tramite l'azione già esistente, senza azzeramento di gas o compartimenti. La pressione tende a 12 × carico residuo, con contributo della precedente pressione media delle vie aeree (0,45 × carico residuo), limitata a 24 cmH2O. Tempo nominale di accumulo 8 s, scarico 2 s. L'indice di collasso tende al carico residuo, apertura/chiusura con tempi nominali 45/12 s. Compliance, shunt e spazio morto seguono il collasso, il ritorno venoso segue la pressione. Questi sono surrogati di un solo polmone efficace, non un modello di fistola, drenaggio, anatomia o pressione pleurica misurata. Il vecchio evento dispositivo pnx ha precedenza per evitare di sommare due patologie; le sue dinamiche rimangono invariate. Nella RCP il contributo pressorio usa l'ultimo campione meccanico disponibile; non rappresenta la dinamica intratoracica delle compressioni. Riferimento qualitativo: [AnnalsATS 2022, differenze spontaneo/ventilato](https://academic.oup.com/annalsats/article/19/10/1760/8418652), [fisiologia sperimentale](https://pubmed.ncbi.nlm.nih.gov/9144053/). Tempi e guadagni non calibrati.

## A2.5d – Banco integrato
`node scripts/a2-obstruction.mjs --json` genera 105 nuovi campioni (3 fenotipi severi; aria, ossigeno, CPAP, pressione elevata, volume, riduzione di causa ove applicabile e decompressione a pressione invariata). Campi: CO, PAM, gas arteriosi, EtCO2, spazio morto, low V/Q, DO2, volume, pressione venosa/pleurica, indici destro e settale e collasso. I 95 campioni PE e 477 precedenti restano invariati come struttura. I test verificano anche che l'ossigenazione e il volume non rimuovano la causa, che la riduzione della causa sia distinta dal supporto, che la decompressione migliori il flusso e che il collasso risolva più lentamente. I volumi e le pressioni sono input sintetici da banco, non raccomandazioni terapeutiche.

## Limiti e criterio di chiusura
Il candidato a2020325 comprende le tre tranche; esito finale [CI 49981707442](https://github.com/Fabiozzo/simmonitor/actions/runs/49981707442): SUCCESS, 446/446 unitari, 5/5 integrazioni, 5 archivi storici non disponibili, 677/677 rilevazioni (192 + 285 + 95 + 105). La chiusura è tecnica e riguarda la coerenza delle traiettorie e dei test, non validazione clinica. Mancano misure quantitative di PVR/PAP, geometria biventricolare, perfusione regionale, trombolisi farmacocinetica, complicanze da decompressione e interazioni con shock misti. I dati dei banchi devono rimanere riproducibili e i coefficienti sperimentali esplicitamente documentati. Nessun merge o deploy.

## Esiti misurati e chiusura tecnica

Valori a 15 minuti dal minuto comune, casi severi, input sintetici.

| Fenotipo | Braccio | CO L/min | PAM mmHg | PaO2 kPa | DO2 mL/min |
|---|---|---:|---:|---:|---:|
| Embolia | Aria | 3,37 | 70,67 | 7,49 | 526,60 |
| Embolia | O2 40% | 3,37 | 70,67 | 14,87 | 589,02 |
| Embolia | CPAP 8 | 3,06 | 67,67 | 18,10 | 540,48 |
| Embolia | PEEP 16 + PS 8 | 2,37 | 60,67 | 14,08 | 413,22 |
| Embolia | Riduzione causa al 25% | 5,45 | 85,33 | 10,82 | 923,61 |
| Embolia | Riduzione causa completa | 6,09 | 89,00 | 11,88 | 1043,62 |
| Insufficienza destra | Aria | 3,45 | 70,67 | 10,68 | 584,18 |
| Insufficienza destra | PEEP 16 + PS 8 | 2,42 | 61,33 | 15,74 | 424,95 |
| PNX iperteso | Aria | 4,08 | 77,33 | 6,95 | 621,62 |
| PNX iperteso | PEEP 16 + PS 8 | 1,92 | 56,33 | 8,52 | 312,15 |

Nel confronto PNX con supporto invariato (PEEP 16 + PS 8), a 5 s dalla decompressione: indice pressorio 1,38 cmH2O contro 16,77 senza decompressione; collasso 0,752 contro 0,84; CO 3,73 contro 1,92 L/min. La PaO2 è ancora 8,00 contro 7,96 kPa. A 15 min dopo decompressione CO 4,64 L/min, PaO2 22,36 kPa. Il recupero emodinamico precede quello respiratorio. Queste dinamiche non sono tempi clinici convalidati.

Nel braccio volume (1000 mL nominali da banco), embolia e insufficienza destra mostrano incremento dell'indice settale a 0,420 e 0,333 e lieve riduzione di CO rispetto al rispettivo controllo. PNX mostra un lieve aumento di CO senza rimozione della causa. Non generalizzare la risposta ai liquidi: dipende dal profilo iniziale e dai coefficienti. Nel caso embolico il gradiente arterioso–end-tidal passa da 1,72 kPa in aria a 0,44 dopo rimozione della causa. Il modello conserva la possibilità che ossigenazione e trasporto di ossigeno divergano.

**A2.5a–d: chiusura implementativa e tecnica sul candidato a2020325.** Validazione clinica quantitativa e test con dispositivo fisico restano aperti. La modifica documentale successiva non cambia il motore né i test.
