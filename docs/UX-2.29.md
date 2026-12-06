# SIMTACT 2.29 · Revisione UX

Per la revisione con Fabio, aprire la [tavola dei mockup 2.29](ux-2.29-prototype/review.html) e la [proposta aggiornata con analisi dei flussi](ux-2.29-prototype/UX-2.29.md). I wireframe qui sotto documentano la prima bozza.

La Regia Revisione 1 è approvata per desktop e smartphone. Il [riferimento UX e i requisiti d’implementazione](ux-2.29-prototype/UX-2.29.md#regia-approvata) sono registrati nel ramo di revisione. La fase di progettazione prosegue con [EGA e diagnostica](ux-2.29-prototype/UX-2.29.md#revisione-del-percorso-ega-e-diagnostica).

## Regia desktop

```text
┌───────────────────────────────────────────────────────────────────┐
│ Shock emorragico · Controllo causa              ● Connesso  Pausa │
├─────────────────────────────────┬─────────────────────────────────┤
│ Monitor  [dispositivo ▾]         │ Parametri immediati              │
│                                  │ FC  ─────●────  [108] bpm        │
│      tracciati e misure           │ SpO₂ ──────●───  [ 95] %          │
│      del monitor selezionato      │ PA  [112] / [ 70] mmHg           │
│                                  │ [Controllo manuale] [Riprendi]   │
├──────────────────────────────────┴─────────────────────────────────┤
│ [Esami / EGA]   [Terapie]   [Scenari]   [Concludi e vai al debrief] │
└───────────────────────────────────────────────────────────────────┘
```

La testata ospita scenario, connessione e pausa. Le misure in testata vengono eliminate. Slider, tastiera e input numerici condividono la stessa azione e le stesse unità. La conferma di valore distingue proiezione della regia, misura del monitor ed eventuale indisponibilità. Il controllo manuale prevale e la ripresa della fisiologia è esplicita. Le opzioni specialistiche sono chiuse per impostazione iniziale.

## Regia su smartphone e tablet

```text
┌─────────────────────────────┐
│ Controllo causa  ● Connesso │
│ [Pausa]             [Altro] │
├─────────────────────────────┤
│ Monitor ▾  [Apri tracciati] │
│ FC           ───●─ 108 bpm │
│ SpO₂         ────●  95 %   │
│ PA         [112] / [ 70]   │
│ [Controllo manuale]         │
├─────────────────────────────┤
│ [EGA] [Terapie] [Concludi]  │
└─────────────────────────────┘
```

Su tablet si possono affiancare anteprima e parametri quando rimangono leggibili. Su smartphone la tastiera lascia in vista campo e azione. Ogni modalità offre accesso a Esami e al flusso EGA. Se la modalità non fornisce un modello attivo, il mockup propone un referto impostato dal formatore, esplicitamente distinto da un campione calcolato. Entrambi mostrano il destinatario prima di pubblicare.

## Debriefing e Observer

```text
┌───────────────────────────────────────────────────────────────┐
│ Esercitazione conclusa                       [Esporta JSON/CSV]│
│ [Risultato]  [Cronologia]  [Note]                              │
│                                                               │
│ 08:42  Controllo della causa                                   │
│ 08:47  Trattamento accettato                  [Mostra contesto]│
│ 08:49  EGA pubblicata                                         │
│                                           [Aggiungi una nota] │
└───────────────────────────────────────────────────────────────┘
```

Il debrief apre sul riepilogo, con esportazione raggiungibile senza aprire i trend. La cronologia consente di selezionare un evento e consultare il contesto. Observer è facoltativo e separato dal percorso minimo. Le osservazioni hanno provenienza e momento espliciti. La sintesi funziona anche quando nessun Observer ha partecipato.

## Criteri di approvazione

Osservare formatori che non conoscono SIMTACT mentre avviano un caso, modificano un vitale, richiedono e pubblicano un EGA, gestiscono una pausa o interruzione, concludono ed esportano. Registrare per ogni compito autonomia, aiuto, azioni errate e punto di blocco. Ripetere con schermo touch e tastiera. Verificare che un formatore distingua misura, target, pausa e disconnessione. Il superamento del percorso da parte di un formatore non esperto è un gate bloccante per la 3.0.
