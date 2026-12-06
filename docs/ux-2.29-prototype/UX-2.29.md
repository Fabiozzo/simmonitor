# SIMTACT Medical 2.29 · Proposta per Fabio

Apri la [tavola di revisione](review.html). La [regia ibrida](console.html) e la [regia manuale](console.html?modalita=manuale) condividono lo stesso layout responsivo. [EGA](ega.html), [Observer](observer.html) e [debriefing](debrief.html) presentano dati sintetici e stati dimostrativi indipendenti.

La baseline è il candidato di hardening 2.28.1 a `a9625d1`. Il recupero su copia locale è documentato. Il gate di rilascio DEV richiede ancora la verifica del backup remoto. La revisione UX è isolata sul ramo `simtact/ux-2.29-review` e termina con l’approvazione dei layout.

## Regia approvata

Il 6 dicembre 2026 Fabio ha approvato il layout desktop e smartphone della Regia 2.29 Revisione 1, identificato dal [commit `acae6cb`](https://github.com/Fabiozzo/simmonitor/commit/acae6cbd72d4a73c802fd0297d0876b395dd3f19). La revisione grafica della Regia è conclusa. Conservare il layout come riferimento UX per le prove di usabilità. Ogni ridisegno richiede una nuova autorizzazione. L’approvazione riguarda il layout del prototipo.

### Requisiti per l’implementazione della Regia

- Ripristinare il comando **ROSC** esplicito nel pannello **RCP**.
- Mantenere il contesto della Regia durante il prelievo EGA e le altre azioni operative.
- Indicare durata, parametri interessati e conclusione delle modifiche temporanee, distinguendo la scadenza dalla chiusura anticipata.
- Usare per la registrazione rapida in Regia lo stesso compilatore previsto per Observer.
- Sottoporre il pannello **Terapie** a una revisione UX dedicata che comprenda farmaci preferiti, dose, via e infusioni.

I prototipi [ibrido](console.html) e [manuale](console.html?modalita=manuale) restano disponibili per le prove di usabilità. L’implementazione della Regia è in attesa di autorizzazione.

## Analisi dei flussi attuali

| Flusso | Attrito osservato | Proposta |
| --- | --- | --- |
| Avvio e configurazione | Live raccoglie caricamento, stato dei dispositivi, collegamento, impostazioni e fisiologia insieme ai comandi. | In configurazione si preparano caso, fasi, collegamenti, inviti e preferiti. In regia restano fase, avanzamento, connessione e pausa. |
| Vitali e misure | Il Command Center monta ancora `rMini` in testata, con una regola che lo nasconde in alcune viste desktop. Il riepilogo, i target e l’anteprima possono mostrare gli stessi numeri con significati diversi. Slider, ± e risultato numerico occupano la stessa riga. I vitali e il ritmo sono in un pannello manuale espandibile. | Rimuovere la barra in ogni vista regia. Mostrare sempre i controlli ordinari, con slider e campo numerico affiancati. Le misure e la proiezione locale dichiarata hanno sede nell’anteprima. |
| Autorità | Controllo manuale, link emodinamico, pausa, fase e override ibrido usano superfici diverse. L’editing fisiologico può causare la presa di controllo. Una seconda regia può avanzare o cambiare autorità mentre la prima modifica. | Mostrare chi governa i vitali accanto ai campi. In sessione libera sono già editabili. Con motore attivo si sceglie in sede tra manuale e override compatibile e si riprende la fisiologia esplicitamente. |
| Azioni e sensori | Live aggrega interventi, RCP, terapie e un collegamento alla scheda ventilazione. Sensori, pacing, allarmi e collegamenti condividono la stessa disclosure. | Portare in primo piano terapie, ossigenazione, ventilazione, RCP, defibrillazione, fase, Preleva EGA, reperti e registro. Rendere selezionabili i sensori frequenti in console. |
| Diagnostica ed EGA | Esami ospita campioni calcolati e reperti associati. `issueBloodGas` richiede clock e metabolismo e i supplementi manuali coprono alcuni analiti di un campione pronto. | Un ingresso operativo **Preleva EGA**. Proporre la fonte in base al contesto e lasciare sempre selezionabile la compilazione. |
| Registro e osservazione | Live ha feed e annotazione CRM. La cronologia autorevole e le esportazioni restano riservate alla regia. Interventi confermati, eventi dispositivo e note hanno provenienze distinte. | Compilatore comune per regia e Observer, con scorciatoie a un tocco. Stesso registro, con permessi diversi e provenienza esplicita. |
| Debriefing | Filtri, cursore, trend, diagnostica e note fanno parte dello stesso flusso. Il partecipante deve avere la regia per lo storico. | Il riepilogo è la prima schermata. Approfondimenti su richiesta. L’accesso separato richiede un’autorizzazione privata a sola lettura per l’esecuzione. |

## Regia desktop, tablet e smartphone

Su desktop e tablet orizzontale, anteprima e azioni occupano una colonna e i vitali l’altra. Sul telefono l’anteprima parte chiusa, con un comando per aprirla sopra i vitali. Una barra inferiore persistente raggiunge Vitali, EGA, Terapie, RCP e Altro. Etichette, stato della connessione, unità e campi numerici rimangono accessibili con la tastiera. Il display del monitor dichiara il dispositivo e la provenienza dei tracciati ricostruiti. Se la telemetria scade, l’anteprima dichiara la proiezione locale.

**Evoluzione automatica** mostra i **Valori calcolati**. **Modifica temporanea** mostra i valori temporanei e consente di consultare i valori calcolati. **Controllo manuale** mostra i valori impostati dal formatore. Un caso tradizionale conserva l’autorità delle azioni di fase esistenti. Ritmo e sensori conservano gli effetti e i limiti già definiti.

Per lo sviluppo riusare validazione e conversioni centrali, incluso EtCO₂ in kPa e mmHg. Aggiornare subito slider e numero locali. Raggruppare gli aggiornamenti intermedi per controllo, riusare gli edit revisionati del server e inviare subito l’ultimo valore su rilascio o commit da tastiera. Validare la pressione come coppia coerente. L’ultimo valore riceve una conferma o mostra un esito esplicito, anche se la risposta tarda. Dopo perdita di rete recuperare stato autorevole e ricevuta prima di un eventuale reinvio. Una revisione o fase concorrente mostra il valore effettivo e consente una nuova scelta consapevole.

## Preleva EGA

| Contesto | Origini proposte |
| --- | --- |
| Sessione libera manuale | Manuale |
| Scenario tradizionale | Scenario se disponibile, manuale |
| Scenario dinamico | Fisiologia con motore disponibile, scenario se esiste un risultato programmato, manuale |
| Scenario ibrido | Fisiologia e scenario quando disponibili, manuale anche durante un override |

Il percorso manuale apre un referto vuoto. Il formatore può caricare valori dimostrativi o copiare l’ultimo referto. Entrambe le scelte creano una nuova bozza modificabile e mantengono provenienza e campi mancanti. La coerenza acido-base produce un avviso non distruttivo. Un campione da fisiologia acquisisce lo stato canonico al momento della richiesta accettata. Un referto programmato conserva l’identificativo della fase o del reperto scelto al prelievo.

Il comando mostra **Richiesta in corso**, poi **Prelievo acquisito** con sorgente e tempo, **In attesa** e **Referto pronto**. I campioni fisiologici seguono il clock simulato e spiegano la pausa. Per manuale e scenario, scadenza e stato persistiti usano un tempo server indipendente dal motore. Dopo disconnessione leggere per ID lo stato al rientro. Un rifiuto mostra causa e azione disponibile. I template SIMTACT e POCT usano lo stesso contratto con provenienza del referto e degli analiti aggiunti. La regia vede l’anteprima e sceglie modello, unità e destinatario prima di pubblicare.

### Revisione del percorso EGA e diagnostica

La prossima revisione parte dal [mockup EGA](ega.html) e da **Reperti diagnostici** nella [Regia di riferimento](console.html). Il mockup EGA rende navigabili gli esempi di prelievo manuale, da fase e da fisiologia, compresi attesa, referto e conferma di pubblicazione. I referti e le conferme sono esempi predefiniti. Nel pannello Reperti la selezione restituisce un riscontro dimostrativo.

- Aprire **Preleva EGA** dalla Regia e mantenere il contesto operativo durante scelta della fonte, attesa, anteprima e rientro. Il mockup attuale apre una pagina separata. In Chromium, il rientro ha conservato la modalità manuale e riportato la FC al valore dimostrativo iniziale.
- Verificare che il formatore riconosca la fonte disponibile, trovi il percorso manuale e distingua attesa, pausa, disconnessione e rifiuto.
- Esaminare la provenienza e la scelta del destinatario prima della pubblicazione, sia per un referto EGA sia per un reperto diagnostico associato alla fase. La conferma EGA del mockup usa un esempio fisso, indipendente dal modello e dal destinatario selezionati.

## Observer e registro condiviso

Lo smartphone privilegia cronometro, pulsanti ampi e ultimi eventi. Tablet e desktop possono mostrare registrazione e cronologia in parallelo. Le azioni semplici producono un’osservazione a un tocco. Farmaci osservati, annotazioni CRM, eventi personalizzati e dettagli retrospettivi aprono un modulo. In configurazione si impostano i preferiti, con dose, unità e via esplicite durante la registrazione. Lo stesso compilatore è accessibile dalla regia per chi lavora da solo.

Dopo l’approvazione, invitare e revocare l’Observer con un’autorizzazione separata e limitata alla stanza. Il codice pubblico è riservato ai dispositivi partecipanti. L’Observer legge il registro consentito e registra o corregge osservazioni proprie. Le correzioni aggiungono autore, data, modifica e riferimento alla riga originale. I timestamp distinguono tempo dell’evento, registrazione server, tempo simulato quando disponibile e ordinamento autorevole.

Riusare il registro e le ricevute idempotenti. Collegare un’osservazione alla stessa operazione virtuale quando c’è un riferimento certo, con un solo intervento nel riepilogo ed entrambe le fonti in cronologia. Una corrispondenza temporale appare come **Possibile duplicato**, con orari, fonti e conteggio incerto separato. La riconciliazione conserva la traccia della scelta. Un futuro Logkeeper clinico LIVE avrebbe contratti, autorizzazioni e dati propri.

## Debriefing e approvazione

La prima schermata riassume esercitazione, metriche pertinenti, interventi chiave, osservazioni CRM e punti formulati dal formatore. Rapporto ed esportazioni sono accessibili dal riepilogo. Trend, canonico contro misurato e override, ricerca, eventi completi, EGA, reperti e formati strutturati sono in approfondimento. Mantenere sequenza, priorità, finestre dei trend, capacità, scadenze ed evidenze di compattazione o perdita previste dal contratto 2.28 e dal candidato 2.28.1. L’accesso separato è a sola lettura e vincolato alla specifica esecuzione, inclusi esportazioni e reperti.

Per la revisione osservare un formatore nuovo a SIMTACT mentre modifica FC e PA, avanza una fase, distingue override e misura, prepara e pubblica un EGA, annota e corregge un evento, conclude e apre il rapporto. Rilevare autonomia, aiuto, errori critici, punto di blocco ed esito del retest su desktop, tablet e smartphone con tastiera e touch. Il completamento del percorso è un gate 3.0. Le tavole usano copy italiano per la revisione e lo sviluppo prevede IT, DE, FR ed EN.

Le prossime revisioni riguardano il percorso EGA e diagnostica e, in una fase dedicata, il pannello Terapie.
