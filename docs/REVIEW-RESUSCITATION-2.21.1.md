# Dossier per Fabio · Resuscitation Engine 2.21.1-dev

La revisione progettuale della 2.21-dev ha approvato l'architettura, la separazione elettrica e meccanica e il clock condiviso. Questo confronto presenta le nuove traiettorie sintetiche per la revisione clinica.

## Evidenze e scelte del simulatore

Nella RCP guidata dalla fisiologia in adulti altamente monitorizzati, ERC 2025 propone come obiettivi pragmatici una PAD arteriosa invasiva di almeno 30 mmHg e un EtCO₂ di almeno 25 mmHg. Le raccomandazioni usano più segni per interpretare il possibile ROSC. Anche AHA 2025 tratta pressione invasiva e capnografia come strumenti per monitorare e ottimizzare la RCP. Il simulatore può rappresentare valori superiori o inferiori in funzione del caso. Solo il comando esplicito del formatore avvia il ROSC. [ERC 2025 Adult Advanced Life Support](https://www.erc.edu/media/vedoa2ga/gl2025-05-als-e.pdf#page=9) · [AHA 2025 Adult Advanced Life Support](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-advanced-life-support)

La CPP durante il rilascio delle compressioni corrisponde al gradiente di pressione tra aorta e atrio destro. Qui si usa la PAD proiettata come surrogato della pressione aortica e una pressione atriale destra stimata. [Paradis et al., JAMA 1990](https://jamanetwork.com/journals/jama/article-abstract/380814)

## Coefficienti sperimentali

I riferimenti numerici sotto sono parametri didattici. Le grandezze emodinamiche di partenza provengono dal modello disponibile in sessione. Il caso manuale senza ingressi emodinamici espliciti usa modificatori nominali per le compressioni e conserva pressione e flusso di riferimento per il ROSC.

| Componente | Riferimento e motivazione |
| --- | --- |
| Efficacia delle compressioni | L'effetto della profondità è `min(1, profondità / 6 cm)`. Il fattore di cadenza è `min(frequenza / 110, 110 / frequenza)`. Le curve, con plateau della profondità e penalità di cadenza in entrambe le direzioni, rendono visibili le variazioni indipendenti. La frazione di recoil `R` modula il riempimento con `0,22 + 0,78 × R`. Il residuo a recoil zero consente pressione e flusso molto ridotti anche con rilascio fortemente incompleto. I preset applicano profondità `6 × q` cm e recoil `100 × √q`%, con `q` qualità frazionaria. |
| Substrato pre-arresto | Il riempimento `V` segue la frazione di volemia sotto il nominale. Sopra il nominale cresce di 0,004 per punto percentuale. La pervietà `P` è `1 − ostruzione/100`. Il fattore di tono `T` agisce sulla resistenza al flusso attraverso `1 + 0,35 × (T − 1)` e sul sostegno diastolico attraverso `0,35 + 0,65 × T`. Queste dipendenze separano la pressione diastolica dal flusso ed evitano di premiarli entrambi aumentando la resistenza. |
| Riferimento RCP | A efficacia unitaria si usano 2,35 L/min, PAD 37 mmHg e pressione differenziale 50 mmHg. Il riferimento nominale dà spazio a pressioni sopra gli obiettivi pragmatici e lascia margine per i quadri compromessi. Il flusso e il contributo diastolico scalano con profondità, cadenza, recoil, riempimento e pervietà, attenuati dal carico di tono. L'ampiezza pulsatile scala con sforzo, `0,50 + 0,50 × R` e `√(V × P)`. |
| Pressione atriale destra e CPP | A fine rilascio la stima parte da `3,5 × V` mmHg. Aggiunge 0,10 mmHg per punto di ostruzione, fino a 13 mmHg di contributo per rilascio incompleto a sforzo unitario, e 0,025 mmHg per punto di ventilazione oltre 100%. L'intera espressione scala con `min(1, 2 × sforzo)`, dove lo sforzo è profondità normalizzata per fattore di cadenza. La CPP è il gradiente limitato a zero inferiormente. Fuori dalla RCP la colonna atriale usa il residuo in decadimento o la stima di recupero `5 × volemia/100 + 0,10 × ostruzione` dopo ROSC. La pseudo-PEA senza compressioni usa pressione atriale zero in questa approssimazione. La pressione residua può mantenere un gradiente per un breve transitorio anche dopo l'azzeramento dei flussi. L'indice di flusso coronarico lo segnala separatamente e vale zero in assenza di portata. |
| Capnografia | Il flusso polmonare è un proxy della somma di portata spontanea e compressiva. Durante RCP, il riferimento è 29 mmHg a 2,35 L/min e ventilazione alveolare relativa 100%. Per la ventilazione frazionaria `a` si moltiplica per `[1,12a/(a+0,12)]/(0,35+0,65a)`. Il numeratore rende graduale la comparsa di un campione a ventilazione molto bassa e il denominatore introduce la diluizione a ventilazione elevata. A ventilazione zero il modello conserva l'evoluzione dei flussi e il monitor segnala assenza di atti. Il sensore collegato è un'impostazione indipendente. |
| Pseudo-PEA e pacing | L'attività residua configurabile arriva al 20% del riferimento nominale. A quel livello la portata residua nominale è 0,85 L/min e i contributi di riferimento sono 10 mmHg di PAD e 12 mmHg di pressione differenziale. Riempimento, pervietà e resistenza restano applicati. La cattura meccanica esplicita da pacing usa un'attività residua di riferimento del 10%. Pacing e defibrillazione mantengono separati ECG e recupero meccanico. |
| ROSC | La funzione miocardica è impostabile tra 5 e 150% del nominale. All'avvio usa il 20% del valore scelto e converge con costante di tempo di 8 s. Pressione e gittata recuperano verso il riferimento pre-arresto moltiplicato per il rapporto tra funzione corrente e funzione pre-arresto. Le uscite seguono la funzione con filtro di 2 s. Con pseudo-PEA senza compressioni il passaggio conserva attività, portata e pressione residue all’avvio e le fa evolvere verso il riferimento scelto. La bassa funzione persistente rappresenta lo shock post-arresto. Il rearrest azzera attività e flussi. |
| Tempi | Le uscite pressorie e compressive hanno un filtro di 2 s in RCP, la pressione residua decade in 1 s senza compressioni e senza contrazione, e la capnografia ha filtro di 2,5 s. Il passo è al massimo 0,5 s. Ogni intervallo simulato prima del ROSC è no-flow o low-flow in base alla presenza di portata modellata. Le compressioni positive contano nel numeratore della frazione, e il tempo di arresto simulato è il denominatore. Il clock sospeso non conta. |

Il valore di ventilazione si interpreta come efficacia alveolare relativa per atto. Un valore positivo mantiene la frequenza respiratoria di riferimento, con 10/min come ripiego illustrativo. La curva indica che valori più bassi di EtCO₂ possono derivare da diluizione, ridotta portata o ventilazione molto bassa. Un valore alto a ventilazione insufficiente non garantisce una buona perfusione. Il modello non include accumulo tissutale, shunt dinamico, PaCO₂ o campione EGA. [Equazioni del modello](../public/resuscitation-core.js)

## Traiettorie a confronto

Pressioni ed EtCO₂ in mmHg, gittata cardiaca e flusso da RCP in L/min. I campioni sono valori del modello prima dell'arrotondamento del monitor. Il tempo è relativo al comando di inizio della traiettoria. Salvo diversa indicazione, le compressioni usano preset 100%, 110/min e ventilazione 100%, e il ROSC parte dopo 20 s di RCP. I controlli senza equivalente nella 2.21 restano al riferimento per quella versione. I valori nominali pre-arresto sono 117/75 mmHg, GC 5,25 L/min ed EtCO₂ 36 mmHg. Il passo nominale è 0,25 s.

Rigenerare le tabelle dalla radice con `git show d9e60ab:public/resuscitation-core.js | node scripts/review-resuscitation-refinement.mjs`.

<!-- BEGIN GENERATED -->
| Traiettoria | t (s) | 2.21 · PA, GC, flusso RCP, EtCO₂ | 2.21.1 · PA, GC, flusso RCP, EtCO₂ | 2.21.1 · P. atriale destra / CPP |
| --- | ---: | --- | --- | --- |
| RCP, qualità 25% | 5 | 14,9/5,5 · 0,00 · 0,37 · 2,3 | 13,8/5,2 · 0,00 · 0,33 · 2,9 | 2,4 / 2,8 |
| RCP, qualità 25% | 20 | 16,2/6,0 · 0,00 · 0,40 · 3,5 | 15,0/5,6 · 0,00 · 0,36 · 4,4 | 2,6 / 3,1 |
| RCP, qualità 75% | 20 | 48,7/18,0 · 0,00 · 1,20 · 10,5 | 59,8/24,8 · 0,00 · 1,58 · 19,4 | 4,8 / 20,0 |
| RCP, qualità 100% | 1 | 25,6/9,4 · 0,00 · 0,63 · 1,3 | 34,2/14,6 · 0,00 · 0,92 · 2,6 | 1,4 / 13,2 |
| RCP, qualità 100% | 5 | 59,7/22,0 · 0,00 · 1,47 · 9,3 | 79,9/34,0 · 0,00 · 2,16 · 19,3 | 3,2 / 30,8 |
| RCP, qualità 100% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 87,0/37,0 · 0,00 · 2,35 · 29,0 | 3,5 / 33,5 |
| RCP, recoil 40% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 54,7/19,7 · 0,00 · 1,25 · 15,4 | 11,3 / 8,4 |
| RCP, volemia efficace 45% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 50,2/16,6 · 0,00 · 1,06 · 13,0 | 1,6 / 15,1 |
| RCP, ostruzione 60% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 46,4/14,8 · 0,00 · 0,94 · 11,6 | 9,5 / 5,3 |
| RCP, tono 45% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 79,4/29,4 · 0,00 · 2,91 · 35,9 | 3,5 / 25,9 |
| RCP, tono 165% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 92,9/42,9 · 0,00 · 1,91 · 23,6 | 3,5 / 39,4 |
| RCP, ventilazione 0% | 20 | 65,0/24,0 · 0,00 · 1,60 · 0,0 | 87,0/37,0 · 0,00 · 2,35 · 0,0 | 3,5 / 33,5 |
| RCP, ventilazione 35% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 87,0/37,0 · 0,00 · 2,35 · 41,8 | 3,5 / 33,5 |
| RCP, ventilazione 180% | 20 | 65,0/24,0 · 0,00 · 1,60 · 14,0 | 87,0/37,0 · 0,00 · 2,35 · 20,0 | 5,5 / 31,5 |
| Interruzione dopo 20 s di RCP | 0 | 65,0/24,0 · 0,00 · 0,00 · 14,0 | 87,0/37,0 · 0,00 · 0,00 · 29,0 | 3,5 / 33,5 |
| Interruzione dopo 20 s di RCP | 1 | 23,9/8,8 · 0,00 · 0,00 · 9,4 | 32,0/13,6 · 0,00 · 0,00 · 19,4 | 1,3 / 12,3 |
| Interruzione dopo 20 s di RCP | 3 | 3,2/1,2 · 0,00 · 0,00 · 4,2 | 4,3/1,8 · 0,00 · 0,00 · 8,7 | 0,2 / 1,7 |
| Interruzione dopo 20 s di RCP | 10 | 0,0/0,0 · 0,00 · 0,00 · 0,3 | 0,0/0,0 · 0,00 · 0,00 · 0,5 | 0,0 / 0,0 |
| Ripresa dopo una pausa di 5 s | 1 | 25,8/9,5 · 0,00 · 0,63 · 2,5 | 34,6/14,7 · 0,00 · 0,92 · 5,2 | 1,4 / 13,3 |
| Ripresa dopo una pausa di 5 s | 5 | 59,7/22,0 · 0,00 · 1,47 · 9,6 | 79,9/34,0 · 0,00 · 2,16 · 19,8 | 3,2 / 30,8 |
| Pseudo-PEA, attività residua 12% | 0 | 0,0/0,0 · 0,00 · 0,00 · 0,0 | 0,0/0,0 · 0,00 · 0,00 · 0,0 | 0,0 / 0,0 |
| Pseudo-PEA, attività residua 12% | 5 | 0,0/0,0 · 0,00 · 0,00 · 0,0 | 9,6/4,4 · 0,43 · 0,00 · 3,5 | 0,0 / 4,4 |
| Pseudo-PEA, attività residua 12% | 20 | 0,0/0,0 · 0,00 · 0,00 · 0,0 | 13,2/6,0 · 0,51 · 0,00 · 6,3 | 0,0 / 6,0 |
| ROSC, funzione 100% | 0 | 23,4/15,0 · 1,05 · 0,00 · 14,0 | 23,4/15,0 · 1,05 · 0,00 · 29,0 | 0,0 / 15,0 |
| ROSC, funzione 100% | 5 | 66,9/42,9 · 3,00 · 0,00 · 16,5 | 53,6/34,4 · 2,41 · 0,00 · 15,2 | 4,6 / 29,8 |
| ROSC, funzione 100% | 15 | 102,6/65,8 · 4,61 · 0,00 · 29,7 | 98,2/62,9 · 4,41 · 0,00 · 27,9 | 5,0 / 57,9 |
| ROSC, funzione 100% | 45 | 116,7/74,8 · 5,23 · 0,00 · 35,9 | 116,6/74,7 · 5,23 · 0,00 · 35,8 | 5,0 / 69,7 |
| ROSC, funzione 35% | 0 | 23,4/15,0 · 1,05 · 0,00 · 14,0 | 8,2/5,2 · 0,37 · 0,00 · 29,0 | 0,0 / 5,2 |
| ROSC, funzione 35% | 5 | 66,9/42,9 · 3,00 · 0,00 · 16,5 | 18,8/12,0 · 0,84 · 0,00 · 7,9 | 4,6 / 7,4 |
| ROSC, funzione 35% | 15 | 102,6/65,8 · 4,61 · 0,00 · 29,7 | 34,4/22,0 · 1,54 · 0,00 · 9,8 | 5,0 / 17,0 |
| ROSC, funzione 35% | 45 | 116,7/74,8 · 5,23 · 0,00 · 35,9 | 40,8/26,2 · 1,83 · 0,00 · 12,5 | 5,0 / 21,2 |
| Nuovo arresto dopo ROSC a funzione ridotta | 0 | 0,0/0,0 · 0,00 · 0,00 · 32,6 | 0,0/0,0 · 0,00 · 0,00 · 11,1 | 0,0 / 0,0 |
| Nuovo arresto dopo ROSC a funzione ridotta | 5 | 0,0/0,0 · 0,00 · 0,00 · 4,4 | 0,0/0,0 · 0,00 · 0,00 · 1,5 | 0,0 / 0,0 |
| Nuovo arresto dopo ROSC a funzione ridotta | 15 | 0,0/0,0 · 0,00 · 0,00 · 0,1 | 0,0/0,0 · 0,00 · 0,00 · 0,0 | 0,0 / 0,0 |

| Campione 2.21.1 | No-flow (s) | Low-flow (s) | Comprimendo (s) | Frazione di compressione |
| --- | ---: | ---: | ---: | ---: |
| 20 s di RCP e 5 s di pausa | 5,0 | 20,0 | 20,0 | 80,0% |
| Ripresa per 5 s | 5,0 | 25,0 | 25,0 | 83,3% |
| Dopo perdita di autorità per 10 s | 5,0 | 25,0 | 25,0 | 83,3% |
| Pseudo-PEA a 20 s | 0,0 | 20,0 | 0,0 | 0,0% |

| Passo 2.21.1 (s) | RCP a 10 s · PA / GC / flusso RCP / EtCO₂ | ROSC con funzione 35% a 10 s · PA / GC / flusso RCP / EtCO₂ |
| ---: | --- | --- |
| 0,10 | 86,4/36,8 · 0,00 · 2,33 · 27,2 | 28,6/18,3 · 1,28 · 0,00 · 7,9 |
| 0,25 | 86,4/36,8 · 0,00 · 2,33 · 27,2 | 28,7/18,4 · 1,29 · 0,00 · 8,0 |
| 0,50 | 86,4/36,8 · 0,00 · 2,33 · 27,3 | 28,9/18,5 · 1,30 · 0,00 · 8,1 |
<!-- END GENERATED -->

## Riscontri e quesiti clinici

- **Dissociazione pressione e portata.** La RCP nominale efficace stabilizza la PAD intorno a 37 mmHg e l'EtCO₂ intorno a 29 mmHg. Il tono elevato nel confronto porta la PAD a 42,9 mmHg con portata 1,91 L/min. Il tono ridotto produce PAD 29,4 mmHg e portata 2,91 L/min. L'ostruzione e l'ipovolemia riducono la portata a compressioni identiche.
- **Rilascio e ventilazione.** Il recoil al 40% riduce la CPP da 33,5 a 8,4 mmHg nel caso nominale. L'EtCO₂ può aumentare a ventilazione insufficiente o scendere con la diluizione mentre la portata compressiva resta identica. La pausa nelle compressioni interrompe subito la loro portata. Il clock sospeso lascia invariati i contatori.
- **Pseudo-PEA e recupero.** A 12% di attività residua si simulano circa 0,51 L/min e una bassa pressione pulsatile, mentre i dispositivi restano privi di un polso misurabile. Il ROSC stabile converge verso il riferimento. A funzione 35% la PA resta intorno a 41/26 mmHg e la gittata intorno a 1,83 L/min, seguite da portata zero se il formatore provoca un nuovo arresto.
- **Sensibilità al passo.** A 10 s i tre passi producono differenze fino a 0,3 mmHg nella PAS del ROSC ipocontrattile, 0,02 L/min nella sua gittata e 0,2 mmHg nella sua EtCO₂. L'escursione corrisponde ai campioni della tabella, con accoppiamento tra filtri.

Per la revisione clinica, valutare soprattutto la risposta del gradiente coronarico a ostruzione e rilascio incompleto, la forma della risposta capnografica quando varia la ventilazione e la leggibilità didattica dello shock post-arresto. I preset, la curva di capnografia e il valore residuo dato al pacing restano sperimentali.
