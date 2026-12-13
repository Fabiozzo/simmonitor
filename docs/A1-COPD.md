# A1.4 · BPCO riacutizzata · Dossier per la revisione clinica

12 dicembre 2026 · Caso b-resp · [Base 6400e28](https://github.com/Fabiozzo/simmonitor/commit/6400e28d5dd388b92f67e257dc36cfb02ac8da7c) · [Altri profili](A1-PROFILES.md)

**Raccomandazione.** Conservare il caso a copione e provare separatamente una variante dinamica. Il preset BPCO è un punto di partenza ragionevole per la meccanica. Prima di assegnarlo ai casi bisogna risolvere la discontinuità al primo intervento. Le formule fisiologiche restano invariate. Le cifre sotto descrivono un software didattico e non indicano come trattare un paziente.

**Aggiornamento del 13 dicembre 2026.** Nel caso originale b-resp con ventilatore acceso in NIV o NIV-ST la CO₂ si valuta esclusivamente tramite EGA. I valori di EtCO₂ delle tabelle sono riferimenti interni della verifica del 12 dicembre, esclusi dalla visualizzazione in NIV. Vedi §6.

## 1 · La prova che cambia la priorità

Nella fase di peggioramento il copione storico imposta un obiettivo di SpO₂ 79% ed EtCO₂ 68 mmHg. La sonda assegna il preset BPCO a una copia in memoria, mantiene la NIV invariata e cambia soltanto FiO₂ dal 21 al 22%. Un messaggio identico al precedente lascia intatto il copione. Un solo punto percentuale in più attiva il ricalcolo storico.

| Fase | Copione SpO₂ / EtCO₂ | Calcolo storico al 21% | Calcolo storico al 22% | Nuovo bersaglio di regia |
|---|---:|---:|---:|---:|
| Accesso | 86 / 54 | 93 / 29,44 | 94 / 29,44 | 94 / 29 |
| Peggioramento | 79 / 68 | 92 / 31,05 | 94 / 31,05 | 94 / 31 |
| Dopo NIV | 91 / 47 | 94 / 25,99 | 95 / 25,99 | 95 / 26 |

**Attribuzione.** Nella seconda fase la differenza tra i due calcoli è +2 punti di saturazione e 0 mmHg di EtCO₂. Il passaggio dal copione al nuovo bersaglio è +15 e −37. Il secondo scarto deriva dalla sostituzione del bersaglio con il risultato assoluto del modello. La visualizzazione può essere graduale. Il difetto esiste anche nel caso originale privo di profilo, che al 22% punta a 98 / 13. A1.3 ha protetto l'ingresso in fase e le ritrasmissioni identiche. Ora occorre proteggere la continuità al primo comando reale.

**Correzione proposta per il copione.** Calcolare un riferimento controfattuale con le impostazioni di ingresso e lo stesso paziente. Applicare al copione soltanto la differenza attribuibile al nuovo comando, con limiti fisici e raccordo temporale. Esempio di test locale per la seconda fase: a meccanica costante, il passaggio 21 → 22 produrrebbe un bersaglio illustrativo di 81 / 68. È una convenzione di simulazione da approvare. Non applicare questa compensazione al motore dinamico. Evitare somme ripetute di valori arrotondati. Invalidate le condizioni di riferimento, ad esempio per apnea, disconnessione o inizio del supporto, serve una transizione esplicita. Conservare la base nella sessione e verificarne la ripresa dopo riconnessione.

## 2 · Profilo proposto e livello di evidenza

Il caso descrive un uomo di 71 anni con dispnea ingravescente. Non specifica altezza, peso, EGA basale, ipercapnia cronica, tipo di sensore o ossigeno già in corso. Non dedurre questi elementi dal titolo o dai valori finali. Il caso f-ps3 include sepsi e può servire a confrontare la meccanica, non l'intera traiettoria.

| Grandezza | Candidato iniziale | Interpretazione |
|---|---:|---|
| Compliance statica del sistema respiratorio | 60 mL/cmH₂O | Vicina alla mediana 59, intervallo interquartile 43–75, in 40 soggetti BPCO passivi intubati [1]. |
| Resistenza | 22 cmH₂O·s/L | Mediana inspiratoria 22, intervallo 16–33 [1]. Il codice usa una sola resistenza. La resistenza espiratoria non è stata determinata separatamente. |
| Costante di tempo | 1,32 s | R × C con C in litri. In [1] la costante espiratoria misurata ha mediana 1,07 s e intervallo 0,68–2,14. Il prodotto del modello non equivale alla misura individuale. |
| Shunt / reclutabilità | 5% / 10% | Valori ereditati dal preset, senza calibrazione specifica per questo caso. |
| Spazio morto alveolare aggiuntivo | 25% | Fattore applicato dopo la sottrazione dello spazio morto anatomico e strumentale. Non equivale al rapporto VD/VT totale. |
| lVq | 25 | Penalità semplificata sulla pressione di O₂ dipendente dalla FiO₂. Non è un rapporto V/Q misurato né una percentuale. |

Le osservazioni in ventilazione passiva [1] non validano il comportamento in NIV. Mantenere inizialmente C e R costanti per distinguere gli effetti della frequenza e dell'assistenza. PEEP intrinseca, volume corrente e ventilazione alveolare devono essere risultati del modello. La stima attuale è monocompartimentale e non rappresenta pienamente la limitazione al flusso espiratorio o la distribuzione delle costanti di tempo.

## 3 · Tre fasi e due percorsi didattici

| Fase | Dati del copione | Variante dinamica da discutere |
|---|---|---|
| Accesso | FR 30, FC 112 sinusale, PA 150/88, T 37,8 | Drive spontaneo iniziale 30 come ipotesi. Definire EGA e riserva iniziale prima di calibrare la risposta. |
| Peggioramento | FR 34, FC 128 in FA, PA 162/94, T 38,1, sopore | Verificare respiro rapido con efficacia ridotta e possibile affaticamento. Separare il cambio di ritmo dalla meccanica. La FA richiede un test di compatibilità dedicato. |
| Dopo 30 minuti di NIV | FR 22, FC 98 sinusale, PA 138/80, T 37,6 | Ramo favorevole a copione. Nella variante dinamica ammettere risposta insufficiente. Nessuna conversione automatica della FA attribuita alla NIV. |

Il trend di 60 secondi della terza fase è una durata grafica del copione. Non simula da solo 30 minuti di trattamento. In NIV il miglioramento di FR e pH orienta la valutazione della risposta, spesso osservabile entro 1–4 ore [3]. La fase a 30 minuti è un controllo intermedio. Tenere separati EtCO₂, PaCO₂ e pH. Lo studio [4] documenta scarsa concordanza con un sensore naso-buccale durante NIV. Evitare di imporre un gradiente fisso per tutti i dispositivi.

## 4 · Misure sul codice

Sonda locale ripetibile con `node scripts/review-copd.mjs`. Nessun pacchetto aggiuntivo. Node 24.24.0, maschio virtuale di 174 cm, NIV con PEEP 5 e supporto 10 cmH₂O. Parametri scelti solo per comparabilità con il primo audit. Drive fissato alla FR di ciascuna fase, senza sedazione. Misure ricavate da [respiratory-core.js](../public/respiratory-core.js). Due condizioni indipendenti per fase, non una simulazione longitudinale.

| Fase | VT spontaneo / NIV, mL | VA spontanea / NIV, L/min | Auto-PEEP spontanea / NIV, cmH₂O |
|---|---:|---:|---:|
| Accesso | 298 / 341 | 3,26 / 4,04 | 3,35 / 4,35 |
| Peggioramento | 289 / 318 | 3,47 / 4,00 | 3,92 / 4,90 |
| Dopo NIV | 379 / 423 | 3,73 / 4,31 | 2,58 / 2,96 |

**Limite importante.** La VA spontanea aumenta passando dalla prima alla seconda fase. La sola accelerazione della FR con questo preset non spiega il deterioramento ipercapnico del copione. Prima di aggiungere patologie serve una prova della capacità muscolare sotto carico. La riduzione dell'auto-PEEP nella terza riga dipende anche dal drive 22 impostato a mano. Non è la prova che la NIV riduca autonomamente la frequenza.

**Discontinuità da indagare.** A drive 34 senza ventilatore, portando R da 25 a 26 il VT passa da 280 a 222 mL e la VA da 3,23 a 1,74 L/min. Le funzioni spontaneousBreaths e ventilatedBreaths applicano un fattore 0,8 sopra 25. Un broncodilatatore che attraversasse la soglia potrebbe generare un salto artificiale inverso. Valutare una funzione continua e una scansione in entrambi i sensi prima della taratura. Non alzare R appositamente per far coincidere i numeri.

### Confronto metabolico a cinque minuti

Tre copie dello stesso stato sintetico di fase 2, drive 34, perfusione fissa 5,25 L/min, peso 70 kg, T 38,1 °C. Passi di 0,5 s. Inizializzazione automatica da SpO₂ ed EtCO₂, PaO₂ 43,36 e PaCO₂ 72 mmHg. Questi valori sono stime del codice, non EGA del caso. La sonda usa direttamente [metabolism-core.js](../public/metabolism-core.js), senza Worker, sensore, evoluzione emodinamica o transizione di ritmo.

| FiO₂ / supporto | VA L/min | PaO₂ a 5 / 60 / 300 s | PaCO₂ a 5 / 60 / 300 s |
|---|---:|---|---|
| 21% / 10 | 4,00 | 40,90 / 47,28 / 62,72 | 71,22 / 68,22 / 62,30 |
| 40% / 10 | 4,00 | 43,94 / 79,60 / 156,10 | 71,22 / 68,22 / 62,30 |
| 21% / 14 | 4,57 | 41,07 / 50,59 / 68,63 | 70,91 / 66,77 / 58,86 |

A 300 secondi anche il controllo cambia. L'effetto differenziale del maggiore supporto è −3,44 mmHg di PaCO₂ rispetto al controllo. Il modello qui mantiene identica la traiettoria della CO₂ al variare della sola FiO₂. Non generalizzare questa proprietà alla BPCO reale. L'ipercapnia associata all'ossigeno può coinvolgere ridistribuzione V/Q ed effetto Haldane [5]. Non simulare automaticamente la soppressione del drive.

## 5 · Prove necessarie prima dell'approvazione

1. **Continuità.** Sequenza 21 → 21 → 22 → 21 con tempi simulati uguali, ripetuta dopo riconnessione. Con drive e meccanica fissi il piccolo comando non deve azzerare l'ipercapnia del copione. Verificare bersaglio e curva separatamente.
2. **Meccanica.** A VT e R controllati accorciare il tempo espiratorio. Confrontare flusso a fine espirazione, volume intrappolato e auto-PEEP. Verificare anche il ramo con espirazione completa e un caso senza ostruzione [2].
3. **Supporto e fatica.** Confrontare assistenza invariata, efficace e insufficiente. Registrare drive, FR totale, VT, VA, sforzo, riserva e pH. Nessun miglioramento imposto dal semplice passaggio del tempo. Verificare a 5, 30, 60 e 120 minuti simulati.
4. **Farmaci.** Il catalogo attuale non contiene un modello specifico per salbutamolo o ipratropio. Per ora conservare l'intervento didattico manuale. In futuro confrontare responder e non responder, effetto progressivo sulle resistenze e ricadute su flusso, lavoro e gas. Evitare variazioni dirette prestabilite della saturazione.
5. **Dispositivi.** Ripetere con T1 ed EM7, con e senza collegamento, verificando assenza di capnografia in NIV, perdite, EGA, valori proiettati e debriefing. Verificare che il caso f-ps3 rimanga invariato. I risultati di questo dossier non sostituiscono queste prove.

## 6 · Decisioni cliniche concordate il 13 dicembre 2026

Per la variante dinamica del paziente di 71 anni sono concordati i seguenti requisiti.

1. BPCO grave con ostruzione a prevalente componente enfisematosa.
2. Ipercapnia cronica con compenso metabolico preesistente.
3. Riacutizzazione infettiva con broncospasmo e secrezioni.
4. Fatica progressiva, reversibile in funzione del supporto effettivamente ricevuto.
5. Risposta all’ossigeno dipendente dalla fisiopatologia, con possibilità di aggravamento dell’ipercapnia.
6. Risposta progressiva e variabile ai broncodilatatori.
7. Possibilità di successo o fallimento della NIV.
8. FA come evento separato facoltativo. Conservare il ritmo previsto dal copione originale.
9. Durante la NIV la CO₂ è valutata solo sui prelievi EGA. Il partecipante confronta PaCO₂ e pH dei campioni successivi. SpO₂ e FR restano monitorabili.

**Modifica applicata al caso originale.** Con NIV o NIV-ST attiva, escludere valore, curva e allarmi EtCO₂, controllo manuale e nuovi campioni di trend EtCO₂. Evitare sia lo zero fittizio sia una PaCO₂ continua. La regola è circoscritta a b-resp.

**Limite del modello.** Nel percorso sintetico storico la stima della PaCO₂ usa ancora l’EtCO₂ interna. Il canale escluso dall’interfaccia non equivale a un modello arterioso indipendente. Per la variante dinamica verificare la produzione delle EGA e la continuità al primo intervento prima della validazione.

**Da definire.** EGA basale e di ingresso, coefficienti della meccanica e degli scambi, tempi e criteri di risposta insufficiente. Il miglioramento a 30 minuti resta uno dei possibili percorsi didattici.

## Fonti e trasferibilità

1. [Arnal et al., Respiratory Care 2018, doi 10.4187/respcare.05775](https://pubmed.ncbi.nlm.nih.gov/29042486/). Parametri di simulazione da pazienti ventilati passivamente.
2. [Hess, Respiratory Care 2023, doi 10.4187/respcare.11069](https://pmc.ncbi.nlm.nih.gov/articles/PMC10208989/). Meccanica, intrappolamento, asincronie e broncodilatazione.
3. [Rochwerg et al., linee guida ERS/ATS sulla NIV, 2017, sezione BPCO](https://www.thoracic.org/statements/resources/cc/niv-guidelines.pdf). Valutazione temporale della risposta.
4. [Studio sul sensore naso-buccale in NIV, PMID 25852962](https://pubmed.ncbi.nlm.nih.gov/25852962/). Limiti della stima della PaCO₂ con questa interfaccia.
5. [Abdo e Heunks, Critical Care 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3682248/). Meccanismi dell'ipercapnia associata all'ossigeno.
