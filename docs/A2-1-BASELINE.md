# SIMTACT Medical · A2.1 · Adulto a riposo per 60 minuti

**Esito tecnico favorevole per il caso provato. Revisione clinica aperta.** La domanda principale per Fabio riguarda l'avvio dello scenario. Se il formatore imposta una SpO₂ del 97%, è accettabile che si assesti al 96% in aria ambiente prima di qualsiasi intervento? Per un caso dichiarato stabile propongo di mostrare al formatore anche i valori di equilibrio prima dell'avvio. Prima di modificare il modello conviene verificare la sensibilità a shunt e ventilazione alveolare.

![PaO₂ basale, pressione con e senza variabilità, ossigeno e noradrenalina](A2-1-baseline.svg)

## Protocollo

Motore del commit 94f335c7c0c0c719a49f12cd39a3311a8d307eb6. Adulto sintetico di 70 kg, ritmo sinusale, 37 °C, respiro spontaneo, FiO₂ 0,21, polmone normale del simulatore, shunt impostato al 5%, Hb 14 g/dL, riserva renale 100%, nessuna terapia iniziale. Lo schema richiede un profilo iniziale. Lo script usa il profilo BPCO con modificatori circolatori neutri e lo cancella nella prima fase, prima del primo calcolo della meccanica respiratoria. Verificati i parametri emodinamici iniziali, l'assenza di patologia attiva e la progressione dei tre orologi.

Sei traiettorie di 7 200 passi da 0,5 s oltre al campione iniziale. Due controlli senza interventi e quattro prove a variabilità spenta. Due ripetizioni dei controlli con serializzazione JSON e ripresa a 30 min hanno restituito lo stesso SHA-256 dei parametri campionati, riserve e flussi di ciascuna traiettoria originale. La ripresa avviene in memoria. Il test non esercita rete o persistenza remota.

## Risultati basali

PAM stimata dalla pressione osservata come (PAS + 2 × PAD) / 3. FC in battiti/min, PA e PAM in mmHg, portata in L/min, FR in atti/min, SpO₂ in %, pressioni parziali in kPa, lattato in mmol/L e urine cumulative in mL. Gas interni convertiti in kPa prima dell'arrotondamento.

### Variabilità disattivata

| Min | FC | PA | PAM | Portata | FR | SpO₂ | PaO₂ | PaCO₂ | pH | Lattato | Urine |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|0|75|117/75|89|5,250|14|97|12,08|5,33|7,398|1,000|0|
|1|75|117/75|89|5,227|14|96|11,12|5,31|7,400|1,000|0,33|
|5|75|117/75|89|5,225|14|96|10,96|5,28|7,402|1,000|3,97|
|15|75|117/75|89|5,221|14|96|10,96|5,24|7,404|1,001|14,44|
|30|75|117/75|89|5,218|14|96|10,96|5,22|7,406|1,003|30,19|
|60|75|117/75|89|5,213|14|96|10,96|5,21|7,406|1,004|61,69|

### Variabilità attivata

| Min | FC | PA | PAM | Portata | FR | SpO₂ | PaO₂ | PaCO₂ | pH | Lattato | Urine |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|0|75|117/75|89|5,250|14|97|12,08|5,33|7,398|1,000|0|
|1|79|113/74|87|5,223|14|96|11,13|5,30|7,400|1,000|0,33|
|5|77|114/74|87,3|5,221|14|96|10,95|5,28|7,402|1,000|3,97|
|15|74|118/75|89,3|5,225|14|96|10,98|5,25|7,404|1,001|14,44|
|30|80|116/76|89,3|5,217|14|96|10,98|5,23|7,405|1,003|30,19|
|60|76|115/74|87,7|5,213|14|96|10,97|5,22|7,405|1,004|61,69|

- 🟢 **Stabilità dopo l'avvio.** Con variabilità, fra le finestre 5–10 e 55–60 min la PAM media passa da 89,00 a 89,03 e la portata da 5,224 a 5,213. Il test confronta tutte le finestre successive con 5–10 min. Le tolleranze tecniche sono esplicite nei test. La piccola diminuzione della portata accompagna la perdita di volume con le urine.
- 🟡 **Variabilità parziale.** Sui campioni ogni 0,5 s la FC varia fra 69 e 81, la sistolica fra 111 e 123, la diastolica fra 72 e 78 e la FR fra 13 e 15. La [modulazione respiratoria](../src/session-variability.js) modifica gli scambi gassosi. Le oscillazioni di FC e PA sono proiettate sulle osservazioni e restano fuori dal baroriflesso. La serie è deterministica. L'ampiezza e la struttura temporale richiedono confronto con tracciati reali.
- 🟠 **Avvio da riesaminare.** Senza variabilità la PaO₂ perde 0,96 kPa nel primo minuto e circa 0,005 kPa tra 5 e 60 min. I gas inizializzati e il successivo equilibrio divergono. Verificare l'inizializzazione prima di ritarare le equazioni. Una correzione automatica potrebbe cancellare transitori intenzionali negli scenari dinamici.
- 🟢 **Confronto orientativo.** I gas e il pH basali ricadono negli intervalli al livello del mare di [MedlinePlus](https://medlineplus.gov/ency/article/003855.htm). Al minuto 60 senza variazioni, DO₂ 952 mL/min, VO₂ 245 mL/min, SvO₂ 71,7%, debito di ossigeno nullo. Il [riferimento fisiologico a riposo](https://pmc.ncbi.nlm.nih.gov/articles/PMC4317246/) indica una portata di circa 5 L/min e DO₂ di circa 1 000 mL/min. Il VO₂ simulato è appena inferiore ai 250–300 mL/min dell'esempio. Il confronto di scala non valida il paziente individuale.

## Sospensione dopo cinque minuti di esposizione

Interventi sintetici separati dal minuto 5 al minuto 10, solo per prove del software. Al minuto 10 si legge l'ultimo campione prima dello stop. Controllo a pari tempo senza interventi, più una prova con noradrenalina mantenuta.

| Min | PaO₂ prova FiO₂ 0,40 → 0,21 | PaO₂ controllo | PA dopo noradrenalina | PA infusione mantenuta | Cristalloidi entrati in mL |
|---:|---:|---:|---:|---:|---:|
|5|10,96|10,96|117/75|117/75|0|
|10|19,10|10,96|122/80|122/80|500|
|11|14,09|10,96|120/77|122/80|500|
|12|11,80|10,96|118/76|122/80|500|
|15|10,98|10,96|117/75|122/80|500|
|60|10,96|10,96|117/75|122/80|500|

🟢 L'ossigeno modifica PaO₂ e SpO₂ (96 → 99% al minuto 10). Il ritorno è progressivo. 🟡 Dopo due minuti dalla sospensione della noradrenalina resta 1 mmHg di differenza sulla PAM stimata. [DailyMed, sezione 12.2](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=6363e9b4-29df-4553-904d-a563e5adda6e) descrive esaurimento dell'effetto pressorio entro 1–2 minuti. Il residuo è vicino alla risoluzione del display. Prima di ritarare occorre distinguere effetto farmacologico, compensazione e arrotondamento. La sospensione brusca è una perturbazione numerica sperimentale.

## Bilanci per compartimento

Controllo senza variabilità, integrali su un’ora e gas espressi in mL STPD. Si confrontano le variazioni delle riserve con i flussi pubblicati dal motore, sia separatamente sia cancellando gli scambi interni. I flussi condividono il modello con le riserve. La verifica rileva incoerenze contabili, senza dimostrare accuratezza fisiologica.

| Grandezza | Entrata o produzione | Uscita o consumo | Δ riserve |
|---|---:|---:|---:|
|O₂, mL|14 695,807|14 700,000|−4,193|
|CO₂, mL|12 054,000|12 101,312|−47,312|
|Lattato, mmol|41,580|41,499|+0,081|
|Liquidi, mL|0|61,692|−61,692|
|Liquidi con cristalloidi, mL|500|61,692|+438,308|

🟢 Sulle sei traiettorie, residui cumulativi assoluti inferiori a 3 × 10⁻⁹ mL per i gas, 2 × 10⁻¹² mmol per il lattato e 10⁻¹⁰ mL per i volumi, incluso il confronto con il comando di infusione. Dopo lo stop il volume vascolare aggiuntivo scende da 413,12 a 103,72 mL rispetto all'avvio. A 60 min restano anche 334,59 mL interstiziali.

🟡 Il [modello renale](../src/session-renal.js) produce la stessa diuresi nei due casi. La filtrazione è già al massimo del modello e manca un incremento esplicito dell'escrezione legato al carico idrico. Il compartimento interstiziale è ricavato per differenza. Il bilancio comprende solo cristalloidi e urine.

Nessun rilievo di categoria 🔴 (incoerenza) nelle prove eseguite.
 ⚪ Restano fuori da A2.1 patologie, arresto, apnea, NIV, altri farmaci, validazione su dati di pazienti, dispositivi e durate superiori a un'ora.

## Riproduzione

Node 24.24.0 dalla radice del repository. [Script](../scripts/a2-baseline.mjs) e [cinque test](../tests/a2-baseline.test.mjs). Il JSON include campioni al minuto, estremi a passo di 0,5 s, medie su cinque minuti, integrali, residui massimi e impronte SHA-256.

```sh
node scripts/a2-baseline.mjs > /tmp/a2-baseline.json
node --test tests/a2-baseline.test.mjs
node --test tests/*.test.mjs
```

Solo simulazione didattica. Nessuna modifica al motore, alla regia o ai dispositivi. Nessun rilascio.
