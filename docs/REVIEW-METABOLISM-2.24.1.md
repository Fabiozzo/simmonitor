# Revisione metabolica prolungata — SIMTACT Medical 2.24.1-dev

A 30 minuti simulati il lattato arterioso raggiunge 2,68 mmol/L nello shock ipovolemico severo e 2,75 mmol/L nello shock cardiogeno. Dopo 5 minuti di no-flow e altri 30 di RCP arriva a 4,23 mmol/L. In tutti e tre i casi il BE scende, ma rimane superiore a −2 mmol/L. Il modello conserva la distinzione tra accumulo tissutale e valore arterioso e riproduce un aumento transitorio dopo ROSC. La risposta contenuta è un limite della taratura didattica per gli scenari estremi. La verifica dei bilanci non ha individuato anomalie di implementazione del lattato. I coefficienti della 2.24 sono conservati.

## Protocollo riproducibile

Eseguire `node scripts/review-metabolism-rsi.mjs --check` dalla radice del repository. Il comando esegue le traiettorie e confronta la tabella generata con quella di questo documento. Omettendo `--check` stampa la tabella. Il paziente sintetico iniziale è un adulto di 70 kg, a 37 °C, con FC 75 bpm, pressione 117/75 mmHg e Hb 13 g/dL. Il passo è di 0,5 s sul clock esistente. I campioni che coincidono con una transizione, per esempio al minuto 10 prima di ROSC, descrivono lo stato appena prima del comando.

| Prova | Condizioni |
| --- | --- |
| Controllo normoperfuso | Modulo metabolico in isolamento a Q = 5,25 L/min, ventilazione spontanea standard e impostazioni metaboliche base |
| Shock ipovolemico severo | Motore integrato, indice di volemia 30%, riserva compensatoria 0%, ventilazione spontanea |
| Shock cardiogeno | Motore integrato, indice di contrattilità 22%, riserva compensatoria 35%, ventilazione PCV+ a 14 cicli/min con FiO₂ 0,40 |
| No-flow prolungato | PEA senza ventilazione e senza RCP |
| RCP prolungata | PEA e 5 minuti di no-flow, seguiti da RCP di qualità 60%, proxy ventilatorio 100%, senza farmaci |
| ROSC e washout | PEA, 2 minuti di no-flow, 8 minuti di RCP nelle stesse condizioni e ROSC esplicito, con funzione miocardica post-arresto al 100% |
| Stimolo adrenergico | Stesso modulo e flusso del controllo, intensità adrenergica costante e adimensionale pari a 1 |
| Clearance | Due controlli isolati con lattato iniziale 4 mmol/L, rispettivamente con il 100% e il 25% della riserva di clearance |
| Stato preesistente | Motore integrato, lattato iniziale 6 mmol/L, HCO₃⁻ 16 mmol/L, PaCO₂ 36 mmHg e EGA arteriosa a t = 0 |

## Produzione, distribuzione, trasferimento e clearance

A ogni passo lo script verifica separatamente il bilancio di massa nei due compartimenti. Δlattato tissutale = (produzione − trasferimento) × Δt. Δlattato ematico = (trasferimento − clearance) × Δt. Sommando i bilanci, il trasferimento interno si annulla. Il valore arterioso è la massa ematica divisa per il volume efficace di distribuzione di 0,22 L/kg. La produzione distingue metabolismo basale, deficit di ossigeno, stress e stimoli adrenergici. Il trasferimento è proporzionale alla gittata relativa e alla massa tissutale. La clearance dipende dalla massa ematica, dalla riserva di clearance e dalla gittata relativa elevata a 0,75. Le unità e i coefficienti sperimentali sono descritti nel documento del modello. [METABOLISM.md](METABOLISM.md)

Nel caso no-flow a 30 minuti il deposito accumula 132,3 mmol con trasferimento, clearance e trasporto sistemico di ossigeno nulli. Lattato, BE e PaCO₂ arteriosi rimangono ai valori iniziali perché il modello congela lo scambio con il compartimento senza flusso. Il risultato rappresenta un compartimento isolato idealizzato, con produzione tissutale sostenuta dalla formula del deficit. Il modello non include vitalità degli organi, arresto del metabolismo per danno tissutale, eterogeneità regionale o diffusione locale durante no-flow prolungato. L'EGA simulata non deve essere interpretata come una previsione dei valori arteriosi dopo 30 minuti di arresto.

Nel recupero il trasferimento sale da 1,60 mmol/min appena prima del ROSC a 5,53 mmol/min un minuto dopo. A cinque minuti dal ROSC il lattato sale ancora, a 2,28 mmol/L. A venti minuti dal ROSC è sceso a 1,77 mmol/L. Il picco tardivo ha un riscontro qualitativo in un modello suino di fibrillazione ventricolare, con ulteriore incremento del lattato fino alla prima misurazione a 15 minuti dal ripristino del circolo, seguito da una riduzione. I tempi dipendono dallo stato di partenza e dal protocollo di rianimazione. [White et al., 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3549665/)

A flusso e VO₂ uguali, lo stimolo adrenergico porta il lattato a 1,91 mmol/L a 30 minuti contro 1,00 nel controllo. In uno studio crossover su pazienti con infezione grave, l'adrenalina ha aumentato in media il lattato di 3,2 mmol/L e ridotto il BE di 3,8 mmol/L, anche nel contesto di un aumento del trasporto di ossigeno. Lo stimolo isolato e adimensionale della prova SIMTACT verifica il segno e l'indipendenza del canale senza equivalenza con una posologia. [Day et al., 1996](https://pubmed.ncbi.nlm.nih.gov/8684198/)

A partire da 4 mmol/L, con riserva integra il valore scende a 1,89 mmol/L in 30 minuti e con riserva al 25% resta a 4,28 mmol/L perché la clearance ridotta non bilancia la produzione basale. A flusso normale, il coefficiente sperimentale 0,045 min⁻¹ corrisponde a un'emivita di circa 15,4 minuti per una massa ematica isolata. La traiettoria completa comprende produzione e rifornimento dai tessuti. In uno studio umano dopo carico esogeno sono state misurate emivite di 14,7 ± 2,2 minuti nei controlli e 18,8 ± 1,4 minuti nella cirrosi compensata. Lo studio ha anche osservato saturazione della rimozione, mentre SIMTACT usa una legge lineare per il compartimento ematico e una riserva globale, senza distinguere fegato e rene. Il valore del 25% serve a isolare la sensibilità del modello. [Woll e Record, 1979](https://pubmed.ncbi.nlm.nih.gov/118034/)

## Equilibrio acido-base e severità

Lo script verifica anche il bilancio del pool tampone e la relazione di Henderson–Hasselbalch a ciascun passo. La variazione del pool attribuita al lattato è −0,65 × Δlattato arterioso. Si traduce in una variazione del BE stimato di circa −0,604 mmol/L per un incremento di 1 mmol/L di lattato, a parità di altri ingressi. I gas e il pool tampone determinano insieme pH e bicarbonato. In ipovolemia il BE scende a −1,04 mmol/L mentre la PaCO₂ scende a 31,3 mmHg, con pH 7,466. Nello shock cardiogeno la PaCO₂ è 42,8 mmHg e il pH 7,358 a fronte di un BE simile, −1,08 mmol/L. In RCP la ventilazione impostata e il trasporto limitato di CO₂ producono una PaCO₂ bassa. Con il BE a −1,97 mmol/L dopo 30 minuti di compressioni, il pH del campione risulta 7,471. Il BE può quindi peggiorare anche quando il pH sale. Il coefficiente lattato/tampone è sperimentale e il modello senza elettroliti o acidi diversi dal proxy del lattato limita l'entità delle alterazioni metaboliche da shock.

Nel modello suino di emorragia mantenuta a PAM circa 30 mmHg il lattato arterioso al campionamento dei 30 minuti è 8,43 ± 4,18 mmol/L e l'intervallo osservato per raggiungere 10 mmol/L è 30–90 minuti. L'emorragia progressiva, la specie, l'anestesia e i differenti valori di partenza impediscono un confronto quantitativo diretto con l'ipovolemia simulata mantenuta costante. Nello shock cardiogeno umano, un sottostudio IABP-SHOCK II ha rilevato un'associazione tra perfusione microvascolare e lattato successivo, senza associazione significativa con quello concomitante. Il modello SIMTACT usa solo la perfusione globale e non riproduce quella microvascolare. [Modello suino di shock emorragico](https://www.scielo.br/j/acb/a/QVDdLFr7J7bhFDHjVmZSw3c/?lang=en) · [Sottostudio IABP-SHOCK II](https://pubmed.ncbi.nlm.nih.gov/25720332/)

Dopo 5 minuti di no-flow e 30 minuti di RCP un protocollo suino con adrenalina ha misurato lattato 8,7 ± 1,9 mmol/L, pH 7,06 ± 0,13 e PaCO₂ 68,0 ± 24,8 mmHg. Le differenze di substrato, farmaci e ventilazione sono rilevanti. La traiettoria SIMTACT a 35 minuti di simulazione (4,23 mmol/L, pH 7,471 e PaCO₂ 29,5 mmHg) mostra che questa configurazione sottorappresenta l'alterazione metabolica e respiratoria del protocollo sperimentale. I valori dello studio sono un confronto qualitativo e non obiettivi universali. La revisione clinica potrà valutare un protocollo esplicito di shock o rianimazione prolungata quando saranno disponibili alterazioni metaboliche distinte e dati comparabili. [Studio sulla RCP convenzionale ed extracorporea](https://pmc.ncbi.nlm.nih.gov/articles/PMC9125930/)

## Inizializzazione patologica ed EGA

In una sessione libera per adulto, aprire **Esami → Impostazioni metaboliche** prima dell'attivazione, impostare lattato, bicarbonato e PaCO₂ iniziali e poi avviare la fisiologia integrata. Un primo prelievo all'avvio mostra lattato 6,00 mmol/L, bicarbonato 16,0 mmol/L, PaCO₂ 36,0 mmHg, pH 7,261 e BE −9,72 mmol/L. Il campione diventa disponibile dopo 15 secondi simulati e conserva i valori del prelievo anche quando quelli del paziente evolvono. A 30 minuti il lattato del paziente è 2,49 mmol/L e il BE −7,60 mmol/L. La diminuzione del lattato riduce la componente metabolica associata, mentre persiste lo scostamento iniziale del tampone. Selezionare solo un lattato alto con bicarbonato iniziale normale non induce un'acidosi iniziale automatica. Il deposito tissutale iniziale è stimato dalla massa ematica con il rapporto dei coefficienti nominali e non è un equilibrio patologico individualizzato.

Il comando per i valori iniziali viene rifiutato a fisiologia già avviata. Gli scenari con `caseId` mantengono le EGA manuali o associate alle fasi. La configurazione metabolica di partenza descritta qui è disponibile per le sessioni libere, mentre la persistenza del profilo metabolico tra gli attributi delle fasi richiederebbe un'estensione esplicita degli scenari.

## Traiettorie

Q in L/min, PAM e PaCO₂ in mmHg, lattato ematico e BE in mmol/L, deposito tissutale in mmol. Produzione, trasferimento tissutale verso il sangue (washout) e clearance sono in mmol/min. Al tempo zero i flussi metabolici non sono ancora integrati.

<!-- BEGIN GENERATED -->
| Prova | min | Fase | Q | PAM | Lattato | Deposito tissutale | Prod. / washout / clear. | PaCO₂ | pH | BE |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Controllo normoperfuso | 0 | Isolata | 5,25 | — | 1,00 | 1,9 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| Controllo normoperfuso | 5 | Isolata | 5,25 | — | 1,00 | 1,9 | 0,69 / 0,69 / 0,69 | 39,6 | 7,402 | -0,02 |
| Controllo normoperfuso | 10 | Isolata | 5,25 | — | 1,00 | 1,9 | 0,69 / 0,69 / 0,69 | 39,4 | 7,403 | -0,02 |
| Controllo normoperfuso | 20 | Isolata | 5,25 | — | 1,00 | 1,9 | 0,69 / 0,69 / 0,69 | 39,2 | 7,405 | -0,02 |
| Controllo normoperfuso | 30 | Isolata | 5,25 | — | 1,00 | 1,9 | 0,69 / 0,69 / 0,69 | 39,1 | 7,406 | -0,02 |
| Shock ipovolemico severo | 0 | Fisiologia | 5,25 | 89,0 | 1,00 | 1,9 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| Shock ipovolemico severo | 5 | Fisiologia | 1,56 | 26,3 | 1,09 | 8,0 | 1,82 / 0,85 / 0,30 | 31,6 | 7,478 | -0,08 |
| Shock ipovolemico severo | 10 | Fisiologia | 1,56 | 26,3 | 1,33 | 11,8 | 1,83 / 1,26 / 0,37 | 31,5 | 7,477 | -0,22 |
| Shock ipovolemico severo | 20 | Fisiologia | 1,56 | 26,3 | 1,99 | 15,3 | 1,83 / 1,63 / 0,55 | 31,3 | 7,472 | -0,62 |
| Shock ipovolemico severo | 30 | Fisiologia | 1,56 | 26,3 | 2,68 | 16,5 | 1,83 / 1,76 / 0,74 | 31,3 | 7,466 | -1,04 |
| Shock cardiogeno | 0 | Fisiologia | 5,25 | 89,0 | 1,00 | 1,9 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| Shock cardiogeno | 5 | Fisiologia | 1,44 | 35,3 | 1,09 | 8,7 | 1,89 / 0,85 / 0,28 | 36,5 | 7,429 | -0,08 |
| Shock cardiogeno | 10 | Fisiologia | 1,44 | 35,3 | 1,34 | 12,8 | 1,89 / 1,26 / 0,35 | 38,5 | 7,408 | -0,23 |
| Shock cardiogeno | 20 | Fisiologia | 1,44 | 35,3 | 2,02 | 16,8 | 1,89 / 1,65 / 0,53 | 41,2 | 7,378 | -0,64 |
| Shock cardiogeno | 30 | Fisiologia | 1,44 | 35,3 | 2,75 | 18,3 | 1,89 / 1,80 / 0,72 | 42,8 | 7,358 | -1,08 |
| No-flow prolungato | 0 | Fisiologia | 5,25 | 89,0 | 1,00 | 1,9 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow prolungato | 5 | No-flow | 0,00 | 0,0 | 1,00 | 23,6 | 4,35 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow prolungato | 10 | No-flow | 0,00 | 0,0 | 1,00 | 45,4 | 4,35 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow prolungato | 20 | No-flow | 0,00 | 0,0 | 1,00 | 88,8 | 4,35 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow prolungato | 30 | No-flow | 0,00 | 0,0 | 1,00 | 132,3 | 4,35 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow 5 min, poi RCP prolungata | 0 | Fisiologia | 5,25 | 89,0 | 1,00 | 1,9 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow 5 min, poi RCP prolungata | 5 | No-flow | 0,00 | 0,0 | 1,00 | 23,6 | 4,35 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow 5 min, poi RCP prolungata | 10 | RCP | 1,16 | 27,0 | 1,55 | 26,0 | 2,45 / 2,07 / 0,35 | 32,9 | 7,460 | -0,36 |
| No-flow 5 min, poi RCP prolungata | 20 | RCP | 1,16 | 27,0 | 2,68 | 28,7 | 2,46 / 2,28 / 0,60 | 30,9 | 7,471 | -1,04 |
| No-flow 5 min, poi RCP prolungata | 30 | RCP | 1,16 | 27,0 | 3,74 | 29,9 | 2,46 / 2,38 / 0,83 | 29,8 | 7,472 | -1,68 |
| No-flow 5 min, poi RCP prolungata | 35 | RCP | 1,16 | 27,0 | 4,23 | 30,2 | 2,46 / 2,41 / 0,94 | 29,5 | 7,471 | -1,97 |
| No-flow 2 min, RCP, ROSC | 0 | Fisiologia | 5,25 | 89,0 | 1,00 | 1,9 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow 2 min, RCP, ROSC | 2 | No-flow | 0,00 | 0,0 | 1,00 | 10,6 | 4,35 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| No-flow 2 min, RCP, ROSC | 5 | RCP | 1,16 | 27,0 | 1,15 | 14,9 | 2,45 / 1,19 / 0,26 | 31,1 | 7,483 | -0,12 |
| No-flow 2 min, RCP, ROSC | 10 | RCP | 1,16 | 27,0 | 1,52 | 20,1 | 2,46 / 1,60 / 0,34 | 30,3 | 7,488 | -0,34 |
| No-flow 2 min, RCP, ROSC | 11 | ROSC | 5,25 | 89,0 | 1,81 | 15,3 | 0,69 / 5,53 / 1,25 | 40,7 | 7,385 | -0,52 |
| No-flow 2 min, RCP, ROSC | 15 | ROSC | 5,25 | 89,0 | 2,28 | 5,1 | 0,69 / 1,83 / 1,57 | 41,1 | 7,377 | -0,80 |
| No-flow 2 min, RCP, ROSC | 20 | ROSC | 5,25 | 89,0 | 2,17 | 2,4 | 0,69 / 0,88 / 1,50 | 41,1 | 7,378 | -0,73 |
| No-flow 2 min, RCP, ROSC | 30 | ROSC | 5,25 | 89,0 | 1,77 | 1,9 | 0,69 / 0,69 / 1,22 | 41,2 | 7,381 | -0,49 |
| Stimolo adrenergico isolato | 0 | Isolata | 5,25 | — | 1,00 | 1,9 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| Stimolo adrenergico isolato | 5 | Isolata | 5,25 | — | 1,14 | 4,0 | 1,59 / 1,44 / 0,79 | 39,6 | 7,400 | -0,11 |
| Stimolo adrenergico isolato | 10 | Isolata | 5,25 | — | 1,36 | 4,4 | 1,59 / 1,57 / 0,94 | 39,4 | 7,400 | -0,24 |
| Stimolo adrenergico isolato | 20 | Isolata | 5,25 | — | 1,70 | 4,4 | 1,59 / 1,59 / 1,17 | 39,2 | 7,399 | -0,44 |
| Stimolo adrenergico isolato | 30 | Isolata | 5,25 | — | 1,91 | 4,4 | 1,59 / 1,59 / 1,33 | 39,1 | 7,397 | -0,58 |
| Lattato iniziale 4, clearance integra | 0 | Isolata | 5,25 | — | 4,00 | 7,7 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| Lattato iniziale 4, clearance integra | 5 | Isolata | 5,25 | — | 3,67 | 2,9 | 0,69 / 1,04 / 2,54 | 39,6 | 7,405 | 0,18 |
| Lattato iniziale 4, clearance integra | 10 | Isolata | 5,25 | — | 3,17 | 2,1 | 0,69 / 0,75 / 2,20 | 39,4 | 7,411 | 0,47 |
| Lattato iniziale 4, clearance integra | 20 | Isolata | 5,25 | — | 2,39 | 1,9 | 0,69 / 0,69 / 1,66 | 39,2 | 7,420 | 0,94 |
| Lattato iniziale 4, clearance integra | 30 | Isolata | 5,25 | — | 1,89 | 1,9 | 0,69 / 0,69 / 1,31 | 39,1 | 7,425 | 1,25 |
| Lattato iniziale 4, clearance ridotta | 0 | Isolata | 5,25 | — | 4,00 | 7,7 | 0,00 / 0,00 / 0,00 | 40,0 | 7,398 | -0,02 |
| Lattato iniziale 4, clearance ridotta | 5 | Isolata | 5,25 | — | 4,30 | 2,9 | 0,69 / 1,04 / 0,75 | 39,6 | 7,399 | -0,21 |
| Lattato iniziale 4, clearance ridotta | 10 | Isolata | 5,25 | — | 4,34 | 2,1 | 0,69 / 0,75 / 0,75 | 39,4 | 7,400 | -0,23 |
| Lattato iniziale 4, clearance ridotta | 20 | Isolata | 5,25 | — | 4,31 | 1,9 | 0,69 / 0,69 / 0,75 | 39,2 | 7,402 | -0,21 |
| Lattato iniziale 4, clearance ridotta | 30 | Isolata | 5,25 | — | 4,28 | 1,9 | 0,69 / 0,69 / 0,74 | 39,1 | 7,403 | -0,19 |
| Iperlattatemia e acidosi preesistenti | 0 | Fisiologia | 5,25 | 89,0 | 6,00 | 11,5 | 0,00 / 0,00 / 0,00 | 36,0 | 7,261 | -9,72 |
| Iperlattatemia e acidosi preesistenti | 5 | Fisiologia | 5,23 | 89,0 | 5,45 | 3,5 | 0,69 / 1,26 / 3,75 | 37,2 | 7,257 | -9,39 |
| Iperlattatemia e acidosi preesistenti | 10 | Fisiologia | 5,23 | 89,0 | 4,63 | 2,2 | 0,69 / 0,78 / 3,18 | 37,8 | 7,262 | -8,89 |
| Iperlattatemia e acidosi preesistenti | 20 | Fisiologia | 5,23 | 89,0 | 3,33 | 1,9 | 0,69 / 0,69 / 2,29 | 38,4 | 7,273 | -8,11 |
| Iperlattatemia e acidosi preesistenti | 30 | Fisiologia | 5,23 | 89,0 | 2,49 | 1,9 | 0,69 / 0,69 / 1,71 | 38,7 | 7,280 | -7,60 |
<!-- END GENERATED -->
