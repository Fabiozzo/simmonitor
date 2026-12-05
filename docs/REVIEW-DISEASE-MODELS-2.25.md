# Revisione dei modelli patologici · SIMTACT Medical 2.25-dev

Le 16 traiettorie e le sei EGA sono prodotte con le funzioni di sessione usate dal Worker. Il paziente sintetico adulto parte da FC 75/min, PA 117/75 mmHg, Hb 13 g/dL e aria ambiente. Il clock avanza di 0,5 s per tick. Gli interventi sono registrati sul clock della sessione e le righe allo stesso minuto di un comando rappresentano lo stato subito dopo il comando, prima del tick successivo. Gli ingressi di prova dei farmaci e dei fluidi servono a isolare il segno delle relazioni del modello. [Script di riproduzione](../scripts/review-disease.mjs) · [Meccanismi e coefficienti](DISEASE-MODELS.md)

Dalla radice del repository, `node scripts/review-disease.mjs --check` ricalcola le tabelle e verifica bilanci di lattato, equivalenti acidi e tampone a ogni tick, relazione di Henderson–Hasselbalch, limiti di consumo di O₂, continuità del clock, direzione delle risposte e immutabilità delle EGA. Senza `--check` stampa le tabelle.

## Risultati nelle traiettorie integrate

- A parità di perdita iniziale, la riserva disponibile cambia la gittata e la PAM. Il controllo della fonte al quinto minuto arresta la perdita progressiva e conserva il deficit di volume e massa eritrocitaria già accumulato. I cristalloidi durante l'emorragia attiva aumentano temporaneamente la gittata e riducono la concentrazione di Hb per emodiluizione. Il volume perso a 30 minuti è identico al caso progressivo senza supporto. Per il sangue intero perso all'avvio, il modello mantiene la proporzione fra emazie e volume. Il reclutamento endogeno di liquidi resta rinviato. Gli studi clinici documentano valori precoci di Hb già ridotti anche in assenza di fluidi preospedalieri. [Studio sulla diluizione precoce](https://pmc.ncbi.nlm.nih.gov/articles/PMC8720982/)
- Nella sepsi lieve la PAM si mantiene sopra 80 mmHg con una riduzione del fattore microcircolatorio. Nel confronto con vasoplegia moderata, la noradrenalina sostiene la PAM mentre la gittata e il consumo di ossigeno possono diminuire. Il substrato e i modificatori microcircolatori restano attivi. Nella serie clinica di De Backer e colleghi, variabili globali relativamente conservate coesistevano con alterazioni marcate del flusso microcircolatorio. I fattori del simulatore e la risposta al farmaco dipendono dal caso sintetico. [De Backer et al., 2013](https://pubmed.ncbi.nlm.nih.gov/23318492/)
- Nel cardiogeno sinistro severo la dobutamina aumenta la gittata rispetto al caso senza supporto. La disfunzione destra e l'embolia polmonare riducono entrambe la portata anterograda. L'embolia aumenta inoltre lo spazio morto alveolare, verificato nel confronto diretto fra i due profili a parità di gravità. Il profilo di pneumotorace aumenta la pressione pleurica e altera ventilazione e ritorno venoso. La rimozione della causa consente il recupero progressivo della portata. Gli studi informano la direzione dei meccanismi. La risposta individuale al pneumotorace dipende anche dalla ventilazione e dai compensi, rappresentati qui con un unico compartimento toracico efficace. [Disfunzione destra e riempimento ventricolare](https://pubmed.ncbi.nlm.nih.gov/4810018/) · [Spazio morto ed embolia polmonare](https://pubmed.ncbi.nlm.nih.gov/10905639/) · [Pressioni intratoraciche e portata nel pneumotorace](https://pubmed.ncbi.nlm.nih.gov/6830033/)
- Nell'emorragia con arresto il flusso e il delivery sono nulli nella fase di no-flow. Il modello perfusione-dipendente sospende la fuoriuscita di sangue e il deposito tissutale continua ad accumulare lattato ed equivalenti acidi. Le compressioni ristabiliscono un flusso parziale. Il ROSC esplicito mantiene l'emorragia e il registro terapeutico. Il passaggio alla fisiologia convenzionale conserva i compartimenti e il tempo. I referti numerici mantengono lo stato di circolo al prelievo, compreso il campione stagnante, anche al maturare del risultato 15 s dopo.

## Confronto metabolico e limiti

Le prove appaiate impostano la stessa portata e ventilazione nel modello isolato di 70 kg, a 37 °C, e cambiano solo la versione metabolica. In normoperfusione il decorso v2 coincide con v1. A 30 minuti di flusso costante di 1,56 L/min, la massa acida aggiuntiva porta il BE da −1,05 a −1,80 mmol/L e il lattato sale da 2,70 a 3,09 mmol/L. Con microcircolazione e riserva di clearance a 0,70 il caso v2 arriva a lattato 4,34 mmol/L e BE −3,27 mmol/L. Questi confronti isolano la risposta metabolica. Le traiettorie cliniche sintetiche sopra usano invece i flussi generati dai profili patologici e dalla ventilazione effettiva.

Nel confronto dopo 5 minuti senza flusso e 30 minuti a portata di RCP, il lattato passa da 4,24 mmol/L con v1 a 5,94 con v2 e il BE da −1,98 a −5,38 mmol/L. Il modello suino riportato nella revisione 2.24.1 misurava dopo RCP convenzionale lattato 8,7 ± 1,9 mmol/L e pH 7,06 ± 0,13. Il confronto nella simulazione resta qualitativo. Il pH simulato v2 è 7,41 in questa prova, con ventilazione e trasporto di CO₂ differenti e senza i meccanismi regionali, farmacologici e di perdita di vitalità del protocollo sperimentale. Nello shock emorragico, severità, andamento del sanguinamento e condizioni anteriori al caso modificano l'entità del deficit. Gli studi sul trauma mostrano inoltre acidosi con anioni non misurati anche in un sottogruppo con lattato di ammissione normale. [RCP sperimentale](https://pmc.ncbi.nlm.nih.gov/articles/PMC9125930/) · [Shock emorragico sperimentale](https://www.scielo.br/j/acb/a/QVDdLFr7J7bhFDHjVmZSw3c/?lang=en) · [Acidosi e lattato nel trauma](https://pubmed.ncbi.nlm.nih.gov/15706182/) · [Confronti precedenti](REVIEW-METABOLISM-2.24.1.md)

A flusso zero il campione arterioso descrive un compartimento stagnante ideale. Il simulatore conserva la composizione di quel compartimento durante lo stop dello scambio, con l'eccezione di ingressi ematici esterni eventualmente abilitati. Nei tessuti possono proseguire produzione e accumulo. La rappresentatività del campione come descrizione sistemica viene quindi meno. Il referto distingue il campione stagnante e il flusso ridotto, senza dedurre il metabolismo tissutale da questi analiti. [Modello metabolico](METABOLISM.md)

## Tabelle riproducibili

PAM in mmHg, portata Q in L/min, Hb in g/dL, DO₂ e VO₂ in mL O₂/min, lattato e BE in mmol/L. La PAM è ricavata da PAS e PAD della sessione. Nelle prove appaiate la ventilazione alveolare è 4,5 L/min nei controlli e 4,2 L/min nella prova a portata di RCP.

<!-- BEGIN GENERATED -->
| Traiettoria | min | Fase | PAM | Q | Hb | DO₂ / VO₂ | Lattato | BE / pH |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Controllo integrato | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Controllo integrato | 5 | Integrata | 89 | 5,23 | 13 | 886,9 / 243,8 | 1 | -0,03 / 7,4 |
| Controllo integrato | 10 | Integrata | 89 | 5,23 | 13 | 886,9 / 243,8 | 1 | -0,03 / 7,4 |
| Controllo integrato | 20 | Integrata | 89 | 5,23 | 13 | 886,9 / 243,8 | 1 | -0,03 / 7,41 |
| Controllo integrato | 30 | Integrata | 89 | 5,23 | 13 | 886,9 / 243,8 | 1 | -0,03 / 7,41 |
| Emorragia compensata | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Emorragia compensata | 5 | Integrata | 81,67 | 4,35 | 13 | 735,37 / 243,8 | 1,02 | -0,02 / 7,41 |
| Emorragia compensata | 10 | Integrata | 81,67 | 4,35 | 13 | 735,36 / 243,8 | 1,05 | -0,02 / 7,41 |
| Emorragia compensata | 20 | Integrata | 81,67 | 4,35 | 13 | 735,36 / 243,8 | 1,12 | -0,02 / 7,41 |
| Emorragia compensata | 30 | Integrata | 81,67 | 4,35 | 13 | 735,36 / 243,8 | 1,16 | -0,02 / 7,41 |
| Emorragia scompensata | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Emorragia scompensata | 5 | Integrata | 73,33 | 4,09 | 13 | 689,29 / 243,8 | 1,02 | -0,02 / 7,41 |
| Emorragia scompensata | 10 | Integrata | 73,33 | 4,09 | 13 | 689,27 / 243,8 | 1,06 | -0,02 / 7,41 |
| Emorragia scompensata | 20 | Integrata | 73,33 | 4,09 | 13 | 689,27 / 243,8 | 1,14 | -0,02 / 7,41 |
| Emorragia scompensata | 30 | Integrata | 73,33 | 4,09 | 13 | 689,27 / 243,8 | 1,2 | -0,02 / 7,41 |
| Emorragia progressiva | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Emorragia progressiva | 5 | Integrata | 78,67 | 4,04 | 13 | 681,63 / 243,8 | 1,02 | -0,02 / 7,41 |
| Emorragia progressiva | 10 | Integrata | 75,67 | 3,72 | 13 | 624,75 / 243,8 | 1,07 | -0,02 / 7,41 |
| Emorragia progressiva | 20 | Integrata | 66,33 | 2,92 | 13 | 487,36 / 243,8 | 1,19 | -0,02 / 7,42 |
| Emorragia progressiva | 30 | Integrata | 61,33 | 2,55 | 13 | 421,11 / 243,8 | 1,34 | -0,02 / 7,42 |
| Emorragia con controllo della fonte | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Emorragia con controllo della fonte | 5 | Integrata | 78,67 | 4,04 | 13 | 681,63 / 243,8 | 1,02 | -0,02 / 7,41 |
| Emorragia con controllo della fonte | 10 | Integrata | 78,67 | 4,04 | 13 | 681,03 / 243,8 | 1,07 | -0,02 / 7,41 |
| Emorragia con controllo della fonte | 20 | Integrata | 78,67 | 4,04 | 13 | 681,03 / 243,8 | 1,16 | -0,02 / 7,41 |
| Emorragia con controllo della fonte | 30 | Integrata | 78,67 | 4,04 | 13 | 681,03 / 243,8 | 1,22 | -0,02 / 7,41 |
| Cristalloidi a emorragia attiva | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Cristalloidi a emorragia attiva | 5 | Integrata | 78,67 | 4,04 | 13 | 681,63 / 243,8 | 1,02 | -0,02 / 7,41 |
| Cristalloidi a emorragia attiva | 10 | Integrata | 82 | 4,38 | 11,69 | 664,91 / 245 | 1,06 | -0,02 / 7,41 |
| Cristalloidi a emorragia attiva | 20 | Integrata | 74,33 | 3,6 | 12,2 | 566,07 / 245 | 1,16 | -0,02 / 7,41 |
| Cristalloidi a emorragia attiva | 30 | Integrata | 69 | 3,16 | 12,72 | 516,05 / 245 | 1,28 | -0,02 / 7,41 |
| Sepsi con PAM conservata | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 274,51 | 1 | -0,02 / 7,4 |
| Sepsi con PAM conservata | 5 | Integrata | 83 | 5,46 | 13 | 919,29 / 274,51 | 1,06 | -0,02 / 7,38 |
| Sepsi con PAM conservata | 10 | Integrata | 83 | 5,46 | 13 | 919,27 / 274,51 | 1,14 | -0,02 / 7,38 |
| Sepsi con PAM conservata | 20 | Integrata | 83 | 5,46 | 13 | 919,27 / 274,51 | 1,3 | -0,02 / 7,37 |
| Sepsi con PAM conservata | 30 | Integrata | 83 | 5,46 | 13 | 919,27 / 274,51 | 1,41 | -0,02 / 7,37 |
| Vasoplegia senza supporto | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 305,23 | 1 | -0,02 / 7,4 |
| Vasoplegia senza supporto | 5 | Integrata | 76,33 | 5,54 | 13 | 925,08 / 305,23 | 1,1 | -0,02 / 7,37 |
| Vasoplegia senza supporto | 10 | Integrata | 76,33 | 5,54 | 13 | 925,04 / 305,23 | 1,28 | -0,03 / 7,35 |
| Vasoplegia senza supporto | 20 | Integrata | 76,33 | 5,54 | 13 | 925,04 / 305,23 | 1,62 | -0,02 / 7,34 |
| Vasoplegia senza supporto | 30 | Integrata | 76,33 | 5,54 | 13 | 925,04 / 305,23 | 1,88 | -0,02 / 7,33 |
| Vasoplegia con noradrenalina | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 305,23 | 1 | -0,02 / 7,4 |
| Vasoplegia con noradrenalina | 5 | Integrata | 76,33 | 5,54 | 13 | 925,08 / 305,23 | 1,1 | -0,02 / 7,37 |
| Vasoplegia con noradrenalina | 10 | Integrata | 84,33 | 5,02 | 13 | 841,46 / 286,59 | 1,29 | -0,04 / 7,36 |
| Vasoplegia con noradrenalina | 20 | Integrata | 84,33 | 5,02 | 13 | 840,93 / 286,41 | 1,8 | -0,17 / 7,35 |
| Vasoplegia con noradrenalina | 30 | Integrata | 84,33 | 5,02 | 13 | 840,93 / 286,41 | 2,23 | -0,31 / 7,34 |
| Shock cardiogeno sinistro | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Shock cardiogeno sinistro | 5 | Integrata | 63,33 | 2,51 | 13 | 338,47 / 220,01 | 1,03 | -0,04 / 7,43 |
| Shock cardiogeno sinistro | 10 | Integrata | 63,33 | 2,51 | 13 | 337,46 / 219,35 | 1,16 | -0,1 / 7,43 |
| Shock cardiogeno sinistro | 20 | Integrata | 63,33 | 2,51 | 13 | 337,45 / 219,34 | 1,48 | -0,27 / 7,43 |
| Shock cardiogeno sinistro | 30 | Integrata | 63,33 | 2,51 | 13 | 337,45 / 219,34 | 1,76 | -0,43 / 7,42 |
| Cardiogeno con dobutamina | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Cardiogeno con dobutamina | 5 | Integrata | 63,33 | 2,51 | 13 | 338,47 / 220,01 | 1,03 | -0,04 / 7,43 |
| Cardiogeno con dobutamina | 10 | Integrata | 84 | 5,45 | 13 | 832,94 / 245 | 1,14 | -0,08 / 7,4 |
| Cardiogeno con dobutamina | 20 | Integrata | 84 | 5,49 | 13 | 840,2 / 245 | 1,1 | -0,07 / 7,4 |
| Cardiogeno con dobutamina | 30 | Integrata | 84 | 5,49 | 13 | 840,21 / 245 | 1,05 | -0,06 / 7,4 |
| Disfunzione ventricolare destra | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Disfunzione ventricolare destra | 5 | Integrata | 71 | 3,1 | 13 | 516,67 / 243,8 | 1,02 | -0,02 / 7,42 |
| Disfunzione ventricolare destra | 10 | Integrata | 71 | 3,1 | 13 | 516,59 / 243,8 | 1,06 | -0,02 / 7,41 |
| Disfunzione ventricolare destra | 20 | Integrata | 71 | 3,1 | 13 | 516,59 / 243,8 | 1,17 | -0,02 / 7,41 |
| Disfunzione ventricolare destra | 30 | Integrata | 71 | 3,1 | 13 | 516,59 / 243,8 | 1,25 | -0,02 / 7,41 |
| Embolia polmonare | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Embolia polmonare | 5 | Integrata | 70 | 3,13 | 13 | 506,94 / 243,8 | 1,02 | -0,02 / 7,36 |
| Embolia polmonare | 10 | Integrata | 70 | 3,13 | 13 | 505,86 / 243,8 | 1,06 | -0,02 / 7,34 |
| Embolia polmonare | 20 | Integrata | 70 | 3,13 | 13 | 505,83 / 243,8 | 1,16 | -0,02 / 7,3 |
| Embolia polmonare | 30 | Integrata | 70 | 3,13 | 13 | 505,83 / 243,8 | 1,25 | -0,02 / 7,28 |
| Pneumotorace iperteso, poi rimozione | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Pneumotorace iperteso, poi rimozione | 5 | Integrata | 76,33 | 3,49 | 13 | 491,18 / 243,8 | 1,01 | -0,02 / 7,34 |
| Pneumotorace iperteso, poi rimozione | 10 | Integrata | 89 | 5,23 | 13 | 886,74 / 243,8 | 1,04 | -0,02 / 7,37 |
| Pneumotorace iperteso, poi rimozione | 20 | Integrata | 89 | 5,23 | 13 | 886,9 / 243,8 | 1,03 | -0,02 / 7,39 |
| Pneumotorace iperteso, poi rimozione | 30 | Integrata | 89 | 5,23 | 13 | 886,9 / 243,8 | 1,02 | -0,02 / 7,4 |
| Emorragia con riserva al 10% | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Emorragia con riserva al 10% | 5 | Integrata | 68,67 | 3,95 | 13 | 664,4 / 243,8 | 1,02 | -0,02 / 7,41 |
| Emorragia con riserva al 10% | 10 | Integrata | 68,67 | 3,95 | 13 | 664,38 / 243,8 | 1,07 | -0,02 / 7,41 |
| Emorragia con riserva al 10% | 20 | Integrata | 68,67 | 3,95 | 13 | 664,38 / 243,8 | 1,15 | -0,02 / 7,41 |
| Emorragia con riserva al 10% | 30 | Integrata | 68,67 | 3,95 | 13 | 664,38 / 243,8 | 1,21 | -0,02 / 7,41 |
| Emorragia, arresto, RCP e ROSC | 0 | Integrata | 89 | 5,25 | 13 | 901,85 / 243,8 | 1 | -0,02 / 7,4 |
| Emorragia, arresto, RCP e ROSC | 2 | No-flow | 0 | 0 | 12,53 | 0 / 0 | 1 | -0,02 / 7,41 |
| Emorragia, arresto, RCP e ROSC | 4 | No-flow | 0 | 0 | 12,49 | 0 / 0 | 1 | -0,02 / 7,41 |
| Emorragia, arresto, RCP e ROSC | 5 | RCP | 0 | 0 | 12,49 | 0 / 0 | 1 | -0,02 / 7,41 |
| Emorragia, arresto, RCP e ROSC | 8 | RCP | 43,67 | 1,76 | 12,52 | 281,74 / 183,13 | 1,52 | -0,57 / 7,42 |
| Emorragia, arresto, RCP e ROSC | 10 | ROSC | 11,67 | 0,65 | 12,54 | 104,09 / 67,66 | 1,8 | -0,86 / 7,42 |
| Emorragia, arresto, RCP e ROSC | 12 | Integrata | 66 | 3,58 | 12,57 | 579,03 / 245 | 2,23 | -1,3 / 7,37 |
| Emorragia, arresto, RCP e ROSC | 20 | Integrata | 76 | 3,77 | 12,7 | 619,85 / 245 | 2,59 | -1,8 / 7,37 |
| Emorragia, arresto, RCP e ROSC | 30 | Integrata | 66,33 | 2,92 | 12,86 | 480,19 / 245 | 2,36 | -1,52 / 7,39 |

| Prelievi | min prelievo | min emissione | Circolo campionato | Hb | Lattato | BE |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| Cristalloidi a emorragia attiva | 0 | 0,25 | Perfuso | 13 | 1 | -0,02 |
| Cristalloidi a emorragia attiva | 10 | 10,25 | Perfuso | 11,69 | 1,06 | -0,02 |
| Cristalloidi a emorragia attiva | 20 | 20,25 | Perfuso | 12,2 | 1,16 | -0,02 |
| Emorragia, arresto, RCP e ROSC | 4 | 4,25 | Stagnante | 12,49 | 1 | -0,02 |
| Emorragia, arresto, RCP e ROSC | 8 | 8,25 | Perfuso | 12,52 | 1,52 | -0,57 |
| Emorragia, arresto, RCP e ROSC | 20 | 20,25 | Perfuso | 12,7 | 2,59 | -1,8 |

| Prova appaiata | Lattato v1 | BE v1 | pH v1 | Lattato v2 | BE v2 | pH v2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Normoperfusione | 1 | -0,02 | 7,41 | 1 | -0,02 | 7,41 |
| Low-flow a 1,56 L/min | 2,7 | -1,05 | 7,47 | 3,09 | -1,8 | 7,46 |
| Low-flow a 1,44 L/min | 2,89 | -1,17 | 7,48 | 3,42 | -2,18 | 7,46 |
| Low-flow a 1,56 L/min con riserva microcircolatoria e clearance ridotte | 2,7 | -1,05 | 7,47 | 4,34 | -3,27 | 7,48 |
| 5 min no-flow e 30 min a 1,16 L/min | 4,24 | -1,98 | 7,47 | 5,94 | -5,38 | 7,41 |
<!-- END GENERATED -->
