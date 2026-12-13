# Noradrenalina e dobutamina · confronto didattico

In **Regia → Terapie** usare le due voci esistenti. Le infusioni hanno identificatori distinti, velocità modificabili e comandi di arresto indipendenti. Il registro conserva gli interventi. Il tempo simulato governa arrivo, esposizione e decadimento anche dopo l'arresto di una pompa. Il modello integrato si attiva anche se il caso adulto era partito con la sola emodinamica.

## Come leggere i risultati

Le prove partono dai [tre fenotipi del cuore sinistro](A1-LEFT-HEART.md). Dopo un minuto spontaneo e un minuto in NIV si replica lo stesso paziente su quattro percorsi. I valori sono calcolati al minuto 7 prima delle oscillazioni visualizzate. I casi avversi servono a verificare il software. Gli ingressi di prova non rappresentano suggerimenti terapeutici.

| Fenotipo | Percorso | PA mmHg | FC/min | Portata L/min | DO₂ mL/min | VO₂ mL/min | Domanda O₂ mL/min |
|---|---|---:|---:|---:|---:|---:|---:|
| SCAPE | Controllo | 142/86 | 107 | 4,31 | 789 | 244 | 244 |
| SCAPE | Noradrenalina | 152/95 | 104 | 4,27 | 776 | 249 | 249 |
| SCAPE | Dobutamina | 171/96 | 117 | 6,26 | 1165 | 266 | 266 |
| SCAPE | Entrambe | 181/105 | 114 | 6,24 | 1158 | 265 | 265 |
| Congestizio | Controllo | 97/70 | 101 | 3,93 | 637 | 245 | 245 |
| Congestizio | Noradrenalina | 104/77 | 98 | 3,83 | 615 | 251 | 251 |
| Congestizio | Dobutamina | 115/77 | 112 | 6,11 | 1017 | 256 | 256 |
| Congestizio | Entrambe | 123/85 | 109 | 5,98 | 992 | 261 | 261 |
| Shock | Controllo | 71/54 | 118 | 1,74 | 266 | 173 | 249 |
| Shock | Noradrenalina | 77/58 | 118 | 1,90 | 290 | 188 | 252 |
| Shock | Dobutamina | 102/74 | 129 | 3,10 | 501 | 257 | 257 |
| Shock | Entrambe | 111/82 | 127 | 3,07 | 484 | 262 | 262 |

**Domanda per il debriefing.** Nello shock, passando dalla sola dobutamina all'associazione, la pressione cresce. Che cosa succede invece alla portata, al trasporto e alla domanda di ossigeno?

## Meccanismi e ipotesi

- La noradrenalina aumenta il tono venoso e arterioso, con un contributo inotropo. Il volume venoso sotto tensione può crescere a volume totale costante. L'effetto diretto sulla frequenza si combina con il baroriflesso.
- Per la dobutamina il guadagno inotropo cresce con la funzione contrattile residua prima del farmaco. La componente cronotropa pesa di più ad alta esposizione. Il contributo arterioso è vasodilatante e quello venoso è debolmente negativo. Il tono risultante dipende anche dai riflessi e dagli altri farmaci.
- Il motore stima il costo cardiaco aggiuntivo confrontando due proiezioni istantanee dello stesso stato, con e senza gli effetti diretti dei due agenti. Mantiene fissi riempimento, riflessi e altri farmaci. L'indice combina prodotto frequenza per pressione sistolica normalizzato a 75 × 120 (65%) e contrattilità relativa (35%). Il 10% della differenza positiva incrementa il moltiplicatore di domanda sistemica fino a 0,18 punti aggiuntivi. Il contributo è escluso durante il modello di rianimazione. Il trasporto limita il consumo effettivo e il bilancio metabolico viene aggiornato una volta sola.
- Si tratta di un indice sperimentale. Non misura il consumo miocardico in isolamento e non predice perfusione coronarica, ischemia, aritmie o risposta individuale. Le curve e i coefficienti richiedono revisione clinica. Nella prova di shock le resistenze sistemiche di partenza raggiungono il limite del modello, 28,8 mmHg·min/L. Questo può attenuare la risposta pressoria alla noradrenalina. Rivedere anche l'entità dell'aumento di portata con dobutamina.

## Prove e recupero

Eseguire `node scripts/vasoactive-response.mjs` e `node --test tests/vasoactive-response.test.mjs`. Sono inclusi il confronto per ordine di avvio, il recupero dello stato serializzato, l'arresto selettivo e una prova estrema con SCAPE senza NIV. Se la pressione supera il dominio rappresentabile, lo scenario si ferma all'ultimo passo valido. Durante questa pausa lo stop blocca le somministrazioni future. Poiché il tempo è fermo, gli effetti residui restano presenti. Il comando avanzato di azzeramento rimuove **tutte** le infusioni e gli effetti farmacologici. È un intervento del formatore da registrare nel debriefing.

Riferimenti qualitativi per [ritorno venoso e noradrenalina](https://pmc.ncbi.nlm.nih.gov/articles/PMC6291609/), [inotropi e vasopressori nello shock cardiogeno](https://doi.org/10.1002/ejhf.3162) e [variabilità della risposta alla dobutamina](https://pmc.ncbi.nlm.nih.gov/articles/PMC12399504/).
