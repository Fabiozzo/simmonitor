# A2.3c · Drive, fatica e risposta alla NIV nella BPCO

**Esito tecnico positivo, taratura clinica aperta.** Il modello distingue il calo della richiesta respiratoria, la riduzione della capacità muscolare e l’inibizione centrale. Non attribuisce automaticamente la riduzione della FR all’esaurimento e non determina un esito terapeutico. Le prove sono didattiche.

## Due decorsi con la stessa FR finale

Il caso dinamico sim-ex-copd respira spontaneamente per due minuti. Da lì si applica la NIV con PEEP 5 cmH₂O e FiO₂ 0,30. Varia solo il supporto. I minuti decorrono dall’avvio del caso. La richiesta è una frequenza teorica ricavata dai gas, distinta dal drive neurale misurabile con elettromiografia.

| ΔPS cmH₂O | Min | Richiesta /min | FR /min | VA L/min | PaCO₂ kPa | pH | Coscienza simulata |
|---:|---:|---:|---:|---:|---:|---:|---|
| 4 | 5 | 30 | 30 | 2,13 | 9,10 | 7,291 | vigile |
| 4 | 35 | 40 | 38 | 1,41 | 11,93 | 7,193 | obnubilato |
| 4 | 40 | 45 | 20 | 1,13 | 13,11 | 7,158 | non responsivo |
| 4 | 60 | 45 | 20 | 1,59 | 14,73 | 7,115 | non responsivo |
| 10 | 5 | 26 | 26 | 3,67 | 8,19 | 7,330 | vigile |
| 10 | 35 | 20 | 20 | 3,92 | 6,38 | 7,419 | vigile |
| 10 | 60 | 20 | 20 | 3,94 | 6,32 | 7,423 | vigile |

Nel primo ramo la riserva al minuto 35 è ancora al 41%. La riduzione della FR deriva dall’inibizione centrale già presente nel modello. La minore attività permette poi alla riserva muscolare di risalire anche mentre l’acidosi peggiora. Per il debriefing contano andamento dell’EGA, ventilazione e coscienza insieme. [Duan et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC6766459/) hanno valutato più variabili a 1–2 ore. Qui non calcoliamo il punteggio HACOR né traduciamo gli stati di coscienza in Glasgow.

## Isolamento della fatica muscolare

Nel [motore](../public/respiratory-core.js) la richiesta e la frequenza sostenibile diventano due variabili interne distinte. Il fattore già applicato alla frequenza sotto il 30% di riserva ora riduce anche il carico tollerabile. Il carico relativo è la pressione residua moltiplicata per la frazione inspiratoria e divisa per 5,2 cmH₂O × fattore di capacità. Il fattore vale 1 sopra il 30% e scende linearmente fino a 0,55 a riserva nulla. Il recupero è modulato dalla frazione della domanda metabolica globale di O₂ soddisfatta, limitata fra 0 e 1. Si tratta di un’approssimazione della disponibilità energetica, senza misura diretta della perfusione diaframmatica.

Il [banco di prova](../scripts/a2-fatigue.mjs) mantiene fissi gas, richiesta di 32/min e disponibilità di O₂. Riserva iniziale 32%, R 22, C 60. Dopo 10 minuti, due rami identici proseguono senza supporto oppure con ΔPS 12 e PEEP 5.

| Min | Supporto | Riserva | FR /min | VT mL | VA L/min |
|---:|---|---:|---:|---:|---:|
| 1 | assente | 30,7% | 32 | 202 | 1,17 |
| 10 | assente | 20,5% | 28 | 180 | 0,56 |
| 20 | assente | 12,4% | 24 | 173 | 0,36 |
| 20 | dal minuto 10 | 53,9% | 32 | 327 | 3,67 |

Solo qui la riduzione di FR avviene mantenendo invariata la richiesta e senza depressione centrale. I gas bloccati isolano il meccanismo ed escludono qualsiasi interpretazione clinica dei tempi. [Bellemare e Grassino](https://pubmed.ncbi.nlm.nih.gov/7174413/) studiarono il rapporto pressione-tempo in quattro soggetti sani. Il carico relativo simulato non equivale al loro TTdi. [Marchioni et al.](https://pubmed.ncbi.nlm.nih.gov/31819395/) rilevarono un’associazione inversa fra pressione transdiaframmatica e PEEP intrinseca dinamica nei pazienti con fallimento della NIV. Nessuno dei due lavori calibra i coefficienti usati qui. I risultati discordanti di [Juan et al.](https://pubmed.ncbi.nlm.nih.gov/6422298/) e [dello studio sulla stimolazione frenica](https://pubmed.ncbi.nlm.nih.gov/9154862/) sconsigliano di dedurre una perdita fissa di forza dalla sola PaCO₂.

## Confronto indipendente a un’ora

[Impostazioni della prova A2.3](A2-3-BPCO.md) con lVd 45%, FiO₂ 0,22, PEEP 5 e gas iniziali del sottogruppo con insuccesso della NIV di [Shaheen et al., tabella 14](https://doi.org/10.4103/ejb.ejb_112_17). PaCO₂ iniziale 82,7 mmHg (11,03 kPa), pH 7,25. A un’ora la media pubblicata è 77 mmHg (10,27 kPa), pH 7,27. Il simulatore raggiunge 8,81 kPa e 7,332 con ΔPS 10 oppure 7,66 kPa e 7,384 con ΔPS 12. Lo scarto sulla PaCO₂ è rispettivamente −1,46 e −2,61 kPa.

La risposta è troppo favorevole rispetto alla media di questo sottogruppo selezionato per esito. La sola corrispondenza dei gas iniziali lascia indeterminati carico, forza, perdite e supporto effettivo. Per tarare la transizione servono serie temporali associate di VT, FR, pressioni, perdite, attività muscolare ed EGA. Nessun aggiustamento automatico in base all’esito desiderato.

## Verifiche con Node 24

```sh
node scripts/a2-fatigue.mjs
node --test tests/a2-fatigue.test.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

404 test superati e 5 integrazioni riuscite. Cinque prove storiche saltate per archivi assenti. I [nuovi test](../tests/a2-fatigue.test.mjs) coprono variabilità, carico, disponibilità di ossigeno, arresto, drive nullo e passi di 0,25–1 s. Le tabelle dello script A2.3 coincidono con quelle prima della modifica. Nessun cambiamento grafico o deploy.
