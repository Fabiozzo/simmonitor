# Pilot SIMTACT Medical 2.28 — Percorso formatore

## Consegna al formatore

Conduci una breve esercitazione con il caso sintetico **Shock emorragico progressivo**. Usa i controlli principali. I pannelli specialistici possono rimanere chiusi per tutta la prova. Per le terapie segui la scheda didattica del caso fornita dal facilitatore. Tieni un dispositivo partecipante accanto alla regia per osservare vitali e referti.

| Passo | Cosa fare | Cosa verificare |
| --- | --- | --- |
| 1 | Crea una sessione dalla home. Collega un monitor e, se disponibile, un ventilatore o un secondo schermo usando il codice dei dispositivi. Se una persona autorizzata conduce con te, usa **Link privato per un’altra regia**. | La regia mostra i dispositivi collegati. L'anteprima identifica il monitor effettivo. |
| 2 | Apri **Scenari**. Duplica il caso proposto, assegna un titolo sintetico e modifica il testo della seconda fase. Salva e riapri la copia. | La modifica compare solo nella copia. Le impostazioni avanzate restano chiuse. |
| 3 | Avvia la copia. Controlla fase, vitali e indicatore della fisiologia. Avanza alla seconda fase e torna all'anteprima del monitor. | Lo stato della fisiologia e la fase sono riconoscibili a colpo d'occhio, anche su smartphone. |
| 4 | Usa **Terapie** per effettuare l'intervento previsto dalla scheda del caso. | Prima della conferma sono leggibili intervento, quantità e unità. L'attività compare tra gli eventi recenti. |
| 5 | Metti in pausa la fisiologia, riprendila, quindi passa a **Manuale** e modifica un vitale. | Lo stato mostra la differenza tra pausa, ripresa e controllo manuale. Il monitor riceve la modifica; la ripresa della fisiologia è esplicita. |
| 6 | Riprendi la fisiologia. Da **Esami**, preleva un'EGA e attendi che il risultato sia disponibile. Scegli il destinatario e pubblica. | Il campione rimane legato al momento del prelievo. Il referto compare sul dispositivo scelto dopo la pubblicazione. |
| 7 | Aggiungi un'annotazione CRM durante la simulazione, poi usa **Concludi caso**. | Il caso finisce e la cronologia resta disponibile. Il dispositivo partecipante vede i vitali e la diagnostica pubblicata. |
| 8 | Apri **Debriefing**, seleziona un intervento e sposta il cursore. Aggiungi una nota retrospettiva ed esporta JSON e CSV. | L'esercitazione è riconoscibile. Il file riporta la finalità di simulazione, i tempi e gli eventi. |

Il facilitatore prepara solo dati sintetici e osserva senza guidare il primo tentativo. Se un passaggio si blocca, annota il punto e l'aiuto necessario prima di intervenire. Per un eventuale secondo tentativo, riparti da una nuova esercitazione.

## Scheda di feedback

Compila una riga per ciascun problema. Usa un identificativo di prova fittizio e riporta il testo del messaggio senza codici di accesso, link privati o dati identificativi.

| Campo | Da riportare |
| --- | --- |
| Ambiente | Dispositivo, sistema operativo, browser e versione, lingua, orientamento, rete |
| Passo | Numero del passo, completato in autonomia, con aiuto o non completato |
| Osservazione | Cosa volevi fare, che comando hai scelto e cosa è successo |
| Ambiguità | Come hai interpretato fisiologia in evoluzione, pausa o stato offline |
| Impatto | Blocco della simulazione, ritardo oppure dubbio senza interferenza |
| Feedback finale | Il passaggio più semplice e il primo punto da migliorare |

## Checklist su dispositivi fisici

Ripeti il percorso con Android e Chrome, iPhone e Safari, iPad e Safari, oltre a desktop con Chrome, Edge e Firefox. Se disponibile, aggiungi Safari su macOS. Annota browser e versione effettivi. Usa almeno un monitor collegato via WebSocket.

- In verticale e orizzontale, controlla contrasto, scorrimento, margini di sicurezza e dimensioni dei comandi. Tocca i pulsanti con una mano, verifica che il layout resti utilizzabile durante il ridimensionamento e controlla che la tastiera virtuale lasci visibili quantità, nota e conferma.
- Usa la tastiera su desktop per raggiungere pausa, ripresa, terapie e debriefing. Espandi e chiudi l'anteprima. Verifica che il focus torni a un controllo visibile e che i tracciati si riadattino.
- Porta la regia proprietaria in background, blocca lo schermo e riaprila. Prova cambio rete e disconnessione di un monitor. Se gli invii della regia proprietaria si fermano, verifica la pausa del modello e la ripresa esplicita dalla seconda regia. Con la sola seconda regia offline, confronta l'indicatore locale con lo stato effettivo della regia proprietaria.
- Ricarica l'app durante un caso e verifica che la regia recuperi esercitazione, fase e note già accettate. Se il clock era assegnato alla pagina ricaricata, verifica la pausa e riprendi con un comando esplicito.
- Verifica le etichette IT/DE/FR/EN sulle larghezze più strette, soprattutto in caso di disconnessione. Conferma la pubblicazione EGA e apri un export nell'ambiente previsto dal dispositivo.

Le esecuzioni Playwright su viewport touch e il motore WebKit Linux coprono parte del comportamento UI. Le verifiche su hardware, Safari/iOS, tastiera del sistema, blocco schermo e cambi di rete mobili richiedono le prove manuali.

## Riproduzione delle prove automatiche

Avvia il Worker locale con `npx wrangler dev --config wrangler.dev.jsonc`. Con Playwright e il motore installati, esegui `SIMTACT_BROWSER=firefox node tests/instructor-browser.integration.mjs`, sostituendo il motore con `chromium`, `chrome`, `edge` o `webkit`. Imposta `SIMTACT_BROWSER_PILOT=1` per includere modifica della copia, terapia, EGA, note ed esportazioni. Lo script accetta solo un'origine HTTP di loopback e crea una sessione sintetica per ogni esecuzione.
