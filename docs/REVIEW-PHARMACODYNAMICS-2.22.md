# Dossier per Fabio · Pharmacodynamics Engine 2.22-dev

La revisione progettuale 2.21.1-dev ha autorizzato l'integrazione farmacologica mantenendo la taratura di entrambi i motori. Le tabelle confrontano casi sintetici per valutare risposte, transitori e limiti. Le quantità usate nei test appartengono a questi esperimenti e non costituiscono indicazioni terapeutiche. [Modello, coefficienti e fonti farmacologiche](PHARMACOLOGY.md)

## Protocollo

Il peso è 70 kg, il passo è 0,5 s e il tempo è simulato. Il riferimento nominale è 75 bpm, PAM 89 mmHg, GC 5,25 L/min. Nelle prove emodinamiche la riserva riflessa è intatta. Il controllo usa lo stesso substrato e lo stesso clock, con terapia neutra. L'intensità riporta l'effetto relativo individuale normalizzato. Nel caso combinato le due intensità sono nell'ordine elencato. PAM e pressione invasiva sono in mmHg, GC e flusso in L/min.

Il profilo noradrenalina parte in vasoplegia con tono 45% o in ipovolemia con volume 54%. L'infusione cambia al secondo 45 e termina al secondo 95. La dobutamina usa contrattilità 46% e si interrompe al secondo 95. I fluidi usano un bolo e un'erogazione progressiva per 55 s a volume efficace iniziale 54%. Il test di saturazione usa un input deliberatamente estremo e campiona l'effetto relativo senza forzare valori assoluti sul monitor.

Nella sequenza di arresto si registra l'adrenalina a t=0 con flusso zero. A 30 s si attivano le compressioni, e a 65 s il formatore conferma il ROSC con funzione impostata a 70%. IV e IO condividono la quantità di ingresso. Nel controllo le compressioni, la ventilazione e il comando ROSC sono identici. Le colonne PAD, CPP e flusso riportano il flusso totale, compressivo in RCP e spontaneo dopo ROSC.

`node scripts/review-pharmacodynamics.mjs` rigenera le tabelle dalla radice. Per verificare anche la baseline pubblicata (commit `6902f0a`), usare:

```sh
baseline="$(mktemp -d)"
git show 6902f0a:public/physiology-core.js > "$baseline/physiology-core.js"
git show 6902f0a:public/resuscitation-core.js > "$baseline/resuscitation-core.js"
node scripts/review-pharmacodynamics.mjs "$baseline"
```

Il generatore verifica anche la serializzazione in pausa, l'unità mL rifiutata per l'adrenalina, un valore fuori dal campo numerico e un ID ritrasmesso. I test WebSocket verificano conferma, rifiuto, proprietà del clock e ripresa effettiva nella sessione. [Verifiche di release](SPRINT-2.22.md)

<!-- BEGIN GENERATED -->
| Traiettoria | t (s) | Effetto relativo | FC (bpm) | PAM e GC con terapia | PAM e GC controllo | mL / Δ precarico (p.p.) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Adrenalina IV, bolo singolo | 0 | 0,0% | 75,0 | 89,0 · 5,25 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina IV, bolo singolo | 5 | 15,0% | 77,6 | 99,1 · 5,61 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina IV, bolo singolo | 20 | 42,5% | 78,5 | 106,2 · 5,95 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina IV, bolo singolo | 45 | 42,0% | 78,1 | 104,9 · 5,91 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina IV, bolo singolo | 120 | 23,7% | 76,8 | 97,8 · 5,62 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina IV, bolo singolo | 240 | 7,6% | 75,6 | 91,8 · 5,37 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina, tre boli | 20 | 42,5% | 78,5 | 106,2 · 5,95 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina, tre boli | 45 | 59,5% | 79,5 | 112,3 · 6,21 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina, tre boli | 70 | 66,6% | 80,0 | 115,0 · 6,32 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina, tre boli | 120 | 54,8% | 79,0 | 109,9 · 6,12 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina, tre boli | 240 | 23,0% | 76,7 | 97,5 · 5,61 | 89,0 · 5,25 | 0,0 / 0,0 |
| Adrenalina, ingresso estremo | 0 | 0,0% | — | — · — | — · — | 0,0 / 0,0 |
| Adrenalina, ingresso estremo | 10 | 98,6% | — | — · — | — · — | 0,0 / 0,0 |
| Adrenalina, ingresso estremo | 30 | 99,2% | — | — · — | — · — | 0,0 / 0,0 |
| Adrenalina, ingresso estremo | 120 | 98,2% | — | — · — | — · — | 0,0 / 0,0 |
| Noradrenalina, vasoplegia | 0 | 0,0% | 75,0 | 42,8 · 5,25 | 42,8 · 5,25 | 0,0 / 0,0 |
| Noradrenalina, vasoplegia | 20 | 2,1% | 87,0 | 74,1 · 6,25 | 73,2 · 6,27 | 0,0 / 0,0 |
| Noradrenalina, vasoplegia | 45 | 6,4% | 86,1 | 75,5 · 6,20 | 73,2 · 6,27 | 0,0 / 0,0 |
| Noradrenalina, vasoplegia | 65 | 9,8% | 85,4 | 76,7 · 6,17 | 73,2 · 6,27 | 0,0 / 0,0 |
| Noradrenalina, vasoplegia | 95 | 14,1% | 84,5 | 78,1 · 6,12 | 73,2 · 6,27 | 0,0 / 0,0 |
| Noradrenalina, vasoplegia | 115 | 13,4% | 84,5 | 77,6 · 6,12 | 73,2 · 6,27 | 0,0 / 0,0 |
| Noradrenalina, vasoplegia | 180 | 4,5% | 86,4 | 74,6 · 6,21 | 73,2 · 6,27 | 0,0 / 0,0 |
| Noradrenalina, ipovolemia | 0 | 0,0% | 75,0 | 50,4 · 2,84 | 50,4 · 2,84 | 0,0 / 0,0 |
| Noradrenalina, ipovolemia | 20 | 1,7% | 87,7 | 73,1 · 3,40 | 72,6 · 3,41 | 0,0 / 0,0 |
| Noradrenalina, ipovolemia | 45 | 6,5% | 87,0 | 74,4 · 3,39 | 72,6 · 3,41 | 0,0 / 0,0 |
| Noradrenalina, ipovolemia | 65 | 10,5% | 86,4 | 75,4 · 3,38 | 72,6 · 3,41 | 0,0 / 0,0 |
| Noradrenalina, ipovolemia | 95 | 16,3% | 85,6 | 76,8 · 3,36 | 72,6 · 3,41 | 0,0 / 0,0 |
| Noradrenalina, ipovolemia | 115 | 17,2% | 85,4 | 76,9 · 3,35 | 72,6 · 3,41 | 0,0 / 0,0 |
| Noradrenalina, ipovolemia | 180 | 9,3% | 86,5 | 74,9 · 3,38 | 72,6 · 3,41 | 0,0 / 0,0 |
| Dobutamina, disfunzione miocardica | 0 | 0,0% | 75,0 | 43,6 · 2,42 | 43,6 · 2,42 | 0,0 / 0,0 |
| Dobutamina, disfunzione miocardica | 20 | 6,8% | 89,7 | 72,8 · 3,43 | 70,0 · 3,18 | 0,0 / 0,0 |
| Dobutamina, disfunzione miocardica | 60 | 35,0% | 88,4 | 80,1 · 4,42 | 70,0 · 3,18 | 0,0 / 0,0 |
| Dobutamina, disfunzione miocardica | 95 | 47,0% | 88,3 | 82,5 · 4,87 | 70,0 · 3,18 | 0,0 / 0,0 |
| Dobutamina, disfunzione miocardica | 140 | 44,9% | 88,2 | 81,8 · 4,78 | 70,0 · 3,18 | 0,0 / 0,0 |
| Atropina, bradicardia sinusale | 0 | 0,0% | 48,0 | 60,0 · 3,44 | 60,0 · 3,44 | 0,0 / 0,0 |
| Atropina, bradicardia sinusale | 10 | 26,1% | 63,7 | 85,2 · 4,62 | 79,5 · 4,09 | 0,0 / 0,0 |
| Atropina, bradicardia sinusale | 25 | 46,4% | 69,6 | 87,0 · 4,95 | 79,5 · 4,09 | 0,0 / 0,0 |
| Atropina, bradicardia sinusale | 90 | 48,7% | 70,2 | 87,0 · 4,99 | 79,5 · 4,09 | 0,0 / 0,0 |
| Cristalloide, ipovolemia | 0 | 0,0% | 75,0 | 50,4 · 2,84 | 50,4 · 2,84 | 228,0 / 0,0 |
| Cristalloide, ipovolemia | 15 | 2,8% | 87,5 | 73,3 · 3,47 | 72,5 · 3,40 | 270,0 / 1,3 |
| Cristalloide, ipovolemia | 35 | 8,6% | 86,5 | 74,6 · 3,59 | 72,6 · 3,41 | 326,0 / 3,9 |
| Cristalloide, ipovolemia | 55 | 13,1% | 85,8 | 75,5 · 3,67 | 72,6 · 3,41 | 382,0 / 5,9 |
| Cristalloide, ipovolemia | 80 | 16,5% | 85,2 | 76,1 · 3,74 | 72,6 · 3,41 | 382,0 / 7,4 |
| Cristalloide, ipovolemia | 150 | 18,0% | 84,9 | 76,4 · 3,77 | 72,6 · 3,41 | 382,0 / 8,1 |
| Noradrenalina e dobutamina | 25 | 2,8% / 0,0% | 94,7 | 64,4 · 3,95 | 63,4 · 3,96 | 0,0 / 0,0 |
| Noradrenalina e dobutamina | 35 | 4,7% / 0,0% | 94,3 | 65,0 · 3,95 | 63,4 · 3,96 | 0,0 / 0,0 |
| Noradrenalina e dobutamina | 65 | 9,6% / 15,7% | 93,7 | 70,3 · 4,56 | 63,4 · 3,96 | 0,0 / 0,0 |
| Noradrenalina e dobutamina | 100 | 12,6% / 37,2% | 93,6 | 74,6 · 5,42 | 63,4 · 3,96 | 0,0 / 0,0 |

| Substrato elettrico | t (s) | Effetto relativo | Δ cronotropo (bpm) | Δ AV (indice) | Ritmo impostato |
| --- | ---: | ---: | ---: | ---: | --- |
| Atropina, sinusale a 48 bpm | 0 | 0,0% | 0,0 | 0,00 | sinus |
| Atropina, sinusale a 48 bpm | 8 | 23,5% | 10,0 | 0,07 | sinus |
| Atropina, sinusale a 48 bpm | 25 | 47,2% | 20,1 | 0,14 | sinus |
| Atropina, sinusale a 48 bpm | 90 | 48,3% | 20,6 | 0,15 | sinus |
| Atropina, BAV III a 38 bpm | 0 | 0,0% | 0,0 | 0,00 | bav3 |
| Atropina, BAV III a 38 bpm | 8 | 23,5% | 0,0 | 0,00 | bav3 |
| Atropina, BAV III a 38 bpm | 25 | 47,2% | 0,0 | 0,00 | bav3 |
| Atropina, BAV III a 38 bpm | 90 | 48,3% | 0,0 | 0,00 | bav3 |
| Adenosina, ritmo sopraventricolare | 0 | 0,0% | 0,0 | 0,00 | svt |
| Adenosina, ritmo sopraventricolare | 2 | 36,7% | 0,0 | -0,30 | svt |
| Adenosina, ritmo sopraventricolare | 5 | 41,2% | 0,0 | -0,34 | svt |
| Adenosina, ritmo sopraventricolare | 12 | 19,0% | 0,0 | -0,16 | svt |
| Adenosina, ritmo sopraventricolare | 30 | 1,0% | 0,0 | -0,01 | svt |
| Adenosina, ritmo sopraventricolare | 60 | 0,0% | 0,0 | -0,00 | svt |
| Adenosina, TV | 0 | 0,0% | 0,0 | 0,00 | vt |
| Adenosina, TV | 2 | 36,7% | 0,0 | 0,00 | vt |
| Adenosina, TV | 5 | 41,2% | 0,0 | 0,00 | vt |
| Adenosina, TV | 12 | 19,0% | 0,0 | 0,00 | vt |
| Amiodarone, TV | 0 | 0,0% | 0,0 | 0,00 | vt |
| Amiodarone, TV | 10 | 22,2% | 0,0 | 0,00 | vt |
| Amiodarone, TV | 35 | 49,0% | 0,0 | 0,00 | vt |
| Amiodarone, TV | 90 | 52,9% | 0,0 | 0,00 | vt |

| Fase | t (s) | Adrenalina IV in attesa / effetto | Adrenalina IO in attesa / effetto | PAD, CPP e flusso senza farmaco | PAD, CPP e flusso con adrenalina IV |
| --- | ---: | ---: | ---: | ---: | ---: |
| arrest | 0 | 1,06 / 0,0% | 1,06 / 0,0% | 0,0 · 0,0 · 0,00 | 0,0 · 0,0 · 0,00 |
| arrest | 20 | 1,06 / 0,0% | 1,06 / 0,0% | 0,0 · 0,0 · 0,00 | 0,0 · 0,0 · 0,00 |
| cpr | 30 | 1,06 / 0,0% | 1,06 / 0,0% | 0,0 · 0,0 · 0,00 | 0,0 · 0,0 · 0,00 |
| cpr | 36 | 0,75 / 6,4% | 0,93 / 2,8% | 35,2 · 31,8 · 2,23 | 35,4 · 32,1 · 2,21 |
| cpr | 45 | 0,35 / 27,1% | 0,69 / 15,3% | 37,0 · 33,5 · 2,35 | 38,7 · 35,2 · 2,22 |
| cpr | 60 | 0,10 / 42,3% | 0,42 / 31,0% | 37,0 · 33,5 · 2,35 | 39,9 · 36,4 · 2,13 |
| rosc | 65 | 0,07 / 44,1% | 0,36 / 34,0% | 10,5 · 10,5 · 0,73 | 10,5 · 10,5 · 0,73 |
| rosc | 75 | 0,03 / 45,6% | 0,27 / 37,8% | 37,0 · 32,0 · 2,59 | 58,3 · 53,4 · 3,10 |
| rosc | 100 | 0,00 / 43,5% | 0,06 / 42,1% | 51,8 · 46,8 · 3,63 | 82,3 · 77,3 · 4,41 |
| rosc | 140 | 0,00 / 35,1% | 0,00 / 37,2% | 52,5 · 47,5 · 3,67 | 77,3 · 72,3 · 4,34 |

| Clock e serializzazione | Tempo simulato (s) | Intensità adrenalina | Somministrazioni nel registro |
| --- | ---: | ---: | ---: |
| Prima della sospensione | 20,0 | 42,5% | 1 |
| Dopo riconnessione, senza tick | 20,0 | 42,5% | 1 |
| Dopo il primo tick esplicito | 20,5 | 42,7% | 1 |
<!-- END GENERATED -->

## Riscontri per la revisione

- **Accumulazione e saturazione.** A 70 s i tre boli di adrenalina raggiungono intensità relativa 66,6%. L'ingresso estremo si assesta vicino alla saturazione, invece di far crescere proporzionalmente l'effetto. La risposta convenzionale include la correzione del baroriflesso.
- **Distribuzione in arresto.** A flusso zero l'adrenalina resta nel deposito. Le compressioni avviano l'arrivo al compartimento efficace. A 60 s l'effetto è 42,3% IV e 31,0% IO. Con il profilo IV la PAD sale da 37,0 a 39,9 mmHg e la CPP da 33,5 a 36,4 mmHg, mentre la portata cala da 2,35 a 2,13 L/min. Questo risultato separa sostegno pressorio e flusso. Il ROSC è comandato in entrambi i casi e l'effetto farmacologico continua.
- **Substrato.** A 95 s la noradrenalina porta la PAM a circa 78 mmHg in vasoplegia e 77 mmHg in ipovolemia. Le gittate nel protocollo sono rispettivamente circa 6,1 e 3,4 L/min. La dobutamina aumenta la gittata nel caso ipocontrattile. I cristalloidi mostrano mL somministrati e contributo ritardato al precarico come quantità distinte.
- **Conduzione.** L'atropina agisce nel caso sinusale bradicardico e lascia invariato il BAV III impostato. Con adenosina la variazione AV è reversibile nel caso sopraventricolare e assente in TV. L'amiodarone resta attivo con il ritmo ventricolare scelto dalla regia. I risultati non stimano la probabilità di conversione.
- **Continuità e controlli.** Al termine del protocollo, 2.400 campioni con terapia neutra coincidono esattamente con i motori della baseline. È stata confrontata la dinamica convenzionale v1/v2 a ingresso nominale e alterato e la rianimazione in più fasi, su substrato nominale e compromesso.

Per la revisione clinica, valutare soprattutto il rapporto fra ritardo IV/IO in low-flow e arrivo utile, la dissociazione PAD/CPP rispetto a gittata, la diversa risposta nodale e l'effetto del volume efficace. L'approvazione progettuale precedente riguarda l'architettura 2.21.1 e i modelli di base. La revisione clinica della 2.22 resta aperta.
