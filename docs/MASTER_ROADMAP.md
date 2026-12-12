# SIMTACT Medical · Percorso verso la 3.0

12 dicembre 2026 · [Visione](VISION.md) · [Audit e prove](TECHNICAL_AUDIT_PLAN.md)

La priorità è completare un caso respiratorio dall'inizio al debriefing. Le sigle seguenti identificano tappe di lavoro, senza rinumerare le release. Rimangono validi [ROADMAP](ROADMAP.md), [UX 2.29](UX-2.29.md) e i vincoli di [rilascio](PRODUCTION-READINESS.md). La 2.29 resta dedicata a flussi e mockup. Le correzioni tecniche seguono modifiche separate. Congelare nuove patologie e nuovi dispositivi durante la verifica.

| Ordine | Responsabile proposto e lavoro | Prova necessaria per procedere |
|---|---|---|
| A · In corso | Sviluppo. Inventario dei percorsi manuale, dinamico e ibrido, mappa dei punti di scrittura e casi minimi | Individuata la prima divergenza per ogni segnalazione o documentata la mancata riproduzione con configurazione e tracce. Test di regressione prima della correzione. |
| B · In parallelo ad A | Prodotto e formatori. Osservare avvio, collegamento, pausa, intervento manuale e ritorno alla dinamica | Flusso provato con un formatore nuovo. Mockup desktop, tablet e telefono approvati prima di modifiche importanti alla regia. |
| C · Dopo A | Sviluppo. Correggere sincronizzazione, priorità e riconnessione senza ampliare la fisiologia | S01–S04 superati su T1 ed EM7, in entrambi gli ordini di avvio. Stato precedente mai ripristinato da un dispositivo in ritardo. |
| D · Dopo B e C | Sviluppo e revisore clinico. Variante dinamica BPCO, impostazioni del ventilatore e scambi gassosi | R01–R03 superati. Caso originale preservato. Cinque minuti senza intervento della regia, con confronto ripetibile e limiti dichiarati. |
| E · Dopo D | Responsabile scenari. Catalogare ogni caso per modalità, profilo e informazioni mancanti | Ogni caso classificato. Conversioni esplicite e versionate, confronto prima/dopo e nessuna deduzione automatica dal titolo. |
| F · Dopo D | Modellazione e revisore clinico. Variabilità riproducibile, dapprima pressione invasiva e respiro | V01–V03 superati con e senza variabilità. Ampiezze e tempi motivati, esaminati e registrati prima di estendere ad altre patologie. |
| G · Continua da A | Tecnico indipendente. Manutenzione, isolamento dei dati, recupero, consegna | Installazione da zero, correzione circoscritta e ripristino verificato da una persona senza accesso alle chat. Rischi residui assegnati. |
| H · Dopo A–G | Formatori e prodotto. Pilota supervisionato con alternativa disponibile | Flusso autonomo su dispositivi rappresentativi, incidenti riesaminati, prove ripetute dopo le correzioni e decisione umana documentata per 3.0. |

## Prima consegna tecnica

Riprodurre S01 e R01 con due client locali. Annotare il primo punto in cui comando, stato accettato, meccanica, gas o misura divergono. Separare il difetto di collegamento dal contenuto incompleto di un caso. Aprire una modifica per causa, con test che fallisce prima e passa dopo. Evitare di cambiare insieme sincronizzazione e coefficienti.

## Continuità operativa

Ogni intervento lascia nel repository il riferimento al commit, il motivo della scelta, i test eseguiti, le prove mancanti e il percorso di recupero. Aggiornare progressivamente la mappa dei moduli e la guida per il subentro. Una seconda persona deve poter ripetere la verifica partendo da un checkout pulito.

Il [checkpoint DEV](DEV-STATE-CHECKPOINT.md) rimane un vincolo indipendente. Nessun aggiornamento remoto finché il ripristino dei dati da conservare non è dimostrato. Il ritorno al solo vecchio binario sullo stesso archivio non è una procedura di recupero. Il superamento dei test locali non autorizza un rilascio.
