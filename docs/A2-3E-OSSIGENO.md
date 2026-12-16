# A2.3e · Ossigeno e ritenzione di CO₂ nella BPCO

**Esperimento opzionale.** Duplicare un esempio BPCO dinamico e aprire Configurazione avanzata del paziente → Respirazione iniziale → Sensibilità all’ossigeno sperimentale. Il campo vuoto o 0 mantiene il comportamento precedente. Il valore 100 corrisponde alla massima risposta sperimentale, senza significato prognostico. I tre profili A2.3d restano invariati. Ogni profilo può essere provato a sensibilità diverse.

## Prova a 20 minuti

[Script](../scripts/a2-oxygen.mjs) con riserva conservata, variabilità disattivata, respiro spontaneo, SpO₂ iniziale 86% e PaCO₂ 8,53 kPa. Si varia solo la FiO₂ all’interno di ciascuna coppia. La FiO₂ 1,00 serve come condizione sperimentale estrema. Nessuna indicazione terapeutica.

| Sensibilità | FiO₂ | SpO₂ | PaCO₂ kPa | pH | VA L/min | Stato |
|---:|---:|---:|---:|---:|---:|---|
| 0 | 0,30 | 94% | 9,90 | 7,261 | 1,71 | Vigile |
| 0 | 1,00 | 100% | 9,61 | 7,271 | 1,86 | Vigile |
| 25 | 0,30 | 93% | 9,92 | 7,260 | 1,70 | Vigile |
| 25 | 1,00 | 100% | 9,93 | 7,260 | 1,74 | Vigile |
| 100 | 0,30 | 93% | 9,97 | 7,258 | 1,70 | Vigile |
| 100 | 1,00 | 100% | 10,82 | 7,228 | 1,39 | Obnubilato |

A sensibilità massima lo scarto fra i due rami è +0,85 kPa. L’aumento dall’inizio del ramo ad alta FiO₂ è +2,29 kPa e comprende l’evoluzione spontanea della malattia. Con NIV simulata da subito a ΔPS 7 e PEEP 5, FiO₂ 1,00, si osservano 8,62 kPa. Dopo 20 minuti senza supporto a FiO₂ 1,00 il [test di recupero](../tests/a2-oxygen.test.mjs) modifica contemporaneamente FiO₂ e supporto. Dopo altri 10 minuti si ottengono 9,39 kPa e pH 7,280. Il confronto combinato non isola i singoli effetti.

## Scelte fisiologiche

- **Distribuzione ventilazione/perfusione.** La PaO₂ del passo precedente modula la quota di ventilazione alveolare inefficace. La risposta cresce linearmente fra 75 e 175 mmHg (10–23,3 kPa), con un massimo di 12 punti percentuali aggiuntivi e costante di tempo di 120 s. Si aggiorna il medesimo input polmonare che arriva al ventilatore. È una semplificazione della perdita di vasocostrizione ipossica, priva di compartimenti regionali.
- **Effetto Haldane.** All’aumento della SaO₂ arteriosa rispetto all’avvio, la capacità apparente del compartimento arterioso per la CO₂ si riduce di 0,25% per punto di saturazione, scalata per Hb/14 e limitata al 6%. La transizione dipende dalla perfusione, con costante di 15 s a 5 L/min. A flusso nullo la quota resta ferma. Il calcolo modifica la relazione fra massa e pressione preservando il bilancio produzione meno eliminazione. Modella solo il versante dell’ossigenazione sopra la saturazione iniziale.
- **Drive.** Il termine preesistente basato sulla saturazione arteriosa resta attivo una sola volta, insieme ai segnali di PaCO₂ e pH. La risposta neurologica segue il modello A2.3c. Nessuna regola assegna direttamente l’obnubilamento a una FiO₂.

L’indice di sensibilità scala entrambi i nuovi contributi. È una scelta didattica per limitare i controlli. Non implica una correlazione biologica dimostrata fra i due meccanismi. Costanti e limiti restano ipotesi di simulazione.

## Confronto scientifico

[Robinson et al., 2000](https://pubmed.ncbi.nlm.nih.gov/10806149/) studiarono 22 riacutizzazioni. Dopo almeno 20 minuti di O₂ al 100%, la variazione media di PaCO₂ era +1,11 kPa nei 12 pazienti con ritenzione e −0,17 kPa negli altri 10. Il simulatore riproduce risposte differenti, ma anche nel ramo disattivato la PaCO₂ aumenta rispetto all’inizio. L’aumento a sensibilità massima supera la media pubblicata. Lo scarto fra rami a 20 minuti non equivale alla variazione prima/dopo dello studio. La ventilazione minuto finale è 7,42 L/min nel ramo più sensibile. Non è stata riprodotta una fase di stabilizzazione identica allo studio.

[Abdo e Heunks, 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3682248/) discutono l’eterogeneità degli effetti su ventilazione, distribuzione V/Q e trasporto della CO₂. Le fonti sostengono i meccanismi esplorati. La taratura quantitativa e la verifica su dati individuali rimangono aperte.

## Riproduzione

```sh
node scripts/a2-oxygen.mjs
node --test tests/a2-oxygen.test.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

412 test superati e 5 integrazioni riuscite. Cinque prove storiche saltate per archivi assenti. Verificati bilancio della CO₂, persistenza JSON, indipendenza dai valori visualizzati, EGA senza EtCO₂ in NIV e logica dell’editor in quattro lingue con DOM simulato. Nessuna verifica grafica in browser o pubblicazione.
