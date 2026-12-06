# SIMTACT Medical 2.29-dev · Valutazione della Regia

L’incremento parte dal checkpoint `a9625d1` della 2.28.1-dev. La Regia riprende la Revisione 1 approvata per desktop e smartphone in [`acae6cb`](https://github.com/Fabiozzo/simmonitor/commit/acae6cbd72d4a73c802fd0297d0876b395dd3f19) e i requisiti registrati in [`79e4264`](https://github.com/Fabiozzo/simmonitor/commit/79e42642c339d4613a01d2d2f619349badcd5bff).

## Percorso operativo

- La Regia mostra fase, modalità e connessione in testata, misure nell’anteprima e vitali nel pannello di controllo. L’immissione numerica e il trascinamento convergono sugli edit revisionati del server. I dispositivi continuano a usare i propri profili e feed.
- Le azioni aprono pannelli contestuali. RCP mantiene il comando ROSC esistente e la defibrillazione segue la scelta di esito esistente. Terapie mantiene unità, via, dose, infusioni e ricevute. I preferiti sono locali al browser e selezionano il farmaco senza somministrarlo.
- Nei casi ibridi in esecuzione la modifica temporanea mostra i parametri interessati, i valori calcolati e il tempo residuo in secondi simulati. Scade sul clock della sessione o termina su comando. Il controllo manuale esplicito conserva la precedenza.
- **Registra evento** apre il compilatore di osservazioni condiviso, attualmente con le categorie CRM del registro autorizzato. Il mockup Observer e le schermate esistenti di Debriefing e Studio rimangono disponibili. Un dispositivo Observer collegato alla sessione e le sue categorie ulteriori restano incrementi separati.
- La prova ergonomica del pannello Terapie riguarda ricerca e preferiti, dose, unità, via, avvio e arresto dell’infusione e riscontro del comando su desktop e smartphone.

## EGA

**Preleva EGA** apre il referto nella Regia e invia il prelievo. In presenza di uno stato metabolico valido il Durable Object usa i risultati calcolati allo stesso istante e conserva uno snapshot. La Regia può esaminare provenienza, analiti, unità, template e destinatario prima di pubblicare. I dispositivi partecipanti ricevono esclusivamente i referti pubblicati per loro. I campioni in attesa già salvati mantengono il proprio contratto.

Il percorso si usa nelle sessioni libere con fisiologia integrata e nei casi fisiologici con metabolismo disponibile, compreso uno stato valido in pausa. In un caso tradizionale o in manuale puro, frequenze, pressioni, SpO₂ e capnografia da sole non determinano gli analiti arteriosi né gli stati metabolici richiesti. Il prelievo spiega l’indisponibilità, conserva i vitali impostati e lascia accessibili i reperti del caso. La generazione fisiologica universale in assenza del modello è rinviata. [Provenienza e limiti](METABOLISM.md)

## Persistenza e ambiente di valutazione

`wrangler.dev-229.jsonc` serve il nuovo Worker `simtact-dev-229` e dichiara `SESSION` e `LIBRARY` come classi SQLite sotto lo stesso Worker, con migrazione iniziale propria. Il nuovo ambiente parte da stanze e librerie vuote. Il DEV 2.28 rimane utilizzabile con i suoi dati e conserva il proprio gate di recupero. Questa separazione consente il collaudo della 2.29 senza migrare lo storage esistente. [Checkpoint e limiti del recupero](DEV-STATE-CHECKPOINT.md)

Per i test locali usare `npx wrangler dev --config wrangler.dev-229.jsonc`. Il deploy della valutazione usa esclusivamente `npx wrangler deploy --config wrangler.dev-229.jsonc` dopo i test e il controllo del bundle. La prova d’uso con formatori su dispositivi fisici resta aperta.

## Verifiche locali

- `npm ci` completato con il lockfile in una directory temporanea. `node --test tests/*.test.mjs` ha superato i 32 file della suite.
- Miniflare locale ha verificato accesso privato, ruoli, telemetria, clock, cronologia, isolamento locale multi-tenant e riconnessione su copie sintetiche. Otto prove sono passate con l’archivio della 2.28. La prova del fallback protetto 2.15.1 è passata separatamente con il relativo archivio.
- Il pilot Chromium ha superato 360, 390, 768 e 1440 px in IT, DE, FR ed EN, compreso landscape touch. Ha verificato sincronizzazione dei dispositivi, cambio modalità, rianimazione e ROSC, terapie, EGA pronta al prelievo e pubblicazione esplicita. Il controllo della tastiera su smartphone usa un viewport ridotto.
- Il dry run di Wrangler ha usato il solo profilo `wrangler.dev-229.jsonc` e ha risolto `SESSION`, `LIBRARY` e `ASSETS`.
- Con un monitor collegato e telemetria LIVE, anteprima, azioni e sensori sono risultati visibili a 1280 × 720, 1366 × 768 e 1440 × 900. Provata una modifica temporanea ibrida, la proiezione sul monitor e la conclusione anticipata.
