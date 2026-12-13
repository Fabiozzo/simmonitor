# A1 · Risposta al riempimento e tolleranza ai cristalloidi

Prototipo didattico per adulti. La risposta della gittata sistolica e la congestione possono coesistere. Il simulatore lascia al formatore l'interpretazione del caso. Le costanti e le traiettorie richiedono revisione clinica.

## Prova in regia

1. Duplica un esempio fisiologico. In **Configurazione avanzata del paziente** imposta la **Riserva renale** a 100 per attivare il bilancio fin dall'inizio. Salva e avvia la copia. Con la riserva vuota rimane il comportamento precedente fino alla prima furosemide, come descritto in [A1-RENAL](A1-RENAL.md).
2. Per confrontare due percorsi, mantieni identiche le condizioni iniziali, la ventilazione e le altre terapie. Nel caso emorragico controlla la fonte prima della prova. Registra un percorso senza apporto e ripeti con cristalloidi.
3. Apri **Terapie → Emodinamica e funzione renale simulate**. Per una nuova somministrazione di cristalloidi con patologia attiva e dati disponibili, la regia conserva il campione precedente. Mostra tempo trascorso, totale dei cristalloidi da quel momento, gittata sistolica (SV), portata cardiaca (CO) e pressione venosa sistemica stimata. Una variazione di velocità o lo stop mantengono il riferimento. Il bolo o la nuova infusione successivi lo sostituiscono. Il pannello somma eventuali apporti sovrapposti. Una terapia già in corso all'apertura del caso non fornisce un campione pre-intervento.
4. Il confronto in regia include l'evoluzione spontanea e gli altri interventi. Per isolare l'effetto del riempimento usa il controllo allo stesso istante. Osserva anche il gradiente renale, la filtrazione, la diuresi e le conseguenze respiratorie. Il monitor partecipante riceve il volume di urine raccolto e i parametri abituali. Il confronto resta in regia.

## Prova riproducibile

Eseguire `node scripts/fluid-response.mjs`. Per ciascun profilo il simulatore evolve per 180 s e si biforca nello stesso stato. Un ramo prosegue per 300 s senza interventi, l'altro riceve 500 mL di cristalloidi simulati nello stesso intervallo. È un ingresso di prova software. I tre profili sinistri con edema usano la stessa NIV in entrambi i rami. Gli altri mantengono la respirazione iniziale. La fonte emorragica viene controllata al tempo zero.

Le coppie riportano **controllo → riempimento** al secondo 480. ΔSV usa il controllo come denominatore.

| Profilo | ΔSV | CO (L/min) | P venosa (mmHg) | GFR simulata (mL/min) | Compliance (mL/cmH₂O) |
|---|---:|---:|---:|---:|---:|
| Emorragia controllata | +11,0% | 4,72 → 5,14 | 4,06 → 4,22 | 114,9 → 115,0 | 50 → 50 |
| Sepsi | +1,8% | 6,52 → 6,62 | 4,74 → 5,73 | 92,6 → 91,5 | 50 → 50 |
| Insufficienza destra | −1,4% | 3,52 → 3,44 | 8,15 → 11,59 | 63,9 → 49,4 | 50 → 50 |
| Scompenso congestizio | −0,6% | 3,95 → 3,90 | 7,81 → 10,11 | 100,9 → 88,1 | 34,9 → 32,1 |
| Shock ventricolare sinistro | +0,3% | 1,73 → 1,73 | 9,55 → 12,15 | 25,6 → 22,0 | 22,2 → 22,2 |
| SCAPE | +2,4% | 4,31 → 4,38 | 7,09 → 8,31 | 110,1 → 110,4 | 44,3 → 41,4 |
| BPCO | +3,0% | 6,29 → 6,43 | 5,70 → 6,72 | 115 → 115 | 60 → 60 |

## Dove intervenire nel codice

- `src/session-renal.js` conserva il bilancio. Il carico usa il delta vascolare positivo in percentuale del volume ematico nominale, limitato agli apporti dopo l'attivazione. Il contributo dei cristalloidi già presenti all'attivazione tardiva è approssimato. Nessuna seconda aggiunta di volume.
- `public/cardiopulmonary-core.js` calcola il deficit di riempimento, il volume eccedente, il limite della pompa e la congestione. La curva di precarico esistente si appiattisce in funzione del surplus. La minore capacità venosa alza insieme pressione sistemica di riempimento e pressione atriale di riferimento. Anche una pompa debole ancora sensibile al precarico può sviluppare stasi. Le costanti 0,006, 0,43 e 0,032 modulano rispettivamente appiattimento, pressione e carico polmonare. Il carico è limitato a 45 punti, l'incremento pressorio a 14 mmHg.
- `src/session-disease.js` applica il carico polmonare del campione precedente ai profili con edema dinamico. Il ritardo di accumulo e drenaggio resta specifico per profilo. Il rene legge la pressione venosa e la portata del ciclo precedente. Il profilo destro isolato non sviluppa automaticamente edema polmonare.
- `src/session-therapy.js` acquisisce il riferimento dopo la verifica di idempotenza. `public/therapy-panel.js` presenta i valori nelle quattro lingue. Il confronto viene nascosto durante la rianimazione o se cambia la generazione della patologia.

## Limiti e verifiche

La pressione venosa è un surrogato. Il modello non misura pressione di incuneamento, VExUS, acqua polmonare extravascolare o danno renale. In shock sinistro la congestione è già prossima al limite e la compliance cambia poco. L'esempio BPCO evolve verso ipossiemia marcata senza supporto e richiede revisione indipendente. La prova di pompa debole con deficit di riempimento è un test isolato del circuito. Evitare di estendere i risultati a tutti i pazienti con la stessa diagnosi.

Test mirati con `node --test tests/fluid-response.test.mjs tests/renal.test.mjs`. Per la trasmissione usare `node --test tests/device-telemetry.integration.mjs`. Il percorso grafico completo è incluso nel test pilota di regia e richiede un browser locale. [Riferimento fisiologico qualitativo](https://pubmed.ncbi.nlm.nih.gov/42430050/). I coefficienti sono ipotesi del simulatore.
