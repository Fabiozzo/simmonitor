# SIMTACT Medical 2.22-dev · Modello farmacologico

Il motore serve alla simulazione didattica per il paziente adulto libero. I profili sono sperimentali e in attesa di revisione clinica. L'interfaccia richiede che il formatore inserisca quantità, unità e via. Il registro conserva l'inserimento originale e il valore convertito. Nessuna raccomandazione di somministrazione è calcolata dall'applicazione.

## Somministrazione e unità

- I boli usano `mcg`, `mg`, `mcg/kg` o `mg/kg`. Il cristalloide usa `mL` o `mL/kg`. Le infusioni aggiungono `/min` o `/h`. Il modello risolve 1 mg in 1.000 mcg, moltiplica le unità pro kg per il peso e divide per 60 le velocità orarie. Le unità canoniche sono mcg o mL e mcg/min o mL/min.
- Il peso simulato iniziale è 70 kg, modificabile quando i compartimenti e le infusioni sono inattivi. Le quantità o velocità già registrate mantengono la conversione acquisita. L'errore di dimensione è rifiutato. Un ingresso valido con valore eccessivo rimane quello scelto e produce una risposta saturabile. Nel pannello, validità dell'unità indica soltanto compatibilità con il modello.
- Bolo, infusioni continue, cambio di velocità, stop e override hanno un ID univoco. Le infusioni iniziano in base al tempo simulato e conservano la quota già erogata quando la velocità cambia. Lo stop arresta l'ingresso e lascia evolvere la quota già somministrata. L'override esplicito interrompe le infusioni e annulla i compartimenti, conservando il registro e i mL storicamente somministrati.
- Il modello ammette IV e IO per le prove sulla perfusione. La differenza fra vie è una latenza illustrativa. I datasheet documentano la farmacologia reale e le vie approvate per i singoli prodotti. L'ammissibilità di una combinazione nella simulazione riguarda lo scenario didattico. [ERC 2025, accesso vascolare in arresto](https://www.erc.edu/media/vedoa2ga/gl2025-05-als-e.pdf#page=8)

## Modello PK/PD

Per ogni farmaco, depositi di somministrazione IV e IO, compartimento centrale efficace e compartimento d'effetto costituiscono lo stato numerico. La velocità di infusione entra nel deposito della rispettiva via. Il bolo entra nello stesso deposito come quantità. L'arrivo è di primo ordine con coefficiente `f / τIV`, o `f / (2,6 × τIV)` per IO, dove `f = clamp(portata/5,25 L/min, 0, 1,3)`. A portata zero il deposito non trasferisce nuova quantità al compartimento centrale. L'adenosina ha anche un decadimento locale con emivita di 14 s, introdotto per limitare il farmaco residuo in un deposito non perfuso. Il tempo dei depositi avanza solo con il clock fisiologico.

L'eliminazione dal compartimento centrale è `ln(2) / t½ × (0,2 + 0,8 × f)`. Questa semplificazione conserva un decadimento basale per il materiale già distribuito anche a flusso nullo. Si usa il trasferimento medio del passo per il termine di ingresso centrale. Il sito d'effetto insegue il punto medio del compartimento centrale con la sua costante di tempo. Ogni passo è al massimo 0,5 s.

Per i farmaci, `esposizione = quantità del sito d'effetto / (scala × peso/70 kg)`. L'intensità relativa usa Hill con esponente 1, `esposizione / (1 + esposizione)`. La scala è una quantità di riferimento interna. L'esposizione e la quota in attesa sono rapporti adimensionali. L'esposizione non rappresenta una concentrazione plasmatica. Le intensità dei singoli farmaci moltiplicano i rispettivi massimi e gli offset si sommano per canale. I limiti dei canali sono ±120 bpm per cronotropismo, ±100 punti percentuali per inotropismo, tono e conduttanza coronarica relativa, e ±1 per la conduzione.

### Coefficienti sperimentali

Le costanti sotto producono effetti ordinabili e visibili a fini didattici. Le scale dei farmaci sono espresse in mcg al riferimento di 70 kg. I tre tempi sono in secondi. I massimi sono bpm, punti percentuali o unità dell'indice AV, come indicato.

| Farmaco | Scala al sito | Arrivo IV / sito / emivita centrale | Massimi sperimentali |
| --- | ---: | ---: | --- |
| Adrenalina | 350 | 5 / 9 / 65 | +38 bpm, +34 inotropismo, +70 tono, +20 conduttanza coronarica, +0,12 AV |
| Noradrenalina | 30 | 5 / 10 / 40 | +5 bpm, +13 inotropismo, +95 tono |
| Dobutamina | 180 | 6 / 12 / 75 | +17 bpm, +70 inotropismo, −22 tono, +0,10 AV |
| Atropina | 450 | 5 / 12 / 220 | Fino a +45 bpm sinusali e +0,32 AV in funzione del substrato elettrico |
| Amiodarone | 100.000 | 7 / 16 / 600 | −9 inotropismo, −11 tono, −0,36 AV |
| Adenosina | 2.200 | 1 / 1,2 / 4 | −14 tono, +16 conduttanza coronarica, −0,82 AV |
| Cristalloide | `7 × peso` mL | 12 / 18 / 900 | Fino a +45 punti percentuali di volume efficace |

### Fondamenti farmacologici e limiti dei singoli profili

- **Adrenalina.** Le azioni adrenergiche α e β motivano il sostegno di tono, cronotropismo e inotropismo. Il profilo usa un contributo pressorio monotono illustrativo e non riproduce il cambio fra effetti vascolari alle diverse esposizioni, il metabolismo o l'intero profilo aritmogeno. [Scheda FDA](https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/205029Orig1s017lbl.pdf)
- **Noradrenalina.** Prevale la vasocostrizione periferica, con una componente inotropa. Il feedback pressorio convenzionale può ridurre la risposta cronotropa netta. L'ipovolemia continua a limitare la portata a pressioni comparabili. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=2c7dd2b0-cc10-4db6-bf56-6eb154ebeb10)
- **Dobutamina.** Il profilo risponde soprattutto attraverso l'inotropismo, con minori contributi di frequenza e tono. Il modello non distingue recettori, isomeri o induzione di aritmie. [Scheda FDA](https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/020201s045lbl.pdf)
- **Atropina.** L'antagonismo muscarinico motiva un effetto nodale dipendente dal ritmo. Il proxy di riserva è `clamp((100 − frequenza intrinseca)/55, 0, 1)` nei ritmi sinusali o con coinvolgimento nodale ammessi. Un blocco completo o un ritmo ventricolare non ricevono questa risposta. Il modello non identifica la causa del blocco. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=80a31286-a741-4440-b200-290c08925d06)
- **Amiodarone.** Il rallentamento nodale e le componenti depressive del profilo sono semplificati. Nella TV/FV il ritmo impostato resta quello della regia. Il modello non dispone di QT, refrattarietà ventricolare, conversione di causa specifica o probabilità di successo dello shock. L'emivita di 600 s appartiene al simulatore e non descrive la lunga eliminazione clinica. [Scheda DailyMed](https://www.dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=364ab45e-b525-f310-e063-6394a90a4421&type=display)
- **Adenosina.** L'azione transitoria sulla conduzione AV guida il profilo rapido. Il formatore può escludere l'applicazione degli effetti AV. Ritmo e decisione di terminare l'aritmia restano alla regia. Il profilo non distingue circuiti di rientro, vie accessorie, interazioni enzimatiche o reazioni respiratorie. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d28ff4f3-baf4-4640-ae00-f0eb065417be)
- **Cristalloide.** Il modello usa un fluido generico, senza distinguere composizione o redistribuzione reale. Il 30% della quantità al sito d'effetto costituisce un volume trattenuto illustrativo. Il contributo al precarico efficace è `45 × trattenuto /(7 mL/kg × peso + trattenuto)` in punti percentuali. L'erogato rimane in mL, indipendente dal contributo al precarico. La portata e la pressione risultano dal modello cardiovascolare con quella volemia, insieme a contrattilità, ostruzione e tono. [Scheda DailyMed, soluzione isotonica](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=af5cdf1a-19f4-11e2-892e-0800200c9a66)

## Integrazione e vincoli

Nel motore convenzionale gli offset entrano una volta negli effettori. Il baroriflesso misura la pressione risultante e mantiene il proprio riferimento, guadagno, riserve e costanti. Un effetto AV negativo riduce la frequenza ventricolare efficace. L'effetto sinusale resta un contributo distinto e un miglioramento AV non accelera un ritmo sinusale già condotto. L'ECG mantiene l'identità di ritmo stabilita dalla regia. Per il modello di arresto, tono, inotropismo e conduttanza coronarica passano per le interfacce già disponibili. Il volume agisce sul riempimento, conservando il substrato pre-arresto. In no-flow il farmaco registrato può restare nel deposito. Le compressioni o il ROSC consentono un arrivo progressivo, quando c'è portata. Nessun farmaco seleziona il ROSC o modifica l'esito della defibrillazione.

Dalla 2.22.1-dev, un bolo o una nuova infusione dal pannello Terapie può acquisire il clock e avviare l'emodinamica dall'attuale stato di un paziente eleggibile. Un avvio deve preservare FC, PAS e PAD. Durante la rianimazione il clock segue i comandi di avvio e ripresa del relativo pannello. La registrazione usa il tempo dell'ultimo tick accettato. Per i cambi di fase entro un tick si usa la media della perfusione polmonare ponderata sulla durata simulata dei segmenti. Durante la sospensione, gli stati, i tempi e gli ingressi di infusione si fermano insieme. Il passaggio di motore mantiene il registro, l'esposizione e la terapia in corso. L'override manuale tradizionale mantiene la precedenza e sospende l'avanzamento quando cede il clock. Le vecchie azioni modificano i parametri manuali e non generano una nuova somministrazione nel PK/PD. [Continuità del paziente](SPRINT-2.22.1.md)

Dalla 2.23-dev, la prima terapia eleggibile può avviare la fisiologia integrata anche con un ventilatore collegato. La perfusione accoppiata alimenta la consegna convenzionale. In RCP e ROSC la perfusione resta di competenza della rianimazione. I sette profili della 2.22 e il registro conservano il comportamento precedente. La 2.24.1 usa gli ingressi respiratori per i nuovi profili descritti di seguito. [Integrazione cardiopolmonare](CARDIOPULMONARY.md)

Limiti software documentati: peso tra 2 e 350 kg, quantità o velocità canonica fino a 10⁹, accumuli fino a 10¹², dodici infusioni simultanee, 192 annotazioni e 24 ore simulate di farmacologia. Le quote sotto 10⁻⁸ nelle riserve numeriche sono azzerate. Il registro riserva spazio per stop e override. Gli stessi ID ricevono conferma senza una seconda dose. Questi limiti proteggono calcolo e persistenza e non valutano la sicurezza di una terapia.

Il confronto con la farmacologia precedente usa i campioni originari del dossier 2.22. [Implementazione pura](../public/pharmacology-core.js) · [Dossier della 2.22](REVIEW-PHARMACODYNAMICS-2.22.md)

## Sedazione, analgesia e blocco neuromuscolare (2.24.1-dev)

La 2.24.1 aggiunge nove profili agli stessi depositi, compartimenti, unità, peso, registro e clock. I coefficienti della tabella appartengono al simulatore. La scala di esposizione è espressa in µg a 70 kg, i tempi sono in secondi. Sedazione, analgesia, depressione centrale e blocco sono indici adimensionali. I massimi sono coefficienti moltiplicati per l'intensità. Ciascuna uscita finale è limitata all'intervallo 0–1. I campioni del dossier usano sfide sintetiche e servono alla verifica delle relazioni del modello.

| Farmaco | Scala | Arrivo IV / sito / emivita efficace | Canali sperimentali e riferimento |
| --- | ---: | --- | --- |
| Propofol | 34.000 | 4 / 5 / 130 | Sedazione 1,45, depressione centrale 1,30. Cronotropismo −10 bpm, inotropismo −25 p.p., tono −46 p.p. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10272dc1-657d-4798-a34a-b6341b92e560) |
| Midazolam | 2.700 | 7 / 14 / 720 | Sedazione 1,13, depressione centrale 0,56. Inotropismo −8 p.p., tono −18 p.p. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=f0c8b6cd-9efc-4344-9212-fbdd3b8e2f9b) |
| Ketamina | 40.000 | 5 / 7 / 310 | Sedazione 1,32, analgesia 1,13, depressione centrale 0,28. Effetto cardiovascolare dipendente dalla riserva simpatica. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=58487c78-a641-4278-acc0-343596ee8683) |
| Etomidato | 6.500 | 4 / 6 / 100 | Sedazione 1,47, depressione centrale 0,86. Inotropismo −5 p.p., tono −7 p.p. Bolo. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=9c2d0014-9e74-40b2-b452-255016c81cc1) |
| Fentanil | 55 | 6 / 12 / 620 | Sedazione 0,26, analgesia 1,18, depressione centrale 0,93. Cronotropismo −15 bpm, tono −8 p.p. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=bfa8018a-4cbc-434b-e09e-782872b0340a) |
| Rocuronio | 11.000 | 8 / 12 / 1.200 | Blocco neuromuscolare 1,45. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d3a172a5-01ab-47d8-92ac-a8539b1d4dc4) |
| Succinilcolina | 11.000 | 4 / 6 / 95 | Blocco neuromuscolare 1,48 a esaurimento più rapido. Bolo. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=b94ff0a2-a770-47a6-e053-2995a90a7fbc) |
| Naloxone | 100 | 3 / 3 / 245 | Riduzione competitiva dell'effetto del fentanil. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8959171f-eda6-158c-e053-2995a90a36b2) |
| Sugammadex | 55.000 | 3 / 5 / 1.600 | Riduzione della quota efficace del rocuronio. Bolo. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=eb84def8-933b-4eba-b81f-30d40b1e3d8d) |

Le combinazioni indipendenti usano la somma saturabile `1−(1−a)(1−b)`. Alla combinazione dei depressori centrali il modello aggiunge `1,15 × depressione da ipnotici × depressione da oppioide` prima della saturazione. Lo studio di Bailey et al. osserva più apnea e ipossiemia con midazolam e fentanil associati. Il guadagno del simulatore traduce qualitativamente l'interazione ed è distinto dai dati sperimentali. [Bailey et al., 1990](https://pubmed.ncbi.nlm.nih.gov/2122773/)

Per la ketamina con riserva effettiva `R` tra 0 e 1, i coefficienti massimi sono `−6+30R` bpm, `−30+40R` punti di inotropismo e `−14+36R` punti di tono. Questi canali si sommano alle altre terapie e passano attraverso lo stesso substrato cardiocircolatorio. La scheda riconosce sia attivazione cardiovascolare spesso osservata sia decompensazione con possibile deplezione catecolaminergica. La riserva è un proxy illustrativo stimato dal simulatore. [Scheda DailyMed](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=58487c78-a641-4278-acc0-343596ee8683)

Con naloxone l'intensità attiva del fentanil è `x/(1+x+6n)`, con esposizioni normalizzate `x` al fentanil e `n` al naloxone. Il rocuronio usa una quota di esposizione residua dopo la capacità normalizzata del sugammadex e applica su questa la stessa curva saturabile. Il registro e le riserve proseguono: possibile effetto residuo con antagonismo parziale e ricomparsa dell'effetto oppioide quando l'antagonismo si esaurisce. Sugammadex agisce solo sul rocuronio tra i farmaci disponibili. Sedazione, analgesia e funzione muscolare rimangono separabili.

Restano da modellare fase II, potassio, suscettibilità all'ipertermia maligna, rigidità da oppioidi, asse surrenalico dell'etomidato, stechiometria e farmacocinetica renale del complesso rocuronio–sugammadex e altri eventi avversi specifici. I tempi efficaci non rappresentano le emivite terminali dei principi attivi. [Modello e traiettorie RSI](REVIEW-RSI-2.24.1.md)
