# A1.4 · BPCO riacutizzata · Dossier per la revisione clinica

12 dicembre 2026 · Caso b-resp · [Base 6400e28](https://github.com/Fabiozzo/simmonitor/commit/6400e28d5dd388b92f67e257dc36cfb02ac8da7c) · [Altri profili](A1-PROFILES.md)

**Raccomandazione.** Conservare il caso a copione e provare separatamente una variante dinamica. Il preset BPCO è un punto di partenza ragionevole per la meccanica. Prima di assegnarlo ai casi bisogna risolvere la discontinuità al primo intervento. Le cifre sotto descrivono un software didattico e non indicano come trattare un paziente.

**Aggiornamento del 13 dicembre 2026.** Nel caso originale b-resp con ventilatore acceso in NIV o NIV-ST la CO₂ si valuta esclusivamente tramite EGA. I valori di EtCO₂ delle tabelle sono riferimenti interni della verifica del 12 dicembre, esclusi dalla visualizzazione in NIV. Le sezioni 1–5 descrivono la base storica. Per la nuova calibrazione e le prove aggiornate vedi §6–7.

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

## 7 · Pressioni arteriose e andamento simulato, 13 dicembre 2026

**Interfaccia.** In Esami → EGA il selettore mmHg / kPa cambia entrambe le pressioni, le soglie e il confronto dei campioni. La regia ricorda la preferenza sul browser, inizialmente kPa. Il cambio lascia invariati Hb, Hct, pH e dati memorizzati. Il referto pubblicato conserva le unità scelte al momento dell’invio. Ripubblicarlo per aggiornare le unità sul monitor. Il confronto nel debriefing permette una scelta locale. Il monitor mantiene il proprio comando per l’EtCO₂. Le pressioni emodinamiche restano in mmHg. Internamente i gas mantengono i mmHg per compatibilità, con fattore di presentazione 0,133322368.

**Origine dei dati.** La PaCO₂ del copione b-resp dipende dalla fase. Un gradiente didattico specifico per fase riproduce la traccia capnografica storica quando disponibile. La misura espiratoria non modifica la PaCO₂. Il percorso dinamico usa il bilancio della CO₂ e stima il segnale espiratorio in funzione di spazio morto e flusso. Nell’inizializzazione dinamica senza dato arterioso il valore predefinito è 5,3 kPa. I casi manuali storici senza pressione arteriosa corrente conservano la stima sintetica da capnografia. I referti programmati mantengono la precedenza.

### Proposta per il copione, da rivedere clinicamente

Ipotesi di compenso cronico con PaCO₂ 6,9 kPa e bicarbonato 31 mmol/L. Il bicarbonato varia di 0,1 mmol/L per mmHg di variazione acuta. Il pH deriva da Henderson–Hasselbalch. Le tre pressioni arteriose di CO₂ sono bersagli di fase. La PaO₂ è una stima dalla saturazione con limite alveolare. I campioni includono una piccola variabilità riproducibile.

| Fase | pH nominale | PaCO₂ kPa | PaO₂ kPa circa | HCO₃⁻ mmol/L | SpO₂ |
|---|---:|---:|---:|---:|---:|
| Accesso | 7,31 | 8,5 | 6,8 | 32,2 | 86% |
| Peggioramento | 7,24 | 10,7 | 5,8 | 33,8 | 79% |
| Ramo favorevole dopo NIV | 7,37 | 7,3 | 8,1 | 31,3 | 91% |

La modifica della sola FiO₂ a ventilatore già attivo e collegato applica la differenza di SpO₂ calcolata, conservando la fase. Al passaggio 21 → 22% nel peggioramento la SpO₂ resta 79% per il profilo originale e sale a 81% con il preset sperimentale. La PaCO₂ di fase resta invariata. Restano da verificare altri comandi, il passaggio da standby e la risposta all’ossigeno con variazioni V/Q.

### Due prove offline del motore dinamico

Eseguire `node scripts/review-copd.mjs`. Stesso peggioramento, metabolismo V2, FiO₂ 30%, perfusione 5,25 L/min, 70 kg, 38,1 °C. Si impone la ventilazione alveolare effettiva per isolare l’effetto dell’eliminazione di CO₂. Le due righe sono prove del motore, separate dal copione e dalle impostazioni di supporto del ventilatore.

| Ventilazione alveolare | PaCO₂ a 5 / 30 / 60 min, kPa | pH a 5 / 30 / 60 min | SaO₂ a 30 min |
|---|---|---|---:|
| 3,6 L/min | 9,34 / 7,32 / 6,97 | 7,29 / 7,38 / 7,39 | 98,1% |
| 1,8 L/min | 11,31 / 12,87 / 13,54 | 7,22 / 7,17 / 7,15 | 92,4% |

Il secondo ramo permette di discutere una saturazione in ripresa mentre l’acidosi peggiora. Nel primo ramo la saturazione supera quella del copione. Prima di collegare i rami al caso occorre calibrare l’ossigenazione e ottenere la ventilazione alveolare da supporto, perdite e fatica. Nessun esito automatico o soglia di fallimento è stato approvato. I numeri sono ipotesi di simulazione. Per i criteri qualitativi di verifica vedi [6–7].

## Fonti e trasferibilità

1. [Arnal et al., Respiratory Care 2018, doi 10.4187/respcare.05775](https://pubmed.ncbi.nlm.nih.gov/29042486/). Parametri di simulazione da pazienti ventilati passivamente.
2. [Hess, Respiratory Care 2023, doi 10.4187/respcare.11069](https://pmc.ncbi.nlm.nih.gov/articles/PMC10208989/). Meccanica, intrappolamento, asincronie e broncodilatazione.
3. [Rochwerg et al., linee guida ERS/ATS sulla NIV, 2017, sezione BPCO](https://www.thoracic.org/statements/resources/cc/niv-guidelines.pdf). Valutazione temporale della risposta.
4. [Studio sul sensore naso-buccale in NIV, PMID 25852962](https://pubmed.ncbi.nlm.nih.gov/25852962/). Limiti della stima della PaCO₂ con questa interfaccia.
5. [Abdo e Heunks, Critical Care 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3682248/). Meccanismi dell'ipercapnia associata all'ossigeno.
6. [BTS Quality Standards for acute NIV](https://bmjopenrespres.bmj.com/content/5/1/e000283). Monitoraggio e andamento di pH, PaCO₂ e FR.
7. [Studio sulla concordanza tra CO₂ espirata e arteriosa nella BPCO](https://pubmed.ncbi.nlm.nih.gov/20224417/). La variabilità individuale limita la stima inversa.

## 8 · BPCO riacutizzata · dinamica (13 dicembre 2026)

In **Esempi fisiologici** selezionare **BPCO riacutizzata · dinamica** (`sim-ex-copd`). Il caso si può duplicare. Il caso originale `b-resp` resta a copione. Si parte dall'accesso con ritmo sinusale, PaCO₂ 8,5 kPa, HCO₃⁻ 32,2 mmol/L, FR 30 e SpO₂ 86%. La fase «Rivalutazione» non cambia alcun parametro. Il formatore può confrontare i prelievi mentre il motore continua ad avanzare. In NIV e NIV-ST la CO₂ rimane disponibile solo tramite EGA. In regia, nel dettaglio «Scambio gassoso simulato», riserva e carico sono indicatori interni sperimentali.

### Come viene calcolato il decorso

1. Il profilo `copd` in `session-disease.js` imposta limiti di meccanica e scambio dipendenti dalla gravità. Nel caso grave C 60, R 22, spazio morto alveolare aggiuntivo 25%, reclutabilità 10%. Shunt 12% e penalità V/Q 12 sono ipotesi sperimentali distinte dal preset storico. La progressione del substrato è disattivata nell'esempio. La fatica evolve comunque.
2. In `respiratory-core.js`, `muscleResponse` regola la frequenza richiesta sulla PaCO₂, sul pH e sulla saturazione del passo precedente, con costante di tempo di 18 s. Il drive impostato è il riferimento. Il drive nullo, l'arresto e gli effetti farmacologici conservano la precedenza. Sotto il 30% di riserva la frequenza sostenibile si riduce. La riserva iniziale dipende dalla gravità o dall'impostazione esplicita della riserva respiratoria.
3. La riserva modifica il contributo muscolare al volume corrente. Le equazioni esistenti calcolano tempi, intrappolamento, auto-PEEP e volume assistito. Si assume che l'80% della frazione di perdita riduca il volume inspirato efficace prima di sottrarre lo spazio morto. Il calcolo separa atti spontanei e obbligatori in NIV-ST. Il ventilatore riceve lo stesso drive efficace e lo stesso fattore muscolare.
4. In `muscleBalance` il fabbisogno di pressione combina elasticità, resistenza al flusso e auto-PEEP. Si usa una richiesta di volume di 5 ml/kg di peso predetto. Il contributo di assistenza è attenuato dalle perdite. La pressione residua moltiplicata per la frazione inspiratoria del minuto è un indice di carico in cmH₂O. È un'approssimazione, distinta dal lavoro misurato in joule. Sopra 5,2 cmH₂O la riserva si consuma in proporzione all'eccesso relativo con scala di 600 s. Sotto questo valore recupera in proporzione al margine con scala di 420 s. Si integra esponenzialmente sul tempo simulato.
5. Il metabolismo V2 riceve la ventilazione alveolare risultante e la perfusione. I gas aggiornati influenzano il passo successivo. Non si assegna un esito al paziente. Pausa e controllo manuale conservano la riserva. Il riavvio ripristina le condizioni iniziali.

### Confronto riproducibile del motore di sessione

Eseguire `node scripts/copd-response.mjs`. Dopo 2 minuti di respiro spontaneo lo stesso stato viene copiato in più prove. La FiO₂ delle prove NIV è identica. Gli interventi del test sono impostazioni del ventilatore e comparsa o rimozione di una perdita. Nessuna ventilazione alveolare è imposta. Tempi dall'inizio del caso, valori arrotondati. Le pressioni sono in kPa.

| Prova | Min | FR | VA L/min | PaCO₂ | PaO₂ | pH | SaO₂ % |
|---|---:|---:|---:|---:|---:|---:|---:|
| Prima della NIV | 2 | 31 | 2,49 | 8,74 | 6,40 | 7,31 | 83,4 |
| Assistenza inferiore | 30 | 37 | 1,72 | 11,23 | 8,97 | 7,21 | 93,1 |
| Assistenza superiore | 30 | 20 | 3,90 | 6,47 | 12,15 | 7,41 | 97,1 |
| Prima della perdita | 10 | 24 | 3,94 | 7,57 | 12,09 | 7,36 | 97,0 |
| Perdita dal minuto 10 | 15 | 31 | 1,30 | 9,16 | 7,59 | 7,29 | 89,2 |
| Perdita risolta al minuto 15 | 20 | 26 | 3,90 | 7,99 | 12,04 | 7,34 | 97,0 |

### Limiti della prima prova, prima del collegamento descritto al §9

La struttura del modello si ispira al carico da iperinflazione e auto-PEEP [2, 8]. Le costanti e le traiettorie sono ipotesi tecniche. Il valore al minuto 30 con maggiore assistenza supera l'ossigenazione del copione. In assenza di supporto o con perdita protratta la SaO₂ può raggiungere valori estremi mentre frequenza cardiaca e pressione restano irrealisticamente conservate. Sotto il 70% di SaO₂ il prototipo segnala in regia il limite della risposta circolatoria. Questa soglia è una scelta di interfaccia, priva di validazione clinica. Il simulatore non deduce automaticamente arresto, alterazione della coscienza o fallimento della NIV. Restano da calibrare accoppiamento cardiocircolatorio, risposta all'ossigeno, asincronie, secrezioni e broncodilatazione.

8. [COPD exacerbations · 3. Pathophysiology](https://pmc.ncbi.nlm.nih.gov/articles/PMC2104611/). Carico inspiratorio e iperinflazione dinamica.

## 9 · Circolazione e vigilanza nella BPCO dinamica

Questa revisione del 13 dicembre 2026 aggiorna il §8. Le misure precedenti restano come riferimento del prototipo. I valori seguenti descrivono simulazioni sperimentali. Non costituiscono soglie cliniche, tempi attesi di risposta o indicazioni terapeutiche.

**Uso in regia.** Il caso dinamico originale conserva l'arresto manuale. Per provare l'altra modalità selezionare «Duplica e modifica», quindi «Arresto da ipossia» → «PEA automatica sperimentale». Salvare e avviare la copia. Quando il paziente peggiora la regia segnala riduzione della vigilanza, mancata risposta, ipossiemia estrema o perfusione critica. Il formatore conserva il controllo del ROSC. Il caso tradizionale a copione resta invariato.

### Percorso del calcolo

- A ogni aggiornamento, `src/respiratory-stress.js` legge i gas arteriosi del passo precedente, il carico muscolare, il pH, la pressione media e il rapporto tra consumo di ossigeno e domanda. Una sonda staccata e le modifiche temporanee alla visualizzazione non guidano la risposta.
- Il distress aumenta la richiesta cronotropa, inotropa e vasomotoria. L'assistenza che riduce carico e ritenzione di CO₂ può attenuare la tachicardia iniziale. Il modello modifica le richieste dell'anello autonomico. Riempimento, baroriflesso, circolo polmonare e farmaci determinano i valori finali.
- L'ipossia protratta e il deficit di ossigeno tissutale riducono la capacità compensatoria. Una saturazione arteriosa in risalita con portata ridottissima può coesistere con consumo insufficiente. Il simulatore conserva l'indicazione di bassa perfusione.
- La vigilanza dipende dalla ritenzione di CO₂ rispetto alla PaCO₂ iniziale, dall'acidosi, dall'ipossiemia e dall'ipoperfusione. Il modello distingue la vigilanza ridotta dalla sedazione farmacologica. Il deficit più grave riduce frequenza spontanea e contributo muscolare. Il blocco neuromuscolare resta distinto dalla coscienza.
- Le costanti di salita e discesa in secondi simulati sono 12/40 per il distress, 65/110 per la compromissione circolatoria, 30/70 per la vigilanza e 60/12 per l'attenuazione della tachicardia. Sono ipotesi di sviluppo. La PaCO₂ in ingresso è un riferimento provvisorio per la ritenzione acuta e può già essere elevata.
- La PEA automatica richiede lo scenario gestito, l'opzione attiva e la contemporanea presenza di indice di compromissione >0,85, SaO₂ interna <45%, PAM <30 mmHg, portata <1,2 L/min e FC <55/min. Sono criteri tecnici sperimentali progettati per la prova. Il motore riutilizza il comando di arresto sullo stesso orologio e registra un evento di sistema. Durante RCP il motore di rianimazione ha la precedenza. Dopo ROSC esplicito il modello rivaluta vigilanza e drive mentre la circolazione resta in carico al motore post-arresto.

### Prova ripetibile

Eseguire `node scripts/copd-response.mjs` e `node --test tests/*.test.mjs`. Le due prove finali partono dallo stesso stato al minuto 10, con PEA automatica abilitata. I tempi indicano letture della simulazione. La colonna SaO₂ è interna e può divergere dal monitor, soprattutto in bassa perfusione.

| Prova | Min | FC elettrica | PA mmHg | SaO₂ % | PaCO₂ kPa | pH | Vigilanza |
|---|---:|---:|---:|---:|---:|---:|---|
| Stato comune | 10 | 132 | 117/76 | 53,8 | 9,72 | 7,27 | Ridotta |
| Senza variazioni | 12 | 89 | 66/37 | 38,4 | 10,05 | 7,26 | Non responsivo |
| Senza variazioni | 13 | 47 | 0/0 | — | — | — | PEA |
| Assistenza simulata dal minuto 10 | 12 | 119 | 115/72 | 91,4 | 9,33 | 7,28 | Vigile |
| Assistenza simulata dal minuto 10 | 16 | 114 | 120/73 | 96,6 | 8,93 | 7,30 | Vigile |

In arresto a flusso nullo i valori residui nei compartimenti non rappresentano un nuovo campione arterioso circolante. Per l'esercizio con assistenza inferiore del §8, a 30 minuti si osservano SaO₂ 93,2%, PaCO₂ 11,24 kPa, pH 7,21 e vigilanza ridotta senza sedazione. Il modello non valuta la sicurezza o l'indicazione della NIV. Sono ancora da validare durata della fase critica, soglie e reversibilità del deficit neurologico. In modalità manuale possono persistere pressioni estremamente basse finché il formatore non interviene.

**Riferimenti qualitativi.** [Hypercapnic Encephalopathy, NCBI Bookshelf](https://www.ncbi.nlm.nih.gov/books/NBK28164/) descrive il rapporto tra ritenzione di CO₂ e vigilanza. [Oxygen saturation and haemodynamic changes prior to circulatory arrest](https://pmc.ncbi.nlm.nih.gov/articles/PMC6376585/) descrive il deterioramento terminale in una popolazione diversa da questa BPCO simulata. Nessun coefficiente o tempo individuale è validato da questi riferimenti.

## 10 · Variabilità cardiorespiratoria

Nell'editor avanzato, fra le opzioni respiratorie, selezionare **Variabilità cardiorespiratoria**. È attiva nell'esempio dinamico BPCO. Per il confronto, duplicare il caso e deselezionarla nella copia. I casi salvati senza questa opzione conservano il comportamento precedente. Lo script dei §§8–9 lascia esplicitamente l'opzione disattivata per riprodurre le tabelle.

### Come leggere le variazioni

- Il tempo della simulazione, la fase del respiro e il conteggio dei battiti alimentano il calcolo in `src/session-variability.js`. Le oscillazioni sono deterministiche. Sedazione e distress attenuano la componente autonomica. La durata e la profondità dello sforzo spontaneo cambiano fra respiri, influenzando ventilazione alveolare ed emogasanalisi. Le impostazioni del ventilatore restano quelle scelte dall'operatore.
- In ritmo sinusale, lo sforzo inspiratorio modula la frequenza cardiaca. La componente respiratoria della pressione dipende da volume, sforzo e supporto a pressione positiva. Le variazioni di frequenza cardiaca e pressione vengono applicate alla lettura in `scenarioVitals` prima delle correzioni del formatore. Il baroriflesso continua a ricevere i valori di base. In arresto e durante la rianimazione la modulazione è esclusa.
- L'ART segue la pressione corrente. Il bracciale calcola la media delle sistoliche e diastoliche valide durante lo sgonfiaggio, contando una volta ogni aggiornamento. Senza campioni usa la lettura finale valida. Se al termine manca il polso o la misura fallisce, il risultato non viene mostrato. È un'approssimazione didattica della finestra di misura, senza ricostruzione oscillometrica.
- Regia e dispositivi ricevono tempo e fase comuni. Il motore campiona le variazioni ai suoi aggiornamenti, quindi può attraversare più battiti in un passo. Tracciati, battiti disegnati e cicli dei ventilatori sono animati localmente. L'allineamento è a livello di stato del paziente, senza garanzia di simultaneità tra fotogrammi.

### Verifica

Con `start({variability:true})` da `scripts/copd-response.mjs`, avanzare di 50 s e poi campionare `scenarioVitals` ogni 0,5 s fino a 60 s inclusi. Nel caso di riferimento senza assistenza si osservano FC 115–120/min, PA 127–132/75–77 mmHg, FR 30–31/min e volume corrente 257–278 mL. Questi intervalli descrivono la prova software. Ampiezze, tempi, segno della risposta pressoria nelle diverse condizioni di carico e attenuazione sotto sedazione richiedono revisione clinica.

Prove mirate con `node --test tests/variability.test.mjs tests/monitor-telemetry-capture.test.mjs`. Riferimenti qualitativi per [modulazione respiratoria della frequenza cardiaca](https://pmc.ncbi.nlm.nih.gov/articles/PMC5039876/) e [interazioni cuore-polmone](https://pmc.ncbi.nlm.nih.gov/articles/PMC11319696/).

## 11 · Interazione cuore-polmone e transito polmonare

Per la prova in regia usare la BPCO dinamica oppure duplicare uno scenario fisiologico adulto e attivare **Variabilità cardiorespiratoria**. La stessa opzione abilita il transito durante la circolazione convenzionale. Nessuna nuova manopola. Il modello medio preesistente rimane disponibile a opzione spenta. Arresto e rianimazione mantengono il proprio modello.

**Spunto clinico.** Grübler et al., [Swiss Med Wkly 2017, pp. 6–7 e fig. 4](https://doi.org/10.4414/smw.2017.14491), descrivono il ritardo fra variazione della gittata destra e risposta arteriosa periferica. Richiamano anche il caso di una marcata variabilità della pressione differenziale in presenza di disfunzione destra. Confronto con [Jozwiak et al., 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11319696/) e [Mahjoub et al., 2009](https://pubmed.ncbi.nlm.nih.gov/19623051/). Il simulatore non deduce la risposta ai fluidi dalle oscillazioni e non propone soglie cliniche.

**Implementazione.** La pressione pleurica stimata, il volume efficace e la resistenza polmonare alimentavano già l'equilibrio di portata. Ora il ritorno venoso segue il fattore destro. La gittata sinistra segue quel fattore con un filtro del primo ordine la cui costante di tempo equivale a 2,5 battiti a FC fra 40 e 160/min. Si trasferisce un fattore di carico relativo, senza simulare volumi anatomici o accumulo di sangue nel polmone. A regime il punto di equilibrio resta invariato a parità di ingressi.

La componente ciclica usa la pressione di plateau meno PEEP totale, la profondità del respiro e la quota passiva. La sensibilità destra è stimata perturbando solo nel calcolo il postcarico relativo di 0,05 e osservando il calo frazionale della portata obiettivo per unità di carico. Il motore interpola lo stimolo registrato 2,5 cicli cardiaci prima. L'effetto modifica la pressione differenziale mantenendo la PAM prima di arrotondamenti e limiti. Questa componente osservata non rientra nel baroriflesso. Il ritardo, le ampiezze e la forma sinusoidale sono ipotesi didattiche. Il campionamento a 0,5 s limita la risoluzione alle frequenze elevate.

### Prove ripetibili

Eseguire `node scripts/heart-lung.mjs`. Con compensi fissi, VT 450 mL, FR 14/min e PEEP 5 → 14 → 5 cmH₂O, i valori seguenti sono portate simulate in L/min. Ogni fase dura 60 s. Volume e funzione destra sono indici interni con riferimento 100.

| Profilo | Prima | A 2 s dal cambio | A 60 s | Dopo il ripristino |
|---|---:|---:|---:|---:|
| Riferimento | 4,44 | 4,37 | 3,51 | 4,44 |
| Volume 65 | 2,64 | 2,57 | 1,79 | 2,64 |
| Funzione destra 50 | 4,32 | 4,23 | 3,13 | 4,32 |

- Con resistenza elevata e PEEP esterna fissa a 5, passando da 14 a 30 atti/min l'auto-PEEP sale da 1,57 a 6,28 cmH₂O e la portata passa da 4,26 a 3,72 L/min.
- In una prova separata, con stessa volemia, stessa ventilazione e pressione differenziale basale fissata a 40 mmHg, l'escursione massima meno minima in 30 s passa da 8,73 a 9,98 mmHg riducendo la funzione destra da 100 a 50. Questa escursione assoluta è distinta dalla PPV percentuale.
- `node --test tests/heart-lung.test.mjs tests/variability.test.mjs tests/cardiopulmonary-core.test.mjs` verifica anche il caso BPCO con riflessi attivi, la continuità dopo serializzazione, l'inversione della risposta e la possibilità di beneficio del reclutamento. I risultati non sono previsioni di risposta individuale.
