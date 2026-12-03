# Revisione clinica per Fabio · baroriflesso 2.20.1-dev

**Revisione progettuale positiva.** Fabio ha approvato l'uso del modello v2 per proseguire lo sviluppo didattico. La validazione clinica definitiva resta aperta. Il modello dinamico v2 usa una PAM nominale indipendente dalle condizioni iniziali, riserve distinte per effettore e un riempimento ventricolare continuo. I guadagni della 2.19 restano invariati. [Dossier della baseline](REVIEW-BAROREFLEX-2.21.md)

## Modello in esame

- **Setpoint pressorio.** Una nuova attivazione usa 89 mmHg, la PAM nominale del simulatore, data da 5 mmHg di pressione venosa centrale e dal prodotto di gittata nominale 5,25 L/min e resistenze nominali 16 mmHg·min/L. Gli ingressi iniziali determinano lo stato di partenza. I tre stati riflessi partono da zero e crescono o si rilasciano in base all’errore pressorio. Si elimina così l'azzeramento dello stimolo che nella v1 avveniva con un quadro già ipoteso all’attivazione.
- **Riserve.** Il comando globale e ciascuna riserva di canale sono percentuali tra 0 e 100. Il prodotto delle due frazioni scala il target di quel canale. I tre stati sono filtrati separatamente con la costante esistente di 6 s. Restano il filtro di 2 s sugli ingressi, il passo effettivo massimo di 0,5 s e lo stimolo proporzionale `clamp(2·(89 − PAM)/89, −1, 1)`. Lo stimolo positivo satura a 44,5 mmHg o meno. A riserva piena le escursioni massime prima dei limiti dei singoli parametri restano ±35 bpm, ±15 punti percentuali di contrattilità e ±65 punti percentuali di tono vascolare. Le riserve avanzate possono sopprimere selettivamente la risposta e il filtro evita un salto dell’uscita alla loro modifica.
- **Riempimento.** Il tempo disponibile nel modello vale `T = 60/FC − 0,24 s`. Il fattore di riempimento è `(1 − exp(−T/0,15 s)) / (1 − exp(−T₇₅/0,15 s))`. La curva è normalizzata a 75 bpm, dove conserva VS 70 mL nel caso nominale. La FC resta limitata all’intervallo 30–200 bpm, in cui il tempo disponibile è sempre positivo. L’occupazione sistolica di 0,24 s e la costante di 0,15 s sono valori illustrativi scelti per conservare il punto nominale e far diminuire il VS progressivamente all’aumentare della FC. Un piccolo incremento di riempimento sotto 75 bpm è limitato dall’asintoto. La curva rappresenta un singolo processo efficace. Lo studio ecografico citato descrive la riduzione del tempo diastolico al crescere della FC durante esercizio e fornisce contesto qualitativo. [Chung et al., 2004](https://doi.org/10.1152/ajpheart.00404.2004)
- **Pressione e flusso.** Nel modello, `GC = FC × VS/1000` e `PAM = 5 mmHg + GC × RVS`. La variazione di RVS può quindi sostenere la pressione anche quando la gittata resta ridotta. La FC risponde alla pressione e alla riserva cronotropa, con segno anche negativo quando la PAM supera il riferimento. La volemia entra nel calcolo del precarico.
- **Compatibilità.** Le traiettorie attive o sospese salvate con versione 1 mantengono setpoint, riserva globale e curva precedenti per tutta la loro prosecuzione. Una nuova attivazione dopo l’uscita dal modello precedente seleziona la versione 2. I casi a fasi, gli override manuali e la versione statica mantengono il comportamento preesistente. [Implementazione](../public/physiology-core.js)

## Protocollo delle nove traiettorie

Il confronto usa gli stessi casi sintetici del dossier della baseline, con partenza nominale a 75 bpm e PAM 89 mmHg. Lo stimolo cambia al tempo zero. La voce ripristino parte dopo 45 s a volemia efficace 55%. Le percentuali relative agli ingressi sono quelle del modello e l’unità della volemia efficace è il punto percentuale del proxy di precarico.

| Caso | Ingresso modificato |
| --- | --- |
| Normovolemia | Valori nominali |
| Ipovolemia lieve / moderata / severa | Volemia efficace a 85% / 55% / 30% |
| Vasoplegia simulata | Tono intrinseco a 40% |
| Contrattilità ridotta | Contrattilità intrinseca a 50% |
| Riserva ridotta | Volemia efficace a 55%, riserva globale al 20% |
| Ripristino della volemia | Volemia efficace da 55% a 100% |
| Stress combinato | Volemia efficace a 30%, contrattilità a 20%, tono a 25% |

Le celle della prima tabella riportano **senza compensazione / v1 con compensazione / v2 con compensazione**. Senza compensazione la riserva è zero e rimane il filtro degli ingressi di 2 s. Per questi nove casi lo script verifica che gli output di entrambi i modelli con riserva zero coincidano a tolleranza 10⁻⁹. Il passo nominale è 0,5 s. La verifica di sensibilità considera la differenza assoluta massima tra v2 a 0,5 s e a 0,25 s ai tempi comuni da 0 a 45 s, con compensazione attiva e la stessa riserva. Tutti i valori arrivano dal motore prima dell’arrotondamento del monitor.

Rigenerare le tabelle con `node scripts/review-baroreflex.mjs --compare` dalla radice del repository. Senza l’opzione, lo stesso script riproduce le tabelle del dossier v1. [Generatore](../scripts/review-baroreflex.mjs)

<!-- BEGIN GENERATED -->
| Caso | t (s) | PAM (mmHg) | FC (bpm) | VS (mL) | GC (L/min) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Normovolemia | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Normovolemia | 5 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Normovolemia | 15 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Normovolemia | 45 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Ipovolemia lieve | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Ipovolemia lieve | 5 | 77,4 / 84,0 / 83,8 | 75,0 / 77,4 / 77,5 | 60,4 / 61,0 / 60,7 | 4,53 / 4,72 / 4,71 |
| Ipovolemia lieve | 15 | 76,4 / 84,9 / 84,8 | 75,0 / 78,2 / 78,3 | 59,5 / 60,3 / 60,0 | 4,46 / 4,72 / 4,70 |
| Ipovolemia lieve | 45 | 76,4 / 84,9 / 84,8 | 75,0 / 78,2 / 78,3 | 59,5 / 60,3 / 60,0 | 4,46 / 4,72 / 4,70 |
| Ipovolemia moderata | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Ipovolemia moderata | 5 | 54,3 / 70,4 / 69,7 | 75,0 / 83,3 / 83,5 | 41,1 / 42,5 / 41,8 | 3,08 / 3,54 / 3,49 |
| Ipovolemia moderata | 15 | 51,2 / 73,7 / 72,9 | 75,0 / 86,9 / 87,4 | 38,5 / 40,5 / 39,4 | 2,89 / 3,52 / 3,45 |
| Ipovolemia moderata | 45 | 51,2 / 73,8 / 73,1 | 75,0 / 87,0 / 87,5 | 38,5 / 40,5 / 39,4 | 2,89 / 3,52 / 3,45 |
| Ipovolemia severa | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Ipovolemia severa | 5 | 35,0 / 53,3 / 52,0 | 75,0 / 89,5 / 89,8 | 25,0 / 26,6 / 25,7 | 1,88 / 2,38 / 2,31 |
| Ipovolemia severa | 15 | 30,2 / 57,8 / 55,8 | 75,0 / 98,8 / 100,0 | 21,0 / 23,2 / 21,7 | 1,58 / 2,29 / 2,17 |
| Ipovolemia severa | 45 | 30,2 / 58,3 / 56,4 | 75,0 / 99,2 / 100,6 | 21,0 / 23,2 / 21,7 | 1,58 / 2,30 / 2,18 |
| Vasoplegia simulata | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Vasoplegia simulata | 5 | 42,7 / 68,2 / 67,4 | 75,0 / 85,1 / 85,3 | 70,0 / 73,0 / 71,5 | 5,25 / 6,21 / 6,10 |
| Vasoplegia simulata | 15 | 38,6 / 72,2 / 71,5 | 75,0 / 88,1 / 88,6 | 70,0 / 73,9 / 71,8 | 5,25 / 6,52 / 6,36 |
| Vasoplegia simulata | 45 | 38,6 / 72,3 / 71,6 | 75,0 / 88,2 / 88,7 | 70,0 / 74,0 / 71,8 | 5,25 / 6,52 / 6,37 |
| Contrattilità ridotta | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Contrattilità ridotta | 5 | 50,4 / 68,9 / 68,1 | 75,0 / 84,1 / 84,3 | 37,9 / 40,6 / 39,9 | 2,84 / 3,41 / 3,36 |
| Contrattilità ridotta | 15 | 47,0 / 72,5 / 71,8 | 75,0 / 87,8 / 88,4 | 35,0 / 38,9 / 37,8 | 2,63 / 3,41 / 3,34 |
| Contrattilità ridotta | 45 | 47,0 / 72,7 / 71,9 | 75,0 / 87,9 / 88,4 | 35,0 / 38,9 / 37,8 | 2,63 / 3,41 / 3,35 |
| Riserva ridotta | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Riserva ridotta | 5 | 54,3 / 58,4 / 58,2 | 75,0 / 77,3 / 77,3 | 41,1 / 41,5 / 41,3 | 3,08 / 3,20 / 3,19 |
| Riserva ridotta | 15 | 51,2 / 58,8 / 58,5 | 75,0 / 79,4 / 79,4 | 38,5 / 39,2 / 38,9 | 2,89 / 3,11 / 3,09 |
| Riserva ridotta | 45 | 51,2 / 59,4 / 59,0 | 75,0 / 79,7 / 79,7 | 38,5 / 39,3 / 38,9 | 2,89 / 3,13 / 3,10 |
| Ripristino della volemia | 0 | 51,2 / 73,8 / 73,1 | 75,0 / 87,0 / 87,5 | 38,5 / 40,5 / 39,4 | 2,89 / 3,52 / 3,45 |
| Ripristino della volemia | 5 | 85,9 / 92,4 / 92,7 | 75,0 / 77,2 / 77,4 | 67,4 / 68,0 / 67,8 | 5,06 / 5,25 / 5,25 |
| Ripristino della volemia | 15 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Ripristino della volemia | 45 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Stress combinato | 0 | 89,0 / 89,0 / 89,0 | 75,0 / 75,0 / 75,0 | 70,0 / 70,0 / 70,0 | 5,25 / 5,25 / 5,25 |
| Stress combinato | 5 | 7,5 / 13,9 / 13,5 | 75,0 / 94,5 / 94,5 | 6,6 / 8,7 / 8,3 | 0,50 / 0,83 / 0,79 |
| Stress combinato | 15 | 6,3 / 15,3 / 14,3 | 75,0 / 107,1 / 107,1 | 4,2 / 7,1 / 6,4 | 0,32 / 0,76 / 0,69 |
| Stress combinato | 45 | 6,3 / 16,6 / 15,4 | 75,0 / 110,0 / 110,0 | 4,2 / 7,3 / 6,5 | 0,32 / 0,81 / 0,72 |

| Caso | ΔPAM max (mmHg) | ΔFC max (bpm) | ΔVS max (mL) | ΔGC max (L/min) |
| --- | ---: | ---: | ---: | ---: |
| Normovolemia | 0,000 | 0,000 | 0,000 | 0,000 |
| Ipovolemia lieve | 0,278 | 0,105 | 0,016 | 0,008 |
| Ipovolemia moderata | 0,694 | 0,334 | 0,035 | 0,019 |
| Ipovolemia severa | 0,871 | 0,548 | 0,043 | 0,023 |
| Vasoplegia simulata | 1,104 | 0,429 | 0,062 | 0,035 |
| Contrattilità ridotta | 0,794 | 0,369 | 0,074 | 0,023 |
| Riserva ridotta | 0,130 | 0,067 | 0,008 | 0,004 |
| Ripristino della volemia | 1,222 | 0,438 | 0,053 | 0,031 |
| Stress combinato | 0,988 | 0,500 | 0,080 | 0,031 |

| Estremo transitorio | 2.19 (v1) | 2.20.1 (v2) |
| --- | ---: | ---: |
| PAM minima in ipovolemia moderata | 70,1 mmHg a 4,0 s | 69,5 mmHg a 4,0 s |
| PAM massima al ripristino | 95,4 mmHg a 2,5 s | 95,6 mmHg a 2,5 s |

| FC imposta (bpm) | Riempimento v2 | VS v1 / v2 (mL) | GC v1 / v2 (L/min) |
| ---: | ---: | ---: | ---: |
| 75 | 1,000 | 70,0 / 70,0 | 5,25 / 5,25 |
| 110 | 0,891 | 70,0 / 62,4 | 7,70 / 6,86 |
| 125 | 0,818 | 61,6 / 57,2 | 7,70 / 7,15 |
| 140 | 0,733 | 55,0 / 51,3 | 7,70 / 7,18 |
| 170 | 0,542 | 45,3 / 37,9 | 7,70 / 6,45 |
| 200 | 0,338 | 38,5 / 23,6 | 7,70 / 4,73 |

| Ipovolemia moderata v2 a 45 s | PAM (mmHg) | FC (bpm) | VS (mL) | GC (L/min) | RVS (mmHg·min/L) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Riserve integre | 73,1 | 87,5 | 39,4 | 3,45 | 19,72 |
| Cronotropa a zero | 68,9 | 75,0 | 41,1 | 3,08 | 20,71 |
| Inotropa a zero | 71,5 | 88,8 | 37,3 | 3,31 | 20,09 |
| Vasocostrittrice a zero | 64,7 | 94,1 | 39,7 | 3,73 | 16,00 |

| Attivazione con volemia efficace già al 55% | Riferimento (mmHg) | PAM a 45 s (mmHg) | FC a 45 s (bpm) |
| --- | ---: | ---: | ---: |
| 2.19 (v1) | 51,2 | 51,2 | 75,0 |
| 2.20.1 (v2) | 89,0 | 73,1 | 87,5 |

Volemia efficace al 85% con tono intrinseco al 150%, a 45 s: PAM 96,0 mmHg, FC 69,5 bpm.

Stress combinato a 45 s. Stati riflessi v2 cronotropo / inotropo / vasocostrittore: 0,999 / 0,999 / 0,999.

Verifiche ai limiti degli ingressi: 64 combinazioni, 120 s per combinazione. PAM interne finite tra 5,8 e 223,6 mmHg. Proiezioni finali oltre il campo pressorio del monitor: 1.
<!-- END GENERATED -->

## Riscontro sulle traiettorie

- **Pressione e gittata.** In ipovolemia moderata a 45 s la PAM v2 raggiunge 73,1 mmHg e la GC 3,45 L/min, vicine alle uscite v1 di 73,8 mmHg e 3,52 L/min. Nell’ipovolemia severa isolata la v2 raggiunge 56,4 mmHg e 2,18 L/min. Il recupero pressorio resta parziale e il deficit di flusso resta evidente. Nello stress combinato la PAM è 15,4 mmHg e la GC è 0,72 L/min nonostante gli stati riflessi quasi saturi.
- **Riserva e segno.** Con riserva cronotropa azzerata in ipovolemia moderata la FC resta a 75 bpm e la PAM raggiunge 68,9 mmHg grazie agli altri canali. Senza riserva vasocostrittrice la FC è maggiore e la GC raggiunge 3,73 L/min, mentre la PAM resta a 64,7 mmHg. Nel caso aggiuntivo di riduzione di volume con tono intrinseco elevato, la PAM resta sopra il riferimento e la FC scende. I due esempi mostrano perché la tachicardia dipende dallo stimolo pressorio, dalla riserva e dalla FC intrinseca.
- **Transitorio e stabilità numerica.** La normovolemia resta a 89 mmHg e 5,25 L/min. Il minimo della PAM in ipovolemia moderata v2 è 69,5 mmHg. Il ripristino conserva un piccolo picco, 95,6 mmHg a 2,5 s, e torna a 89 mmHg e 5,25 L/min entro i campioni a 15 s. Tra i due passi la differenza massima osservata è 1,222 mmHg per la PAM, 0,548 bpm per la FC e 0,035 L/min per la GC. La verifica riguarda questi protocolli. Nelle combinazioni ai limiti tutti i campioni sono finiti e gli effettori restano compresi tra −1 e 1. Il motore interno può raggiungere pressioni oltre il campo di rappresentazione, dove continua ad applicarsi la protezione del monitor.
- **Alta frequenza.** A ingressi nominali, da 140 a 200 bpm la GC v2 scende da 7,18 a 4,73 L/min. La v1 rimaneva a 7,70 L/min. Il punto di massimo nella curva simulata dipende dai tempi di riempimento scelti e va rivisto con Fabio.

## Valutazione delle estensioni cardiopolmonari

Un caso al limite chiarisce il ruolo del ramo discendente del riempimento. Con FC intrinseca 180 bpm, volemia efficace 80% e riserva esclusivamente cronotropa, in 120 s la FC sale da 180 a 194,8 bpm. La GC scende da 4,78 a 4,08 L/min e la PAM da 81,5 a 70,2 mmHg. Il feedback resta limitato, ma in questo caso la tachicardia accorcia il riempimento e aggrava il calo di portata. È una traiettoria sintetica da valutare in revisione, fuori dai nove confronti principali.

**Postcarico, contrattilità e volume sistolico.** Un candidato algebrico è l’accoppiamento tra elastanza ventricolare telesistolica `Ees` ed elastanza arteriosa efficace `Ea`. Con una relazione lineare pressione-volume, volume telediastolico `EDV` e intercetta `V₀`, l’intersezione tra le due relazioni dà `VS = (EDV − V₀) / (1 + Ea/Ees)`. La sensibilità senza dimensioni è esplicita. Per rapporti `Ea/Ees` di 0,5, 1 e 2, la frazione eiettata di `EDV − V₀` vale rispettivamente 0,67, 0,50 e 0,33. Questi rapporti sono punti di prova della formula. A parità di riempimento, più postcarico riduce VS e più elastanza ventricolare lo sostiene. [Sunagawa et al., 1983](https://pubmed.ncbi.nlm.nih.gov/6638199/) · [Asanoi et al., 1989](https://pubmed.ncbi.nlm.nih.gov/2752553/)

La RVS corrente descrive la componente resistiva nel calcolo della PAM. Usarla come equivalente diretto di `Ea` farebbe dipendere VS e PAM dalla stessa manopola con una nuova penalizzazione da calibrare. Usare la pressione prodotta dall’uscita per calcolare il carico dello stesso battito introdurrebbe inoltre un anello algebrico. L’integrazione cardiopolmonare può definire prima un volume telediastolico, un carico arterioso coerente con resistenza, compliance e frequenza, e una relazione tra inotropia ed elastanza che eviti di moltiplicare due volte la contrattilità. Il test di accettazione deve includere l’aumento di carico con contrattilità ridotta e verificare separatamente GC e PAM. La v2 conserva la relazione corrente e rinvia l’accoppiamento a quello sprint.

**Compensazione venosa.** Un candidato conserva il volume ematico totale e distingue volume sotto stress da volume di capacitazione. A volume totale dato, una riduzione del volume di capacitazione trasferisce una quantità limitata al volume sotto stress. Il rapporto con la compliance venosa può modificare la pressione media di riempimento sistemico, da cui derivare il gradiente di ritorno venoso rispetto alla pressione atriale destra. Un simile stato può catturare un reclutamento limitato e il suo rilascio, mantenendo conti separati per redistribuzione, perdita e ripristino di volume. L’evidenza umana disponibile sul reclutamento splancnico dà contesto meccanistico e riguarda ipovolemia centrale indotta da pressione negativa. [Blaber et al., 2013](https://pubmed.ncbi.nlm.nih.gov/23305001/)

La v2 rappresenta il precarico con un unico proxy e una pressione venosa centrale fissa. Sommare la risposta venosa al comando di volemia efficace legherebbe il reclutamento alla stessa variabile usata per gli interventi di volume. L’integrazione cardiopolmonare può introdurre il compartimento venoso, un limite di reclutamento e le pressioni di riempimento influenzate dalla respirazione. Le prove dovranno includere bilancio di volume invariato durante la compensazione, perdita reale separata e recupero dopo il rilascio del tono. Questo incremento rinvia la componente venosa a quello sprint.

## Quesiti per la revisione di Fabio

1. Il riferimento nominale di 89 mmHg all’attivazione e il suo avvicinamento nelle condizioni già alterate sono adatti al caso didattico?
2. Il recupero di PAM con GC ancora ridotta, soprattutto nell’ipovolemia severa, resta leggibile e plausibile per gli istruttori?
3. La riduzione di VS alle frequenze alte, la risposta con riserva cronotropa a zero e il transitorio dopo ripristino sono adatti agli obiettivi didattici?
4. Quali traiettorie di PAM e GC devono fungere da riferimento quando saranno introdotti postcarico e reclutamento venoso?

La revisione progettuale ha autorizzato l'avvio del [Resuscitation Engine 2.21](SPRINT-2.21.md). La taratura v2 resta congelata. Postcarico, reclutamento venoso, setpoint configurabile e costanti temporali indipendenti restano nel [backlog](ROADMAP.md).
