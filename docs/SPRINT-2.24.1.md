# SIMTACT Medical 2.24.1-dev · Sedation, Analgesia & RSI

La baseline è la 2.24-dev `5495d94`, pubblicata sul Worker DEV e verificata nel commit `7c8dfc7`. Lo sprint mantiene un'unica autorità fisiologica e usa dati sintetici per tutte le prove.

## Incrementi

1. Verifica metabolica fino a 30 minuti per shock ipovolemico e cardiogeno, arresto, RCP, ROSC, stimolazione adrenergica, ridotta clearance e condizioni iniziali patologiche. Il dossier segue produzione, accumulo, trasferimento e clearance del lattato con campioni a 5, 10, 20 e 30 minuti. Le traiettorie quantificano la risposta contenuta di lattato e BE con i coefficienti della 2.24. [Dossier metabolico](REVIEW-METABOLISM-2.24.1.md)
2. Nove profili nello stesso registro PK/PD per propofol, midazolam, ketamina, etomidate, fentanyl, rocuronio, succinilcolina, naloxone e sugammadex. Gli antagonisti agiscono sui rispettivi bersagli. Il profilo della ketamina combina una componente depressiva a una risposta simpatica limitata dalla riserva e dal substrato. [Coefficienti, fonti e limiti](PHARMACOLOGY.md#sedazione-analgesia-e-blocco-neuromuscolare-2241-dev)
3. La sessione conserva indici distinti per sedazione, analgesia, stimolo doloroso, drive centrale e forza muscolare. Il bilancio di O₂ e CO₂ usa la ventilazione alveolare effettiva, la pervietà e il flusso polmonare. La sacca usa la meccanica esistente. RCP e ROSC conservano i compartimenti e il registro terapeutico. [Integrazione respiratoria](CARDIOPULMONARY.md#respiratory-support-and-rsi-2241-dev)
4. Il pannello Terapie mantiene il modulo di somministrazione, mostra una sintesi dello stato neurologico e respiratorio e offre due azioni rapide per ossigeno e ventilazione manuale. Riserva respiratoria, dolore e ostruzione sono espandibili. Di norma il primo nuovo farmaco attiva la fisiologia integrata a partire dai vitali correnti del paziente adulto libero, quando rappresentabili. L'insegnante conserva il passaggio immediato al controllo manuale. Gli scenari già scritti mantengono le proprie fasi e gli EGA associati. [Progettazione dell'interfaccia](DESIGN.md#progressive-disclosure)

## Verifiche

- `node --test --test-isolation=none tests/*.test.mjs` ha superato 175 test. Anche `node --test tests/*.test.mjs` ha superato tutti i 19 file.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato la suite Miniflare/WebSocket. Le nuove prove coprono comandi non autorizzati o malformati, isolamento tra tenant e sessioni, sincronizzazione con due regie, ventilatore collegato prima dell'induzione, riconnessione, override e riservatezza dello stato neurologico.
- In Chromium 158, su una build candidata del Worker locale, sono state verificate due regie con monitor ICU e ventilatore T1. La prova copre configurazione dell'ossigeno, paralisi con coscienza conservata, sacca e precedenza del ventilatore, induzione e antagonismo selettivo, EGA prima e dopo l'induzione, riconnessione e override. La matrice ha coperto IT a 360 px, DE a 390 px, FR a 768 px ed EN a 1440 px, senza errori JavaScript, di console o HTTP nella prova completata. I dispositivi mobili sono emulati.
- Sul commit finale `4821f41`, Chromium 158.0.8127.0 ha ripetuto a 360 e 390 px la prova con due regie, monitor ICU e ventilatore T1. Verificati le unità proposte per etomidato e fentanyl, l'interruzione improvvisa del T1 con ritorno alla sacca e clock conservato, e la chiusura della regia proprietaria con pausa e successiva ripresa senza perdita delle terapie. La ripetizione si è conclusa senza errori di browser, HTTP o runtime WebSocket.
- I dossier riproducono 18 traiettorie RSI (`node scripts/review-rsi.mjs --check`), 10 metaboliche prolungate (`node scripts/review-metabolism-rsi.mjs --check`), 19 metaboliche della 2.24 (`node scripts/review-metabolism.mjs --check`) e 15 cardiopolmonari della 2.23 (`node scripts/review-cardiopulmonary.mjs --check`). Le tabelle del dossier farmacologico 2.22 si rigenerano senza differenze e tutti i 2.400 campioni neutri coincidono con la baseline 2.21.1.
- `git diff --check`, controllo di sintassi JavaScript e verifica di pacchettizzazione con `npx wrangler deploy --config wrangler.dev.jsonc --dry-run` superati. Il Worker di sviluppo usa i binding `SESSION`, `LIBRARY` e `ASSETS`.

## Dossier e limiti

Il dossier RSI include 18 traiettorie riproducibili, fra cui sedazione ripetuta e continua, le due antagonizzazioni, curarizzazione con coscienza conservata, induzione in normovolemia e ipovolemia, preossigenazione, ventilazione dopo apnea, arresto e due EGA attorno all'induzione. I risultati servono alla revisione didattica. [Dossier RSI](REVIEW-RSI-2.24.1.md)

Gli indici neurologici sono sperimentali e la descrizione di coscienza è qualitativa. La sacca ha una pressione e una frequenza simulate fisse. Il dolore è un ingresso esplicito, la risposta chemoreflessa e gli eventi avversi specifici di alcuni farmaci richiedono ulteriori modelli. Le impostazioni metaboliche patologiche sono disponibili per il paziente adulto libero, mentre gli EGA degli scenari già scritti usano i reperti delle rispettive fasi.

## Rilascio DEV · 2026-12-05

Il commit applicativo `4821f41` è sul branch `simtact/physiology-command-center`. Il comando `npx wrangler deploy --config wrangler.dev.jsonc` ha pubblicato `simtact-dev` con ID Cloudflare `d699d5bf-d6b1-4de6-b49a-1a8c2278be1c` e i soli binding `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Dopo il rilascio, l'HTML e i cinque asset CSS e JavaScript modificati coincidevano byte per byte con il commit. In una nuova sessione sintetica, due regie hanno condiviso il clock e osservato la paralisi con coscienza conservata, l'apnea e la ripresa della ventilazione con la sacca. Il monitor ha ricevuto i vitali previsti per il proprio ruolo. La chiusura della regia proprietaria ha sospeso il clock.
