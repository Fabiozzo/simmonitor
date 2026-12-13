# A1 · Diuresi, bilancio dei cristalloidi e furosemide

Modello didattico sperimentale per adulti. Richiede revisione clinica. Non usare i risultati per prevedere la risposta di un paziente o scegliere una dose.

## Prova in regia

1. Duplica lo scenario di scompenso congestizio. In **Configurazione avanzata del paziente** imposta **Riserva renale** a 100. La raccolta parte all’avvio. A 0 il modello simula anuria. Il numero indica una frazione della capacità di filtrazione del modello.
2. Apri **Terapie**. La regia mostra il volume raccolto, il ritmo istantaneo in mL/h e mL/kg/h e il saldo cristalloidi meno urine. Il partecipante vede il volume intero raccolto in mL accanto all'ora, al posto della data. Si assume una raccolta continua. Il ritmo istantaneo non equivale alla media delle ultime ore e non stabilisce una diagnosi di AKI.
3. Confronta due esecuzioni a ventilazione invariata, una senza intervento e una con furosemide EV. Sono disponibili somministrazione singola in mg e infusione in mg/h. Ripeti con riserva 25. In **Funzione renale simulata** osserva gradiente di perfusione, GFR e variazioni dei due compartimenti.
4. Lasciando vuota la riserva, gli scenari esistenti mantengono il modello precedente fino alla prima furosemide. In quel momento la riserva parte da 100, la raccolta da zero. Il motore conserva i cristalloidi già somministrati e il loro effetto volemico corrente. Per confronti controllati imposta la riserva fin dall'inizio in entrambi i casi.

## Come leggere i risultati

Eseguire `node scripts/renal-response.mjs`. Tutti i casi usano 30 minuti simulati di NIV con PEEP 8, supporto 8 cmH₂O e FiO₂ 21%. Input farmacologico sintetico fisso definito nello script. Le colonne mostrano mL raccolti, arrotondati solo per la tabella.

| Scenario | Riserva | Controllo | Con furosemide |
|---|---:|---:|---:|
| Scompenso congestizio | 100% | 24,9 | 234,8 |
| Scompenso congestizio | 25% | 6,2 | 59,0 |
| Shock ventricolare sinistro | 100% | 3,3 | 30,2 |
| Shock ventricolare sinistro | 25% | 0,8 | 7,6 |
| SCAPE | 100% | 28,2 | 263,2 |
| SCAPE | 25% | 7,1 | 66,7 |

Nel primo confronto la variazione intravascolare con farmaco è circa −120 mL e quella interstiziale −115 mL. L’indice di congestione polmonare passa da 0,530 nel controllo a 0,520 nel trattato. Il volume urinario da solo dice poco sul beneficio respiratorio. Prima di una release, rivedere in particolare l'entità della risposta nello SCAPE, il recupero di volume dall'interstizio e il comportamento in shock.

## Percorso del dato

- Il server avanza la funzione renale con lo stesso passo dei farmaci, al massimo 0,5 s. Usa la pressione e la portata del campione fisiologico precedente. Le variazioni di sola visualizzazione restano separate. Il gradiente approssima PAM meno pressione venosa sistemica. La pressione venosa è un surrogato della contropressione renale.
- La portata, il gradiente e la congestione venosa modulano una filtrazione nominale di 115 mL/min moltiplicata per la riserva. Il filtro temporale ha costante di 35 s. L'esposizione al sito d'effetto della furosemide aumenta la diuresi in modo saturabile. Il ritmo si adatta in 75 s. Durante l'arresto, anche con compressioni, o a flusso nullo la produzione si arresta. Al ROSC riparte secondo la perfusione disponibile.
- Ogni mL di cristalloide entra una volta nel compartimento vascolare. La diuresi sottrae volume da questo compartimento. Lo scambio tende a una ripartizione 25/75 in circa 10 minuti per costante di tempo. A ogni passo vale **Δ intravascolare + Δ interstiziale = cristalloidi − urine**. I delta sono relativi allo stato iniziale, che include l'eventuale sovraccarico patologico. La perdita ematica segue il modello di emorragia separato. Il saldo esclude perdite insensibili e apporti diversi dai cristalloidi.
- La frazione intravascolare sostituisce l'effetto volemico precedente dei cristalloidi. L'emodinamica conserva i propri limiti di saturazione. L'edema risponde al riempimento tramite il circuito esistente. Nessuna modifica diretta di pressione, saturazione o congestione da parte del farmaco.
- Pausa e disconnessione sospendono il tempo. Lo stop dell'infusione lascia decadere il farmaco. L'azzeramento farmacologico conserva liquidi e urine. Il riavvio ricrea lo stato iniziale. Il monitor riceve solo il contatore urinario. Ventilatore e schermo non ricevono il modello.

Le costanti sono ipotesi di simulazione per scenari brevi. Mancano creatinina dinamica, elettroliti, trasporto tubulare esplicito, adattamenti cronici, bilancio idrico completo e farmacocinetica specifica dell'insufficienza renale. La riserva ridotta scala quasi linearmente la risposta. La GFR è interna al modello e non deriva da una formula clinica. Riferimenti qualitativi per [tempi di azione EV](https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=a2e3c748-28ce-4c50-a182-721912919840) e [congestione venosa e risposta natriuretica](https://pubmed.ncbi.nlm.nih.gov/39458220/). Le fonti non convalidano i coefficienti.

Prove mirate con `node --test tests/renal.test.mjs tests/monitor-telemetry-capture.test.mjs` e `node --test tests/device-telemetry.integration.mjs`. Prima del rilascio verificare la leggibilità della barra oraria su entrambi i monitor e il flusso di lavoro in quattro lingue su telefono, tablet e desktop.
