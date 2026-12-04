# Cardiopulmonary Integration 2.23-dev · Dossier per la revisione clinica

Quindici traiettorie sintetiche per la revisione progettuale di Fabio. I valori sono prodotti dal simulatore didattico e richiedono revisione prima di una futura calibrazione clinica.

## Metodo riproducibile

Eseguire `node scripts/review-cardiopulmonary.mjs --check` dalla radice del repository per ricalcolare le traiettorie e confrontarle con le tabelle salvate. Senza `--check` lo script stampa le tabelle aggiornate. Il protocollo, i profili iniziali e i comandi applicati sono nel [codice del dossier](../scripts/review-cardiopulmonary.mjs).

Quattordici prove usano il reducer della sessione con un avanzamento simulato di 0,5 s per tick. La prova ventricolare destra usa direttamente il solutore con riserva destra ridotta. Il parametro indipendente è disponibile nel modulo puro. Le sessioni ordinarie usano la contrattilità e l'ostruzione già esistenti. Il campione di attivazione conserva FC, PAS, PAD, FR, SpO₂ ed EtCO₂ correnti. Ne consegue che, a t = 0, la FR iniziale può differire dalla frequenza impostata sul ventilatore, che entra nel campione successivo. Lo script controlla inoltre che il passaggio da ROSC al motore convenzionale conservi perfusione, gas e vitali sullo stesso campione.

VM e VA indicano ventilazione minuto e alveolare simulata. Ppl è la pressione pleurica media stimata, Pra la pressione atriale destra stimata, Pmsf la pressione media di riempimento sistemico e RVP la resistenza vascolare polmonare. La colonna GC riporta la gittata convenzionale o la perfusione polmonare totale del modello rianimatorio. I gas sono stime del modello e la SaO₂ è arteriosa. Un'EtCO₂ pari a zero con apnea, ventilazione alveolare trascurabile o assenza di perfusione indica che il modello non produce un segnale capnografico. Le percentuali farmacologiche sono gli indici normalizzati del motore. I punti percentuali di volume e precarico sono riferiti all'indice di volume del simulatore.

## Risultati da sottoporre a revisione

| Prova | Intervento nel simulatore e risultato osservato |
| --- | --- |
| 1. Respirazione spontanea | A 90 s la PAM resta 89 mmHg e la gittata passa da 5,25 a 5,23 L/min. La SaO₂ va dal 97,0% iniziale al 95,6%. |
| 2. Apnea | Drive azzerato a 15 s. Cessano gli atti e il segnale di EtCO₂. PaCO₂ e SaO₂ evolvono gradualmente e raggiungono 107 mmHg e 14,8% a 90 s. |
| 3. Ventilazione controllata | A 15 s il programma azzera il drive e avvia PCV+. Con VA a 6,7 L/min la PaCO₂ scende a 27,9 mmHg e la PaO₂ sale a 155,2 mmHg a 100 s. Il risultato riflette il maggiore supporto simulato. |
| 4. PEEP in normovolemia | PEEP 4 → 12 → 4 cmH₂O a 20 e 70 s. Con VA a 4,9 L/min la gittata passa da 4,76 a 4,33 L/min e poi torna 4,76 L/min. La pressione atriale stimata aumenta durante il gradino di PEEP. |
| 5. Ipovolemia | Con indice di volume 54, dopo l'avvio di PCV+ con PEEP 12 a 15 s la gittata scende da 3,66 a 2,82 L/min e la PAM da 74,7 a 66,0 mmHg. I numeri includono l'effetto congiunto del passaggio da respiro spontaneo a ventilazione controllata. |
| 6. Disfunzione sinistra | Con contrattilità 46 e tono arterioso 120, i gradini di PEEP 3 → 8 → 16 danno rispettivamente circa 2,75 → 2,76 → 2,50 L/min a regime. Ad alta PEEP aumenta anche l'ossigenazione. |
| 7. Disfunzione destra | Nella prova pura con funzione destra 42, PEEP 5 → 15 → 5. La RVP varia da 2,19 a 2,60 e poi a 2,20 unità Wood. La gittata passa da 4,08 a 2,87 e poi a 4,03 L/min. |
| 8. Edema reclutabile | Con shunt iniziale 55% e alta reclutabilità, PEEP 2 → 8 porta la gittata da 2,68 a 2,78 L/min e abbassa la RVP. A PEEP 16 la SaO₂ migliora fino al 98,4% e la gittata scende a 2,65 L/min. La VA molto bassa mantiene una severa ipercapnia, prossima al limite sperimentale di 130 mmHg. |
| 9. Broncospasmo | L'evento a 20 s con frequenza impostata di 25/min aumenta l'auto-PEEP da 2,1 a 4,2 cmH₂O. A 75 s si riduce la frequenza a 10/min e l'auto-PEEP scende a 2,5. La VA torna misurabile e resta insufficiente a ridurre la PaCO₂ entro il periodo osservato. |
| 10. Pneumotorace iperteso | Tra 25 e 75 s la Ppl stimata aumenta da 0,1 a 10,8 cmH₂O. La gittata scende a circa 2,74 L/min. Dopo la rimozione dell'evento ritorna a 4,61 L/min. |
| 11. Disconnessione | A 25 s si perdono PEEP e ossigeno del circuito. Con drive conservato entrano ventilazione spontanea e aria ambiente. La PaO₂ scende gradualmente da 237,2 a 105,7 mmHg prima della riconnessione a 75 s. |
| 12. FiO₂ e VA | A 40 s la FiO₂ passa dal 30% al 60% con VA costante. A 75 s la PaO₂ è 258,8 mmHg. A 90 s aumenta la frequenza e la VA da 3,1 a 5,6 L/min. La PaCO₂ scende poi da 57,0 a 38,3 mmHg. |
| 13. RCP ventilata | Il ventilatore eroga atti anche in arresto, con perfusione e segnale EtCO₂ inizialmente a zero. Le compressioni avviate a 20 s portano il flusso a 2,31 L/min. Il passaggio da 10 a 14 atti/min a 55 s riduce la lettura di EtCO₂ a 22,6 mmHg a 90 s con flusso di compressione invariato. La ventilazione manuale del motore rianimatorio è impostata a zero. |
| 14. ROSC con terapia attiva | Dopo un arresto, compressioni e un bolo simulato di adrenalina, il comando ROSC a 55 s avvia il recupero spontaneo. Il cambio di fonte perfusiva produce una caduta pressoria transitoria da 56,7 a 11,7 mmHg in questa prova. Il successivo raccordo esplicito a 85 s mantiene la PAM a 89 mmHg, la gittata è circa 4,55 L/min e la terapia continua. |
| 15. Cristalloidi e vasopressore | A 25 s si registrano 228 mL simulati di cristalloidi e a 60 s si avvia noradrenalina. Restano 228 mL erogati a 155 s. Tra 59,5 e 155 s la PAM sale da 65,3 a 68,3 mmHg e la gittata passa da 3,46 a 3,41 L/min. Il volume erogato, il precarico efficace e la redistribuzione venosa sono visibili separatamente. |

## Riferimenti e limiti della revisione

- L'interazione tra pressione intratoracica, ritorno venoso e carico ventricolare ha una base sperimentale. Le condizioni dei singoli studi e le curve di questo dossier sono diverse. [Guyton, 1955](https://pubmed.ncbi.nlm.nih.gov/14356924/) · [Jardin et al., 1981](https://www.nejm.org/doi/full/10.1056/NEJM198102123040703)
- L'equazione alveolare e la curva di dissociazione dell'ossiemoglobina costituiscono relazioni teoriche. I guadagni, le costanti, i limiti e i profili sintetici rimangono sperimentali. Il proxy capnografico impone EtCO₂ ≤ PaCO₂ anche durante il washout rapido. [Severinghaus, 1979](https://journals.physiology.org/doi/10.1152/jappl.1979.46.3.599) · [Equazioni del modello](CARDIOPULMONARY.md)
- Si richiede una revisione delle ampiezze e delle costanti per apnea e recupero, della sensibilità al ritorno venoso e della risposta a PEEP nell'edema reclutabile. La perfusione polmonare modula lo scambio durante RCP e l'ossigenazione stimata può restare elevata in arresto breve. La consegna di ossigeno ai tessuti, il metabolismo e la corrispondente misurabilità della pulsossimetria in ipoperfusione richiedono un modello distinto.
- La regressione respiratoria confronta 104 combinazioni legacy di modi, eventi, ossigeno e perfusione con le uscite originali. I rami legacy e integrato possono produrre esiti differenti per costruzione. Le precedenti traiettorie baroriflesse e rianimatorie sono coperte dai rispettivi test automatici. [Test respiratori](../tests/respiratory-core.test.mjs)

## Campioni numerici

<!-- BEGIN GENERATED -->
| Traiettoria | t (s) | Fase / fonte | FR (/min) | VM · VA (L/min) | PEEP · auto-PEEP (cmH₂O) | Ppl (cmH₂O) | PAM · GC (mmHg · L/min) | PaCO₂ · EtCO₂ (mmHg) | PaO₂ · SaO₂ (mmHg · %) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Respirazione spontanea normale | 0 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Respirazione spontanea normale | 5 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,24 | 40,1 · 36,6 | 88,6 · 96,9 |
| Respirazione spontanea normale | 30 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,23 | 40,4 · 37,0 | 82,7 · 96,2 |
| Respirazione spontanea normale | 90 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,23 | 40,6 · 37,3 | 79,2 · 95,6 |
| Apnea | 0 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Apnea | 14,5 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,23 | 40,2 · 36,9 | 85,7 · 96,6 |
| Apnea | 15,5 | apnea | 0,0 | 0,0 · 0,0 | 0,0 · 0,0 | -3,2 | 89,0 · 5,22 | 41,0 · 0,0 | 84,1 · 96,5 |
| Apnea | 30 | apnea | 0,0 | 0,0 · 0,0 | 0,0 · 0,0 | -3,2 | 87,7 · 5,06 | 61,7 · 0,0 | 51,5 · 88,7 |
| Apnea | 60 | apnea | 0,0 | 0,0 · 0,0 | 0,0 · 0,0 | -3,2 | 87,7 · 5,06 | 90,4 · 0,0 | 21,7 · 40,9 |
| Apnea | 90 | apnea | 0,0 | 0,0 · 0,0 | 0,0 · 0,0 | -3,2 | 87,7 · 5,06 | 107,0 · 0,0 | 12,3 · 14,8 |
| Ventilazione controllata | 0 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Ventilazione controllata | 14,5 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 89,0 · 5,23 | 40,2 · 36,9 | 85,7 · 96,6 |
| Ventilazione controllata | 15,5 | meccanica | 16,0 | 10,2 · 6,7 | 7,0 · 0,1 | 0,1 | 89,0 · 5,20 | 40,0 · 36,9 | 87,4 · 96,6 |
| Ventilazione controllata | 30 | meccanica | 16,0 | 10,2 · 6,7 | 7,0 · 0,1 | 0,1 | 85,0 · 4,60 | 35,5 · 33,1 | 123,8 · 98,6 |
| Ventilazione controllata | 60 | meccanica | 16,0 | 10,2 · 6,7 | 7,0 · 0,1 | 0,1 | 85,0 · 4,61 | 30,5 · 27,6 | 148,4 · 99,3 |
| Ventilazione controllata | 100 | meccanica | 16,0 | 10,2 · 6,7 | 7,0 · 0,1 | 0,1 | 85,0 · 4,61 | 27,9 · 24,8 | 155,2 · 99,4 |
| PEEP crescente e decrescente in normovolemia | 0 | meccanica | 14,0 | 7,9 · 4,9 | 4,0 · 0,0 | -1,1 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| PEEP crescente e decrescente in normovolemia | 19,5 | meccanica | 14,0 | 7,9 · 4,9 | 4,0 · 0,0 | -1,1 | 86,3 · 4,76 | 38,6 · 35,5 | 123,5 · 98,7 |
| PEEP crescente e decrescente in normovolemia | 20,5 | meccanica | 14,0 | 7,9 · 4,9 | 12,0 · 0,0 | 1,8 | 85,3 · 4,74 | 38,6 · 35,5 | 124,7 · 98,7 |
| PEEP crescente e decrescente in normovolemia | 45 | meccanica | 14,0 | 7,9 · 4,9 | 12,0 · 0,0 | 1,8 | 83,0 · 4,33 | 37,7 · 34,5 | 143,5 · 99,2 |
| PEEP crescente e decrescente in normovolemia | 69,5 | meccanica | 14,0 | 7,9 · 4,9 | 12,0 · 0,0 | 1,8 | 83,0 · 4,33 | 37,2 · 34,0 | 147,8 · 99,3 |
| PEEP crescente e decrescente in normovolemia | 85 | meccanica | 14,0 | 7,9 · 4,9 | 4,0 · 0,0 | -1,1 | 86,3 · 4,76 | 37,1 · 33,8 | 143,7 · 99,2 |
| PEEP crescente e decrescente in normovolemia | 110 | meccanica | 14,0 | 7,9 · 4,9 | 4,0 · 0,0 | -1,1 | 86,3 · 4,76 | 36,9 · 33,6 | 140,7 · 99,2 |
| Ventilazione in ipovolemia | 0 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 50,7 · 2,84 | 40,0 · 36,0 | 90,6 · 97,0 |
| Ventilazione in ipovolemia | 14,5 | spontanea | 14,0 | 6,8 · 4,4 | 0,0 · 0,1 | -4,3 | 74,7 · 3,66 | 41,6 · 37,9 | 84,8 · 96,5 |
| Ventilazione in ipovolemia | 15,5 | meccanica | 14,0 | 5,9 · 3,0 | 12,0 · 0,0 | 1,6 | 74,3 · 3,63 | 42,0 · 38,0 | 86,5 · 96,5 |
| Ventilazione in ipovolemia | 35 | meccanica | 14,0 | 5,9 · 3,0 | 12,0 · 0,0 | 1,6 | 66,0 · 2,82 | 57,9 · 42,0 | 119,0 · 98,6 |
| Ventilazione in ipovolemia | 65 | meccanica | 14,0 | 5,9 · 3,0 | 12,0 · 0,0 | 1,6 | 66,0 · 2,82 | 71,0 · 53,8 | 121,4 · 98,7 |
| Ventilazione in ipovolemia | 100 | meccanica | 14,0 | 5,9 · 3,0 | 12,0 · 0,0 | 1,6 | 66,0 · 2,82 | 77,2 · 59,2 | 117,4 · 98,6 |
| Disfunzione ventricolare sinistra | 0 | meccanica | 14,0 | 6,6 · 3,7 | 3,0 · 0,0 | -1,9 | 51,3 · 2,42 | 40,0 · 36,0 | 90,6 · 97,0 |
| Disfunzione ventricolare sinistra | 19,5 | meccanica | 14,0 | 6,6 · 3,7 | 3,0 · 0,0 | -1,9 | 71,3 · 2,75 | 51,8 · 36,9 | 72,6 · 94,8 |
| Disfunzione ventricolare sinistra | 35 | meccanica | 14,0 | 6,6 · 3,7 | 8,0 · 0,0 | -0,8 | 72,0 · 2,76 | 57,3 · 41,7 | 72,7 · 94,4 |
| Disfunzione ventricolare sinistra | 69,5 | meccanica | 14,0 | 6,6 · 3,7 | 8,0 · 0,0 | -0,8 | 72,0 · 2,76 | 63,4 · 47,2 | 72,3 · 94,3 |
| Disfunzione ventricolare sinistra | 85 | meccanica | 14,0 | 6,6 · 3,7 | 16,0 · 0,0 | 1,0 | 68,7 · 2,50 | 66,0 · 44,7 | 82,0 · 95,8 |
| Disfunzione ventricolare sinistra | 110 | meccanica | 14,0 | 6,6 · 3,7 | 16,0 · 0,0 | 1,0 | 68,7 · 2,50 | 69,1 · 46,8 | 86,0 · 96,5 |
| Disfunzione ventricolare destra (prova pura) | 0 | prova VD / meccanica | 14,0 | 8,3 · 5,3 | 5,0 · 0,0 | -0,9 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Disfunzione ventricolare destra (prova pura) | 14,5 | prova VD / meccanica | 14,0 | 8,3 · 5,3 | 5,0 · 0,0 | -0,9 | 74,1 · 4,08 | 38,0 · 35,1 | 82,2 · 96,2 |
| Disfunzione ventricolare destra (prova pura) | 20 | prova VD / meccanica | 14,0 | 8,3 · 5,3 | 15,0 · 0,0 | 2,0 | 64,2 · 3,41 | 37,9 · 34,5 | 80,8 · 96,0 |
| Disfunzione ventricolare destra (prova pura) | 45 | prova VD / meccanica | 14,0 | 8,3 · 5,3 | 15,0 · 0,0 | 2,0 | 56,3 · 2,87 | 41,5 · 31,0 | 75,4 · 95,0 |
| Disfunzione ventricolare destra (prova pura) | 59,5 | prova VD / meccanica | 14,0 | 8,3 · 5,3 | 15,0 · 0,0 | 2,0 | 56,3 · 2,87 | 42,9 · 32,2 | 73,7 · 94,7 |
| Disfunzione ventricolare destra (prova pura) | 75 | prova VD / meccanica | 14,0 | 8,3 · 5,3 | 5,0 · 0,0 | -0,9 | 72,5 · 3,97 | 41,3 · 38,4 | 71,4 · 94,2 |
| Disfunzione ventricolare destra (prova pura) | 95 | prova VD / meccanica | 14,0 | 8,3 · 5,3 | 5,0 · 0,0 | -0,9 | 73,4 · 4,03 | 38,7 · 35,7 | 70,6 · 94,0 |
| Edema polmonare reclutabile | 0 | meccanica | 14,0 | 4,0 · 1,2 | 2,0 · 0,0 | -2,5 | 51,3 · 2,42 | 46,0 · 42,0 | 54,7 · 88,0 |
| Edema polmonare reclutabile | 34,5 | meccanica | 14,0 | 4,0 · 1,2 | 2,0 · 0,0 | -2,5 | 71,0 · 2,68 | 98,7 · 70,6 | 35,6 · 69,7 |
| Edema polmonare reclutabile | 35,5 | meccanica | 14,0 | 4,0 · 1,2 | 8,0 · 0,0 | -1,6 | 71,0 · 2,68 | 99,5 · 71,4 | 36,0 · 69,4 |
| Edema polmonare reclutabile | 75 | meccanica | 14,0 | 4,0 · 1,2 | 8,0 · 0,0 | -1,6 | 72,3 · 2,78 | 120,1 · 92,0 | 52,0 · 86,2 |
| Edema polmonare reclutabile | 99,5 | meccanica | 14,0 | 4,0 · 1,2 | 8,0 · 0,0 | -1,6 | 72,3 · 2,78 | 125,1 · 96,3 | 52,8 · 86,9 |
| Edema polmonare reclutabile | 120 | meccanica | 14,0 | 4,0 · 1,2 | 16,0 · 0,0 | -0,5 | 70,7 · 2,65 | 127,3 · 93,6 | 98,7 · 97,3 |
| Edema polmonare reclutabile | 155 | meccanica | 14,0 | 4,0 · 1,2 | 16,0 · 0,0 | -0,5 | 70,7 · 2,65 | 129,0 · 95,0 | 113,8 · 98,4 |
| Broncospasmo e auto-PEEP | 0 | meccanica | 14,0 | 10,3 · 5,1 | 5,0 · 2,1 | -0,2 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Broncospasmo e auto-PEEP | 19,5 | meccanica | 25,0 | 10,3 · 5,1 | 5,0 · 2,1 | -0,2 | 85,0 · 4,61 | 38,0 · 34,9 | 130,5 · 98,9 |
| Broncospasmo e auto-PEEP | 20,5 | meccanica | 25,0 | 3,7 · 0,0 | 5,0 · 4,2 | 0,3 | 85,0 · 4,61 | 38,7 · 0,0 | 128,7 · 98,9 |
| Broncospasmo e auto-PEEP | 45 | meccanica | 25,0 | 3,7 · 0,0 | 5,0 · 4,2 | 0,3 | 84,7 · 4,53 | 71,6 · 0,0 | 55,0 · 90,5 |
| Broncospasmo e auto-PEEP | 74,5 | meccanica | 25,0 | 3,7 · 0,0 | 5,0 · 4,2 | 0,3 | 84,7 · 4,53 | 95,8 · 0,0 | 23,1 · 45,0 |
| Broncospasmo e auto-PEEP | 90 | meccanica | 10,0 | 3,5 · 1,5 | 5,0 · 2,5 | -0,1 | 85,0 · 4,60 | 104,8 · 99,2 | 70,3 · 91,3 |
| Broncospasmo e auto-PEEP | 130 | meccanica | 10,0 | 3,5 · 1,5 | 5,0 · 2,5 | -0,1 | 85,0 · 4,60 | 115,8 · 112,0 | 90,1 · 97,0 |
| Pneumotorace iperteso | 0 | meccanica | 14,0 | 9,2 · 6,2 | 7,0 · 0,0 | 0,1 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Pneumotorace iperteso | 24,5 | meccanica | 14,0 | 9,2 · 6,2 | 7,0 · 0,0 | 0,1 | 85,0 · 4,61 | 34,6 · 31,9 | 136,4 · 99,0 |
| Pneumotorace iperteso | 25,5 | meccanica | 14,0 | 4,9 · 1,7 | 7,0 · 0,0 | 10,8 | 83,7 · 4,53 | 35,5 · 31,1 | 135,6 · 99,0 |
| Pneumotorace iperteso | 45 | meccanica | 14,0 | 4,9 · 1,7 | 7,0 · 0,0 | 10,8 | 69,0 · 2,73 | 74,7 · 48,1 | 96,9 · 97,8 |
| Pneumotorace iperteso | 74,5 | meccanica | 14,0 | 4,9 · 1,7 | 7,0 · 0,0 | 10,8 | 69,0 · 2,74 | 106,2 · 75,5 | 70,8 · 94,3 |
| Pneumotorace iperteso | 90 | meccanica | 14,0 | 9,2 · 6,2 | 7,0 · 0,0 | 0,1 | 85,0 · 4,61 | 80,1 · 80,1 | 92,9 · 96,8 |
| Pneumotorace iperteso | 125 | meccanica | 14,0 | 9,2 · 6,2 | 7,0 · 0,0 | 0,1 | 85,0 · 4,61 | 48,0 · 46,6 | 128,4 · 98,9 |
| Disconnessione con drive conservato | 0 | meccanica | 14,0 | 10,4 · 7,0 | 9,0 · 0,1 | -0,6 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Disconnessione con drive conservato | 24,5 | meccanica | 16,0 | 10,4 · 7,0 | 9,0 · 0,1 | -0,6 | 85,7 · 4,74 | 32,9 · 30,3 | 237,2 · 99,8 |
| Disconnessione con drive conservato | 25,5 | spontanea (circuito scollegato) | 16,0 | 7,8 · 5,1 | 0,0 · 0,1 | -4,3 | 86,3 · 4,76 | 32,9 · 30,1 | 235,6 · 99,8 |
| Disconnessione con drive conservato | 45 | spontanea (circuito scollegato) | 16,0 | 7,8 · 5,1 | 0,0 · 0,1 | -4,3 | 89,0 · 5,22 | 34,0 · 30,6 | 155,0 · 99,5 |
| Disconnessione con drive conservato | 74,5 | spontanea (circuito scollegato) | 16,0 | 7,8 · 5,1 | 0,0 · 0,1 | -4,3 | 89,0 · 5,22 | 34,9 · 31,6 | 105,7 · 98,2 |
| Disconnessione con drive conservato | 90 | meccanica | 16,0 | 10,4 · 7,0 | 9,0 · 0,1 | -0,6 | 85,3 · 4,73 | 31,8 · 29,1 | 211,9 · 99,7 |
| Disconnessione con drive conservato | 125 | meccanica | 16,0 | 10,4 · 7,0 | 9,0 · 0,1 | -0,6 | 85,7 · 4,74 | 28,1 · 25,0 | 276,8 · 99,9 |
| Variazione indipendente di FiO₂ e VA | 0 | meccanica | 14,0 | 5,2 · 3,1 | 5,0 · 0,0 | -0,8 | 89,0 · 5,25 | 40,0 · 36,0 | 90,6 · 97,0 |
| Variazione indipendente di FiO₂ e VA | 39,5 | meccanica | 10,0 | 5,2 · 3,1 | 5,0 · 0,0 | -0,8 | 85,3 · 4,73 | 52,5 · 48,6 | 113,2 · 98,4 |
| Variazione indipendente di FiO₂ e VA | 40,5 | meccanica | 10,0 | 5,2 · 3,1 | 5,0 · 0,0 | -0,8 | 85,3 · 4,73 | 52,6 · 48,7 | 118,4 · 98,5 |
| Variazione indipendente di FiO₂ e VA | 75 | meccanica | 10,0 | 5,2 · 3,1 | 5,0 · 0,0 | -0,8 | 85,3 · 4,73 | 56,3 · 52,7 | 258,8 · 99,9 |
| Variazione indipendente di FiO₂ e VA | 89,5 | meccanica | 10,0 | 5,2 · 3,1 | 5,0 · 0,0 | -0,8 | 85,3 · 4,73 | 57,0 · 53,5 | 268,8 · 99,9 |
| Variazione indipendente di FiO₂ e VA | 100 | meccanica | 18,0 | 9,4 · 5,6 | 5,0 · 0,1 | -0,8 | 85,3 · 4,72 | 50,9 · 49,4 | 273,8 · 99,9 |
| Variazione indipendente di FiO₂ e VA | 140 | meccanica | 18,0 | 9,4 · 5,6 | 5,0 · 0,1 | -0,8 | 85,3 · 4,72 | 38,3 · 35,6 | 292,7 · 99,9 |
| RCP con ventilazione meccanica | 9,5 | meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 85,0 · 4,67 | 36,6 · 34,3 | 215,0 · 99,5 |
| RCP con ventilazione meccanica | 19,5 | arresto / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 0,0 · 0,00 | 58,7 · 0,0 | 154,9 · 99,5 |
| RCP con ventilazione meccanica | 20,5 | RCP / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 11,7 · 0,51 | 60,1 · 1,3 | 156,6 · 99,5 |
| RCP con ventilazione meccanica | 35 | RCP / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 54,3 · 2,31 | 54,4 · 34,0 | 250,0 · 99,8 |
| RCP con ventilazione meccanica | 54,5 | RCP / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 54,7 · 2,31 | 48,3 · 30,3 | 302,6 · 99,9 |
| RCP con ventilazione meccanica | 65 | RCP / meccanica | 14,0 | 12,5 · 9,3 | 5,0 · 0,1 | -0,3 | 54,7 · 2,31 | 43,8 · 27,6 | 316,1 · 99,9 |
| RCP con ventilazione meccanica | 90 | RCP / meccanica | 14,0 | 12,5 · 9,3 | 5,0 · 0,1 | -0,3 | 54,7 · 2,31 | 36,9 · 22,6 | 334,1 · 99,9 |
| ROSC con ventilazione e terapie attive | 9,5 | meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 85,0 · 4,67 | 36,6 · 34,3 | 215,0 · 99,5 |
| ROSC con ventilazione e terapie attive | 14,5 | arresto / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 0,0 · 0,00 | 47,7 · 0,0 | 186,1 · 99,7 |
| ROSC con ventilazione e terapie attive | 34,5 | RCP / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 55,7 · 2,20 | 46,6 · 27,9 | 282,6 · 99,9 |
| ROSC con ventilazione e terapie attive | 54,5 | RCP / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 56,7 · 2,09 | 44,9 · 25,1 | 313,6 · 99,9 |
| ROSC con ventilazione e terapie attive | 55 | ROSC / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 11,7 · 0,76 | 44,8 · 25,0 | 314,0 · 99,9 |
| ROSC con ventilazione e terapie attive | 56 | ROSC / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 16,0 · 0,91 | 45,6 · 20,9 | 314,0 · 99,9 |
| ROSC con ventilazione e terapie attive | 84,5 | ROSC / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 89,0 · 4,54 | 37,1 · 34,9 | 349,9 · 99,9 |
| ROSC con ventilazione e terapie attive | 85 | raccordo / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 89,0 · 4,55 | 36,9 · 34,7 | 350,5 · 99,9 |
| ROSC con ventilazione e terapie attive | 85,5 | raccordo / meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 94,3 · 4,75 | 36,8 · 34,6 | 351,1 · 99,9 |
| ROSC con ventilazione e terapie attive | 91 | meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 99,0 · 5,20 | 35,2 · 32,8 | 357,4 · 99,9 |
| ROSC con ventilazione e terapie attive | 115 | meccanica | 10,0 | 9,3 · 7,0 | 5,0 · 0,0 | -0,3 | 96,0 · 4,86 | 30,5 · 27,7 | 371,9 · 100,0 |
| Cristalloidi e vasopressore in ventilazione | 0 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 37,7 · 2,84 | 40,0 · 36,0 | 90,6 · 97,0 |
| Cristalloidi e vasopressore in ventilazione | 24,5 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 64,0 · 3,33 | 55,3 · 47,8 | 127,6 · 98,9 |
| Cristalloidi e vasopressore in ventilazione | 25 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 64,0 · 3,33 | 55,5 · 48,0 | 127,8 · 98,9 |
| Cristalloidi e vasopressore in ventilazione | 40 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 64,3 · 3,37 | 60,9 · 54,4 | 129,7 · 98,9 |
| Cristalloidi e vasopressore in ventilazione | 59,5 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 65,3 · 3,46 | 64,7 · 60,0 | 128,7 · 98,9 |
| Cristalloidi e vasopressore in ventilazione | 60 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 65,3 · 3,46 | 64,8 · 60,2 | 128,6 · 98,9 |
| Cristalloidi e vasopressore in ventilazione | 85 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 66,3 · 3,50 | 66,9 · 63,3 | 126,9 · 98,9 |
| Cristalloidi e vasopressore in ventilazione | 110 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 67,3 · 3,46 | 67,9 · 64,0 | 125,6 · 98,8 |
| Cristalloidi e vasopressore in ventilazione | 155 | meccanica | 14,0 | 5,9 · 3,0 | 10,0 · 0,0 | 0,9 | 68,3 · 3,41 | 69,3 · 64,2 | 124,0 · 98,8 |

| Sottoprotocolli | t (s) | Stressed · unstressed (p.p.) | Pmsf · Pra (mmHg) | Ritorno venoso (L/min) | RVP (mmHg·min/L) | Postcarico destro · sinistro (indici) | mL erogati · incremento precarico (p.p.) | Intensità farmacologica |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PEEP crescente e decrescente in normovolemia | 19,5 | 30,8 · 69,2 | 14,4 · 6,5 | 4,76 | 1,98 | 0,99 · 1,02 | 0,0 · 0,0 | — |
| PEEP crescente e decrescente in normovolemia | 69,5 | 31,6 · 68,4 | 14,7 · 7,7 | 4,33 | 1,91 | 0,95 · 1,03 | 0,0 · 0,0 | — |
| PEEP crescente e decrescente in normovolemia | 110 | 30,8 · 69,2 | 14,4 · 6,5 | 4,76 | 1,98 | 0,99 · 1,02 | 0,0 · 0,0 | — |
| Edema polmonare reclutabile | 34,5 | 34,9 · 65,1 | 15,9 · 8,1 | 2,68 | 2,85 | 1,42 · 1,45 | 0,0 · 0,0 | — |
| Edema polmonare reclutabile | 99,5 | 34,6 · 65,4 | 15,8 · 7,6 | 2,78 | 2,16 | 1,08 · 1,42 | 0,0 · 0,0 | — |
| Edema polmonare reclutabile | 155 | 35,0 · 65,0 | 15,9 · 8,3 | 2,65 | 2,31 | 1,16 · 1,44 | 0,0 · 0,0 | — |
| Disfunzione ventricolare destra (prova pura) | 14,5 | 30,0 · 70,0 | 14,1 · 8,8 | 4,08 | 2,19 | 1,09 · 0,97 | — | — |
| Disfunzione ventricolare destra (prova pura) | 59,5 | 30,0 · 70,0 | 14,1 · 10,4 | 2,87 | 2,60 | 1,30 · 0,94 | — | — |
| Disfunzione ventricolare destra (prova pura) | 95 | 30,0 · 70,0 | 14,1 · 8,9 | 4,03 | 2,20 | 1,10 · 0,97 | — | — |
| Cristalloidi e vasopressore in ventilazione | 24,5 | 12,9 · 41,1 | 7,8 · 5,6 | 3,33 | 1,80 | 0,90 · 1,05 | 0,0 · 0,0 | — |
| Cristalloidi e vasopressore in ventilazione | 59,5 | 14,2 · 43,0 | 8,3 · 5,7 | 3,46 | 1,79 | 0,90 · 1,03 | 228,0 · 3,2 | — |
| Cristalloidi e vasopressore in ventilazione | 110 | 14,7 · 44,4 | 8,4 · 5,7 | 3,47 | 1,79 | 0,90 · 1,07 | 228,0 · 5,1 | 7,4% |
| Cristalloidi e vasopressore in ventilazione | 155 | 14,4 · 44,8 | 8,3 · 5,6 | 3,41 | 1,79 | 0,90 · 1,10 | 228,0 · 5,2 | 13,0% |
| ROSC con ventilazione e terapie attive | 54,5 | — | — | — | — | — | 0,0 · 0,0 | 43,6% |
| ROSC con ventilazione e terapie attive | 55 | — | — | — | — | — | 0,0 · 0,0 | 43,8% |
| ROSC con ventilazione e terapie attive | 85 | 30,0 · 70,0 | 14,1 · 5,0 | 5,25 | 2,00 | 1,00 · 1,00 | 0,0 · 0,0 | 44,4% |
| ROSC con ventilazione e terapie attive | 115 | 27,9 · 72,1 | 13,3 · 6,3 | 4,86 | 1,94 | 0,97 · 1,12 | 0,0 · 0,0 | 37,8% |
<!-- END GENERATED -->
