# Revisione di sedazione, analgesia e RSI · SIMTACT Medical 2.24.1-dev

Il dossier raccoglie 18 traiettorie del paziente adulto sintetico. Le prove verificano relazioni attese tra effetti farmacologici, ventilazione, riserve di ossigeno, perfusione ed EGA attraverso lo stato autorevole della sessione. Le quantità di prova e i tempi appartengono alle fixture del simulatore. La conferma dei risultati software e il confronto con le fonti costituiscono materiale per la revisione clinica del modello didattico. [Profili, fonti e coefficienti sperimentali](PHARMACOLOGY.md#sedazione-analgesia-e-blocco-neuromuscolare-2241-dev)

## Riproduzione

Dalla radice del repository, eseguire `node scripts/review-rsi.mjs --check`. Il comando riproduce le traiettorie, verifica le relazioni descritte sotto e confronta le tabelle generate con quelle di questo dossier. Senza `--check` stampa le tabelle. [Script](../scripts/review-rsi.mjs)

Le prove usano le stesse funzioni di sessione del Worker per accettare terapie, impostazioni delle vie aeree, ventilatore, arresto, RCP, ROSC e prelievi EGA. Un unico clock avanza a passi di 0,5 s. Il controllo nominale parte da FC 75 bpm, pressione 117/75 mmHg, PaCO₂ 40 mmHg, temperatura 37 °C, peso simulato 70 kg, drive 14/min e aria ambiente. Ogni prova riparte da queste condizioni e applica le variazioni dichiarate nel codice. Nei campioni a t = 0 le grandezze iniziali sono disponibili e la meccanica ventilatoria e la descrizione neurologica attendono il primo tick. Quando un campione coincide con un comando, la riga mostra lo stato restituito dal comando prima del tick successivo.

La PAM tabulata è stimata come PAD + (PAS − PAD)/3 dai valori di sessione. La saturazione è la SaO₂ arteriosa del modello. La presenza di una lettura SpO₂ dipende anche dalla perfusione pulsatile del paziente e dal dispositivo. Il trattino in EtCO₂ indica assenza di misura modellata. Gli indici di sedazione, analgesia e forza residua sono rapporti interni espressi in percentuale. La frequenza del drive rappresenta gli sforzi respiratori centrali dopo la depressione farmacologica. VA è la ventilazione alveolare effettiva. Se il drive persiste con VA ≤ 0,05 L/min, la sorgente spontanea è classificata come apnea funzionale. [Motore respiratorio](../public/respiratory-core.js) · [Modello metabolico](METABOLISM.md)

## Esiti da sottoporre a revisione clinica

| Relazione verificata | Esito nella traiettoria sintetica |
| --- | --- |
| Sedazione singola e ripetuta | A 120 s l'indice di sedazione con midazolam è 65% dopo un bolo e 80% dopo il secondo bolo. L'analgesia resta a zero in entrambe le prove. |
| Sedativo associato a oppioide | A 95 s l'aggiunta di fentanil porta il drive da 9,4 a 0,3/min e la VA da 2,1 L/min a zero, con forza muscolare al 100%. Con riserva respiratoria ridotta, compliance inferiore e shunt maggiore la SaO₂ scende al 79,8%, rispetto all'83,4% con i polmoni del controllo. |
| Induzione con propofol ed etomidato | A 45 s con propofol la PAM è 73,7 mmHg in normovolemia e 33,7 mmHg in ipovolemia con riserva compensatoria ridotta. Le PAM prima del bolo sono rispettivamente 89,0 e 55,0 mmHg. Nel caso normovolemico con etomidato, a 45 s la PAM è 86,7 mmHg, la VA è 0,7 L/min e l'analgesia è assente. |
| Ketamina e substrato | Tra 19,5 e 45 s la PAM passa da 89,0 a 97,7 mmHg con riserva conservata e da 30,7 a 21,7 mmHg con ipovolemia, contrattilità e riserva ridotte. |
| Curarizzazione a coscienza conservata | A 90 s il paziente con rocuronio è vigile, senza sedazione né analgesia, con drive 14/min, forza residua 0% e VA zero. Con la ventilazione meccanica a 135 s la VA raggiunge 4,9 L/min mentre la forza resta a zero. |
| RSI con e senza preossigenazione | Le due prove ricevono gli stessi comandi di induzione, blocco e successiva ventilazione. Con FiO₂ 1 prima dell'induzione la SaO₂ a 234,5 s è 100%, rispetto al 76,4% in aria ambiente. La PaCO₂ è 48,5 mmHg in entrambe. A 250 s il pallone rende misurabile l'EtCO₂ a 42,8 mmHg, con VA 3,7 L/min. A 280 s la ventilazione meccanica porta la VA a 4,9 L/min. |
| Apnea e ventilazione manuale | Con succinilcolina l'EtCO₂ è assente a 94,5 s. Con il pallone è 42,3 mmHg a 115 s, con PaCO₂ a 45,4 mmHg e forza ancora a zero. Dopo la sospensione del pallone, a 205 s la VA è nuovamente zero. |
| Sedazione continua e recupero | L'infusione di propofol porta l'indice al 37% al momento dello stop a 280 s. A 380 s rimane al 26%, con sedazione residua. A 700 s il paziente è vigile con indice al 5% e VA a 4,0 L/min. |
| Antagonismo oppioide | Tra 99,5 e 123 s il naloxone riduce l'analgesia dal 79% al 14% e il drive risale da 0,3 a 7,9/min. Rimangono sedazione da midazolam e ipoventilazione. A 1080 s l'analgesia risale al 31%, coerente con effetto oppioide residuo quando l'antagonismo si riduce. |
| Antagonismo del rocuronio | Con sugammadex la forza sale dallo 0% al 33% tra 89,5 e 130 s, con sedazione residua del 65%. In questa prova la ventilazione spontanea resta insufficiente. |
| Arresto, RCP, ROSC e ritorno al convenzionale | In assenza di flusso il DO₂ è zero con SaO₂ conservata. Il DO₂ risale a 421 mL/min in RCP e a 932 mL/min a 160 s dopo ROSC. La transizione a 175 s conserva integralmente i compartimenti metabolici, il tempo metabolico, il registro e le riserve farmacologiche rispetto allo stato immediatamente prima del comando. |
| EGA prima e dopo l'induzione | I campioni di t = 20 s e t = 80 s diventano disponibili a t = 35 s e t = 95 s. L'EGA dopo induzione conserva PaCO₂ 46,3 mmHg, PaO₂ 63,1 mmHg e pH 7,348, registrati prima del pallone. Al momento del risultato, la PaCO₂ corrente è già 44,9 mmHg. Lo script confronta gli snapshot e i risultati originali con quelli pubblicabili e finali. |

La prova midazolam–fentanil riproduce qualitativamente una depressione respiratoria maggiore osservata nell'associazione. La scheda della ketamina descrive risposte emodinamiche dipendenti dalla riserva catecolaminergica. Naloxone e sugammadex agiscono su bersagli distinti nel modello, con reversibilità parziale nelle condizioni di prova. Il rapporto tra indice e comportamento osservabile, le intensità, i tempi di comparsa e recupero e i valori dei gas rimangono risultati sperimentali del simulatore. [Bailey et al., 1990](https://pubmed.ncbi.nlm.nih.gov/2122773/) · [Scheda ketamina](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=58487c78-a641-4278-acc0-343596ee8683) · [Scheda naloxone](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8959171f-eda6-158c-e053-2995a90a36b2) · [Scheda sugammadex](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=eb84def8-933b-4eba-b81f-30d40b1e3d8d)

## Limiti

La preossigenazione dipende dalle riserve gassose e dalle impostazioni respiratorie del caso. La fisiologia dell'induzione e dei recuperi varia quando cambiano compliance, shunt, pervietà, perfusione, farmaci o ventilazione erogata. Le categorie di coscienza sono descrittive e l'indice di forza rappresenta un proxy ventilatorio, senza conversioni in GCS, scale di sedazione o train-of-four. Il motore attuale tratta la pervietà con un controllo esplicito, non simula autonomamente difficoltà di intubazione, aspirazione o risposta a stimoli procedurali complessi e mantiene l'efficacia meccanica del ventilatore indipendente dalla funzione muscolare. Gli effetti specifici rinviati, tra cui asse surrenalico dell'etomidato, rigidità da oppioidi ed elettroliti durante succinilcolina, sono elencati con i profili. [PHARMACOLOGY.md](PHARMACOLOGY.md#sedazione-analgesia-e-blocco-neuromuscolare-2241-dev) · [Revisione metabolica prolungata](REVIEW-METABOLISM-2.24.1.md)

## Traiettorie e risultati

<!-- BEGIN GENERATED -->
| Traiettoria | t (s) | Coscienza | Sed. / Analg. (%) | Drive / Forza (/min · %) | Fonte / VA (L/min) | FC / PAM (bpm · mmHg) | SaO₂ (%) | PaCO₂ / EtCO₂ (mmHg) |
| --- | ---: | --- | ---: | ---: | --- | ---: | ---: | ---: |
| Sedazione singola | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Sedazione singola | 20 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 75 / 89 | 96,5 | 39,9 / 36,6 |
| Sedazione singola | 45 | sedato | 57 / 0 | 10,1 / 100 | spontanea / 2,5 | 77 / 85,7 | 96 | 41,2 / 37,7 |
| Sedazione singola | 95 | non responsivo | 66 / 0 | 9,4 / 100 | spontanea / 2,1 | 78 / 85,7 | 94,2 | 43,5 / 40,1 |
| Sedazione singola | 120 | non responsivo | 65 / 0 | 9,5 / 100 | spontanea / 2,1 | 78 / 85,7 | 93 | 44,2 / 40,8 |
| Sedazione singola | 260 | sedato | 62 / 0 | 9,7 / 100 | spontanea / 2,4 | 78 / 85,7 | 89,7 | 47,2 / 43,8 |
| Sedazione ripetuta | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Sedazione ripetuta | 45 | sedato | 57 / 0 | 10,1 / 100 | spontanea / 2,5 | 77 / 85,7 | 96 | 41,2 / 37,7 |
| Sedazione ripetuta | 94,5 | non responsivo | 66 / 0 | 9,4 / 100 | spontanea / 2,1 | 78 / 85,7 | 94,2 | 43,4 / 40 |
| Sedazione ripetuta | 120 | non responsivo | 80 / 0 | 8,5 / 100 | spontanea / 1,7 | 78 / 84,7 | 92,9 | 44,4 / 40,9 |
| Sedazione ripetuta | 260 | non responsivo | 81 / 0 | 8,4 / 100 | spontanea / 1,7 | 78 / 84,7 | 79,7 | 49,3 / 45,9 |
| Sedativo associato a oppioide | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Sedativo associato a oppioide | 45 | sedato | 64 / 73 | 1,6 / 100 | apnea / 0 | 71 / 82 | 95,6 | 43,4 / — |
| Sedativo associato a oppioide | 95 | non responsivo | 72 / 79 | 0,3 / 100 | apnea / 0 | 71 / 81 | 83,4 | 47,7 / — |
| Sedativo associato a oppioide | 260 | non responsivo | 68 / 75 | 1,1 / 100 | apnea / 0 | 71 / 82 | 6,7 | 56,4 / — |
| Induzione normovolemica | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Induzione normovolemica | 19,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 75 / 89 | 96,5 | 39,9 / 36,6 |
| Induzione normovolemica | 30 | non responsivo | 100 / 0 | 0,9 / 100 | apnea / 0 | 78 / 73,3 | 96,2 | 41,7 / — |
| Induzione normovolemica | 45 | non responsivo | 100 / 0 | 0 / 100 | apnea / 0 | 79 / 73,7 | 95,4 | 44,1 / — |
| Induzione normovolemica | 90 | non responsivo | 100 / 0 | 0,3 / 100 | apnea / 0 | 79 / 74,7 | 84,8 | 47,7 / — |
| Induzione normovolemica | 160 | non responsivo | 99 / 0 | 1,6 / 100 | apnea / 0 | 78 / 76 | 37,1 | 52,2 / — |
| Induzione ipovolemica | 0 | — | — | — | — / — | 75 / 42,7 | 97 | 40 / 36 |
| Induzione ipovolemica | 19,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 83 / 55 | 96,2 | 38,1 / 28,4 |
| Induzione ipovolemica | 30 | non responsivo | 95 / 0 | 2,1 / 100 | spontanea / 0,1 | 78 / 37 | 95,8 | 39,2 / 24,8 |
| Induzione ipovolemica | 45 | non responsivo | 100 / 0 | 0 / 100 | apnea / 0 | 78 / 33,7 | 94,9 | 41,4 / — |
| Induzione ipovolemica | 90 | non responsivo | 100 / 0 | 0 / 100 | apnea / 0 | 78 / 33,7 | 87,9 | 45,9 / — |
| Induzione ipovolemica | 160 | non responsivo | 100 / 0 | 0,5 / 100 | apnea / 0 | 78 / 34,7 | 53,7 | 50,5 / — |
| Riserva respiratoria ridotta | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Riserva respiratoria ridotta | 19,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 3,4 | 75 / 88,7 | 94,2 | 40,7 / 37,4 |
| Riserva respiratoria ridotta | 45 | sedato | 64 / 73 | 0 / 100 | apnea / 0 | 72 / 80,7 | 91,3 | 44,3 / — |
| Riserva respiratoria ridotta | 95 | non responsivo | 72 / 79 | 0 / 100 | apnea / 0 | 72 / 80,3 | 79,8 | 48,2 / — |
| Riserva respiratoria ridotta | 160 | non responsivo | 71 / 78 | 0 / 100 | apnea / 0 | 72 / 80,3 | 36,9 | 52,4 / — |
| Curarizzazione senza sedazione | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Curarizzazione senza sedazione | 30 | vigile | 0 / 0 | 14 / 9 | apnea / 0 | 75 / 87,7 | 96,3 | 41,6 / — |
| Curarizzazione senza sedazione | 60 | vigile | 0 / 0 | 14 / 0 | apnea / 0 | 76 / 87,7 | 93,9 | 45,5 / — |
| Curarizzazione senza sedazione | 90 | vigile | 0 / 0 | 14 / 0 | apnea / 0 | 76 / 87,7 | 85,5 | 47,7 / — |
| Curarizzazione senza sedazione | 114,5 | vigile | 0 / 0 | 14 / 0 | apnea / 0 | 76 / 87,7 | 71,3 | 49,3 / — |
| Curarizzazione senza sedazione | 135 | vigile | 0 / 0 | 14 / 0 | meccanica / 4,9 | 78 / 85,3 | 81,3 | 45,1 / 42,1 |
| Curarizzazione senza sedazione | 210 | vigile | 0 / 0 | 14 / 0 | meccanica / 4,9 | 78 / 85,3 | 98,6 | 42,9 / 39,6 |
| RSI senza preossigenazione | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| RSI senza preossigenazione | 149,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 75 / 89 | 96 | 39,7 / 36,4 |
| RSI senza preossigenazione | 160 | non responsivo | 100 / 0 | 0,9 / 100 | apnea / 0 | 78 / 73,3 | 95,8 | 41,5 / — |
| RSI senza preossigenazione | 180 | non responsivo | 100 / 0 | 0 / 2 | apnea / 0 | 79 / 73,7 | 94,7 | 44,4 / — |
| RSI senza preossigenazione | 215 | non responsivo | 100 / 0 | 0,2 / 0 | apnea / 0 | 79 / 74,7 | 86,7 | 47,2 / — |
| RSI senza preossigenazione | 234,5 | non responsivo | 100 / 0 | 0,6 / 0 | apnea / 0 | 79 / 74,7 | 76,4 | 48,5 / — |
| RSI senza preossigenazione | 250 | non responsivo | 100 / 0 | 0,9 / 0 | manuale / 3,7 | 79 / 74,3 | 80,5 | 46,1 / 42,8 |
| RSI senza preossigenazione | 280 | non responsivo | 100 / 0 | 1,4 / 0 | meccanica / 4,9 | 80 / 73,7 | 91,5 | 44,2 / 41,1 |
| RSI senza preossigenazione | 360 | non responsivo | 88 / 0 | 3 / 0 | meccanica / 4,9 | 80 / 75,7 | 99,3 | 42,3 / 39,1 |
| RSI con preossigenazione | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| RSI con preossigenazione | 149,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 75 / 89 | 100 | 39,7 / 36,4 |
| RSI con preossigenazione | 160 | non responsivo | 100 / 0 | 0,9 / 100 | apnea / 0 | 78 / 73,3 | 100 | 41,5 / — |
| RSI con preossigenazione | 180 | non responsivo | 100 / 0 | 0 / 2 | apnea / 0 | 79 / 73,7 | 100 | 44,4 / — |
| RSI con preossigenazione | 215 | non responsivo | 100 / 0 | 0,2 / 0 | apnea / 0 | 79 / 74,7 | 100 | 47,2 / — |
| RSI con preossigenazione | 234,5 | non responsivo | 100 / 0 | 0,6 / 0 | apnea / 0 | 79 / 74,7 | 100 | 48,5 / — |
| RSI con preossigenazione | 250 | non responsivo | 100 / 0 | 0,9 / 0 | manuale / 3,7 | 79 / 74,3 | 100 | 46,1 / 42,8 |
| RSI con preossigenazione | 280 | non responsivo | 100 / 0 | 1,4 / 0 | meccanica / 4,9 | 80 / 73,7 | 99,9 | 44,2 / 41,1 |
| RSI con preossigenazione | 360 | non responsivo | 88 / 0 | 3 / 0 | meccanica / 4,9 | 80 / 75,7 | 99,8 | 42,3 / 39,1 |
| Apnea e ventilazione manuale | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Apnea e ventilazione manuale | 40 | vigile | 0 / 0 | 14 / 0 | apnea / 0 | 76 / 87,7 | 95,7 | 43,6 / — |
| Apnea e ventilazione manuale | 94,5 | vigile | 0 / 0 | 14 / 0 | apnea / 0 | 76 / 87,7 | 82,5 | 48,1 / — |
| Apnea e ventilazione manuale | 115 | vigile | 0 / 0 | 14 / 0 | manuale / 3,7 | 76 / 87 | 86,4 | 45,4 / 42,3 |
| Apnea e ventilazione manuale | 179,5 | vigile | 0 / 0 | 14 / 0 | manuale / 3,7 | 76 / 87 | 96,9 | 44,6 / 41,3 |
| Apnea e ventilazione manuale | 205 | vigile | 0 / 0 | 14 / 0 | apnea / 0 | 76 / 87,7 | 97,8 | 49,2 / — |
| Apnea e ventilazione manuale | 340 | vigile | 0 / 0 | 14 / 31 | apnea / 0 | 76 / 88,3 | 93 | 58,5 / — |
| Sedazione continua e recupero | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Sedazione continua e recupero | 60 | vigile | 9 / 0 | 12,8 / 100 | spontanea / 3,9 | 75 / 87,7 | 96 | 40,2 / 36,9 |
| Sedazione continua e recupero | 180 | sedato | 29 / 0 | 10,3 / 100 | spontanea / 2,5 | 76 / 85 | 94,2 | 43,2 / 39,8 |
| Sedazione continua e recupero | 280 | sedato | 37 / 0 | 9,4 / 100 | spontanea / 2,1 | 76 / 84 | 91,4 | 46 / 42,6 |
| Sedazione continua e recupero | 380 | sedato | 26 / 0 | 10,8 / 100 | spontanea / 2,9 | 76 / 85,7 | 90,1 | 47,4 / 44,1 |
| Sedazione continua e recupero | 700 | vigile | 5 / 0 | 13,3 / 100 | spontanea / 4 | 75 / 88 | 95,3 | 46,8 / 43,5 |
| Antagonismo oppioide selettivo | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Antagonismo oppioide selettivo | 80 | non responsivo | 72 / 79 | 0,3 / 100 | apnea / 0 | 71 / 81 | 89,6 | 46,7 / — |
| Antagonismo oppioide selettivo | 99,5 | non responsivo | 72 / 79 | 0,3 / 100 | apnea / 0 | 71 / 81 | 81 | 48 / — |
| Antagonismo oppioide selettivo | 123 | non responsivo | 66 / 14 | 7,9 / 100 | spontanea / 1,6 | 77 / 84,7 | 72,6 | 47,9 / 44,5 |
| Antagonismo oppioide selettivo | 240 | sedato | 64 / 16 | 7,9 / 100 | spontanea / 1,6 | 76 / 85 | 62 | 51,4 / 48 |
| Antagonismo oppioide selettivo | 480 | sedato | 58 / 21 | 7,7 / 100 | spontanea / 1,6 | 76 / 85 | 46,7 | 58,6 / 55,2 |
| Antagonismo oppioide selettivo | 780 | sedato | 51 / 27 | 7,6 / 100 | spontanea / 1,6 | 75 / 85 | 38,9 | 66,3 / 62,9 |
| Antagonismo oppioide selettivo | 1080 | sedato | 44 / 31 | 7,7 / 100 | spontanea / 1,6 | 74 / 85 | 39,3 | 72,3 / 69 |
| Antagonismo del rocuronio | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Antagonismo del rocuronio | 75 | non responsivo | 65 / 0 | 9,5 / 0 | apnea / 0 | 78 / 84,3 | 90,9 | 46,7 / — |
| Antagonismo del rocuronio | 89,5 | non responsivo | 66 / 0 | 9,4 / 0 | apnea / 0 | 78 / 84,3 | 85,6 | 47,7 / — |
| Antagonismo del rocuronio | 107 | non responsivo | 66 / 0 | 9,4 / 19 | apnea / 0 | 78 / 84,3 | 76 | 48,8 / — |
| Antagonismo del rocuronio | 130 | non responsivo | 65 / 0 | 9,5 / 33 | apnea / 0 | 78 / 85,3 | 60,1 | 50,3 / — |
| Antagonismo del rocuronio | 240 | sedato | 62 / 0 | 9,7 / 39 | spontanea / 0,1 | 78 / 85,3 | 8,6 | 56 / 46,6 |
| Ketamina con riserva conservata | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Ketamina con riserva conservata | 19,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 75 / 89 | 96,5 | 39,9 / 36,6 |
| Ketamina con riserva conservata | 45 | non responsivo | 90 / 77 | 11,3 / 100 | spontanea / 3 | 85 / 97,7 | 96,1 | 41,2 / 37,8 |
| Ketamina con riserva conservata | 95 | non responsivo | 89 / 76 | 11,4 / 100 | spontanea / 3 | 85 / 97,3 | 95,1 | 42,4 / 39 |
| Ketamina con riserva conservata | 210 | non responsivo | 80 / 69 | 11,6 / 100 | spontanea / 3,3 | 84 / 96,7 | 94,3 | 43,6 / 40,3 |
| Ketamina con riserva compromessa | 0 | — | — | — | — / — | 75 / 25,7 | 97 | 40 / 36 |
| Ketamina con riserva compromessa | 19,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 82 / 30,7 | 96,3 | 36,6 / 14,9 |
| Ketamina con riserva compromessa | 45 | non responsivo | 76 / 65 | 11,7 / 100 | spontanea / 3,3 | 79 / 21,7 | 95,8 | 34,4 / 10 |
| Ketamina con riserva compromessa | 95 | non responsivo | 90 / 77 | 11,3 / 100 | spontanea / 3 | 79 / 20,3 | 95,3 | 32,7 / 8,6 |
| Ketamina con riserva compromessa | 210 | non responsivo | 89 / 76 | 11,4 / 100 | spontanea / 3 | 79 / 20,7 | 94,6 | 32,2 / 8,4 |
| Induzione con etomidato | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Induzione con etomidato | 19,5 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 75 / 89 | 96,5 | 39,9 / 36,6 |
| Induzione con etomidato | 30 | non responsivo | 94 / 0 | 6,3 / 100 | spontanea / 1 | 77 / 86,7 | 96,3 | 41,2 / 37,4 |
| Induzione con etomidato | 45 | non responsivo | 100 / 0 | 5,3 / 100 | spontanea / 0,7 | 77 / 86,7 | 95,6 | 43,2 / 39,6 |
| Induzione con etomidato | 95 | non responsivo | 98 / 0 | 6 / 100 | spontanea / 0,9 | 77 / 86,7 | 87,7 | 46,2 / 42,8 |
| Induzione con etomidato | 210 | non responsivo | 70 / 0 | 8,3 / 100 | spontanea / 1,7 | 76 / 87,7 | 64,5 | 50 / 46,6 |
| Continuità arresto, RCP e ROSC | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| Continuità arresto, RCP e ROSC | 44,5 | sedato | 56 / 0 | 10,1 / 100 | meccanica / 7,7 | 79 / 83,3 | 99,2 | 35,4 / 32,2 |
| Continuità arresto, RCP e ROSC | 45 | arresto | 56 / 0 | 0 / 100 | meccanica / 4,9 | 55 / 0 | 99,2 | 35,4 / — |
| Continuità arresto, RCP e ROSC | 74,5 | arresto | 65 / 0 | 0 / 100 | meccanica / 4,9 | 55 / 0 | 99,2 | 35,4 / — |
| Continuità arresto, RCP e ROSC | 90 | arresto | 66 / 0 | 0 / 100 | meccanica / 4,9 | 55 / 53,7 | 99,2 | 34,3 / 20,7 |
| Continuità arresto, RCP e ROSC | 129,5 | arresto | 66 / 0 | 0 / 100 | meccanica / 4,9 | 55 / 53,7 | 99,3 | 33,8 / 20,7 |
| Continuità arresto, RCP e ROSC | 130 | non responsivo | 66 / 0 | 9,4 / 100 | meccanica / 7,6 | 80 / 20 | 99,3 | 33,8 / 20,7 |
| Continuità arresto, RCP e ROSC | 160 | non responsivo | 66 / 0 | 9,4 / 100 | meccanica / 7,6 | 80 / 86,3 | 99,6 | 34,7 / 31,2 |
| Continuità arresto, RCP e ROSC | 175 | non responsivo | 65 / 0 | 9,5 / 100 | meccanica / 7,6 | 80 / 88,7 | 99,7 | 35 / 31,7 |
| Continuità arresto, RCP e ROSC | 182 | non responsivo | 65 / 0 | 9,5 / 100 | meccanica / 7,6 | 79 / 82,7 | 99,7 | 34,9 / 31,7 |
| EGA prima e dopo induzione | 0 | — | — | — | — / — | 75 / 89 | 97 | 40 / 36 |
| EGA prima e dopo induzione | 20 | vigile | 0 / 0 | 14 / 100 | spontanea / 4,4 | 75 / 89 | 96,5 | 39,9 / 36,6 |
| EGA prima e dopo induzione | 35 | non responsivo | 80 / 0 | 4 / 100 | spontanea / 0,4 | 76 / 71,7 | 96,2 | 40,6 / 36,9 |
| EGA prima e dopo induzione | 70 | non responsivo | 100 / 0 | 0 / 100 | apnea / 0 | 79 / 73,7 | 93,7 | 45,5 / — |
| EGA prima e dopo induzione | 80 | non responsivo | 100 / 0 | 0 / 100 | apnea / 0 | 79 / 74,3 | 91,8 | 46,3 / — |
| EGA prima e dopo induzione | 95 | non responsivo | 100 / 0 | 0,2 / 100 | manuale / 3,7 | 79 / 74 | 90,4 | 44,9 / 40,5 |
| EGA prima e dopo induzione | 100 | non responsivo | 100 / 0 | 0,3 / 100 | manuale / 3,7 | 79 / 74,3 | 91,1 | 44,4 / 41,1 |
| EGA prima e dopo induzione | 150 | non responsivo | 100 / 0 | 1,2 / 100 | manuale / 3,7 | 79 / 75,3 | 96,7 | 43,4 / 40,1 |

| t (s) | Fase | Perfusione (L/min) | DO₂ (mL/min) | Riserva polmonare O₂ (mL STPD) |
| ---: | --- | ---: | ---: | ---: |
| 0 | Convenzionale | 5,25 | 902 | 293 |
| 44,5 | Convenzionale | 4,89 | 865 | 796 |
| 45 | No-flow | 0 | 0 | 797 |
| 74,5 | No-flow | 0 | 0 | 880 |
| 90 | RCP | 2,37 | 421 | 854 |
| 129,5 | RCP | 2,37 | 421 | 818 |
| 130 | ROSC | 1,12 | 199 | 818 |
| 160 | ROSC | 5,2 | 932 | 841 |
| 175 | Convenzionale | 5,31 | 955 | 844 |
| 182 | Convenzionale | 4,96 | 892 | 845 |

| EGA | Prelievo (s) | Disponibile (s) | PaCO₂ (mmHg) | PaO₂ (mmHg) | pH |
| --- | ---: | ---: | ---: | ---: | ---: |
| Prima | 20 | 35 | 39,9 | 85,6 | 7,399 |
| Dopo | 80 | 95 | 46,3 | 63,1 | 7,348 |
<!-- END GENERATED -->
