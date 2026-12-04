# Metabolism 2.24-dev · Dossier per la revisione clinica

Il dossier raccoglie 19 prove con dati sintetici e un confronto appaiato con il ramo cardiopolmonare 2.23. I risultati descrivono il comportamento del simulatore e servono alla revisione progettuale di Fabio.

## Riproduzione e interpretazione

Da radice eseguire `node scripts/review-metabolism.mjs --check` per ricalcolare i campioni e confrontarli con le tabelle versionate. La stessa invocazione senza `--check` stampa i campioni. Il protocollo contiene condizioni iniziali, tempi e interventi. I passi sono di 0,5 s sul tempo simulato. Il confronto appaiato, i due shock, la rianimazione e gli EGA usano il reducer di sessione. Le prove isolate alimentano il nucleo metabolico con la meccanica respiratoria esistente e ingressi di perfusione sintetici. Nelle prove isolate il campione al tempo di cambio riporta le condizioni usate durante il passo precedente. [Protocollo](../scripts/review-metabolism.mjs) · [Equazioni e coefficienti](METABOLISM.md)

Q è la portata sistemica equivalente, generata dal cuore o dalle compressioni. VA è la ventilazione alveolare. CaO₂ e CvO₂ sono contenuti ematici espressi in mL O₂/dL. DO₂ e VO₂ sono flussi in mL O₂/min. La domanda non soddisfatta si integra nel deficit cumulativo di ossigeno. La SaO₂ è arteriosa simulata e può restare alta con DO₂ basso o nullo. Un trattino indica VA ancora priva di una stima del primo tick, o CvO₂/SvO₂ senza flusso. Il BE e il bicarbonato sono espressi in mmol/L. In assenza di perfusione o di ventilazione alveolare utile il motore proietta EtCO₂ zero.

## Apnea e confronto con le evidenze

Il confronto appaiato applica lo stesso arresto degli atti respiratori a t = 15 s. La 2.23 arriva a PaCO₂ 99,8 mmHg dopo 60 s di apnea e a 107,0 dopo 75 s. La 2.24 parte da 39,9 e raggiunge rispettivamente 47,2 e 48,2 mmHg. A 75 s la SaO₂ è 81,9%, mentre nella 2.23 era 14,8%. Il modello 2.24 conserva e scambia riserve efficaci di CO₂. L'assenza di eliminazione alveolare produce un aumento rapido iniziale e una pendenza via via minore. L'aumento di circa 7,3 mmHg nel primo minuto è più vicino all'ordine di grandezza di 9,8 ± 1,9 mmHg osservato in un gruppo anestetizzato senza flusso continuo di ossigeno. Quello studio riporta 3,4–4,4 mmHg/min dopo il primo minuto. Anche Gentz et al. hanno osservato la maggiore pendenza nel primo minuto. Popolazione, ventilazione precedente, consumo e condizioni del simulatore differiscono dagli studi. [Variazioni dei gas durante apnea in anestesia](https://pubmed.ncbi.nlm.nih.gov/7933492/) · [Gentz et al., dinamica della CO₂ durante ossigenazione apneica](https://www.sciencedirect.com/science/article/pii/S0952818098000051) · [Dossier della 2.23](REVIEW-CARDIOPULMONARY-2.23.md)

Le prove isolate separano gli effetti di modalità di ossigenazione, riserva e pervietà. Dopo 75 s di apnea la SaO₂ è 81,4% con FRC nominale in aria ambiente, 57,4% con FRC di 1,2 L, 74,4% in caso di ostruzione completa e 95,5% con una fonte apneica di ossigeno e via pervia. In queste condizioni la PaCO₂ è circa 48 mmHg. Dopo preossigenazione, con FRC nominale, la SaO₂ resta 98,7% dopo 420 s di apnea, mentre la PaCO₂ raggiunge 73,4 mmHg. È uno scenario con riserva favorevole. La relazione fra FRC, consumo e velocità di ipossiemia è coerente con le differenze osservate nelle prove di apnea volontaria e negli studi in anestesia dopo preossigenazione. L'ossigenazione apneica può mantenere l'ossigeno anche in presenza di ipercapnia, come nei primi esperimenti su via aerea pervia. Queste durate sono esiti sintetici da rivedere. [Studi sull'apnea a FRC in volontari](https://pubmed.ncbi.nlm.nih.gov/3610930/) · [Jense et al., 1991](https://pubmed.ncbi.nlm.nih.gov/1984382/) · [Heier et al., 2001](https://pubmed.ncbi.nlm.nih.gov/11388524/) · [Frumin et al., 1959](https://pubmed.ncbi.nlm.nih.gov/13825447/)

## Esiti delle altre prove

| Condizione | Riscontro sintetico |
| --- | --- |
| Normometabolismo | A 180 s la PaCO₂ è 39,7 mmHg e la SaO₂ 95,9%. DO₂ circa 891 mL/min sostiene un VO₂ di 245 mL/min. Debito nullo e lattato a 1 mmol/L. |
| Anemia | A parità di SaO₂ iniziale del 97%, Hb 7 g/dL riduce CaO₂ da 17,2 a 9,4 mL/dL e DO₂ da 902 a 492 mL/min. L'estrazione aumenta e il VO₂ resta 245 mL/min. |
| Shock ipovolemico | L'indice di volume efficace scende a 34 con compensazione disattivata per rappresentare la bassa riserva, poi risale a 65. Con Q 1,76 L/min il VO₂ scende a circa 191 mL/min. Dopo il recupero parziale il VO₂ torna alla domanda e il deficit cumulato resta visibile. |
| Shock cardiogeno | La riduzione della contrattilità al 28%, con tono 110% e riserva 35%, porta Q a 1,73 L/min. Con FiO₂ 40% la SaO₂ resta a 98,4% a 240 s, mentre il VO₂ è 197 mL/min e il deficit 167 mL. La riserva di clearance è ridotta al 60%. |
| Riduzione isolata della perfusione | A 2,10 L/min con SaO₂ 98,3% a 240 s il DO₂ è 367 mL/min. Il consumo è vicino alla domanda e l'estrazione raggiunge il tetto configurato del 65%. Compare un deficit cumulativo. |
| Febbre e incremento di domanda | T 39,5 °C e impostazione del fabbisogno 145% portano la domanda da 245 a 422 mL/min con Q invariata. L'estrazione aumenta e la PaCO₂ sale con VA invariata. |
| Ipoventilazione e iperventilazione | A VA 1,9 L/min la PaCO₂ sale a 46,6 mmHg e il pH cala a 7,345. Con la successiva VA di 9,9 L/min la PaCO₂ scende a 26,6 e il pH sale a 7,537. Il BE resta vicino al valore iniziale nella prova respiratoria. |
| Ipercapnia cronica | Il profilo iniziale PaCO₂ 60 mmHg e bicarbonato 32 mmol/L produce pH circa 7,34. La riserva tampone resta pressoché stabile sull'intervallo osservato. |
| Disturbi metabolici e misti | A PaCO₂ iniziale 40 mmHg i profili bicarbonato 15 e 32 mmol/L danno pH 7,187 e 7,516. Nel profilo misto (PaCO₂ 58 e bicarbonato 17) il pH è 7,080. Il pH si ricava dalla stessa coppia di variabili e il BE distingue le componenti metaboliche. |
| No-flow, RCP e ROSC | Con Q zero persistono SaO₂ e riserva arteriosa, mentre DO₂ e VO₂ sono nulli. La CO₂ e il lattato si accumulano nei tessuti senza washout. Le compressioni ristabiliscono un trasporto parziale con EtCO₂ inferiore alla PaCO₂. Dopo ROSC crescono trasporto di CO₂, EtCO₂ e washout del lattato. Il raccordo al motore convenzionale conserva le riserve e il clock simulato. |
| Lattato e clearance | Nel tratto a Q 1,4 L/min la riserva di clearance è 60% e lo stimolo adrenergico è 0,55. Al ripristino di portata e clearance sale il lattato arterioso prima del calo da 1,33 mmol/L a 480 s a 1,10 a 2.400 s. Il deficit cumulato resta 277 mL. |
| EGA ripetuti | I campioni a 7 e 12 s diventano disponibili a 22 e 27 s. Nel frattempo variano drive e Hb. Il primo referto conserva Hb 13 g/dL e PaCO₂ 39,9 mmHg. Il secondo acquisisce Hb 7 g/dL e PaCO₂ 40,8. Il reducer rifiuta la pubblicazione anticipata e preserva snapshot e risultati. |

## Verifiche e limiti

- Nelle prove sui compartimenti e nei due shock il runner verifica a ogni passo il bilancio di O₂, CO₂ e lattato, il tetto di estrazione, la monotonia del deficit, Henderson–Hasselbalch e la relazione EtCO₂ ≤ PaCO₂. I test unitari aggiungono variazioni di FRC e Hb, riutilizzo di snapshot serializzati e combinazioni estreme. [Test del nucleo metabolico](../tests/metabolism-core.test.mjs)
- Il confronto appaiato usa il percorso 2.23 compatibile e riproduce il risultato storico di 107 mmHg a 75 s di apnea. Le traiettorie attivate con il modello 2.24 cambiano intenzionalmente. Il dossier cardiopolmonare preesistente continua a descrivere il percorso legacy. [Dossier 2.23](REVIEW-CARDIOPULMONARY-2.23.md)
- Le prove di shock usano volumi efficaci e contrattilità simulati. La perfusione equivalente non descrive flussi regionali o shunt extrapolmonari. In no-flow il modello mantiene i gas arteriosi da ultimo campione e accumula CO₂ e lattato nei tessuti. Il washout alveolare immediato di CO₂ già presente nelle vie aeree e il ritardo di transito del campione richiederebbero compartimenti dedicati.
- Gli esiti riproducibili richiedono ancora valutazione clinica, in particolare desaturazione estrema, profili di clearance e scale temporali dopo ROSC. Evitare di leggere le durate in apnea come tempi sicuri o come soglie operative. [Ambito del modello](METABOLISM.md)

## Campioni numerici

<!-- BEGIN GENERATED -->
| Apnea: t sessione (s) | t dall’inizio apnea (s) | 2.23 PaCO₂ · SaO₂ (mmHg · %) | 2.24 PaCO₂ · SaO₂ (mmHg · %) |
| ---: | ---: | ---: | ---: |
| 0 | — | 40,0 · 97,0 | 40,0 · 97,0 |
| 15 | 0 | 40,2 · 96,6 | 39,9 · 96,6 |
| 30 | 15 | 61,7 · 88,7 | 43,1 · 96,0 |
| 60 | 45 | 90,4 · 40,9 | 46,2 · 92,7 |
| 75 | 60 | 99,8 · 23,3 | 47,2 · 88,6 |
| 90 | 75 | 107,0 · 14,8 | 48,2 · 81,9 |

| Traiettoria | t (s) | Q · VA (L/min) | Hb · SaO₂ (g/dL · %) | CaO₂ · CvO₂ (mL/dL) | DO₂ · VO₂ / domanda (mL/min) | PaO₂ · PaCO₂ · EtCO₂ (mmHg) | pH · HCO₃⁻ · BE | Lattato (mmol/L) | Deficit O₂ (mL) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Normometabolico stabile | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Normometabolico stabile | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,5 · 39,8 · 36,6 | 7,400 · 24,4 · 0,0 | 1,00 | 0 |
| Normometabolico stabile | 180 | 5,25 · 4,4 | 13,0 · 95,9 | 17,0 · 12,3 | 891 · 245 / 245 | 81,4 · 39,7 · 36,4 | 7,401 · 24,4 · 0,0 | 1,00 | 0 |
| Anemia con SaO₂ conservata | 0 | 5,25 · 3,0 | 7,0 · 97,0 | 9,4 · 4,7 | 492 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Anemia con SaO₂ conservata | 60 | 5,25 · 3,0 | 7,0 · 98,3 | 9,6 · 4,9 | 502 · 245 / 245 | 110,2 · 42,0 · 38,7 | 7,381 · 24,7 · 0,0 | 1,00 | 0 |
| Anemia con SaO₂ conservata | 180 | 5,25 · 3,0 | 7,0 · 99,3 | 9,8 · 5,1 | 513 · 245 / 245 | 147,5 · 43,8 · 40,5 | 7,367 · 24,9 · 0,0 | 1,00 | 0 |
| Shock ipovolemico e parziale recupero | 0 | 5,25 · — | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 244 / 244 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Shock ipovolemico e parziale recupero | 30 | 5,23 · 4,4 | 13,0 · 96,3 | 17,0 · 12,4 | 891 · 244 / 244 | 84,4 · 39,9 · 36,6 | 7,399 · 24,4 · 0,0 | 1,00 | 0 |
| Shock ipovolemico e parziale recupero | 90 | 1,76 · 4,4 | 13,0 · 94,9 | 16,8 · 5,9 | 296 · 192 / 244 | 75,1 · 34,2 · 15,6 | 7,452 · 23,6 · 0,0 | 1,00 | 42 |
| Shock ipovolemico e parziale recupero | 180 | 1,76 · 4,4 | 13,0 · 94,2 | 16,6 · 5,8 | 293 · 191 / 244 | 71,6 · 33,0 · 15,0 | 7,464 · 23,4 · 0,0 | 1,01 | 120 |
| Shock ipovolemico e parziale recupero | 300 | 3,38 · 4,4 | 13,0 · 94,8 | 16,7 · 9,5 | 566 · 244 / 244 | 74,7 · 37,8 · 33,3 | 7,417 · 24,1 · -0,1 | 1,07 | 120 |
| Shock cardiogeno con ossigeno supplementare | 0 | 5,25 · — | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 244 / 244 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Shock cardiogeno con ossigeno supplementare | 30 | 4,74 · 3,0 | 13,0 · 97,6 | 17,3 · 12,2 | 821 · 244 / 244 | 98,2 · 41,1 · 37,7 | 7,389 · 24,5 · 0,0 | 1,01 | 0 |
| Shock cardiogeno con ossigeno supplementare | 90 | 1,73 · 3,0 | 13,0 · 97,8 | 17,3 · 6,1 | 300 · 195 / 244 | 100,8 · 37,5 · 17,0 | 7,420 · 24,1 · 0,0 | 1,02 | 48 |
| Shock cardiogeno con ossigeno supplementare | 240 | 1,73 · 3,0 | 13,0 · 98,4 | 17,5 · 6,1 | 303 · 197 / 244 | 112,5 · 38,2 · 17,2 | 7,413 · 24,1 · -0,1 | 1,07 | 167 |
| Ipoperfusione con ossigenazione conservata | 0 | 5,25 · 3,0 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Ipoperfusione con ossigenazione conservata | 30 | 5,25 · 3,0 | 13,0 · 97,7 | 17,3 · 12,7 | 910 · 245 / 245 | 99,7 · 41,4 · 38,0 | 7,386 · 24,6 · 0,0 | 1,00 | 0 |
| Ipoperfusione con ossigenazione conservata | 90 | 2,10 · 3,0 | 13,0 · 97,8 | 17,3 · 6,1 | 364 · 237 / 245 | 100,8 · 38,7 · 21,2 | 7,410 · 24,2 · 0,0 | 1,00 | 8 |
| Ipoperfusione con ossigenazione conservata | 240 | 2,10 · 3,0 | 13,0 · 98,3 | 17,5 · 6,1 | 367 · 238 / 245 | 110,2 · 40,4 · 22,2 | 7,395 · 24,4 · 0,0 | 1,01 | 27 |
| Febbre e fabbisogno metabolico maggiore | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Febbre e fabbisogno metabolico maggiore | 30 | 5,25 · 4,4 | 13,0 · 96,3 | 17,0 · 12,4 | 895 · 245 / 245 | 84,3 · 39,9 · 36,6 | 7,399 · 24,4 · 0,0 | 1,00 | 0 |
| Febbre e fabbisogno metabolico maggiore | 90 | 5,25 · 4,4 | 13,0 · 92,8 | 16,4 · 8,3 | 859 · 422 / 422 | 66,2 · 41,7 · 38,3 | 7,384 · 24,6 · 0,0 | 1,00 | 0 |
| Febbre e fabbisogno metabolico maggiore | 180 | 5,25 · 4,4 | 13,0 · 90,2 | 15,9 · 7,8 | 834 · 422 / 422 | 59,1 · 44,9 · 41,5 | 7,358 · 25,0 · 0,0 | 1,02 | 0 |
| Apnea in aria ambiente | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,5 · 39,8 · 36,6 | 7,400 · 24,4 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente | 90 | 5,25 · 0,0 | 13,0 · 94,7 | 16,7 · 12,1 | 878 · 245 / 245 | 74,1 · 44,9 · 0,0 | 7,358 · 25,0 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente | 120 | 5,25 · 0,0 | 13,0 · 88,3 | 15,6 · 10,9 | 817 · 245 / 245 | 55,3 · 47,2 · 0,0 | 7,341 · 25,3 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente | 135 | 5,25 · 0,0 | 13,0 · 81,4 | 14,3 · 9,7 | 752 · 245 / 245 | 45,8 · 48,2 · 0,0 | 7,334 · 25,4 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente | 180 | 5,25 · 0,0 | 13,0 · 50,9 | 9,0 · 4,3 | 470 · 245 / 245 | 27,2 · 51,1 · 0,0 | 7,314 · 25,7 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente con FRC ridotta | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,7 · 39,8 · 36,6 | 7,400 · 24,4 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente con FRC ridotta | 90 | 5,25 · 0,0 | 13,0 · 91,3 | 16,1 · 11,4 | 845 · 245 / 245 | 61,8 · 44,9 · 0,0 | 7,358 · 25,0 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente con FRC ridotta | 120 | 5,25 · 0,0 | 13,0 · 69,9 | 12,3 · 7,6 | 645 · 245 / 245 | 36,6 · 47,2 · 0,0 | 7,341 · 25,3 · 0,0 | 1,00 | 0 |
| Apnea in aria ambiente con FRC ridotta | 135 | 5,25 · 0,0 | 13,0 · 57,4 | 10,1 · 5,4 | 530 · 245 / 245 | 30,0 · 48,2 · 0,0 | 7,334 · 25,4 · 0,0 | 1,00 | 0 |
| Apnea dopo preossigenazione | 0 | 5,25 · 3,0 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Apnea dopo preossigenazione | 200 | 5,25 · 3,0 | 13,0 · 100,0 | 19,1 · 14,4 | 1003 · 245 / 245 | 545,0 · 44,1 · 40,7 | 7,365 · 24,9 · 0,0 | 1,00 | 0 |
| Apnea dopo preossigenazione | 260 | 5,25 · 0,0 | 13,0 · 100,0 | 18,9 · 14,2 | 991 · 245 / 245 | 469,7 · 50,6 · 0,0 | 7,317 · 25,6 · 0,0 | 1,00 | 0 |
| Apnea dopo preossigenazione | 320 | 5,25 · 0,0 | 13,0 · 100,0 | 18,7 · 14,0 | 980 · 245 / 245 | 402,3 · 54,4 · 0,0 | 7,292 · 26,0 · 0,0 | 1,00 | 0 |
| Apnea dopo preossigenazione | 440 | 5,25 · 0,0 | 13,0 · 99,9 | 18,2 · 13,6 | 958 · 245 / 245 | 271,7 · 62,0 · 0,0 | 7,246 · 26,7 · 0,0 | 1,00 | 0 |
| Apnea dopo preossigenazione | 620 | 5,25 · 0,0 | 13,0 · 98,7 | 17,6 · 12,9 | 922 · 245 / 245 | 120,9 · 73,4 · 0,0 | 7,187 · 27,5 · 0,0 | 1,00 | 0 |
| Ossigenazione apneica con via pervia | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Ossigenazione apneica con via pervia | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,5 · 39,8 · 36,6 | 7,400 · 24,4 · 0,0 | 1,00 | 0 |
| Ossigenazione apneica con via pervia | 135 | 5,25 · 0,0 | 13,0 · 95,5 | 16,9 · 12,2 | 887 · 245 / 245 | 78,9 · 48,2 · 0,0 | 7,334 · 25,4 · 0,0 | 1,00 | 0 |
| Ossigenazione apneica con via pervia | 240 | 5,25 · 0,0 | 13,0 · 94,4 | 16,7 · 12,0 | 875 · 245 / 245 | 72,5 · 54,9 · 0,0 | 7,289 · 26,0 · 0,0 | 1,00 | 0 |
| Ossigenazione apneica con via pervia | 480 | 5,25 · 0,0 | 13,0 · 87,9 | 15,5 · 10,8 | 813 · 245 / 245 | 54,6 · 70,0 · 0,0 | 7,203 · 27,3 · 0,0 | 1,00 | 0 |
| Ostruzione completa con ossigeno disponibile esternamente | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Ostruzione completa con ossigeno disponibile esternamente | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,5 · 39,8 · 36,6 | 7,400 · 24,4 · 0,0 | 1,00 | 0 |
| Ostruzione completa con ossigeno disponibile esternamente | 90 | 5,25 · 0,0 | 13,0 · 94,2 | 16,6 · 12,0 | 873 · 245 / 245 | 71,7 · 44,9 · 0,0 | 7,358 · 25,0 · 0,0 | 1,00 | 0 |
| Ostruzione completa con ossigeno disponibile esternamente | 135 | 5,25 · 0,0 | 13,0 · 74,4 | 13,1 · 8,4 | 687 · 245 / 245 | 39,6 · 48,2 · 0,0 | 7,334 · 25,4 · 0,0 | 1,00 | 0 |
| Ostruzione completa con ossigeno disponibile esternamente | 180 | 5,25 · 0,0 | 13,0 · 40,4 | 7,1 · 2,5 | 373 · 242 / 245 | 23,1 · 51,1 · 0,0 | 7,314 · 25,7 · 0,0 | 1,00 | 0 |
| Ipoventilazione e successiva iperventilazione | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Ipoventilazione e successiva iperventilazione | 30 | 5,25 · 4,4 | 13,0 · 96,3 | 17,0 · 12,4 | 895 · 245 / 245 | 84,3 · 39,9 · 36,6 | 7,399 · 24,4 · 0,0 | 1,00 | 0 |
| Ipoventilazione e successiva iperventilazione | 90 | 5,25 · 1,9 | 13,0 · 93,8 | 16,6 · 11,9 | 869 · 245 / 245 | 70,1 · 43,8 · 40,4 | 7,367 · 24,9 · 0,0 | 1,00 | 0 |
| Ipoventilazione e successiva iperventilazione | 180 | 5,25 · 1,9 | 13,0 · 87,7 | 15,4 · 10,8 | 811 · 245 / 245 | 54,1 · 46,6 · 43,2 | 7,345 · 25,2 · 0,0 | 1,00 | 0 |
| Ipoventilazione e successiva iperventilazione | 240 | 5,25 · 9,9 | 13,0 · 98,3 | 17,5 · 12,8 | 917 · 245 / 245 | 109,7 · 36,2 · 33,0 | 7,433 · 23,9 · 0,0 | 1,00 | 0 |
| Ipoventilazione e successiva iperventilazione | 360 | 5,25 · 9,9 | 13,0 · 99,5 | 17,9 · 13,2 | 938 · 245 / 245 | 168,9 · 30,5 · 27,3 | 7,491 · 23,0 · 0,0 | 1,00 | 0 |
| Ipoventilazione e successiva iperventilazione | 480 | 5,25 · 9,9 | 13,0 · 99,5 | 17,9 · 13,2 | 938 · 245 / 245 | 170,4 · 26,6 · 23,4 | 7,537 · 22,3 · 0,0 | 1,00 | 0 |
| Ipercapnia cronica inizializzata | 0 | 5,25 · 2,9 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 60,0 · 36,0 | 7,340 · 32,0 · 6,2 | 1,00 | 0 |
| Ipercapnia cronica inizializzata | 30 | 5,25 · 2,9 | 13,0 · 96,0 | 17,0 · 12,3 | 891 · 245 / 245 | 81,7 · 60,1 · 56,7 | 7,340 · 32,0 · 6,2 | 1,00 | 0 |
| Ipercapnia cronica inizializzata | 120 | 5,25 · 2,9 | 13,0 · 94,0 | 16,6 · 11,9 | 871 · 245 / 245 | 70,8 · 60,1 · 56,8 | 7,339 · 32,0 · 6,2 | 1,00 | 0 |
| Acidosi metabolica iniziale | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,187 · 15,0 · -11,7 | 1,00 | 0 |
| Acidosi metabolica iniziale | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,5 · 39,8 · 36,6 | 7,188 · 15,0 · -11,7 | 1,00 | 0 |
| Acidosi metabolica iniziale | 180 | 5,25 · 4,4 | 13,0 · 95,9 | 17,0 · 12,3 | 891 · 245 / 245 | 81,4 · 39,7 · 36,4 | 7,189 · 15,0 · -11,7 | 1,00 | 0 |
| Alcalosi metabolica iniziale | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,516 · 32,0 · 8,7 | 1,00 | 0 |
| Alcalosi metabolica iniziale | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,5 · 39,8 · 36,6 | 7,517 · 32,0 · 8,7 | 1,00 | 0 |
| Alcalosi metabolica iniziale | 180 | 5,25 · 4,4 | 13,0 · 95,9 | 17,0 · 12,3 | 891 · 245 / 245 | 81,4 · 39,7 · 36,4 | 7,518 · 32,0 · 8,7 | 1,00 | 0 |
| Acidosi mista | 0 | 5,25 · 2,9 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 58,0 · 36,0 | 7,080 · 17,0 · -11,3 | 1,00 | 0 |
| Acidosi mista | 30 | 5,25 · 2,9 | 13,0 · 96,0 | 17,0 · 12,3 | 891 · 245 / 245 | 81,7 · 58,2 · 54,9 | 7,079 · 17,0 · -11,3 | 1,00 | 0 |
| Acidosi mista | 120 | 5,25 · 2,9 | 13,0 · 94,0 | 16,6 · 11,9 | 871 · 245 / 245 | 70,8 · 58,4 · 55,1 | 7,078 · 17,0 · -11,3 | 1,00 | 0 |
| Lattato, accumulo e clearance | 0 | 5,25 · 4,4 | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 245 / 245 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| Lattato, accumulo e clearance | 60 | 5,25 · 4,4 | 13,0 · 96,1 | 17,0 · 12,3 | 892 · 245 / 245 | 82,5 · 39,8 · 36,6 | 7,400 · 24,4 · 0,0 | 1,00 | 0 |
| Lattato, accumulo e clearance | 120 | 1,40 · 4,4 | 13,0 · 95,1 | 16,8 · 5,9 | 235 · 153 / 245 | 76,3 · 32,6 · 11,8 | 7,468 · 23,4 · 0,0 | 1,01 | 91 |
| Lattato, accumulo e clearance | 240 | 1,40 · 4,4 | 13,0 · 94,5 | 16,7 · 5,8 | 234 · 152 / 245 | 73,0 · 30,5 · 10,9 | 7,490 · 23,0 · -0,1 | 1,07 | 277 |
| Lattato, accumulo e clearance | 300 | 5,25 · 4,4 | 13,0 · 96,0 | 17,0 · 12,3 | 892 · 245 / 245 | 82,1 · 39,2 · 35,8 | 7,404 · 24,2 · -0,1 | 1,18 | 277 |
| Lattato, accumulo e clearance | 480 | 5,25 · 4,4 | 13,0 · 95,9 | 17,0 · 12,3 | 891 · 245 / 245 | 81,4 · 39,2 · 35,9 | 7,402 · 24,1 · -0,2 | 1,33 | 277 |
| Lattato, accumulo e clearance | 900 | 5,25 · 4,4 | 13,0 · 95,9 | 17,0 · 12,3 | 891 · 245 / 245 | 81,4 · 39,1 · 35,8 | 7,403 · 24,1 · -0,2 | 1,31 | 277 |
| Lattato, accumulo e clearance | 1440 | 5,25 · 4,4 | 13,0 · 95,9 | 17,0 · 12,3 | 891 · 245 / 245 | 81,4 · 39,1 · 35,8 | 7,404 · 24,2 · -0,2 | 1,21 | 277 |
| Lattato, accumulo e clearance | 2400 | 5,25 · 4,4 | 13,0 · 95,9 | 17,0 · 12,3 | 891 · 245 / 245 | 81,4 · 39,1 · 35,8 | 7,405 · 24,2 · -0,1 | 1,10 | 277 |
| No-flow, RCP ventilata, ROSC e raccordo | 0 | 5,25 · — | 13,0 · 97,0 | 17,2 · 12,5 | 902 · 244 / 244 | 90,6 · 40,0 · 36,0 | 7,398 · 24,4 · 0,0 | 1,00 | 0 |
| No-flow, RCP ventilata, ROSC e raccordo | 15 | 0,00 · 6,5 | 13,0 · 97,8 | 17,4 · — | 0 · 0 / 244 | 101,5 · 38,2 · 0,0 | 7,414 · 24,2 · 0,0 | 1,00 | 0 |
| No-flow, RCP ventilata, ROSC e raccordo | 15,5 | 0,00 · 6,5 | 13,0 · 97,8 | 17,4 · — | 0 · 0 / 244 | 101,5 · 38,2 · 0,0 | 7,414 · 24,2 · 0,0 | 1,00 | 2 |
| No-flow, RCP ventilata, ROSC e raccordo | 45 | 0,00 · 6,5 | 13,0 · 97,8 | 17,4 · — | 0 · 0 / 244 | 101,5 · 38,2 · 0,0 | 7,414 · 24,2 · 0,0 | 1,00 | 122 |
| No-flow, RCP ventilata, ROSC e raccordo | 46 | 0,91 · 6,5 | 13,0 · 97,9 | 17,4 · 6,1 | 159 · 103 / 244 | 101,7 · 37,9 · 2,0 | 7,417 · 24,1 · 0,0 | 1,00 | 125 |
| No-flow, RCP ventilata, ROSC e raccordo | 74,5 | 2,32 · 6,5 | 13,0 · 98,9 | 17,6 · 7,1 | 409 · 244 / 244 | 126,3 · 33,7 · 20,3 | 7,457 · 23,5 · 0,0 | 1,01 | 127 |
| No-flow, RCP ventilata, ROSC e raccordo | 75 | 1,08 · 6,5 | 13,0 · 98,9 | 17,6 · 6,2 | 191 · 124 / 244 | 126,8 · 33,6 · 20,3 | 7,457 · 23,5 · 0,0 | 1,01 | 127 |
| No-flow, RCP ventilata, ROSC e raccordo | 80 | 2,52 · 6,5 | 13,0 · 99,0 | 17,6 · 8,0 | 444 · 244 / 244 | 130,4 · 33,0 · 17,6 | 7,464 · 23,4 · 0,0 | 1,01 | 131 |
| No-flow, RCP ventilata, ROSC e raccordo | 100 | 5,17 · 6,5 | 13,0 · 99,7 | 18,0 · 13,2 | 928 · 244 / 244 | 192,8 · 35,7 · 32,0 | 7,437 · 23,8 · 0,0 | 1,02 | 131 |
| No-flow, RCP ventilata, ROSC e raccordo | 110 | 5,34 · 6,5 | 13,0 · 99,8 | 18,1 · 13,5 | 967 · 244 / 244 | 228,1 · 36,5 · 33,0 | 7,429 · 23,9 · 0,0 | 1,03 | 131 |
| No-flow, RCP ventilata, ROSC e raccordo | 115 | 5,04 · 6,5 | 13,0 · 99,8 | 18,1 · 13,3 | 915 · 244 / 244 | 242,2 · 36,6 · 33,2 | 7,428 · 23,9 · 0,0 | 1,04 | 131 |

| RCP/ROSC · t (s) | CO₂ tissutale (mL) | Trasporto · eliminazione CO₂ (mL/min) | Lattato tissutale (mmol) | Washout · clearance lattato (mmol/min) | Estrazione O₂ (%) | SvO₂ stimata (%) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 15,5 | 1905,3 | 0,0 · 0,0 | 1,96 | 0,00 · 0,00 | 0,0 | — |
| 45 | 1941,3 | 0,0 · 0,0 | 4,10 | 0,00 · 0,00 | 0,0 | — |
| 46 | 1942,5 | 51,4 · 288,3 | 4,15 | 0,26 · 0,19 | 65,0 | 34,5 |
| 74,5 | 1954,8 | 203,1 · 255,4 | 4,21 | 0,67 · 0,38 | 59,7 | 40,4 |
| 80 | 1955,8 | 233,5 · 249,8 | 4,28 | 0,74 · 0,40 | 54,9 | 45,3 |
| 100 | 1906,5 | 347,3 · 269,8 | 4,10 | 1,45 · 0,70 | 26,3 | 75,3 |
| 115 | 1877,3 | 280,7 · 277,5 | 3,91 | 1,35 · 0,69 | 26,7 | 75,7 |

| Prelievo | Prelievo (s) | Disponibile (s) | Hb (g/dL) | PaCO₂ (mmHg) | SaO₂ (%) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arterioso 1 | 7 | 22 | 13,0 | 39,9 | 96,8 |
| Arterioso 2 | 12 | 27 | 7,0 | 40,8 | 96,5 |
<!-- END GENERATED -->
