# A2.3 · BPCO riacutizzata e NIV

**Esito parziale.** La meccanica distingue il supporto efficace da una perdita o dalla rimozione della maschera. L’entità della risposta emogasanalitica dipende molto dallo spazio morto. Una singola correzione del profilo standard rischia di peggiorare la simulazione di altri pazienti. La taratura è quindi circoscritta al [caso sperimentale](../scripts/a2-copd.mjs). Il caso didattico, il motore e le sessioni esistenti rimangono invariati.

## Confronto primario a due ore

[Cortegiani et al., Critical Care, 2020](https://doi.org/10.1186/s13054-020-03409-0), tabelle 1–3. Nei 37 pazienti che completano due ore di NIV la PaCO₂ passa da 72,2 a 62,7 mmHg. La variazione media è −9,5 ± 8,5 mmHg, ossia −1,27 ± 1,13 kPa. FR iniziale, pH e saturazione derivano dai dati aggregati del braccio NIV di 39 pazienti. La FR a due ore è 22 ± 4/min. Queste medie e la mediana di SpO₂ non descrivono un singolo paziente.

La copia di sim-ex-copd parte da FR 28, SpO₂ 92%, pH 7,29 e PaCO₂ 9,63 kPa. Ricaviamo il bicarbonato iniziale dall’equazione acido-base del motore. Variabilità disattivata per ripetibilità. NIV dall’inizio, PEEP 5 e ΔPS 12 cmH₂O, FiO₂ 0,22, uomo di 174 cm. Sono impostazioni di prova. Lo studio titolava il supporto verso 6–8 mL/kg e l’ossigeno verso 88–92%. Il VT effettivo non è riportato e le terapie concomitanti non sono riprodotte.

| Quota alveolare lVd (%) | PaCO₂ a 120 min (kPa) | Δ (kPa) | FR/min | VT espirato (mL/kg) | SpO₂ (%) |
|---:|---:|---:|---:|---:|---:|
| 25, valore di partenza | 6,32 | −3,31 | 17 | 6,75 | 94 |
| 35 | 6,81 | −2,82 | 19 | 6,55 | 93 |
| 40 | 7,09 | −2,54 | 21 | 6,37 | 93 |
| **45, candidato** | **7,56** | **−2,06** | **22** | **6,22** | **92** |
| 50 | 8,48 | −1,15 | 26 | 5,65 | 90 |

Fra i cinque punti esplorati, 45 soddisfa contemporaneamente i due obiettivi di protocollo a due ore e riproduce la FR media. A 50 la PaCO₂ è più vicina alla media ma il VT è inferiore all’obiettivo. Il parametro lVd agisce sulla ventilazione residua dopo la sottrazione dello spazio morto anatomico e strumentale. Il rapporto complessivo simulato 1 − VA/VE a due ore è 0,668. Nessuna delle due quantità è stata misurata in questo studio. Lo scarto residuo sulla variazione di PaCO₂ è −0,80 kPa. La deviazione standard fra pazienti serve come riferimento descrittivo nel test, senza valore di soglia diagnostica o di validazione.

| Minuti | PaCO₂ kPa | PaO₂ kPa | pH | FR/min | PEEPi cmH₂O | Riserva simulata % |
|---:|---:|---:|---:|---:|---:|---:|
| 0 | 9,63 | 8,50 | 7,290 | 28 | — | — |
| 1 | 9,50 | 7,93 | 7,295 | 29 | 4,30 | 65 |
| 5 | 9,24 | 7,98 | 7,305 | 29 | 4,35 | 73 |
| 15 | 8,61 | 8,32 | 7,331 | 26 | 4,00 | 87 |
| 30 | 7,92 | 8,55 | 7,361 | 24 | 3,75 | 96 |
| 60 | 7,57 | 8,51 | 7,378 | 23 | 3,40 | 100 |
| 120 | 7,56 | 8,47 | 7,378 | 22 | 3,04 | 100 |

La maggior parte del calo avviene entro un’ora. Il VT raggiunge 6 mL/kg solo intorno a 30 minuti. Le osservazioni a due ore non permettono di confermare la forma della curva iniziale.

## Controllo su un secondo studio

[Shaheen et al., Egyptian Journal of Bronchology](https://doi.org/10.4103/ejb.ejb_112_17), tabella 14. Nel sottogruppo con successo della NIV, PaCO₂ 61,4 → 50,9 mmHg (8,19 → 6,79 kPa) e pH 7,31 → 7,36 a un’ora. Modificando solo i gas iniziali e mantenendo lVd a 45 si ottengono 7,47 kPa e pH 7,343. Qui il calo è **insufficiente** di circa 0,68 kPa. La selezione per esito e i diversi protocolli limitano il confronto. Prima di estendere la taratura occorrono dati longitudinali con VT, perdite e ventilazione minuto negli stessi soggetti, inclusi gli insuccessi.

## Prove sul caso didattico originale

Partenza comune al minuto 2, FiO₂ 0,30 in ogni ramo. Dopo cinque minuti, con solo ossigeno la SpO₂ è 95% e la PaCO₂ 9,28 kPa, con ΔPS 4 sono 95% e 9,30 kPa, con ΔPS 10 sono 97% e 7,93 kPa. Le rispettive riserve muscolari sono 47%, 57% e 68%.

Dal minuto 10 con ΔPS 10 confrontiamo tre alternative al minuto 15.

| Intervento | VA L/min | PaCO₂ kPa | pH | Riserva % |
|---|---:|---:|---:|---:|
| NIV mantenuta | 3,95 | 7,07 | 7,382 | 83 |
| Maschera rimossa, ossigeno mantenuto | 2,81 | 7,91 | 7,342 | 65 |
| Perdita simulata del 45% | 1,30 | 9,16 | 7,289 | 75 |

Ripristinando la NIV dopo la rimozione, al minuto 20 la PaCO₂ scende a 7,19 kPa e il pH sale a 7,377. La penalità della perdita rispetto alla rimozione dipende dall’algoritmo della maschera. [Prinianakis et al.](https://doi.org/10.1183/09031936.03.00010203) motivano il confronto fra lavoro inspiratorio e perdite. Le percentuali di riserva restano indicatori interni.

Con R 22 cmH₂O·s/L e C 60 mL/cmH₂O la costante di tempo è 1,32 s. A VT fisso di 420 mL il test controlla che passando da 12 a 24/min aumenti la PEEPi e che riducendo R a 10 diminuisca. Il prodotto C × PEEPi stima il volume intrappolato nel modello monocompartimentale, circa 258 → 182 mL dal primo al centoventesimo minuto della prova primaria. Non misura direttamente il volume di fine espirazione. Per il meccanismo si veda [Hess, Respiratory Care, 2023](https://doi.org/10.4187/respcare.11069).

## Riproduzione

Con Node 24.24.0 dalla radice del progetto

```sh
node scripts/a2-copd.mjs
node --test tests/a2-copd.test.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

I [quattro nuovi test](../tests/a2-copd.test.mjs) includono la ripresa dopo serializzazione, la variabilità attiva e il confronto fra EGA arteriosa e compartimento simulato. In NIV monitor e ventilatore escludono EtCO₂. Superati 396 test e 5 integrazioni. Altre 5 prove storiche saltate per archivi mancanti. Nessuna verifica grafica o pubblicazione. Uso esclusivo nella simulazione didattica.
