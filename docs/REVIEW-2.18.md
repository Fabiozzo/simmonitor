# Revisione della baseline 2.18-dev

La revisione indipendente di Claude integra lo step 0 dello sprint 2.19. Il confronto è partito da `5614e2d` (2.18-dev). Le correzioni sono state integrate in un commit successivo alla prima implementazione locale 2.19-dev e fanno parte della stessa versione DEV.

## Versioni e anteprima

- Il confronto precedente convertiva `19-dev` in un numero non valido e lo trattava come zero. Ora confronta prima le componenti numeriche, considera equivalenti gli zeri finali omessi e, a parità di numero, ordina `-dev` prima della release finale. Una stringa malformata lascia invariato il banner. La regressione esercita anche l'avviso effettivo della schermata iniziale.
- L’anteprima locale traduce i comandi, lo stato della connessione e le abbreviazioni cliniche in IT/DE/FR/EN. SpO₂, CO₂, EtCO₂ e le unità fisiche mantengono le stesse notazioni. Il dialogo ingrandito è identificato dal titolo localizzato.

## Riscontro sui ventilatori

I manuali sono stati consultati nelle edizioni ufficiali del produttore indicate nell'indice. I risultati si riferiscono al simulatore e ai profili implementati nel progetto.

- **Trasporto.** Il T1 definisce Plimit come tetto assoluto e usa un allarme di pressione alta 10 cmH₂O sopra Plimit. In APRV e DuoPAP, P alta indica già la pressione assoluta. Per DuoPAP il ciclo obbligatorio è regolato da T alta e frequenza. APRV usa T alta e T bassa impostate separatamente. La sincronizzazione con lo sforzo del paziente e la gestione separata dei preset APRV restano semplificate. [Manuale T1 3.1.x, §5.6.1](https://www.hamilton-medical.com/dam/jcr%3Aeae677f7-72c4-4239-a242-0c102aa6a466/HAMILTON-T1_ops-manual_v3.1.x_en_10101879.02.pdf#page=112) · [Modalità, §§7.3.5–7.3.6](https://www.hamilton-medical.com/dam/jcr%3Aeae677f7-72c4-4239-a242-0c102aa6a466/HAMILTON-T1_ops-manual_v3.1.x_en_10101879.02.pdf#page=158)
- **Emergenza.** L’EM7 rende Plimit esplicito in ASV, dove è 10 mbar sotto l’allarme di pressione alta. Il produttore documenta DuoPAP come opzione con T alta e frequenza. Il profilo di servizio adottato nel simulatore dalla 2.6 espone ASV, PCV+, (S)CMV, NIV e ossigenoterapia. La verifica rispetta questo profilo. Il controllo di (S)CMV a flusso costante usa la soglia d’allarme alta. [Manuale EM7 1.1.x, §4.6.1](https://www.hamilton-medical.com/dam/jcr%3Ae59d610e-48b8-415b-995b-687f223c1afa/HAMILTON-EM7_ops-manual_v1.1.x_en_10160370.01.2026-08-24-10-14-19.pdf#page=89) · [Modalità, §§5.1.2 e 5.3.3](https://www.hamilton-medical.com/dam/jcr%3Ae59d610e-48b8-415b-995b-687f223c1afa/HAMILTON-EM7_ops-manual_v1.1.x_en_10160370.01.2026-08-24-10-14-19.pdf#page=110)
- **Isolamento.** `wrangler.dev.jsonc` punta a `simtact-dev` e dichiara solo asset statici e i Durable Object `SESSION` e `LIBRARY`. I file di configurazione DEV e produzione sono rimasti invariati.

## Correzioni respiratorie

- Nel modello precedente, l'attività spontanea riduceva T alta tramite la frequenza totale. Il tracciato applicava un secondo limite, distinto, del 90% del ciclo. Ora modello e tracciato condividono la stessa temporizzazione. APRV conserva T alta e T bassa e mostra P bassa mantenendo il campo di sessione `peep`. DuoPAP ricava T bassa da `60 / frequenza impostata − T alta`. Per una combinazione incompatibile il simulatore mantiene una fase bassa di 0,1 s. Questo ripiego è una scelta implementativa.
- Il margine sopra PEEP resta `max(0, Plimit − PEEP)`. Con PEEP già alla soglia o sopra, la simulazione conserva la PEEP e azzera l'incremento controllato. Nei modi a pressione il tracciato e Ppicco rispettano il tetto pressorio del modello anche quando si sovrappongono livello alto e supporto. Nel profilo emergenza il modello conserva il limite interno condiviso per le modalità a pressione e usa la soglia d’allarme alta per interrompere (S)CMV a flusso costante. Il superamento riproducibile nel tracciato durante lo sforzo spontaneo ora fa terminare l’inspirazione.
- L’allineamento riguarda la temporizzazione obbligatoria e i tetti simulati. La finestra di sincronizzazione dei dispositivi, il supporto ai due livelli, la misura dinamica dei volumi e i preset indipendenti di APRV rimangono approssimati.

## Risultati

- `node --test tests/*.test.mjs` e `node --test --test-isolation=none tests/*.test.mjs`. Tutti i 26 test passati. La suite aggiunge cinque regressioni sul confronto versioni e sul banner, oltre a cinque prove dei percorsi ventilatore e del caso BPCO con NIV.
- Chromium headless 158 con Playwright e Worker DEV locale. Il banner è stato verificato con una build DEV più recente, una equivalente, una finale e una DEV precedente. La verifica delle quattro lingue a 360 px ha incluso etichette numeriche e dei tracciati, separatore decimale dell’EtCO₂ in kPa, dialogo ingrandito, ritorno del focus e stati con zero, uno o due monitor e server disconnesso. Gli stati dell’anteprima sono stati esercitati anche con WebSocket simulato.
- Con due Worker locali separati, confronto della 2.18-dev originale con la build corretta. I target di Regia osservati in due fasi del caso PNX con il ventilatore da trasporto e due fasi del caso BPCO/sepsi con il ventilatore d’emergenza in NIV coincidono. Monitor e ventilatore seguono la fase corretta. Nel caso di prova APRV con T alta 5 s e T bassa 0,2 s il modello ora conserva 5 s anche con drive spontaneo. DuoPAP a 6 cicli/min con T alta 8 s restituisce 8 s e 2 s. Provati i menu di modalità di entrambi i dispositivi.
- Ripetuta la verifica del collegamento Regia–Monitor, due Regie concorrenti, takeover manuale da tastiera, riconnessione e ripresa, scadenza del clock, scenari e ventilazione. Provati 360, 390, 768, 1024, 1440 px e 667 × 375 px in orizzontale.
- `npx wrangler deploy --config wrangler.dev.jsonc --dry-run --outdir /tmp/simtact-dev-bundle` conferma esclusivamente `ASSETS`, `SESSION` e `LIBRARY`. La verifica riguarda i binding risolti da Wrangler e non accede alle risorse di produzione.

## Pubblicazione DEV

La build del commit `09f5e9f` è stata pubblicata il 1 dicembre 2026 con `npx wrangler deploy --config wrangler.dev.jsonc`. Versione Cloudflare `1aab2774-2abb-4cd8-adf7-fde4c9d264c8`. Verificati sul Worker pubblicato i cinque asset aggiornati, identici byte per byte al commit, l’avvio della sessione WebSocket, `/api/me` in modalità sito singolo e l’assenza dell’API media. [Worker SIMTACT DEV](https://simtact-dev.fabiolanzi.workers.dev)
