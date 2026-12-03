# SIMTACT Medical 2.22.1-dev · Patient State Continuity

## Segnalazione e riproduzione

Claude ha osservato che l'attivazione della compensazione riporta la frequenza manuale da 50 a 75 bpm. Sulla 2.22-dev la riproduzione del percorso server con FC 50 e PA 125/78 restituisce subito FC 75 e PA 117/75. La nuova traiettoria partiva dai driver nominali del modello anche senza un profilo configurato. La PAM di riferimento era già indipendente a 89 mmHg.

## Decisioni

- La nuova attivazione usa FC, PAS e PAD dell'ultima revisione confermata nel Durable Object. Il primo campione proiettato deve riprodurre tutti e tre i valori. Il setpoint nominale e il modello di risposta restano quelli della 2.22. La regia mantiene la scelta esplicita di passare al controllo manuale.
- L'inversione riusa le equazioni emodinamiche. Un singolo terzetto di vitali ammette più stati interni. La soluzione è una ricostruzione plausibile per il simulatore. I dati del monitor e la sua interpolazione restano separati. [Ipotesi del modello](PHYSIOLOGY.md#patient-state-continuity-2221-dev)
- Il profilo indica quali campi l'istruttore ha impostato. Il motore conserva le riserve e rispetta i dati avanzati che vincolano la ricostruzione. Una frequenza intrinseca configurata può restare come obiettivo successivo mentre il valore iniziale coincide con quello corrente. I profili salvati precedenti conservano la compatibilità.
- La farmacologia già presente entra nella ricerca del punto iniziale attraverso gli stessi effettori della traiettoria successiva. Le prescrizioni simulate, l'esposizione e le infusioni mantenute continuano sul clock esistente. La perdita del proprietario sospende l'avanzamento e il rientro legge lo stato autorevole.
- Dal pannello Terapie, un nuovo bolo o una nuova infusione può attivare contestualmente l'emodinamica in un adulto libero eleggibile. Presa del clock, primo campione e registrazione della somministrazione sono un'unica operazione server. Un input non valido o uno stato incompatibile lascia alla regia il controllo del paziente. Gli altri percorsi manuali e gli scenari a fasi conservano la propria precedenza.
- Fra due avvii concomitanti il primo comando accettato acquisisce il clock. L'altra regia adotta il nuovo stato e può inviare un comando con il run corrente. Una ritrasmissione con lo stesso ID riceve conferma senza una seconda dose.
- Riserve e parametri specialistici restano in sezioni espandibili. L'applicazione statica dei parametri calcolati rimane un'azione esplicita. Il percorso standard dal pannello Terapie richiede soltanto i dati della somministrazione.

## Verifiche

| Quadro in Chromium | Prima dell'attivazione, FC e PA | Primo campione fisiologico, FC e PA |
| --- | --- | --- |
| Bradicardia segnalata | 50 bpm, 125/78 mmHg | 50 bpm, 125/78 mmHg |
| Tachicardia sinusale | 150 bpm, 135/78 mmHg | 150 bpm, 135/78 mmHg |
| Ipotensione | 90 bpm, 78/47 mmHg | 90 bpm, 78/47 mmHg |
| Ipertensione | 95 bpm, 178/102 mmHg | 95 bpm, 178/102 mmHg |
| Prima atropina con avvio contestuale | 50 bpm, 117/75 mmHg | 50 bpm, 117/75 mmHg |

- La baseline 2.22-dev ha superato 103 test. La 2.22.1-dev ha superato 112 test con `node --test --test-isolation=none tests/*.test.mjs`, e tutti gli undici file con `node --test tests/*.test.mjs`. Sono state riprodotte, riga per riga, le tabelle farmacologiche della 2.22. I 2.400 campioni neutri del confronto storico coincidono esattamente.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato l'integrazione WebSocket del Worker in Miniflare con D1 esclusivamente sintetico. Coperti ruoli, tenant, registro riservato, fit rifiutato, comandi concorrenti, ID duplicati, disconnessione e run scaduto.
- La prova Chromium con due regie e un monitor ICU ha acquisito il primo messaggio autorevole. Verificati la volemia configurata, l'avvio da atropina con effetto successivo, l'infusione concomitante, la ripresa dopo riconnessione, l'override manuale e il riavvio a nuovi vitali con terapia residua. Un primo comando valido a 230 bpm ha lasciato intatti i vitali, senza acquisire il clock o registrare la dose.
- Otto prove responsive Chromium hanno coperto IT/DE/FR/EN a 360 × 800, oltre a 390 × 844, 768 × 1024, 1440 × 900 e 667 × 375 in orizzontale. In tutte, atropina ha avviato la simulazione a 50 bpm e 118/78 con ostruzione configurata a 8,5%. Verificati rifiuto a 240 bpm, sezioni avanzate chiuse, accessibilità del controllo manuale, focus, assenza di overflow e di errori JavaScript. Screenshot mobile e desktop acquisiti.
- Sintassi e `git diff --check` superati. Il dry-run ha usato `wrangler.dev.jsonc` e ha riportato esclusivamente `ASSETS`, `SESSION` e `LIBRARY`.

## Pubblicazione DEV · 2026-12-03

Il commit dedicato a Progressive Disclosure è `6fa9f3f`. Il codice 2.22.1-dev è nel commit `37a1795`, pubblicato sul branch `simtact/physiology-command-center` e distribuito con `npx wrangler deploy --config wrangler.dev.jsonc`. Versione Cloudflare `841a6af7-0b9b-4169-9258-d062c1a56487`, con soli binding `SESSION`, `LIBRARY` e `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

La prima lettura subito dopo il deploy ha restituito la copia precedente di `physiology-core.js`. Al secondo controllo, tutti e quattro gli asset aggiornati coincidevano byte per byte con il commit. `/api/me` ha confermato il DEV standalone e `/api/media` ha restituito 404. Una sessione sintetica ha confermato l'avvio con atropina da 50 bpm e 117/75 mmHg, riferimento 89 mmHg, un solo proprietario e una sola dose dopo ritrasmissione. Verificati anche la successiva evoluzione della FC e il ritorno al controllo manuale. Il rilascio è circoscritto al Worker DEV.

## Limiti

Il motore convenzionale resta limitato all'adulto libero in ritmo sinusale con polso e senza ventilazione attiva o applicata. Il fitting usa il dominio esistente, con FC 30–200 bpm, PAS fino a 260 mmHg e PAD fino a 180 mmHg. Sono limiti del simulatore. I parametri ricostruiti dipendono dalle assunzioni del modello e dalla sua rappresentazione della pressione. Un rifiuto può indicare che i vitali e i vincoli configurati non hanno una rappresentazione comune. Se una traiettoria storica v1 sospesa non può riprendere dallo stesso campione dopo una modifica alla terapia, resta sospesa e la regia conserva il controllo manuale. Un display partecipante che sta ancora interpolando una modifica precedente adotta lo stato canonico al passaggio di controllo. Safari, Firefox e dispositivi fisici restano da verificare.
