# A2.8a–f · Shock misti e integrazione multisistemica

## Stato iniziale
A2.7: [CI 49995066797](https://github.com/Fabiozzo/simmonitor/actions/runs/49995066797) SUCCESS, 457/457 test unitari, 5 integrazioni, 5 archivi storici non disponibili. 962 osservazioni. La validazione clinica quantitativa non è implicita.

## A2.8a — Composizione controllata
Prima implementazione opt-in su sepsi V2 con un secondo substrato indipendente: emorragia V2, disfunzione ventricolare sinistra (profilo `cardiogenic-left`, non l'intero fenotipo LV con edema dinamico), embolia polmonare. Configurazione `mixedWith` e `mixedSeverity` (mild/moderate/severe). La configurazione settica cardiodepressiva non si può sommare a un secondo profilo di depressione sinistra: evitare una doppia interpretazione dello stesso meccanismo. Il profilo emorragico secondario è progressivo; i due altri substrati sono stabili. Non è un compositore arbitrario di patologie e non consente ancora aggiunta dinamica di una nuova causa a una sessione già attiva. I modelli precedenti restano utilizzabili senza modifica dei casi.

Un'unica autorità della sessione, unico circuito di flusso e pressione, un unico set di compartimenti gassosi e metabolici, unico bilancio dei fluidi infusi. Si combinano gli offset di volume e tono vascolare, la funzione contrattile residua come prodotto delle frazioni residue, le frazioni non shuntate come prodotto, e la compliance residua. Per l'embolia si riutilizzano l'ostruzione, il carico vascolare destro e lo spazio morto esistenti, senza aggiungere una seconda penalità alla CO. L'interpretazione clinica delle frazioni e dei guadagni rimane sperimentale.

## A2.8b — Interazioni multisistemiche
L'emorragia e il leak settico contribuiscono alla stessa volemia efficace; la massa di Hb rimossa viene calcolata sulla concentrazione del compartimento miscelato, incluso il proxy di perdita di plasma nativo. Cristalloidi, refill e prodotti non entrano due volte nel driver. Conservazione normalizzata della massa Hb: massa corrente + massa rimossa = 1 + massa trasfusa. La microcircolazione, l'utilizzazione di ossigeno e la clearance derivano dal modello settico, una volta sola. Filtrazione renale e bilancio dei fluidi rispondono a pressione, CO e suscettibilità settica; non sono misure dimensionali individuali. La ventilazione usa una sola risposta chemocettiva settica; in caso di PE si aggiunge solo un termine vascolare al drive, non una seconda risposta completa a PaCO2 o pH. Apnea e arresto conservano la precedenza.

## A2.8c — Riserva
Una riserva sistemica condivisa segue il deficit VO2/domanda precedente, con esaurimento e recupero illustrativi (denominatori 1500 e 900 s e bande 0,85/0,90). La riserva efficace è il minimo tra riserva primaria, secondaria e condivisa, evitando il prodotto di tre penalità di esaurimento. Non è una nuova soglia di arresto automatico, un indicatore prognostico o un modello autonomo di insufficienza multiorgano.

## A2.8d — Interventi indipendenti
Il controllo della fonte infettiva non arresta l'emorragia e non rimuove un embolo. Controllo emorragico, risanguinamento, trasfusione e riduzione dell'ostruzione agiscono solo sul substrato secondario. Anche dopo controllo primario, le azioni secondarie rimangono disponibili. I prodotti conservano il registro degli ID, le fasi ibride conservano la semantica at-most-once. Per la depressione contrattile non esiste un comando istantaneo di guarigione: il ramo secondaryControl è un controllo negativo (nessun intervento). I farmaci e la ventilazione utilizzano il motore condiviso; nessun trattamento rimuove implicitamente la causa. Regia ed editor: selettori localizzati IT/DE/FR/EN e tre esempi aggiuntivi, totale 22.

## A2.8e — Audit trasversale e limiti
Riesame delle equazioni e della documentazione precedente; non certificazione clinica indipendente.

| Capitolo | Invariante verificabile | Limite clinico principale |
|---|---|---|
| A2.1–3 | Gas e meccanica separati dai vitali visualizzati; stato serializzabile | Modello adulto a compartimenti efficaci; variabilità e fatica BPCO non calibrate su popolazioni |
| A2.4 | Scarico idrostatico distinto da clearance del liquido; shunt e supporto non equivalenti a flusso | Beneficio CPAP/bilevel 3CPO ancora inferiore al trial; low V/Q surrogato; nessun modello regionale |
| A2.5 | Una penalità embolica di flusso; decompressione precede riespansione | PVR/PAP e pressione pleurica non dimensionalmente validati; tempo di recupero non validato |
| A2.6 | Bilancio di massa Hb e fluidi; controllo fonte distinto da supporto | Volemia nominale, limite perdita cumulativa, prodotti senza coagulazione; baseline Hb non una misura di laboratorio |
| A2.7 | DO2/VO2, microcircolazione e clearance distinti; recupero ritardato | Moltiplicazione dei limiti di estrazione può produrre VO2 molto bassa e lattato estremo; capillary leak non dimensionale |
| A2.8 | Un circuito, due sorgenti causali, un bilancio di terapia; no-flow e replay | Solo tre combinazioni predefinite; niente triplo shock, ARDS dedicata, cinetica antibiotica, creatinina o coagulopatia; nessuna taratura su coorti |

Il riferimento di Jentzer et al. 2024 (https://doi.org/10.1016/j.jacadv.2024.101432) distingue il fenotipo cardiogeno-vasodilatatorio da un singolo shock puro, evidenziando eterogeneità, difficoltà diagnostiche e disaccoppiamento metabolico. Il framework di Riccardi et al. 2026 (https://doi.org/10.1093/ehjacc/zuag148) conferma la natura dinamica e le incertezze dell'evidenza specifica. Il primer di Berg et al./gruppo autori del framework classificativo (https://pubmed.ncbi.nlm.nih.gov/39466889/) evidenzia l'assenza di classificazione emodinamica standardizzata. Le fonti motivano la composizione e la distinzione dei meccanismi; non forniscono coefficienti numerici convalidati per SIMTACT. I limiti di estrazione, i guadagni dei modelli precedenti e la scelta delle combinazioni devono restare esplicitamente sperimentali. Nessuna raccomandazione terapeutica.

## A2.8f — Validazione integrata e gate DEV
`node scripts/a2-mixed-shock.mjs --json`: 130 campioni, tre combinazioni con otto bracci ciascuna (incluso controllo negativo nel caso LV), un braccio prodotti aggiuntivo in emorragia e un comparatore sepsi pura, cinque tempi. Controlli di conservazione, separazione delle cause, riserva, replay, coerenza DO2/VO2 e bilancio renale. Il workflow ripete anche i 962 campioni precedenti; totale atteso 1092. Gli esiti effettivi vanno riportati dopo CI. Test di regressione, scenario ibrido e archiviazione diagnostica costituiscono il gate software; il gate successivo, prima di un rilascio DEV, include verifica manuale delle quattro lingue, monitor/Regia/ventilatore su dispositivi reali e sospensione/ripresa/reconnessione. Non è stato autorizzato un merge o deploy in questa tranche.

Priorità dopo la chiusura tecnica: ritaratura trasversale su riferimenti clinici con intervalli e coorti sintetiche, non ottimizzazione su un singolo punto, e smoke test DEV. La regressione tecnica non sostituisce né l'audit clinico indipendente né il collaudo reale.
