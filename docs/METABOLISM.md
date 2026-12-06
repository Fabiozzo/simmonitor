# SIMTACT Medical 2.24-dev · Metabolismo, trasporto di ossigeno ed EGA

Modello deterministico per la simulazione adulta. Le equazioni di riferimento esprimono relazioni fisiologiche. I compartimenti efficaci e i loro coefficienti restano scelte sperimentali da sottoporre a revisione progettuale.

## Autorità, clock e misure

`metabolism-core.js` riceve il passo simulato, i risultati della meccanica respiratoria 2.23, la perfusione dell'autorità cardiovascolare corrente e il profilo metabolico. Il Durable Object avanza questi stati nell'unico tick della sessione. In fisiologia convenzionale la portata proviene dall'accoppiamento cardiopolmonare. In arresto, RCP e ROSC la rianimazione fornisce il flusso, distinguendo compressioni e attività spontanea. Una ventilazione da dispositivo e quella semplificata della rianimazione si alternano come fonti. I gas prodotti dal metabolismo diventano la proiezione canonica del paziente integrato.

| Percorso | Autorità sulla perfusione | Autorità sui gas |
| --- | --- | --- |
| Fisiologia integrata 2.24 | Emodinamica accoppiata | Compartimenti metabolici con la meccanica respiratoria esistente |
| Arresto, RCP, ROSC integrati | Rianimazione, con portata spontanea e/o da compressioni | Stessi compartimenti, in continuità con lo stato precedente |
| Integrato 2.23 con client precedente | Emodinamica accoppiata o rianimazione | Percorso dei gas 2.23 |
| Manuale e scenari esistenti | Vitali e fasi registrate | Valori impostati e proiezioni legacy |

La fisiologia può mantenere ossigeno arterioso in no-flow con DO₂ e VO₂ nulli. Il pulsossimetro dipende dal segnale pulsatile e dai sensori. Per impostazione didattica, con il metabolismo attivo la misura richiede flusso spontaneo almeno 0,7 L/min e pressione pulsatoria almeno 10 mmHg. Le compressioni continuano a produrre il tracciato ART e a contribuire al trasporto. La SaO₂ dell'EGA descrive il sangue arterioso simulato. La telemetria del dispositivo pubblica la misura mostrata e può avere SpO₂ assente pur con SaO₂ conservata.

## Trasporto e consumo di ossigeno

| Quantità | Equazione e unità |
| --- | --- |
| Contenuto arterioso `CaO₂` | `1,34 × Hb × SaO₂/100 + 0,0031 × PaO₂` in mL O₂/dL, con Hb in g/dL e PaO₂ in mmHg |
| Delivery sistemico `DO₂` | `10 × Q × CaO₂` in mL O₂/min, con Q in L/min |
| Fabbisogno e consumo `VO₂` | Fabbisogno a riposo modificato per temperatura, attività metabolica e ingressi. Consumo limitato da `DO₂ × riserva massima di estrazione` |
| Contenuto venoso misto `CvO₂` | `CaO₂ − VO₂/(10 × Q)` quando Q è positiva, in mL/dL |
| Estrazione | `VO₂/DO₂`, adimensionale a delivery positiva |
| Deficit cumulativo | Integrale di `max(0,fabbisogno−VO₂)` in mL O₂ sul tempo simulato |

La saturazione venosa mista è stimata dal contenuto. A flusso nullo viene meno un campione di sangue venoso misto rappresentativo. L'esempio clinico di emodiluizione mostra come il consumo possa restare sostenuto in condizioni selezionate con un delivery ridotto. La riserva del simulatore evita di imporre lo stesso punto di transizione a tutti gli scenari. [Weiskopf et al., 2000](https://pubmed.ncbi.nlm.nih.gov/10691227/) · [Severinghaus, 1979](https://journals.physiology.org/doi/10.1152/jappl.1979.46.3.599)

## Compartimenti e coefficienti sperimentali

Il passo è al massimo 0,5 s. I flussi in mL/min o mmol/min sono convertiti usando la frazione di minuto del passo. Le riserve di gas sono in mL STPD e i volumi alveolari in L BTPS. Il valore di riferimento di peso è 70 kg, sostituibile con il peso disponibile del paziente o con quello derivato dalla meccanica respiratoria. I volumi ematici e le capacità tampone di CO₂ sono effettivi e scalano linearmente con il peso di inizializzazione.

| Componente | Ipotesi e coefficienti del simulatore |
| --- | --- |
| Domanda | `3,5 mL O₂/kg/min × peso × (impostazione/100) × 2^((T−37)/10) × modificatore`. Domanda configurabile 20–300%, Hb iniziale 13 g/dL, estrazione massima 65% predefinita e configurabile 5–85% |
| Riserva alveolare | FRC 2,5 L predefiniti e 0,6–6 L ammessi. Capacità `826,3 mL STPD/L BTPS × FRC`. L'ingresso netto da ventilazione è `826,3 × VA × (FiO₂ − frazione O₂ alveolare)`. Ridurre FRC espelle gas alla concentrazione attuale. Aumentarla diluisce la riserva disponibile. L'ossigeno inspirato prima dell'apnea si accumula progressivamente nella FRC |
| Apnea con via pervia | A VA zero il flusso passivo di ossigeno è `0,92 × FiO₂ disponibile × trasferimento polmonare positivo`. Questo ingresso segue il consumo dalla riserva alveolare. L'ostruzione completa chiude tale ingresso; la FiO₂ eventualmente impostata all'esterno resta distinta. Il termine passivo apporta O₂ senza ventilare la CO₂ |
| Scambio ematico O₂ | Un compartimento ematico in scambio rapido equivale a 24 dL a 70 kg. Lo scambio con l'alveolo è `10 × Q × (1−shunt) × (contenuto endocapillare − contenuto venoso)` con limiti di bilancio. La pressione endocapillare usa la frazione alveolare, 713 mmHg di pressione inspiratoria secca e la penalità V/Q. La stessa curva di saturazione collega pressione e contenuto arterioso o venoso. Modificare Hb ricalcola l'O₂ legabile alla saturazione del campione precedente e registra tale differenza come ingresso/uscita del bilancio |
| CO₂ tissutale e arteriosa | Capacità efficaci 42 e 11 mL/mmHg a 70 kg. Produzione `0,82 × VO₂ effettivo + 0,30 × domanda non coperta` mL/min. Il termine residuo rappresenta rilascio da tamponi e metabolismo non ossidativo in modo illustrativo. Trasferimento `6,7 × Q × (PCO₂ tissutale − PaCO₂)`. Eliminazione `VA × PaCO₂/0,863 × clamp(Q/0,6,0,1)`. A flusso nullo il trasporto cessa; la riserva tissutale continua a crescere |
| Capnografia | Con atti, VA > 0,05 L/min e flusso positivo, la stima tende a `max(0,PaCO₂−2−26 × dead space alveolare) × min(1,Q/3,5)`. Costante di 3 s, limite superiore PaCO₂. Per ventilazione o flusso assenti l'uscita è zero |
| Lattato | Distribuzione ematica efficace `0,22 L/kg`. Produzione basale `0,045 min⁻¹ × volume di distribuzione × 1 mmol/L`. Incrementi in mmol/min `0,015 × deficit in mL O₂/min`, `0,50 × stress relativo` e `0,90 × intensità adrenergica`. Trasferimento `0,36 min⁻¹ × Q/5,25 × riserva tissutale`; clearance `0,045 min⁻¹ × riserva di clearance × (Q/5,25)^0,75 × riserva ematica`, con rapporto di flusso limitato a 1,8 |
| Tampone e pH | Il pool metabolico segue la differenza tra washout e clearance del lattato con fattore sperimentale 0,65, più l'eventuale ingresso di tampone. Il motore risolve simultaneamente `HCO₃⁻ + 14,83 × (pH−7,4) = pool` e Henderson–Hasselbalch. `BE = 0,9287 × (pool−24,4)`. Bicarbonato iniziale predefinito 24,4 mmol/L; PaCO₂ iniziale, se esplicita, è un'impostazione di avvio |

I bilanci mettono in evidenza i trasferimenti interni. Gli scambi alveolo-sangue di O₂ e tessuto-sangue di CO₂ o lattato compaiono con segno opposto nei due compartimenti. Il deficit cumulativo registra la domanda insoddisfatta; guarigione e riperfusione possono fermarne l'aumento. L'accumulo tissutale di lattato può precedere quello ematico e diventare visibile dopo ROSC.

## Evidenze e confronto delle traiettorie

In un gruppo anestetizzato durante quattro minuti di apnea senza flusso continuo di ossigeno, la PaCO₂ è aumentata di 9,8 ± 1,9 mmHg nel primo minuto e poi di 3,4–4,4 mmHg/min. Questo studio informa l'ordine di grandezza della correzione rispetto alla traiettoria 2.23. In volontari sani preossigenati Heier et al. hanno osservato tempi e gravità di desaturazione variabili anche sotto un protocollo comune. Frumin et al. hanno dimostrato che con via aerea pervia l'apporto di ossigeno può sostenere l'ossigenazione durante l'apnea mentre la CO₂ continua ad accumularsi. [Apnea in anestesia](https://pubmed.ncbi.nlm.nih.gov/7933492/) · [Heier et al., 2001](https://pubmed.ncbi.nlm.nih.gov/11388524/) · [Frumin et al., 1959](https://pubmed.ncbi.nlm.nih.gov/13825447/)

Lattato, stress e stimolazione adrenergica possono dissociarsi dalla pressione e dalla disponibilità sistemica di ossigeno. Nel motore, la produzione tissutale, il trasferimento in circolo e la clearance sono ingressi distinti. La dinamica dopo riperfusione dipende dalla riserva e dal flusso. Il profilo dell'adrenalina già presente rende disponibile l'intensità adimensionale al canale metabolico; i parametri PK/PD precedenti conservano la taratura. [Levy et al., 2005](https://pubmed.ncbi.nlm.nih.gov/15752531/)

Il pH usa Henderson–Hasselbalch `6,1 + log10(HCO₃⁻/(0,0307 × PaCO₂))`. Il bicarbonato include il tamponamento acuto e la condizione metabolica. Il BE stimato usa la relazione di Van Slyke standardizzata. L'ipercapnia cronica si può inizializzare con bicarbonato più alto. I cambiamenti renali osservati nella compensazione cronica avvengono su una scala temporale incompatibile con un aggiornamento di pochi secondi. [Siggaard-Andersen, mappa acido-base](https://www.tandfonline.com/doi/abs/10.3109/00365517109080214) · [González et al., 2018](https://pubmed.ncbi.nlm.nih.gov/30197983/) · [Radziszewski et al., 1976](https://pubmed.ncbi.nlm.nih.gov/13889/)

## EGA e presentazione

Il prelievo arterioso acquisisce ID sintetico, tipo, tempo simulato e calendario di prelievo, contesto fisiologico, analiti generati e istante di disponibilità sul clock esistente. Campioni ripetuti sono consultabili in ordine cronologico. I valori originari restano legati al prelievo. Gli eventuali analiti inseriti dal formatore hanno una provenienza separata. Il tempo di calendario etichetta il referto per la lettura. Il campione registra anche il tempo simulato.

Il contratto precedente prevede 15 secondi simulati di attesa. Il registro conserva fino a 24 campioni; oltre tale capacità il prelievo nuovo sostituisce il risultato completo più vecchio, oppure attende spazio se tutti i campioni sono in lavorazione. La fotografia fisiologica resta nel Durable Object; al browser di regia arrivano i metadati e, alla disponibilità, gli analiti. Ai dispositivi arriva solo il risultato pubblicato e destinato al loro ruolo. In caso di pausa, prelievi pendenti e tempo simulato si fermano insieme.

Il template usa il risultato strutturato. Il formato SIMTACT è predefinito. Il primo formato POCT locale offre intestazione della struttura, ID sintetici, orari, FiO₂, tipo di campione, intervalli illustrativi, segnalazione alto/basso, unità convertibili e alternanza di righe chiare. Il rendering si identifica come simulazione. La pubblicazione è un'azione esplicita nel flusso Esami con scelta della destinazione. Referti manuali e allegati delle fasi continuano a usare l'archivio diagnostico esistente. La struttura di template e unità lascia spazio a impostazioni per struttura. L'editor grafico, la configurazione tenant persistente, la stampa e il PDF restano pianificati.

### Prelievo immediato in 2.29-dev

Il comando **Preleva EGA** rende subito consultabile in Regia un campione dello stato metabolico autorevole. La preparazione dei prelievi precedenti segue ancora il tempo simulato. La pubblicazione richiede la scelta del destinatario e un'azione esplicita.

Il campione dal modello è disponibile quando lo stato metabolico integrato è attivo nella sessione, anche durante una pausa che conserva quello stato. I vitali manuali non determinano pH, PaCO₂, bicarbonato e lattato. SpO₂ ed EtCO₂ descrivono misure periferiche o respiratorie e non definiscono la perfusione, lo scambio arterioso e le riserve metaboliche necessari per ricostruire il campione. In sessioni manuali o scenari tradizionali restano consultabili i reperti predisposti nell'archivio diagnostico.

### Completamento EGA 2.29.1

Il profilo paziente dei casi dinamici e ibridi accetta Na⁺, K⁺, Cl⁻, Ca²⁺ ionizzato e glicemia nelle condizioni metaboliche avanzate. In Regia, **Elettroliti e glicemia basali** consente al formatore di aggiornare gli stessi analiti per i prelievi successivi. I valori sono in mmol/L e rimangono stabili durante il caso, comprese le fasi e la riconnessione. Il riavvio del caso ricarica il profilo preparato.

| Analita | Valore basale didattico (mmol/L) |
| --- | ---: |
| Na⁺ | 140 |
| K⁺ | 4,0 |
| Cl⁻ | 104 |
| Ca²⁺ ionizzato | 1,20 |
| Glicemia | 5,0 |

Il campione conserva i valori basali in `baseline`, i valori del modello e le derivazioni in `results` e le integrazioni esplicite del singolo referto in `manual`. Il valore immesso sul singolo campione prevale per quel campione. I referti storici conservano gli analiti effettivamente acquisiti. Gli intervalli visualizzati sono illustrativi per la simulazione adulta. [Pannello arterioso POCT, UChicago Medicine](https://uchicagomedlabs.testcatalog.org/show/POCBGAS)

- **Gap anionico (mmol/L)** = **Na⁺ − (Cl⁻ + HCO₃⁻)**. Usa sodio e cloro effettivi del campione e il bicarbonato acquisito, nella convenzione senza potassio e senza correzione per l’albumina. Si ricalcola se il formatore integra sodio o cloro sul campione. Con un componente assente il risultato resta indisponibile. [Formula, Merck Manual Professional](https://www.merckmanuals.com/professional/nephrology/acid-base-regulation-and-disorders/acid-base-disorders)
- **Hct stimato (%)** = **3 × Hb (g/dL)**, assumendo una concentrazione corpuscolare media fissa di circa 33,3 g/dL. Hb proviene dal modello al momento del prelievo. Hct è una derivazione, priva di una dinamica eritrocitaria indipendente. [Relazione fra Hb, Hct e MCHC](https://www.mdpi.com/2038-8330/18/6/90)

SIMTACT e POCT usano lo stesso campione con le unità configurabili. Elettroliti e glicemia vengono acquisiti al prelievo immediato come valori basali del paziente. Il modello continua a calcolare gas, pH, bicarbonato, Hb e lattato con le dinamiche esistenti. La pubblicazione resta esplicita.

Sono passati i 32 file della suite Node e quattro integrazioni pertinenti in Miniflare, compresa la riapertura di una copia della 2.29 con referti pronti e in attesa. Il pilot Chromium ha verificato preparazione e aggiornamento dei valori, prelievo, entrambi i template, conversioni e pubblicazione a 360, 390, 768 e 1440 px in IT, DE, FR ed EN. Il dry run usa il profilo DEV 229 e gli stessi binding della 2.29.

### EGA universale in 2.33-dev

**Esami → EGA → Preleva EGA** restituisce subito il campione. Il server usa il modello metabolico pertinente, un referto arterioso programmato tra gli allegati del caso o un profilo sintetico stabile per esercitazione. Il campione fisiologico durante una modifica temporanea legge il paziente sottostante. In manuale i vitali contribuiscono alla plausibilità del profilo sintetico insieme alle impostazioni basali. I prelievi sintetici variano entro margini limitati e mantengono le relazioni fra pH, CO₂, bicarbonato e ossigenazione.

Lo snapshot originale conserva analiti, valori basali e provenienza. Le integrazioni facoltative mantengono una traccia distinta. SIMTACT e POCT condividono il campione e la scelta delle unità. Ogni pubblicazione richiede un'azione esplicita del formatore e un destinatario.

Il profilo sintetico legge i vitali al momento del prelievo. La PaCO₂ deriva da EtCO₂ e FR, con un gradiente che si allarga con l'ipoperfusione e durante l'arresto. Con SpO₂ fra 97 e 99% la PaO₂ passa gradualmente dalla curva di dissociazione a circa l'85% della PAO₂ calcolata dalla FiO₂, così l'ossigeno supplementare compare nel referto. La perfusione ridotta si stima dalla pressione media sotto 65 mmHg o dall'indice di shock sopra 0,9: aggiunge fino a 7 mmol/L di lattato e consuma bicarbonato in rapporto 0,9:1. Una PaCO₂ cronica impostata nel profilo vale a ventilazione normale (PaCO₂ 40) e si sposta con la ventilazione: non serve alzare anche l'EtCO₂ per rappresentarla.

DEV 229 usa le fonti fisiologica e sintetica. La fonte programmata usa l'archivio diagnostico della struttura, verificato nell'integrazione locale multi-tenant. Il prelievo prende il referto arterioso associato alla fase oppure l'unico compatibile tra gli allegati del caso privi di assegnazione a una fase.

## Ambito

Comparti efficaci su scala dell'intero paziente. L'ostruzione completa impostata in regia blocca la ventilazione efficace e l'apporto apneico. Il ventilatore partecipante mantiene i comandi e il modello grafico 2.23. Un tracciato specifico per l'occlusione del tubo rimane da sviluppare. Gli effetti di elettroliti, compensazione renale dinamica, SID, metabolismo del glucosio, metabolismo regionale e somministrazione di emoderivati richiedono modelli dedicati. I campioni venosi e venosi misti richiedono un profilo di scambio e prelievo distinto. Emodiluizione, modificatori di Hb e tampone hanno ingressi separati predisposti per il futuro. I valori di riferimento nel referto servono alla lettura del caso simulato. [Dossier e protocollo riproducibile](REVIEW-METABOLISM-2.24.md)

## Verifica supplementare 2.24.1-dev

Le traiettorie prolungate verificano bilancio del lattato, trasferimento dal tessuto al sangue, produzione, clearance e accoppiamento acido-base fino a 30 minuti. Il dossier quantifica la risposta contenuta di lattato e BE negli shock sintetici. Verifica inoltre la preparazione di un paziente adulto libero con iperlattatemia e acidosi preesistenti. La 2.24.1 conserva le equazioni e i coefficienti metabolici della 2.24. Durante l'RSI cambia la ventilazione efficace in ingresso degli stessi compartimenti. [Verifica supplementare](REVIEW-METABOLISM-2.24.1.md) · [Traiettorie RSI](REVIEW-RSI-2.24.1.md)

## Metabolismo sperimentale v2 · 2.25-dev

L'attivazione di una patologia adotta esplicitamente `modelVersion:2` entro lo schema persistito `version:1`. L'aggiornamento di una fisiologia già integrata conserva tempo, gas, lattato, tampone e depositi precedenti. Gli equivalenti acidi aggiuntivi partono da zero, così il passaggio conserva il referto e il BE iniziali. Il percorso v1 rimane disponibile per gli stati e i casi precedenti. I dossier della 2.24 e della 2.24.1 vengono verificati con le equazioni v1.

Nel modello v2 il delivery macroscopico usa ancora `10 × Q × CaO₂`. Indichiamo con `M` l'efficacia microcircolatoria, `U` l'utilizzazione dell'ossigeno, `C` il moltiplicatore di clearance del profilo e `F` il rapporto `Q/5,25` limitato da 0 a 1,8. I fattori `M`, `U` e `C` variano da 0 a 1 e valgono 1 in condizioni neutre. Il deficit `D = max(0, fabbisogno−VO₂)` è in mL O₂/min e `d = D/fabbisogno`. La riserva di clearance configurata rimane separata da `C`.

| Processo | Meccanismo e unità |
| --- | --- |
| Consumo | `VO₂ ≤ min(fabbisogno, DO₂ × estrazione massima × M × U)` in mL O₂/min. La riserva di ossigeno ematico può porre un'ulteriore limitazione. Il VO₂ effettivo mantiene il bilancio di Fick. |
| Produzione di lattato | Ai termini v1 si aggiungono `0,015 × D × d` mmol/min nelle condizioni di deficit più severo e `0,90 × stress` mmol/min con stimolo patologico adimensionale da 0 a 1. Il massimo rilascio tissutale è `0,36 min⁻¹ × F × M × massa tissutale`. La clearance ematica v1 viene moltiplicata per `C`. |
| Produzione di equivalenti acidi | `0,0446 × D × (0,30 + 0,70 × d)` mmol di equivalenti/min. Il primo fattore converte mL O₂ STPD in mmol O₂. L'ultimo è una resa sperimentale di equivalenti acidi per ogni mmol di domanda di O₂ rimasta insoddisfatta. Gli equivalenti formano un deposito efficace indipendente. |
| Trasferimento e clearance degli acidi | `0,30 min⁻¹ × F × M × massa tissutale` in mmol/min verso il compartimento ematico. Recupero del tampone `0,035 min⁻¹ × riserva di clearance configurata × C × F^0,75 × massa arteriosa`. Entrambi sono limitati alla massa disponibile. La microcircolazione influisce sul trasferimento mentre la clearance rimane un ingresso distinto. |
| Tampone e pH | `Δtampone = Δt × (ingresso esplicito) − Δmassa arteriosa acida / (0,22 L/kg × peso di riferimento)`. La nuova stima evita di ricontare il lattato come un secondo termine di perdita del tampone. Respiro e pH restano accoppiati con Henderson–Hasselbalch. |

La dissociazione fra pressione, flusso globale e microcircolazione è documentata nella sepsi. Il lattato può aumentare per stimoli adrenergici in presenza di metabolismo aerobico. L'acidosi da anioni non misurati può comparire anche con lattato di ammissione normale. Queste osservazioni motivano la separazione fra i processi. Le rese, i tempi di scambio e l'unico pool tampone efficace sono ipotesi sperimentali del simulatore, senza modello renale, elettrolitico o di danno tissutale prolungato. [De Backer et al., 2013](https://pubmed.ncbi.nlm.nih.gov/23318492/) · [Levy et al., 2005](https://pubmed.ncbi.nlm.nih.gov/15752531/) · [Martin et al., 2005](https://pubmed.ncbi.nlm.nih.gov/15706182/)

Gli EGA v2 conservano un indicatore del flusso al prelievo. A portata zero il campione rappresenta sangue arterioso stagnante a scambio sospeso. Gli equivalenti acidi e il lattato tissutale possono accumularsi mentre quei valori arteriosi restano stabili. Un flusso positivo sotto 1,5 L/min è etichettato come ridotto per la lettura didattica. Il limite è illustrativo e non è una soglia di validità clinica. I dati sperimentali includono un confronto v1/v2 a identica portata e il bilancio di entrambe le masse a ogni tick. [Dossier della 2.25](REVIEW-DISEASE-MODELS-2.25.md)

Il canale Hb della v2 copre l'intero intervallo simulato fra 2 e 25 g/dL e ricalcola il contenuto di O₂ legato al variare della concentrazione. Durante l'emorragia il valore impostato negli Esami fa da riferimento nominale per il rapporto tra massa eritrocitaria e volume ematico. In v1 resta il limite storico di ±10 g/dL per il modificatore Hb. [Bilancio dell'emorragia](DISEASE-MODELS.md)
