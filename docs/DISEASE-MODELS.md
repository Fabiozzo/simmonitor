# SIMTACT Medical 2.25-dev · Modelli di patologia integrati

I profili descrivono substrati didattici. Le osservazioni pubblicate motivano le direzioni delle risposte. Le scale, le costanti, le soglie numeriche e le traiettorie del simulatore sono sperimentali e richiedono revisione clinica.

## Stato patologico e progressione

`disease-core.js` riceve impostazioni e tempo simulato dalla sessione. Conserva il profilo selezionato, la gravità, il compenso iniziale, la riserva disponibile, la storia precedente, il carico patologico `B`, la frazione di causa residua `S` e il tempo trascorso da quando la regia ha inserito il profilo. Le funzioni pure producono modificatori per i motori esistenti. La risposta di pressione e frequenza emerge da precarico, contrattilità, resistenze, riempimento, baroriflesso e terapie.

Per i profili non emorragici, le gravità lieve, moderata e severa iniziano con `B=0,28`, `0,56` e `0,84`. In modalità stabilizzata il carico rimane costante. In modalità progressiva, fintanto che la causa residua è positiva, `B(t+Δt)=1−(1−B(t))×exp(−Δt/τ)`. `τ` è 32 min nella sepsi, 28 min nelle disfunzioni ventricolari, 25 min nell'embolia polmonare e 9 min nel pneumotorace iperteso. Il tempo precedente (0–1.440 min) usa la stessa equazione per preparare `B` nei profili progressivi. Il tempo di esordio è quindi una scelta di inizializzazione del substrato. I compartimenti metabolici e farmacologici seguono il clock live dopo l'attivazione.

La riserva del profilo moltiplica la riserva convenzionale. Il fattore del profilo è `riserva/100` nello stato compensato e `0,25×riserva/100` in quello scompensato. Il riferimento pressorio e la dinamica del baroriflesso sono quelli precedenti. Il descrittore compensato indica la capacità disponibile e lascia il modello libero di produrre un'ipotensione se la riserva è insufficiente.

## Emorragia

| Gravità | Perdita iniziale, frazione del volume nominale | Tasso predefinito con sorgente attiva, frazione del volume nominale/min |
| --- | ---: | ---: |
| Lieve | 0,12 | 0,006 |
| Moderata | 0,27 | 0,013 |
| Severa | 0,50 | 0,022 |

Il formatore può scegliere un tasso nell'intervallo 0–0,08 min⁻¹ per l'emorragia progressiva. La storia aggiunge `tasso × minuti precedenti` alla perdita iniziale. Il limite di perdita è 0,76 del volume nominale. L'indice di carico `B=perdita/0,76` alimenta un proxy di stress pari a `0,20B`. Il sanguinamento stabilizzato parte con il deficit selezionato e la sorgente chiusa.

Il bilancio usa tre grandezze distinte. `L` è la frazione di volume nominale persa. `M` è la massa eritrocitaria residua divisa per quella nominale. `C` è la frazione di cristalloide trattenuto rispetto al volume nominale. All'avvio `M=1−L` e `C=0`. Il sangue intero rimasto dopo la perdita iniziale conserva dunque la concentrazione iniziale nel modello. A ogni intervallo `ΔL` sottrae massa eritrocitaria `ΔL×M/(1−L+C)`. L'emoglobina ematica in g/dL è `Hb_nominale×M/(1−L+C)`. La modifica manuale di Hb cambia il valore nominale e conserva il rapporto di diluizione calcolato. Il bilancio assume mescolamento istantaneo, applica il cristalloide presente all'inizio del calcolo della perdita e limita `C` all'intervallo 0–0,45. L'ingresso di `C` è derivato dal volume al sito d'effetto del registro dei cristalloidi, con la frazione di ritenzione di 0,30 già usata dalla farmacologia e una volemia nominale illustrativa di 70 mL/kg.

La perdita contribuisce `−100L` punti percentuali al driver di volume. Il sostegno di precarico resta l'uscita volemica della terapia. Questa separazione consente al cristalloide di sostenere la circolazione e diluire il sangue mentre l'emorragia resta attiva. Il controllo della causa azzera il tasso residuo e conserva la perdita e l'anemia già prodotte. In arresto, il tasso programmato può essere scalato fra zero e uno in funzione della portata residua o delle compressioni. Il limite a zero è un'approssimazione per il sanguinamento guidato da flusso. Il profilo rimane presente e la sorgente aperta può sanguinare alla ripresa della circolazione.

Il modello usa un solo compartimento ematico omogeneo. Il refill transcapillare indipendente dai fluidi, la perdita passiva e quella che ricompare con il rialzo pressorio, il sanguinamento per sede, coagulopatia e somministrazione di emoderivati richiedono sviluppi separati. La massa eritrocitaria è predisposta come ingresso dimensionalmente distinto per un futuro emoderivato. In uno studio animale sull'emorragia non controllata, la sostituzione di volume ha modificato pressione e portata con nuovo sanguinamento e riduzione di Hb/ematocrito in entrambe le coorti trattate. Il modello non calibra i tassi su quel protocollo. [Sallum et al., 2010](https://pubmed.ncbi.nlm.nih.gov/20126348/)

## Profili distributivo, cardiogeni e ostruttivi

`B` indica il carico e `U=B×S` la componente ostruttiva residua. I punti percentuali si sommano ai driver esistenti. I fattori moltiplicano la grandezza indicata. I termini specifici dei singoli profili si applicano ai motori che ne hanno autorità.

| Profilo | Canali e coefficienti sperimentali |
| --- | --- |
| Distributivo/settico | Vasoplegia `−68B` p.p. di tono arterioso, redistribuzione `−65B` p.p. di tono venoso, depressione miocardica `−26B²` p.p. di contrattilità. Efficacia microcircolatoria `1−0,63B`, utilizzazione dell'ossigeno `1−0,34B`, domanda `1+0,45B`, capacità di clearance `1−0,59B`, stress `0,85B` |
| Cardiogeno sinistro | `−82B` p.p. di contrattilità, `+28B` p.p. di shunt come proxy di congestione polmonare |
| Cardiogeno destro | `+66B` p.p. sull'impedimento al flusso anterogrado e funzione RV relativa `100−64B`% per la sensibilità a carico polmonare indipendente. Contrattilità sinistra intrinseca conservata |
| Embolia polmonare | `+66U` p.p. di ostruzione vascolare e `+39U` p.p. di spazio morto alveolare. L'ostruzione del profilo limita il flusso una volta e mantiene distinta la funzione miocardica destra intrinseca |
| Pneumotorace iperteso | `+12U` cmH₂O alla pressione pleurica, `+20U` p.p. di shunt, `+15U` p.p. di spazio morto alveolare e fattore di compliance `1−0,50U`. La pressione pleurica riduce il ritorno venoso nel solver esistente. L'evento legacy e il profilo rappresentano lo stesso meccanismo quando coesistono |

In sepsi, la pressione dipende anche da flusso e tono, mentre l'estrazione dai tessuti dipende dall'efficacia microcircolatoria e dal proxy di utilizzazione. Questo consente una PAM apparentemente conservata con deficit metabolico. Dubin et al. hanno osservato una risposta sublinguale eterogenea alla noradrenalina. Thooft et al. hanno rilevato miglioramenti nella propria coorte. La pressione può quindi migliorare senza rimuovere automaticamente la causa simulata. De Backer et al. hanno misurato una minore proporzione di piccoli vasi perfusi nella sepsi. Parker et al. hanno osservato depressione miocardica in un sottogruppo pur con indice cardiaco normale o elevato. [De Backer et al., 2002](https://academic.oup.com/ajrccm/article-abstract/166/1/98/8515855) · [Dubin et al., 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2717464/) · [Thooft et al., 2011](https://pubmed.ncbi.nlm.nih.gov/21936903/) · [Parker et al., 1984](https://pubmed.ncbi.nlm.nih.gov/6703540/)

Nel cardiogeno sinistro il termine di shunt rappresenta un profilo congestizio, che è soltanto una delle presentazioni osservate. Nel cardiogeno destro la riduzione del flusso in avanti e la sensibilità al carico polmonare sono distinte, con un surrogato integrato del riempimento a valle. Le pressioni e i volumi di ciascun ventricolo e il bilancio di acqua polmonare richiedono compartimenti dedicati. [Forrester et al., 1977](https://pubmed.ncbi.nlm.nih.gov/835473/) · [Dell'Italia et al., 1984](https://pubmed.ncbi.nlm.nih.gov/6092446/)

Nell'embolia lo spazio morto è l'effetto sullo scambio ventilazione/perfusione, distinto dalla caduta di portata. Nel pneumotorace i dati sperimentali su animali ventilati e spontanei mostrano risposte diverse alla pressione pleurica, con contributi di ipossiemia, accoppiamento meccanico e compensi. Il profilo usa una pressione media e un solo polmone efficace, senza ricostruire asimmetria pleurica, metabolismo regionale o distribuzione anatomica di trombi. Le azioni della regia impostano esplicitamente la frazione residua di ostruzione e la rimozione completa disattiva gli effetti correnti della causa. Gli esiti fisiologici seguono i filtri circolatori e respiratori e il contenuto dei compartimenti. [Eriksson et al., 1989](https://pubmed.ncbi.nlm.nih.gov/2752819/) · [Tensione in suino ventilato](https://pubmed.ncbi.nlm.nih.gov/9144053/) · [Effetti in respiro spontaneo](https://pubmed.ncbi.nlm.nih.gov/6830033/)

## Autorità, terapia e transizioni

Il primo profilo acquisisce il clock esistente quando la fisiologia è inattiva. Se la fisiologia convenzionale è già attiva, il profilo usa lo stesso identificativo e conserva terapie e campioni. I vitali di attivazione sono quelli già pubblicati. I driver emodinamici convergono ai nuovi ingressi sul filtro già usato per la fisiologia. I campioni successivi provengono dal motore, dai sensori e da eventuali interpolazioni del dispositivo. L'interfaccia del ventilatore usa i parametri polmonari efficaci pubblicati dalla sessione senza ricevere l'identità della patologia.

Il comando Manuale cede il clock e congela il substrato. La regia può riprendere la stessa patologia con le riserve accumulate. L'azione di rimozione del profilo appartiene alla gestione dell'esercitazione e disattiva il substrato. Il controllo della causa, invece, preserva il profilo e il danno già accumulato. I comandi causali richiedono la generazione del profilo e il run corrente, così una seconda regia non applica un comando pendente a un'altra istanza.

In arresto il motore RCP acquisisce una fotografia del substrato e della curva di recupero. Le variazioni successive nel volume efficace, nell'ostruzione e nel tono modificano quella fotografia in termini relativi. Durante le compressioni il contributo pleurico da tensione modula il ritorno con `max(0,25; 1−0,045×P)`, con `P` in cmH₂O. Nel recupero lo stesso fattore è usato esclusivamente come rapporto rispetto alla condizione di arresto. La portata spontanea iniziale e il passaggio al motore convenzionale rispettano la continuità del modello RCP. Il ROSC e la funzione miocardica impostata dopo il ROSC sono decisioni esplicite della regia. I compartimenti metabolici e farmacologici restano condivisi. Con flusso ridotto, la perdita emorragica durante la rianimazione usa `min(1; Q/5,25 L/min)` sul flusso medio del tick.

## Contratto opzionale dei casi

La modalità tradizionale è implicita per i documenti senza `diseaseScenario`. Usa le fasi, i vitali e i reperti esistenti. La libreria accetta inoltre questo contratto additivo e lo conserva anche quando si salvano le altre parti del caso.

```json
{
  "diseaseScenario": {
    "version": 1,
    "mode": "hybrid",
    "initial": {
      "profile": "hemorrhage",
      "severity": "moderate",
      "progression": true,
      "compensation": "compensated",
      "reserve": 75,
      "priorMinutes": 5
    }
  },
  "fasi": [
    { "nome": "Ingresso", "stato": {} },
    { "nome": "Controllo della fonte", "stato": {}, "diseaseAction": { "type": "control" } }
  ]
}
```

Il contratto `dynamic` consegna al futuro runtime il substrato iniziale senza azioni di fase. In `hybrid` la fase può richiedere un'azione causale compatibile con il profilo, per esempio `control` in emorragia attiva o `relieve` con `remaining` da 0 a 1 per un'ostruzione. Nel futuro runtime il motore sarà autorevole sui vitali collegati e le fasi lo saranno sui reperti, sui comandi espliciti e sui parametri fuori dal suo controllo. La 2.25 riconosce e conserva questi dati, li segnala nella regia e usa l'autorità tradizionale per l'esecuzione di tutti i casi. La funzione Patologie è attiva nella sessione libera adulta.

## Ambito

Il profilo settico riserva microbiologia, immunologia, terapia causale specifica e funzione multiorgano a modelli futuri. I proxy dei ventricoli riutilizzano la stessa portata arteriosa e la stessa intersezione ritorno venoso–riempimento del motore cardiopolmonare. L'arresto e il ROSC sono esiti espliciti del formatore. Le traiettorie sintetiche servono a verificare ordine di grandezza, sensibilità, continuità e separazione dei meccanismi. [Cardiopolmonare](CARDIOPULMONARY.md) · [Metabolismo](METABOLISM.md) · [Dossier delle traiettorie](REVIEW-DISEASE-MODELS-2.25.md)
