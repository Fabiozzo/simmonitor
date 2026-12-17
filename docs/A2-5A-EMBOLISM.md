# A2.5a · Embolia polmonare: ventilazione e perfusione

## Chiusura tecnica A2.4f

Il commit 88f857e ha superato il run [49917528514](https://github.com/Fabiozzo/simmonitor/actions/runs/49917528514): 438 test unitari, 5 integrazioni, 5 test storici non eseguiti, 477 campioni. La seconda iterazione evita il rapido collasso della riserva nei casi compensati. A un'ora, SCAPE con ossigeno: riserva 0,990, PaCO2 4,874 kPa; shock con CPAP: riserva 0,563, PaCO2 5,770 kPa; shock con NIV: riserva 1,000, PaCO2 4,542 kPa. Con leak elevato nello shock con NIV: riserva 0,381 e PaCO2 9,115 kPa. L'effetto delle perdite è qualitativamente coerente ma non calibrato quantitativamente. La CPAP con perdita nominale 45% può produrre ipercapnia estrema; non interpretarla come previsione clinica. Nel caso 3CPO il beneficio aggregato dei supporti rispetto all'ossigeno resta circa 0,36 kPa e +0,023 pH. Non si forza il risultato dello studio.

## A2.5a: modello

La roadmap prosegue con le patologie ostruttive e l'insufficienza ventricolare destra. Prima tranche: embolia polmonare. L'ostruzione già presente limita il flusso nel motore emodinamico; la funzione intrinseca del ventricolo destro resta a 100 nel substrato embolico per evitare una seconda penalità. La componente di spazio morto alveolare resta 39 punti percentuali × carico × fonte residua. Si aggiunge una componente low V/Q separata (45 mmHg × carico × fonte residua, limitata al range legacy), rappresentante la redistribuzione della perfusione nelle regioni pervie. Non è un rapporto V/Q numerico o uno shunt. La risposta ventilatoria spontanea integra stimolo vascolare, PaCO2 e SaO2 arteriose (non i valori visualizzati), con filtro nominale 18 s. I guadagni sono sperimentali; nessuna imposizione di ipocapnia, ipossiemia o gradiente PaCO2–EtCO2. Il drive esplicitamente nullo e l'arresto mantengono precedenza. Il controllo della causa modifica le sorgenti, non azzera i compartimenti metabolici.

Riferimenti: Fernandes et al., *Pulmonary Embolism and Gas Exchange*, Respiration 2019, [PMID 31390642](https://pubmed.ncbi.nlm.nih.gov/31390642/); Petersson e Glenny, [ERJ 2014](https://publications.ersnet.org/content/erj/44/4/1023); [ESC/ERS 2019](https://academic.oup.com/eurheartj/article/41/4/543/5556136); [studio fisiologico PMID 7599843](https://pubmed.ncbi.nlm.nih.gov/7599843/) (ipossiemia con ipocapnia da iperventilazione). Questi lavori supportano i meccanismi, non i coefficienti. Il gradiente PaCO2–EtCO2 non è un test diagnostico isolato.

## Validazione

`node scripts/a2-embolism.mjs --json` genera 95 campioni: tre gravità, sei bracci (aria, ossigeno, CPAP, alta pressione, riduzione parziale/completa della causa), cinque tempi, e comparatore con disfunzione destra non embolica. Test mirati su sorgente, conservazione dei compartimenti, drive, apnea e serializzazione. Il nuovo banco si aggiunge ai 477 campioni precedenti nel workflow. Esito numerico e regressione del commit ff014f4 da verificare. 

## Limiti e seguito

Non sono ancora rappresentati un PVR embolico dimensionale indipendente, l'interdipendenza ventricolare/septale, la riserva del ventricolo destro o il rimodellamento durante la riperfusione. Non sommare un secondo fattore di ostruzione alla portata senza sostituire quello esistente. A2.5b: audit dell'accoppiamento ventricolare destro e delle pressioni, confronto con insufficienza destra senza embolia. A2.5c: pneumotorace iperteso e causalità della decompressione. Nessun rilascio implicito.
