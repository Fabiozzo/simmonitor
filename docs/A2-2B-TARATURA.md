# A2.2b · Taratura dell'apnea su studi pubblicati

**16 dicembre 2026 · Simulatore didattico.** I nuovi esercizi con profilo iniziale sano B usano una nuova velocità di scambio della CO₂. Restano invariati la formula delle riserve di O₂ e il volume polmonare a riposo di B. Il confronto [A2.2](A2-2-APNEA.md) attribuiva troppo peso all'ingresso passivo di ossigeno perché metteva a confronto adulti con riserve polmonari diverse.

## Ossigeno · confronto con Edmark

[Edmark e colleghi, Anesthesiology 2003](https://pubmed.ncbi.nlm.nih.gov/12502975/), [testo integrale, tabelle 1 e 2](https://www.anesthesiaprimer.com/AP/Ch24Oxygen/OptimalO2atInduction.pdf). Trentasei donne, non fumatrici, ASA I–II. I tempi fino a SpO₂ 90% riguardano 35 partecipanti. Le misure di capacità funzionale residua (FRC) sono in posizione supina. Nel protocollo si passava da respirazione spontanea a ventilazione in maschera durante l'induzione, poi a intubazione senza gas fresco collegato durante l'apnea.

| FiO₂ | FRC di gruppo | Tempo pubblicato ± DS | Simulato | Scarto | Simulato con sola FRC portata a 2,5 L |
|---|---:|---:|---:|---:|---:|
| 60% | 1,9 L | 213 ± 69 s | 242 s | +29 s | 312 s |
| 80% | 1,9 L | 303 ± 59 s | 314 s | +11 s | 406 s |
| 100% | 1,8 L | 411 ± 84 s | 403,5 s | −7,5 s | 550,5 s |

Il [banco di prova](../scripts/a2-calibration.mjs) usa le medie di gruppo di FRC, Hb, peso, consumo di O₂ a riposo, durata dell'ossigenazione e FiO₂. L'esito è il primo campione con saturazione arrotondata ≤ 90%, a passi di 0,5 s. La frazione di O₂ nel compartimento polmonare prima dell'apnea è 53,3%, 73,3% e 93,3%, confrontata come approssimazione con le frazioni espiratorie finali pubblicate di 53%, 75% e 93%.

Questa è una ricostruzione parziale. La ventilazione alveolare resta costante, con EtCO₂ di partenza a 4,80 kPa, shunt 5% e portata 5,25 L/min. Non sono riprodotti farmaci, andamento della PEEP, atelettasie da assorbimento o ritardo del saturimetro. Nessuna correzione individuale dei tempi. Rientrare in una deviazione standard descrive uno scarto, senza costituire una validazione.

Nel caso B standard con FRC 2,5 L e tre minuti di ossigenazione a FiO₂ 1 resta il valore di 561,5 s. Nella prova con gli altri parametri di Edmark al 100%, la sola variazione di FRC da 2,5 a 1,8 L riduce il risultato di 147 s. Non si può quindi attribuire l'intero scarto precedente alla pervietà delle vie aeree.

## CO₂ · taratura e verifica

[Kobayashi e Yokoyama, Masui 1994](https://pubmed.ncbi.nlm.nih.gov/7933492/) hanno studiato quattro minuti di apnea in 15 adulti anestetizzati senza flusso continuo di ossigeno. Tre gruppi con EtCO₂ iniziale differente. La prova ripete i tre livelli iniziali con un adulto sintetico di 70 kg a portata costante. Il risultato comune ai tre livelli dipende anche dalla linearità delle equazioni.

| Aumento della PaCO₂ in ciascun minuto | Studio | Modello precedente | Nuovo modello |
|---|---:|---:|---:|
| 1 | 1,31 ± 0,25 kPa | 0,98 | 1,28 |
| 2 | 0,45–0,59 kPa | 0,51 | 0,59 |
| 3 | 0,45–0,59 kPa | 0,51 | 0,51 |
| 4 | 0,45–0,59 kPa | 0,51 | 0,51 |

Per il caso B completo con feedback circolatorio e variabilità spenta, in aria ambiente dopo tre minuti di assestamento, la PaCO₂ passa da 5,21 a 6,47 kPa nel primo minuto, poi a 6,64 a 75 s. Dopo cinque minuti di respirazione spontanea è 5,55 kPa. La SpO₂ a 75 s resta 83%. La calibrazione usa l'aumento della PaCO₂, senza imporre valori a tempi prestabiliti.

### Scelta del parametro

Il [motore](../public/metabolism-core.js) mantiene le capacità dei due compartimenti, la produzione e l'eliminazione. Il trasporto è proporzionale alla portata e alla differenza di pressione tra tessuti e sangue. L'inizializzazione utilizza lo stesso coefficiente per il gradiente a riposo. La ricerca numerica esplora da 1 a 10 a passi di 0,01 con VO₂ 245 mL/min e portata 5,25 L/min. Conserva i candidati che rispettano l'intervallo pubblicato per ciascuno dei minuti 2–4 e minimizza lo scarto nel primo. Il coefficiente effettivo passa da 6,7 a 3,71 mL CO₂/(L sangue × mmHg). È un parametro del simulatore stimato sul campione di riferimento, non una costante fisiologica universale.

La scelta modifica anche il gradiente tissutale iniziale e può influenzare recupero e risposta a variazioni di portata. Il modello viene fissato quando si creano le riserve e conservato durante riaperture e cambi di fase, anche se una copia del caso sano sviluppa una patologia. Gli esercizi già avviati senza identificatore e i casi con profilo patologico iniziale conservano il coefficiente precedente. L'estensione ai pazienti critici rimane da valutare separatamente.

### Verifica tecnica

Con Node 24.24.0 eseguire dalla radice del progetto

```sh
node scripts/a2-calibration.mjs
node scripts/a2-apnea.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

Per la sensibilità alla FRC ripetere simulate passando la stessa riga di groups con frc a 2,5. I [quattro test aggiunti](../tests/a2-calibration.test.mjs) controllano tempi e riserve di O₂, bilanci, incremento della CO₂, continuità e compatibilità con sessioni precedenti. 392 test automatici e cinque integrazioni superati. Cinque verifiche di aggiornamento storico saltate per archivi assenti. Nessuna modifica grafica o pubblicazione. Restano da verificare indipendentemente altre popolazioni e le curve individuali. Questi tempi non sono limiti di sicurezza clinici.
