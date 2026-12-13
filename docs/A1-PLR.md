# A1 · Sollevamento passivo delle gambe (PLR)

Modello sperimentale per la formazione. Non predice la risposta individuale e non fornisce indicazioni terapeutiche.

## Prova in regia

1. Avvia un adulto in fisiologia cardiopolmonare integrata, ad esempio l'emorragia dopo il controllo della fonte. Attendi che la portata si stabilizzi. Il PLR funziona anche senza riserva renale impostata.
2. Apri **Terapie → PLR · Solleva le gambe**. La regia confronta portata cardiaca (CO, L/min) e gittata sistolica (SV, mL) con il campione immediatamente precedente. Registra il massimo della CO durante il sollevamento e la SV allo stesso istante. Il partecipante osserva le conseguenze sui dispositivi collegati. I valori interni restano riservati alla regia.
3. Seleziona **Ripristina la posizione iniziale** oppure attendi il ritorno automatico dopo 60 s simulati. Il recupero dura 45 s. Confronta la portata con il basale. A fine prova i risultati restano fermi fino al PLR successivo. Il motore continua a evolvere. In debriefing sono disponibili gli eventi di inizio, abbassamento e fine recupero o interruzione.
4. Per discutere la risposta osserva anche eventuali modifiche di terapia, ventilazione e patologia. La regia segnala cambiamenti rilevati fra i campioni. Una perfusione farmacologica già attiva, i riflessi e la progressione dello scenario possono incidere anche in assenza di avvisi. La variazione descrive l'intero intervallo. Il simulatore non classifica automaticamente il test e non deduce la tolleranza ai fluidi.

## Motore

- `src/session-plr.js` gestisce i comandi di regia, il riferimento alla manovra precedente, le fasi e i campioni. La sessione è l'unico orologio. La pausa conserva la fase e la disconnessione non genera recupero del tempo perso. Il passaggio manuale e l'arresto interrompono la manovra. Il riavvio azzera lo stato.
- `public/cardiopulmonary-core.js` trasferisce al massimo sei punti percentuali del volume ematico nominale dal compartimento venoso non in tensione a quello in tensione. Equivalgono a circa 294 mL per un adulto simulato di 70 kg. Il trasferimento cresce e rientra con costanti di 7 e 4 s, oltre all'inerzia del circuito. La quota di pressione che limita il flusso aumenta con riempimento, disfunzione ventricolare e congestione. Il modello conserva la somma dei due compartimenti. Il PLR non aggiunge cristalloidi, non crea dosi farmacologiche e non sospende la diuresi.
- `src/session-physiology.js` calcola la risposta dopo il normale aggiornamento emodinamico. `src/history-capture.js` registra le transizioni. La regia usa `public/therapy-panel.js` e `public/debriefing-panel.js` nelle quattro lingue.

## Confronti riproducibili

Eseguire `node scripts/plr-response.mjs`. A 180 s si biforca ogni caso in due percorsi identici con e senza PLR. L'emorragia è controllata all'avvio. I tre esempi sinistri con edema mantengono la NIV. Il confronto dopo il recupero è con il controllo allo stesso istante, perché la malattia può evolvere.

| Profilo | CO iniziale → massima → finale (L/min) | ΔCO al picco | ΔSV al picco CO |
|---|---|---:|---:|
| Emorragia controllata | 4,72 → 5,34 → 4,72 | +13,1% | +16,6% |
| Sepsi | 6,64 → 6,90 → 6,60 | +4,0% | +4,9% |
| Insufficienza destra | 3,52 → 3,58 → 3,52 | +1,8% | +2,6% |
| Scompenso congestizio | 3,95 → 3,95 → 3,95 | ≈0% | ≈0% |
| Shock ventricolare sinistro | 1,79 → 1,79 → 1,76 | ≈0% | ≈0% |
| SCAPE | 4,28 → 4,48 → 4,31 | +4,8% | +5,9% |

Nello shock sinistro il massimo coincide quasi con il primo campione. È importante verificare la tendenza precedente al test. Nei sei esempi la CO dopo il recupero differisce di meno dello 0,2% dal rispettivo controllo. Questo controllo numerico non dimostra validità clinica.

## Limiti e verifiche

Il PLR assume un passaggio da semiseduto a tronco orizzontale e gambe sollevate. Non modella anatomia, pressione intra-addominale, dolore da spostamento, angoli reali o errori strumentali. Il contributo resta attivo fino al ritorno, mentre nella realtà può attenuarsi prima. La portata è una stima interna senza media strumentale. I tempi di 60 e 45 secondi e i coefficienti sono scelte didattiche da rivedere con i formatori. [Monnet e Teboul, Critical Care](https://doi.org/10.1186/s13054-014-0708-5) forniscono il riferimento fisiologico qualitativo.

Test mirati con `node --test tests/plr.test.mjs` e `node --test tests/device-telemetry.integration.mjs`. Il controllo grafico fa parte del percorso pilota in `tests/instructor-browser.integration.mjs` e richiede un browser locale.
