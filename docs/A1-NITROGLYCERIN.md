# Nitroglicerina EV · simulazione didattica

In **Regia → Terapie** selezionare Nitroglicerina. La prima versione comprende l'infusione EV con avvio, cambio di velocità e arresto. L'editor permette anche di includere un'infusione all'inizio del caso. La velocità si può esprimere in µg/min o mg/h. Il motore usa µg/min e conserva nel registro il valore originale e la conversione. Il catalogo limita questo profilo alla via IV e all'infusione. Bolo, via IO e forme sublinguali sono fuori dal modello.

## Meccanismo

La sessione usa il tempo simulato e i compartimenti esistenti. L'arrivo dipende dalla perfusione. Dopo lo stop rimane una quota attiva. In assenza di flusso il farmaco appena infuso resta nel compartimento di ingresso. I salvataggi precedenti senza nitroglicerina ricevono un compartimento vuoto se non esistono eventi o infusioni che lo richiedono.

Il modello usa una scala sperimentale di 160 µg a 70 kg, costanti di 5 s per l'arrivo e 12 s per l'effetto e un'emivita nominale di 180 s modulata dal flusso. L'intensità relativa è x/(1+x), dove x è l'esposizione normalizzata. Il tono venoso varia di −78 punti per unità di intensità, quello arterioso di −75 per il quadrato dell'intensità. Il primo contribuisce alla ripartizione del volume venoso in fisiologia integrata, il secondo alle resistenze sistemiche. Sono coefficienti di simulazione privi di equivalenza con una prescrizione. Il modello non impone valori di pressione, frequenza, portata, congestione o saturazione.

Riferimento qualitativo per il meccanismo e l'emivita sierica nominale [DailyMed, Nitroglycerin Injection USP](https://www.dailymed.nlm.nih.gov/dailymed/getFile.cfm?setid=9453bd8b-5d54-5dc8-e053-2995a90a95b2&type=pdf). La dinamica dei compartimenti è semplificata. Tolleranza, interazioni specifiche, adsorbimento al materiale delle linee, metaboliti attivi e perfusione coronarica regionale non sono modellati. Non esiste una validazione clinica delle curve o dei tempi. L'esercizio non valuta indicazioni o controindicazioni.

## Prova ripetibile

Eseguire `node scripts/nitrate-response.mjs` e `node --test tests/nitrate-response.test.mjs`. Al secondo minuto si duplica lo stesso paziente già in NIV. Al minuto 7 si confrontano i due percorsi mantenendo ventilatore e FiO₂ identici. Un secondo confronto al minuto 17 verifica il decadimento dopo interruzione. La velocità di prova è identica, mentre l'esposizione interna varia con il flusso. Il ramo shock è una prova avversa del software, non un suggerimento terapeutico.

| Profilo | PA controllo → infusione, mmHg | Portata controllo → infusione, L/min | Indice di volume sotto tensione | Congestione 0–1 |
|---|---|---|---|---|
| SCAPE | 142/86 → 127/74 | 4,31 → 4,17 | 31,14 → 27,67 | 0,26 → 0,20 |
| Congestizio | 97/70 → 88/62 | 3,93 → 4,00 | 42,23 → 38,68 | 0,59 → 0,56 |
| Shock | 71/54 → 65/48 | 1,74 → 1,73 | 33,57 → 28,89 | 0,99 → 0,93 |

Il volume totale rimane uguale tra i due rami. Verificare con il revisore clinico l'entità della venodilatazione, la relativa stabilità della portata nello shock e la durata dell'effetto residuo a flusso ridotto. I dati sono valori del motore prima delle oscillazioni grafiche.
