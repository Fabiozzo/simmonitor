# SIMTACT Medical 2.26-dev · Motore degli scenari

I casi tradizionali continuano a usare lo storyboard di fasi e valori impostati. Un caso con `diseaseScenario.version = 1` avvia il modello integrato quando il formatore lo seleziona. La modalità dinamica usa le fasi per presentare l'esercitazione. La modalità ibrida permette inoltre di collegare un'azione esplicita a una fase. Nessun caso viene convertito automaticamente. [Modelli patologici](DISEASE-MODELS.md) · [Percorsi per i formatori](INSTRUCTOR-WORKFLOWS.md)

## Autorità

| Dato o operazione | Tradizionale | Dinamica | Ibrida |
| --- | --- | --- | --- |
| Vitali iniziali, impostazioni polmonari e condizioni metaboliche | Stato della fase iniziale | Prima fase e configurazione del paziente | Prima fase e configurazione del paziente |
| FC, PAS, PAD, FR, SpO₂ ed EtCO₂ dopo l'avvio | Valori della fase, azioni della regia e comportamento esistente del dispositivo | Motori fisiologici e misure dei dispositivi | Motori fisiologici e misure dei dispositivi, con eventuale proiezione manuale a tempo |
| Ritmo, arresto, compressioni e ROSC | Fasi e comandi di regia esistenti | Comandi espliciti del formatore e motore di rianimazione | Comandi espliciti del formatore e motore di rianimazione |
| Temperatura, ischemia ECG e sensori | Impostazioni di fase | Impostazioni esplicite della fase o del formatore | Impostazioni esplicite della fase o del formatore |
| Patologia e terapie | Valori e interventi scritti nel caso | Patologia iniziale, interventi espliciti della regia e registri dei motori correnti | Come in modalità dinamica, con eventuale azione causale o modifica patologica all'ingresso di fase |
| Diagnostica associata | Archivio dei reperti e storyboard | Archivio dei reperti, fase e pubblicazione | Archivio dei reperti, fase e pubblicazione |
| EGA dinamica | Percorso fisiologico assente dal caso tradizionale | Compartimenti della sessione al tempo del prelievo | Compartimenti della sessione al tempo del prelievo |

Una fase dinamica o ibrida conserva la terapia e i compartimenti accumulati. Applica soltanto il contesto esplicito, ossia temperatura, pattern ischemico e disponibilità di elettrodi, sensori e misure. Una fase può richiedere una NIBP e mostrare un reperto già associato al caso. I comandi di ventilazione rimangono disponibili attraverso i flussi esistenti. La trasmissione ai partecipanti rispetta il destinatario scelto in regia. I campioni generati sono identificati come EGA e possono essere pubblicati con i template SIMTACT o POCT.

## Inizializzazione

Il primo ingresso usa i vitali della prima fase e i campi polmonari eventualmente presenti. I valori omessi usano le impostazioni adulte nominali. Il modello richiede un ingresso adulto in ritmo sinusale con una combinazione di pressione e frequenza rappresentabile dall'emodinamica corrente. L'editor e il server respingono una combinazione incompatibile, lasciando al formatore la correzione dei vitali iniziali. Gli offset patologici contribuiscono ai driver dei tick successivi.

Il paziente può avere condizioni iniziali di Hb, lattato, bicarbonato e PaCO₂. Bicarbonato e PaCO₂ definiscono insieme l'equilibrio acido-base iniziale. La durata pregressa modifica il carico patologico secondo il profilo scelto. La storia metabolica e farmacologica precedente va rappresentata con valori iniziali e terapie dichiarate. I boli e le infusioni iniziali entrano nel registro a tempo zero con vie e unità convalidate dal motore farmacologico. Il peso opzionale usa i limiti già applicati a quel motore. [Modello metabolico](METABOLISM.md) · [Farmacologia](PHARMACOLOGY.md)

## Formato e azioni

La configurazione si aggiunge al formato corrente. I campi di presentazione delle fasi, i rami `dopo` e i riferimenti `mostra` hanno lo stesso ruolo dei casi tradizionali.

```json
{
  "titolo": "Esercitazione sintetica",
  "monitor": "icu",
  "diseaseScenario": {
    "version": 1,
    "mode": "hybrid",
    "initial": {"profile": "hemorrhage", "severity": "moderate", "progression": true},
    "patient": {
      "metabolism": {"hemoglobin": 11.5, "lactate": 3.2, "bicarbonate": 19, "paco2": 34},
      "respiration": {"fio2": 0.3}
    }
  },
  "fasi": [
    {"nome": "Ingresso", "stato": {"hr": 98, "sys": 108, "dia": 68}},
    {"nome": "Controllo della fonte", "stato": {}, "diseaseAction": {"type": "control"}}
  ]
}
```

In modalità ibrida ogni fase può contenere una sola azione. `diseaseAction` accetta `control` per l'emorragia e `relieve` per l'ostruzione, con una frazione residua facoltativa. Il motore patologico valuta l'applicabilità alla condizione effettiva raggiunta dal paziente, anche dopo un ramo alternativo. `physiologyAction` accetta:

- `replace-disease` con `config` conforme al contratto patologico.
- `clear-disease` per rimuovere esplicitamente il substrato corrente.
- `pause` per sospendere il clock.
- `override` con un sottoinsieme di `values` fra `hr`, `sys`, `dia`, `rr`, `spo2` ed `etco2`, e una durata di 1–300 secondi simulati. La durata predefinita è 30 secondi.

L'override proietta i valori dichiarati a regia e dispositivi mentre il motore continua a evolvere. Le EGA campionano i compartimenti fisiologici sottostanti. Un comando manuale con cessione del clock è un'azione distinta e interrompe la progressione. Alla ripresa, il motore usa le condizioni raggiunte e può richiedere valori compatibili con il suo campo di rappresentazione.

## Avanzamento, riconnessione e riavvio

Il Durable Object risolve il documento della struttura o della libreria DEV isolata. I sei esempi sono distribuiti con l'applicazione. Un comando di scenario porta un identificativo di operazione. I comandi sul caso in esecuzione includono anche la generazione del caso e la revisione della fase. Il server conserva le ultime 64 ricevute e respinge le scritture con generazione o revisione superate. Ogni azione di fase viene considerata una volta per generazione. La ripetizione può ripresentare il reperto e richiedere una nuova NIBP. Una visita successiva a una fase già attraversata conserva gli esiti e i compartimenti correnti.

**Pausa** conserva stato, tempo, terapia e campioni. **Riprendi** acquisisce il clock e continua dalla condizione raggiunta. **Manuale** consegna i vitali alla regia finché il formatore sceglie di riprendere. **Riavvia** rilegge l'istantanea iniziale acquisita all'avvio dello scenario e crea una nuova generazione, con tempo, patologia, terapie e prelievi riportati alle condizioni iniziali. **Concludi** chiude il caso gestito e torna alla sessione libera.

Regie che si riconnettono ricevono la definizione fissata a inizio caso. Gli aggiornamenti periodici trasmettono lo stato di esecuzione. Monitor, ventilatore e schermo partecipanti ricevono misure e reperti previsti dai rispettivi ruoli. Al momento del riavvio si riusa la definizione fissata. Per avviare un altro caso o usare una modifica salvata durante l'esercitazione, si conclude esplicitamente il caso corrente e si avvia quello desiderato dalla libreria.

La perdita del collegamento o la sospensione degli invii da parte del browser proprietario mette in pausa il caso. Quando la pagina è di nuovo attiva, la regia può riprendere dallo stato conservato.
