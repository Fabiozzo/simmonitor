# A2.1b · Quale adulto stabile all'avvio?

**Configurazione B confermata da Fabio.** Il nuovo caso didattico **Adulto sano a riposo** usa la configurazione B, con SpO₂ 97% e PaO₂ 11,81 kPa al tempo zero. La A conserva l'impostazione polmonare corrente e produce SpO₂ 96%. Entrambe superano la prova di stabilità. Questa scelta riguarda solo il riferimento sano. I casi scritti dal formatore possono richiedere transitori intenzionali.

## Uso in regia sul branch di consolidamento

Aprire **Casi → Esempi fisiologici → Adulto sano a riposo**. Il caso ibrido imposta la variabilità cardiorespiratoria e la riserva renale al 100%. La prima gasometria è disponibile al tempo zero. **Rivalutazione** conserva la storia del paziente. **Riavvia** riparte dalle riserve iniziali. Se un ventilatore è già acceso e collegato, il primo campione rappresenta il paziente appena prima del supporto, che agisce dal primo passo simulato.

**Duplica e modifica** permette di personalizzare il caso. Per conservare il calcolo automatico, lasciare vuoti SpO₂, EtCO₂ e PaCO₂. Un valore esplicito in uno dei tre campi seleziona l'inizializzazione ordinaria per tutto il gruppo. Anche terapie all'ingresso, azioni fisiologiche nella prima fase, ostruzione, ventilazione manuale, arresto del respiro e assenza di una soluzione utilizzabile escludono il calcolo. Una patologia può essere introdotta con **Cambia patologia** in una fase successiva.

Il profilo iniziale sano è indipendente dal catalogo delle patologie. Nessuna BPCO transitoria, nessuna modifica ai valori predefiniti dei casi precedenti. I dati della tabella seguente provengono dal confronto sperimentale precedente all'integrazione.

## Confronto a parità di ventilazione e perfusione iniziali

Adulto sintetico di [A2.1](A2-1-BASELINE.md), 70 kg, FiO₂ 0,21, FR 14, ventilazione alveolare 4,437 L/min, portata iniziale 5,25 L/min. PaO₂ in kPa con variabilità spenta.

| Avvio | Shunt impostato | Shunt effettivo iniziale | 0 min | 1 min | 5 min | 20 min | 60 min | SpO₂ |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| A2.1 esistente | 5% | 7,97% | 12,075 | 11,118 | 10,961 | 10,959 | 10,956 | 97 → 96% |
| A · Equilibrio | 5% | 7,97% | 10,969 | 10,963 | 10,961 | 10,959 | 10,956 | 96% |
| B · Equilibrio | 2% | 4,97% | 11,809 | 11,809 | 11,808 | 11,807 | 11,804 | 97% |

Con variabilità attiva la PaO₂ nell'ora copre 10,914–10,986 kPa in A e 11,749–11,841 kPa in B. La SpO₂ arrotondata resta rispettivamente 96 e 97%. La PaCO₂ iniziale è 5,209 kPa in entrambe. Il confronto A2.1 → A isola l'inizializzazione. Il confronto A → B isola il parametro di shunt. L'assenza di deriva si ottiene già con A.

### Origine del transitorio

La [meccanica respiratoria](../public/respiratory-core.js) applica un termine aggiuntivo quando PEEP + auto-PEEP è inferiore a 5 cmH₂O, anche in respiro spontaneo. Con auto-PEEP 0,057 e PEEP zero il contributo è di 2,966 punti percentuali. Lo shunt indicato rappresenta quindi una componente di quello effettivo. La differenza tra la saturazione prescritta e quella sostenibile dalle riserve determina il transitorio. Nessuna modifica alla formula della PEEP o ai valori predefiniti. La B varia il solo dato del caso di riferimento. Non sottrarre automaticamente tre punti agli altri pazienti.

Una [misura sperimentale su un soggetto sano in iperossia](https://pmc.ncbi.nlm.nih.gov/articles/PMC12907576/) offre un termine di confronto per lo shunt. Condizioni e metodo differiscono dalla simulazione in aria ambiente. La scelta B riproduce la saturazione iniziale desiderata nel caso didattico.

### Calcolo sperimentale

La funzione restingGasBalance in [metabolism-core.js](../public/metabolism-core.js) viene chiamata dal banco di prova e all’avvio del profilo sano. Allinea le riserve polmonari ed ematiche di O₂ imponendo che ventilazione netta, trasferimento e consumo coincidano. Usa il contenuto di fine capillare e sottrae l'estrazione moltiplicata per shunt / (1 − shunt). Impone produzione, trasporto ed eliminazione uguali per CO₂. Ricalcola EtCO₂ dalla PaCO₂ e pH dal tampone conservato. In questa modalità la PaCO₂ iniziale esplicitamente prescritta cede il posto al valore di equilibrio. Questo è uno dei motivi per tenerla separata dagli scenari correnti.

Nessun preriscaldamento del paziente o avanzamento di orologi, infusioni e diuresi. L'equilibrio riguarda i gas con meccanica media e portata iniziale fissate. La successiva evoluzione cardiocircolatoria resta libera. Il calcolo rifiuta sessioni già avanzate, apnea, ostruzione, bassa portata e trasporto insufficiente nelle prove. Il limite di portata è una restrizione sperimentale. Con drive 12 e 16, a shunt impostato 5%, la PaCO₂ di equilibrio passa rispettivamente a 6,070 e 4,567 kPa. Dopo l'avvio l'ossigeno mantiene effetto e reversibilità.

## Variabilità e risposta renale

- **Variabilità.** Tra i minuti 5 e 20, con variabilità attiva, portata 5,215–5,230 L/min e ventilazione alveolare 4,095–4,785 L/min. Le oscillazioni respiratorie influenzano anche il circolo. FC e PAS osservate oscillano fra 69–81 e 111–123, mentre i valori di base arrotondati rimangono 75 e 117. La risposta cronotropa interna varia fra 0,00289 e 0,00473. Reimmettere le pressioni visualizzate nel riflesso rischierebbe di contare due volte parte della modulazione. Prima di modificare il circuito servono confronti di fase tra respiro, intervallo RR e pressione battito per battito. [Riferimento sperimentale](https://pubmed.ncbi.nlm.nih.gov/25381630/).
- **Rene.** Nove traiettorie di un'ora nella configurazione A. Con 0, 250 e 500 mL somministrati tra i minuti 5 e 10, la raccolta resta identica a parità di riserva. A riserva 100, 25 e 0% si raccolgono rispettivamente 61,69, 15,42 e 0 mL. La filtrazione ha raggiunto il limite per ciascuna riserva. La redistribuzione resta attiva. Il carico da 500 mL con riserva 100% lascia +103,72 mL vascolari e +334,59 mL interstiziali. Il modello non distingue il tipo di cristalloide. Lo [studio crossover di Lobo e colleghi](https://pubmed.ncbi.nlm.nih.gov/12519083/) usa carichi e soluzioni differenti. Rimane aperta la taratura della risposta al carico. Nessun coefficiente empirico aggiunto.

## Verifica e riproduzione

Eseguire dalla radice con Node 24.24.0.

```sh
node scripts/a2-equilibrium.mjs
node --test tests/a2-equilibrium.test.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

[Script](../scripts/a2-equilibrium.mjs) · [Sette prove di regressione](../tests/a2-equilibrium.test.mjs). Tutti i 372 test automatici superati. Cinque integrazioni superate, cinque prove storiche saltate per archivi assenti. Quattro traiettorie da un'ora riprodotte dopo serializzazione a metà percorso, con controllo dei bilanci. Il JSON completo delle sei traiettorie originali di A2.1 è identico byte per byte a quello generato prima delle modifiche. Nessuna prova browser, modifica alla regia o pubblicazione. Il confronto è interno al simulatore e richiede revisione clinica.


### Verifiche dopo l'integrazione di B

- 376 test automatici superati. La prova su un'ora comprende il cambio di fase dopo 20 minuti, il ripristino da JSON e il riavvio. Altre prove coprono gas manuali, patologia successiva e NIV già attiva.
- Cinque integrazioni superate, inclusi avvio via WebSocket e prima EGA fisiologica del nuovo caso. Cinque prove di aggiornamento storico saltate per archivi assenti.
- Editor verificato con DOM simulato in italiano, tedesco, francese e inglese. Chromium locale assente. Resta da verificare la resa grafica su dispositivi reali.
- Il JSON delle sei traiettorie A2.1 coincide ancora byte per byte con quello precedente all'integrazione. Il comportamento renale e la modulazione cardiovascolare restano quelli descritti sopra. Nessun deploy.
