# SIMTACT Medical 2.21.1-dev · Refinement del Resuscitation Engine

La revisione progettuale della 2.21-dev ha approvato l'architettura, la separazione elettrica e meccanica e l'autorità temporale. Questa release estende il modello adulto prima della farmacodinamica. I confronti, le formule e le questioni per Fabio sono nel [dossier delle traiettorie](REVIEW-RESUSCITATION-2.21.1.md).

## Stato e proiezioni

- Il modello puro conserva il substrato pre-arresto e rappresenta separatamente contrazione, flusso spontaneo, flusso da compressioni e proxy di portata polmonare. Se era attiva una traiettoria convenzionale, usa il volume efficace e l'ostruzione all'ultimo passo e il tono vascolare effettivo. Il formatore può inoltre controllare frequenza, profondità e recoil separatamente. La stima del gradiente coronarico usa la PAD proiettata e la pressione atriale destra stimata in decompressione.
- Il Durable Object mantiene il clock e l'autorità esistenti. Conta no-flow, low-flow e durata delle compressioni sul tempo simulato prima del ROSC. La pseudo-PEA può contribuire alla durata low-flow in assenza di compressioni. I comandi tra due tick ripartiscono il tempo tra le condizioni precedenti e successive. La sospensione del clock congela i contatori e la ripresa procede senza recuperare tempo di parete.
- La ventilazione alveolare relativa ha un intervallo 0–200%. A zero la proiezione ha frequenza respiratoria nulla. A valori positivi mantiene la frequenza di riferimento e scala l'efficacia alveolare per atto. Il monitor distingue l'apnea con sensore attivo, l'assenza del segnale e un valore basso effettivamente visualizzato. I dispositivi continuano a usare la telemetria reale per numeri e allarmi. Il tipo di perfusione permette di ricostruire il tracciato ART anche con flusso residuo e senza polso rilevato.
- La funzione post-ROSC è modificabile in modo indipendente. Il recupero meccanico resta esplicito, compresi shock post-arresto e rearrest. Gli esiti della defibrillazione nella regia applicano il ritmo scelto. Il pacing consente di scegliere cattura elettrica o cattura con un contributo meccanico residuo. La soglia automatica esistente può produrre cattura elettrica, mentre il contributo meccanico richiede una scelta della regia. Nella pseudo-PEA e nella cattura residua, ART può mostrare pulsazioni basse mentre SpO₂ e NIBP restano vincolati all'assenza di un polso misurabile.
- Il ritorno all'emodinamica convenzionale richiede un ROSC attivo, una traiettoria convenzionale conservata e le condizioni di eleggibilità precedenti. Il primo campione conserva FC, PAS, PAD, GC, FR ed EtCO₂. Per sei secondi simulati lo stesso clock proietta FC, PAS, PAD e GC verso la traiettoria convenzionale. FR ed EtCO₂ restano agli ultimi valori disponibili. Interrompere il clock sospende anche il raccordo. L'override manuale e le fasi dei casi mantengono la precedenza.

Lo stato di rianimazione in formato 1 viene portato al formato 2, conservando i valori disponibili e convertendo ventilazione e qualità precedenti. I contatori cominciano quando il nuovo modello prende in carico la sessione. Gli scenari esistenti conservano schema e comportamento. Aggiornare regia e monitor alla 2.21.1 per vedere le nuove misure e i tracciati del motore. I campioni di telemetria dei monitor precedenti continuano a essere accettati.

## Preparazione alla farmacodinamica

Il modulo puro espone `cleanEffects`, `modulateElectrical` e un argomento effetto facoltativo per `stepResuscitation`. Gli ingressi sono neutri a zero e possono essere testati indipendentemente.

| Canale | Contratto sperimentale |
| --- | --- |
| Cronotropismo | Offset di frequenza elettrica da −120 a +120 bpm, con frequenza risultante tra 0 e 300 bpm |
| Conduzione | Offset normalizzato da −1 a +1 su indice basale 1, con uscita limitata tra 0 e 2 |
| Inotropismo | Offset da −100 a +100 punti percentuali sulla funzione miocardica, entro i limiti di fase |
| Tono arterioso | Offset da −100 a +100 punti percentuali sul tono che contribuisce a pressione e resistenza alla portata |
| Perfusione coronarica | Offset da −100 a +100 punti percentuali sulla conduttanza relativa del proxy di flusso coronarico. Il gradiente CPP resta un'uscita pressoria separata. |

Il ramo live usa i valori neutri. La modulazione elettrica fornisce frequenza e indice di conduzione al chiamante. La futura farmacodinamica dovrà collegare l'indice alla semantica dei ritmi nella sessione. Nessuna esposizione di questi ingressi ai client, integrazione temporale di farmaci o nuova libreria farmacologica.

## Verifiche

- Baseline 2.21-dev con 70 test automatici superati. Sulla 2.21.1-dev, `node --test --test-isolation=none tests/*.test.mjs` ha superato 83 test e `node --test tests/*.test.mjs` ha superato tutti e nove i file. Le regressioni coprono substrato, capnografia, CPP, contatori, pseudo-PEA, pacing, shock post-arresto, migrazione e passaggi fra motori. La telemetria ART è verificata anche al raccordo con PA 2/1 mmHg.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` ha superato il test con Worker reale in Miniflare e D1 sintetico. Copre tenant, ruoli e sessioni separati, rifiuto dei comandi non validi, gestione del clock, disconnessione, shock elettrico, pacing elettrico e continuità del primo campione all'avvio del raccordo.
- Playwright e Chromium headless, con Wrangler locale, hanno esercitato due regie, un monitor ICU e una connessione EM7. Il percorso copre la telemetria di apnea e segnale assente, pseudo-PEA, cattura elettrica e meccanica, shock elettrico senza ROSC, pausa e ripresa, NIBP, shock post-arresto, raccordo continuo, override e la transizione di fase dello scenario esistente sullo pneumotorace. Il primo campione a flusso residuo positivo può ancora arrotondare l'ART a zero. La verifica attende il campione misurabile successivo.
- Otto prove responsive Chromium hanno coperto IT/DE/FR/EN a 360 × 800, oltre a 390 × 844, 768 × 1024, 1440 × 900 e 667 × 375 in orizzontale. Verificati anteprima e focus, accesso ai parametri avanzati, limiti di overflow, controlli da almeno 44 px e assenza di errori JavaScript. Un'ulteriore prova a 390 px ha verificato tocchi emulati, 15 gruppi di modifiche rapide, pacing e manuale dopo una disconnessione. Sono stati esaminati gli screenshot mobile e desktop.
- Il dossier confronta i risultati generati dal codice 2.21-dev pubblicato e dal codice corrente. Controlli di sintassi e `git diff --check` superati. Il dry-run di Wrangler con `wrangler.dev.jsonc` ha riportato esclusivamente `ASSETS`, `SESSION` e `LIBRARY`.

## Pubblicazione DEV · 2026-12-03

Il commit `6902f0a` è stato pubblicato su `simtact/physiology-command-center` e distribuito con `npx wrangler deploy --config wrangler.dev.jsonc`. Versione Cloudflare `9ab5a510-777c-4b22-9221-d8240ecf2d55`. I binding sono `ASSETS`, `SESSION` e `LIBRARY`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

Controllo post-deploy superato. I sei asset modificati sono identici ai file del commit. `/api/me` conferma la modalità DEV standalone e `/api/media` restituisce 404. Una sessione sintetica nuova ha verificato arresto a 0/0, RCP con ventilazione regolata, CPP e contatori positivi dopo un tick del proprietario, esito elettrico della scarica e ritorno al controllo manuale. Branch e Worker di produzione sono rimasti intatti.

## Limiti

Il modello usa un solo involucro pressorio, una stima del flusso polmonare e un indice di flusso coronarico. Compartimenti venosi, postcarico ventricolare, ventilazione meccanica con scambio gassoso, ritenzione tissutale di CO₂, PaCO₂ ed EGA restano nel backlog. Durante ROSC, se la disattivazione del pacing ripristinerebbe un ritmo incompatibile, serve una scelta esplicita di ritmo o un nuovo arresto. La taratura v2 del baroriflesso resta congelata. Il dossier è sottoposto a revisione progettuale e clinica. I coefficienti rimangono sperimentali. Safari, Firefox e dispositivi fisici restano da verificare.
