# Revisione clinica per Fabio · Resuscitation Engine 2.21-dev

**Revisione clinica in attesa.** Le traiettorie sono simulazioni deterministiche sintetiche per esaminare le transizioni tra arresto, compressioni e ritorno della circolazione spontanea (ROSC). Le pressioni e la gittata possono rimanere molto basse dopo il ROSC se il quadro di partenza è gravemente compromesso.

## Riferimenti qualitativi

Le linee guida ERC e AHA 2025 distinguono l'attività elettrica dalla presenza di circolazione. Un ritmo organizzato può accompagnare un arresto in attività elettrica senza polso (PEA). Le raccomandazioni sottolineano la qualità delle compressioni e la riduzione delle interruzioni. Questi principi motivano la rappresentazione separata di ECG, perfusione spontanea e flusso prodotto dalle compressioni. [ERC 2025, Adult Advanced Life Support](https://www.erc.edu/media/vedoa2ga/gl2025-05-als-e.pdf) · [AHA 2025, Part 9, Adult Advanced Life Support](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-advanced-life-support)

La pressione arteriosa pulsatile e una risalita dell'EtCO₂ possono contribuire alla valutazione clinica del ROSC nel contesto delle altre osservazioni. La ventilazione, il flusso e il contesto della misura influenzano l'EtCO₂. Nel simulatore il passaggio a ROSC è una decisione esplicita del formatore e la capnografia segue la transizione. Nessun valore di pressione o EtCO₂ determina l'esito. [ERC 2025, capnografia durante l'ALS](https://www.erc.edu/media/vedoa2ga/gl2025-05-als-e.pdf) · [AHA 2025, Adjuncts to CPR](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-advanced-life-support)

## Modello in esame

Il modulo puro evolve l'attività miocardica, le pressioni e i flussi come variabili distinte. La sessione conserva ritmo e frequenza elettrica come stato separato e assegna il clock a un solo dominio fisiologico alla volta. Durante arresto e RCP il baroriflesso convenzionale è sospeso. I valori prima dell'arresto fissano il riferimento iniziale di recupero. Il modello emodinamico conserva i suoi ingressi patologici e può essere riattivato esplicitamente dopo il ROSC. La proiezione della sessione e le misure dei monitor sono responsabilità separate. [Motore di rianimazione](../public/resuscitation-core.js) · [Adattatore di sessione](../src/session-resuscitation.js)

I coefficienti seguenti appartengono al simulatore. Sono illustrativi e richiedono revisione. Ogni uscita filtrata evolve da `x` a `x + (target − x) × (1 − exp(−Δt/τ))`, con passo effettivo massimo di 0,5 s. Lo stato di fase usa secondi, il flusso L/min, la pressione e l'EtCO₂ mmHg.

| Processo | Parametri sperimentali e comportamento |
| --- | --- |
| Arresto iniziale | Attività miocardica, gittata spontanea, flusso da compressioni, PAS, PAD ed EtCO₂ partono a zero. Il ritmo è assegnato dalla regia. Da un quadro già in ROSC, il nuovo arresto azzera subito attività miocardica, flussi e pressioni e il valore capnografico residuo si esaurisce a `τ = 2,5 s`. |
| Compressioni | Il fattore efficace è `qualità/100 × min(1, frequenza/110)`. La qualità iniziale è 75% e la frequenza iniziale è 110/min. Le escursioni dei comandi sono 0–100% e 60–140/min. A fattore unitario i riferimenti illustrativi sono 1,6 L/min e 65/24 mmHg. Flusso e pressioni si sviluppano con `τ = 2 s`. La saturazione a 110/min è un limite del modello, privo di significato come optimum clinico. |
| Interruzione delle compressioni | Il flusso esterno e la pulsazione da compressioni si azzerano subito all'interruzione o quando la qualità viene portata a zero. La pressione residua rappresenta il rilascio del compartimento arterioso e decade con `τ = 1 s`. La capnografia decade con `τ = 2,5 s`. |
| Capnografia | La ventilazione simulata parte disattivata ed è binaria. Con ventilazione attiva, il target durante RCP raggiunge 14 mmHg al massimo flusso esterno e scala linearmente con la frazione di quel flusso. Dopo ROSC il target è `EtCO₂ di riferimento × GC spontanea / GC di riferimento` per GC di riferimento positiva. Il filtro capnografico vale `τ = 2,5 s`. Questa associazione deliberatamente semplice tra ventilazione e flusso è una scelta didattica. |
| ROSC esplicito | Le compressioni cessano. Attività miocardica, GC spontanea e pressioni partono dal 20% del riferimento prima dell'arresto e convergono a quel riferimento con `τ = 8 s`. L'attività miocardica è una frazione relativa al paziente simulato prima dell'arresto. GC e pressioni rimangono basse se il riferimento è basso. L'EtCO₂ conserva la continuità del filtro. |
| Sospensione del clock | La perdita dell'autorità congela il tempo fisiologico. In arresto o RCP le uscite vengono azzerate, mentre in ROSC si conservano l'attività miocardica e l'ultimo campione di perfusione. Il ripristino esplicito riprende dalla fase sospesa senza recupero del tempo reale trascorso. |

Il modulo consente pressioni fino a 0 mmHg e adotta un taglio computazionale a 0,0001 per le uscite che decadono verso zero. La sessione eredita la gittata dal modello emodinamico quando disponibile. Con valori impostati manualmente usa `GC = PAM / 16` come stima illustrativa della gittata di riferimento. Il coefficiente di 16 mmHg·min/L riprende la resistenza nominale già in uso nel simulatore. Il ROSC richiede un riferimento pre-arresto positivo di gittata e PAS. [Proiezione di sessione](../src/session-resuscitation.js) · [Modello emodinamico](../public/physiology-core.js)

## Protocollo delle traiettorie

I tre riferimenti sintetici sono 117/75 mmHg e 5,25 L/min con EtCO₂ di 36 mmHg, 63/38 mmHg e 2,60 L/min con EtCO₂ di 27 mmHg, e 12/8 mmHg e 0,45 L/min con EtCO₂ di 8 mmHg. I casi di ROSC iniziano dopo 20 s di RCP simulata a qualità 100%, frequenza 110/min e ventilazione attiva. Le stesse frequenza e ventilazione valgono per gli altri casi di RCP salvo indicazione. Le etichette FV e PEA indicano due condizioni elettriche che condividono la stessa traiettoria meccanica di arresto senza flusso. La prova elettrica appartiene ai test di sessione e del monitor.

Il tempo è relativo al comando di inizio della traiettoria. Nelle righe di sospensione, `t` indica il tempo trascorso nella prova a clock fermo. Il passo nominale è 0,25 s. I valori provengono dal motore prima dell'arrotondamento del monitor. La colonna PAM usa `PAD + (PAS − PAD)/3` come stima illustrativa, valida qui per il confronto delle uscite sintetiche. Dal checkout del commit 2.21-dev `d9e60ab`, rigenerare le tabelle con `node scripts/review-resuscitation.mjs`. Il [confronto 2.21.1-dev](REVIEW-RESUSCITATION-2.21.1.md) esegue entrambe le versioni.

<!-- BEGIN GENERATED -->
| Traiettoria | t (s) | Attività miocardica (%) | GC spontanea (L/min) | Flusso da RCP (L/min) | PAS/PAD (mmHg) | PAM (mmHg) | EtCO₂ (mmHg) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| FV o PEA, assenza di flusso | 0 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 0,0 |
| FV o PEA, assenza di flusso | 20 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 0,0 |
| RCP, qualità 25% | 1 | 0,0 | 0,00 | 0,16 | 6,4/2,4 | 3,7 | 0,3 |
| RCP, qualità 25% | 5 | 0,0 | 0,00 | 0,37 | 14,9/5,5 | 8,6 | 2,3 |
| RCP, qualità 25% | 20 | 0,0 | 0,00 | 0,40 | 16,2/6,0 | 9,4 | 3,5 |
| RCP, qualità 100% | 1 | 0,0 | 0,00 | 0,63 | 25,6/9,4 | 14,8 | 1,3 |
| RCP, qualità 100% | 5 | 0,0 | 0,00 | 1,47 | 59,7/22,0 | 34,6 | 9,3 |
| RCP, qualità 100% | 20 | 0,0 | 0,00 | 1,60 | 65,0/24,0 | 37,7 | 14,0 |
| RCP, ventilazione assente | 20 | 0,0 | 0,00 | 1,60 | 65,0/24,0 | 37,7 | 0,0 |
| Interruzione della RCP | 0 | 0,0 | 0,00 | 0,00 | 65,0/24,0 | 37,7 | 14,0 |
| Interruzione della RCP | 1 | 0,0 | 0,00 | 0,00 | 23,9/8,8 | 13,9 | 9,4 |
| Interruzione della RCP | 3 | 0,0 | 0,00 | 0,00 | 3,2/1,2 | 1,9 | 4,2 |
| Interruzione della RCP | 10 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 0,3 |
| Ripresa delle compressioni | 0 | 0,0 | 0,00 | 0,00 | 0,4/0,2 | 0,3 | 1,9 |
| Ripresa delle compressioni | 1 | 0,0 | 0,00 | 0,63 | 25,8/9,5 | 15,0 | 2,5 |
| Ripresa delle compressioni | 5 | 0,0 | 0,00 | 1,47 | 59,7/22,0 | 34,6 | 9,6 |
| ROSC, riferimento nominale | 0 | 20,0 | 1,05 | 0,00 | 23,4/15,0 | 17,8 | 14,0 |
| ROSC, riferimento nominale | 5 | 57,2 | 3,00 | 0,00 | 66,9/42,9 | 50,9 | 16,5 |
| ROSC, riferimento nominale | 15 | 87,7 | 4,61 | 0,00 | 102,6/65,8 | 78,1 | 29,7 |
| ROSC, riferimento nominale | 45 | 99,7 | 5,23 | 0,00 | 116,7/74,8 | 88,7 | 35,9 |
| ROSC, ipotensione preesistente | 0 | 20,0 | 0,52 | 0,00 | 12,6/7,6 | 9,3 | 14,0 |
| ROSC, ipotensione preesistente | 5 | 57,2 | 1,49 | 0,00 | 36,0/21,7 | 26,5 | 12,9 |
| ROSC, ipotensione preesistente | 15 | 87,7 | 2,28 | 0,00 | 55,3/33,3 | 40,6 | 22,3 |
| ROSC, ipotensione preesistente | 45 | 99,7 | 2,59 | 0,00 | 62,8/37,9 | 46,2 | 26,9 |
| ROSC, ipoperfusione estrema preesistente | 0 | 20,0 | 0,09 | 0,00 | 2,4/1,6 | 1,9 | 14,0 |
| ROSC, ipoperfusione estrema preesistente | 5 | 57,2 | 0,26 | 0,00 | 6,9/4,6 | 5,3 | 5,1 |
| ROSC, ipoperfusione estrema preesistente | 15 | 87,7 | 0,39 | 0,00 | 10,5/7,0 | 8,2 | 6,6 |
| ROSC, ipoperfusione estrema preesistente | 45 | 99,7 | 0,45 | 0,00 | 12,0/8,0 | 9,3 | 8,0 |
| Nuovo arresto dopo ROSC con ipotensione | 0 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 24,5 |
| Nuovo arresto dopo ROSC con ipotensione | 5 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 3,3 |
| Nuovo arresto dopo ROSC con ipotensione | 15 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 0,1 |
| RCP, autorità sospesa | 0 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 0,0 |
| RCP, autorità sospesa | 10 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 0,0 |
| RCP, autorità ripristinata | 0 | 0,0 | 0,00 | 0,00 | 0,0/0,0 | 0,0 | 0,0 |
| RCP, autorità ripristinata | 1 | 0,0 | 0,00 | 0,63 | 25,6/9,4 | 14,8 | 1,3 |
| RCP, autorità ripristinata | 5 | 0,0 | 0,00 | 1,47 | 59,7/22,0 | 34,6 | 9,3 |

| Passo (s) | Campione | Attività miocardica (%) | GC spontanea (L/min) | Flusso da RCP (L/min) | PAS/PAD (mmHg) | PAM (mmHg) | EtCO₂ (mmHg) |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0,10 | RCP a 10 s | 0,0 | 0,00 | 1,59 | 64,6/23,8 | 37,4 | 13,1 |
| 0,10 | ROSC con ipotensione a 10 s | 77,1 | 2,00 | 0,00 | 48,6/29,3 | 35,7 | 18,4 |
| 0,25 | RCP a 10 s | 0,0 | 0,00 | 1,59 | 64,6/23,8 | 37,4 | 13,1 |
| 0,25 | ROSC con ipotensione a 10 s | 77,1 | 2,00 | 0,00 | 48,6/29,3 | 35,7 | 18,4 |
| 0,50 | RCP a 10 s | 0,0 | 0,00 | 1,59 | 64,6/23,8 | 37,4 | 13,2 |
| 0,50 | ROSC con ipotensione a 10 s | 77,1 | 2,00 | 0,00 | 48,6/29,3 | 35,7 | 18,6 |
<!-- END GENERATED -->

## Riscontro sulle traiettorie

- **Arresto e compressioni.** In assenza di flusso, la pressione resta a zero anche con attività elettrica organizzata. Dopo 20 s, le compressioni più efficaci raggiungono 1,60 L/min di flusso esterno e 65/24 mmHg, mentre a qualità 25% si osservano 0,40 L/min e 16,2/6,0 mmHg. La gittata spontanea resta zero. La ventilazione disattivata lascia invariato il flusso da compressioni e mantiene l'EtCO₂ simulato a zero.
- **Interruzione e nuovo arresto.** Dopo l'interruzione il flusso da RCP è già zero e il residuo pressorio passa da 65/24 a 3,2/1,2 mmHg entro 3 s. Alla ripresa, il flusso esterno si ricostituisce progressivamente. L'arresto comandato dopo un ROSC porta immediatamente a flussi e pressioni nulli, con un residuo capnografico ancora osservabile.
- **Recupero e patologia preesistente.** A 45 s il caso nominale raggiunge 5,23 L/min e 116,7/74,8 mmHg. L'ipotensione preesistente rimane evidente a 2,59 L/min e 62,8/37,9 mmHg. Il riferimento estremo conserva una pressione di 12/8 mmHg e una gittata di circa 0,45 L/min. Tutti e tre i casi raggiungono il 99,7% dell'attività miocardica del proprio quadro iniziale. Negli ultimi due l'EtCO₂ in transizione può diminuire mentre la perfusione spontanea, inizialmente molto bassa, sostituisce le compressioni.
- **Stabilità nei campioni esaminati.** Pressioni e flussi coincidono alla precisione della tabella con passi di 0,10, 0,25 e 0,50 s. L'EtCO₂ è filtrato su un target che evolve durante il singolo passo. La variazione massima visibile nei campioni a 10 s è 0,2 mmHg. La sospensione e la ripresa mostrano arresto del clock e riavvio del flusso senza salto temporale.

## Punti per la revisione clinica

Valutare la proporzione tra pressioni e flusso generati dalle compressioni, la rapida caduta della pressione quando cessano, il transitorio iniziale dopo ROSC e la leggibilità dei quadri post-arresto con ipotensione grave. Esaminare in particolare i casi in cui l'EtCO₂ scende dopo il ripristino di un flusso spontaneo molto basso.

Il modello rappresenta un singolo compartimento pressorio e una ventilazione binaria. La pseudo-PEA, con attività meccanica residua in assenza di polso palpabile, richiede una modellazione ulteriore. Restano fuori dal modello anche pressioni polmonari, accumulo tissutale di CO₂, ossigenazione, danno ischemico ed esiti di terapie. Le pressioni da compressioni hanno lo stesso riferimento per i tre quadri pre-arresto. Il modello e la taratura v2 del baroriflesso restano quelli della 2.20.1-dev. [Dossier del baroriflesso](REVIEW-BAROREFLEX-2.20.1.md)
