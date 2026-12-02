# Revisione baroriflesso per i prerequisiti 2.21

**Per Fabio, responsabile della revisione clinica.** Claude ha giudicato troppo debole la compensazione della 2.19. Le simulazioni seguenti quantificano dove il modello risponde poco e dove il recupero della pressione è maggiore del recupero della gittata. La revisione clinica resta aperta. Questo studio conserva la taratura di 2.19, presente in 2.20-dev.

## Meccanismi effettivamente implementati

Tutti i guadagni e i tempi qui riportati sono valori illustrativi già adottati nello sprint 2.19. Il limite di 110 bpm nel modello di riempimento, il volume sistolico nominale di 70 mL, la pressione venosa centrale di 5 mmHg e le resistenze nominali di 16 mmHg·min/L risalgono al modello algebrico 2.18. [Codice del motore](../public/physiology-core.js) · [Specifiche e limiti](PHYSIOLOGY.md#controlled-autonomic-response-219-dev)

| Meccanismo | Implementazione | Implicazione per la revisione |
| --- | --- | --- |
| Cronotropismo | `FC = clamp(FC intrinseca + 35·r, 30, 200)` bpm. | A riserva piena il massimo teorico è +35 bpm. In equilibrio il termine è spesso molto più piccolo. |
| Inotropismo | La contrattilità effettiva è la percentuale intrinseca + `15·r` punti percentuali, limitata a 20–150%. Moltiplica linearmente il volume sistolico. | Il modello ha una leva inotropa più piccola. Non rappresenta la curva pressione-volume del ventricolo. |
| Vasocostrizione periferica | Il tono effettivo è la percentuale intrinseca + `65·r` punti, limitata a 25–180%. Ogni punto vale 0,16 mmHg·min/L di RVS. | La vasocostrizione alza direttamente la PAM a parità di GC. Il modello non distingue organi e compartimenti venosi, né l'effetto del postcarico sulla gittata. |
| Tempi | Costante di 2 s per i valori intrinseci impostati e 6 s per la risposta riflessa comune `r`. Ingressi, errore e uscita si aggiornano a passi di massimo 0,5 s. | I tre effetti seguono lo stesso stato dinamico. La latenza e il tempo di recupero osservati dipendono anche dallo stimolo e dall'anello di feedback. |
| Saturazione e riserva | `e = (PAM di riferimento − PAM simulata) / PAM di riferimento`. Il target di `r` è `riserva/100 · clamp(2·e, −1, 1)`. | La riserva scala la risposta, con limiti ulteriori sui singoli effettori. A riserva 20% gli incrementi massimi prima di quei limiti sono 7 bpm, 3 punti di contrattilità e 2,08 mmHg·min/L di RVS. |

La PAM di riferimento viene acquisita all’attivazione. Se si attiva il riflesso dopo aver impostato condizioni patologiche stabili, il riferimento riflette quelle condizioni e la risposta parte da zero. Le prove qui sotto attivano il riflesso al nominale e applicano lo stimolo in seguito. Con riferimento a 89 mmHg, il target positivo satura quando la PAM scende a 44,5 mmHg o meno. Fino alla saturazione il controllo proporzionale mantiene uno scarto a regime per sostenere l'aumento di FC, contrattilità e RVS. La riserva non si esaurisce nel tempo.

Il riempimento vale `min(1, 110/FC)`. Il volume sistolico, VS, è `70 mL × fattore di precarico × frazione di contrattilità × frazione non ostruita × fattore di riempimento`. La gittata cardiaca, GC, è `FC × VS / 1000`. La pressione arteriosa media, PAM, è `5 mmHg + GC × RVS`. Da 110 bpm in su, il modello riduce il VS in proporzione inversa alla FC e mantiene invariata la GC a precarico, contrattilità e ostruzione fissi. Il modello può quindi migliorare la PAM con vasocostrizione anche quando la GC resta bassa.

Due studi fisiologici umani offrono un confronto qualitativo. Ogoh et al. hanno misurato i contributi di gittata e conduttanza vascolare alle modifiche provocate della pressione del seno carotideo durante esercizio. Convertino et al. hanno esaminato volume sistolico e attività simpatica con pressione negativa graduata alla parte inferiore del corpo come stimolo di ipovolemia centrale. Questi protocolli e misure forniscono contesto per leggere le traiettorie del simulatore. I guadagni, le costanti, la saturazione e le percentuali di volume del modello derivano dalle scelte illustrative della 2.19. [Ogoh et al., 2003](https://pmc.ncbi.nlm.nih.gov/articles/PMC2343007/) · [Convertino et al., 2004](https://pubmed.ncbi.nlm.nih.gov/15182742/)

## Protocollo delle simulazioni

Passo fisso di 0,5 s. Entrambe le traiettorie iniziano con FC 75 bpm, volemia efficace 100%, contrattilità 100%, tono vascolare 100%, ostruzione 0%, compliance 1,65 mL/mmHg e PAM 89 mmHg. A `t=0` si cambia solo l'ingresso indicato. Gli istanti si riferiscono al tempo simulato.

| Caso | Ingresso dopo lo stimolo |
| --- | --- |
| Normovolemia | Valori nominali |
| Ipovolemia lieve / moderata / severa | Volemia efficace a 85% / 55% / 30% |
| Vasoplegia simulata | Tono vascolare intrinseco a 40% |
| Contrattilità ridotta | Contrattilità intrinseca a 50% |
| Riserva ridotta | Volemia efficace a 55%, riserva a 20% nel braccio con compensazione |
| Ripristino della volemia | Dopo 45 s a 55%, volemia efficace a 100% in entrambi i bracci |
| Stress combinato | Volemia efficace a 30%, contrattilità a 20% e tono vascolare a 25% |

Le percentuali e le etichette descrivono ingressi sintetici del simulatore. La volemia efficace è il proxy di precarico del motore. Ogni cella indica **senza risposta riflessa → con risposta riflessa**. Il primo braccio usa riserva 0%, mantenendo lo stesso filtro di 2 s del secondo braccio. Il secondo usa 100%, salvo il caso di riserva ridotta. La modalità statica della Regia calcola invece i target direttamente dagli ingressi e mantiene la propria transizione sul monitor. I valori qui riportati sono le uscite del motore prima dell’arrotondamento per il monitor.

Rigenerazione dalla radice del repository con `node scripts/review-baroreflex.mjs`. Lo script invoca le funzioni del motore in uso e non richiede dati clinici. [Script](../scripts/review-baroreflex.mjs)

<!-- BEGIN GENERATED -->
| Caso | t (s) | PAM (mmHg) | FC (bpm) | VS (mL) | GC (L/min) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Normovolemia | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Normovolemia | 5 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Normovolemia | 15 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Normovolemia | 45 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Ipovolemia lieve | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Ipovolemia lieve | 5 | 77,4 → 84,0 | 75,0 → 77,4 | 60,4 → 61,0 | 4,53 → 4,72 |
| Ipovolemia lieve | 15 | 76,4 → 84,9 | 75,0 → 78,2 | 59,5 → 60,3 | 4,46 → 4,72 |
| Ipovolemia lieve | 45 | 76,4 → 84,9 | 75,0 → 78,2 | 59,5 → 60,3 | 4,46 → 4,72 |
| Ipovolemia moderata | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Ipovolemia moderata | 5 | 54,3 → 70,4 | 75,0 → 83,3 | 41,1 → 42,5 | 3,08 → 3,54 |
| Ipovolemia moderata | 15 | 51,2 → 73,7 | 75,0 → 86,9 | 38,5 → 40,5 | 2,89 → 3,52 |
| Ipovolemia moderata | 45 | 51,2 → 73,8 | 75,0 → 87,0 | 38,5 → 40,5 | 2,89 → 3,52 |
| Ipovolemia severa | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Ipovolemia severa | 5 | 35,0 → 53,3 | 75,0 → 89,5 | 25,0 → 26,6 | 1,88 → 2,38 |
| Ipovolemia severa | 15 | 30,2 → 57,8 | 75,0 → 98,8 | 21,0 → 23,2 | 1,58 → 2,29 |
| Ipovolemia severa | 45 | 30,2 → 58,3 | 75,0 → 99,2 | 21,0 → 23,2 | 1,58 → 2,30 |
| Vasoplegia simulata | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Vasoplegia simulata | 5 | 42,7 → 68,2 | 75,0 → 85,1 | 70,0 → 73,0 | 5,25 → 6,21 |
| Vasoplegia simulata | 15 | 38,6 → 72,2 | 75,0 → 88,1 | 70,0 → 73,9 | 5,25 → 6,52 |
| Vasoplegia simulata | 45 | 38,6 → 72,3 | 75,0 → 88,2 | 70,0 → 74,0 | 5,25 → 6,52 |
| Contrattilità ridotta | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Contrattilità ridotta | 5 | 50,4 → 68,9 | 75,0 → 84,1 | 37,9 → 40,6 | 2,84 → 3,41 |
| Contrattilità ridotta | 15 | 47,0 → 72,5 | 75,0 → 87,8 | 35,0 → 38,9 | 2,63 → 3,41 |
| Contrattilità ridotta | 45 | 47,0 → 72,7 | 75,0 → 87,9 | 35,0 → 38,9 | 2,63 → 3,41 |
| Riserva ridotta | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Riserva ridotta | 5 | 54,3 → 58,4 | 75,0 → 77,3 | 41,1 → 41,5 | 3,08 → 3,20 |
| Riserva ridotta | 15 | 51,2 → 58,8 | 75,0 → 79,4 | 38,5 → 39,2 | 2,89 → 3,11 |
| Riserva ridotta | 45 | 51,2 → 59,4 | 75,0 → 79,7 | 38,5 → 39,3 | 2,89 → 3,13 |
| Ripristino della volemia | 0 | 51,2 → 73,8 | 75,0 → 87,0 | 38,5 → 40,5 | 2,89 → 3,52 |
| Ripristino della volemia | 5 | 85,9 → 92,4 | 75,0 → 77,2 | 67,4 → 68,0 | 5,06 → 5,25 |
| Ripristino della volemia | 15 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Ripristino della volemia | 45 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Stress combinato | 0 | 89,0 → 89,0 | 75,0 → 75,0 | 70,0 → 70,0 | 5,25 → 5,25 |
| Stress combinato | 5 | 7,5 → 13,9 | 75,0 → 94,5 | 6,6 → 8,7 | 0,50 → 0,83 |
| Stress combinato | 15 | 6,3 → 15,3 | 75,0 → 107,1 | 4,2 → 7,1 | 0,32 → 0,76 |
| Stress combinato | 45 | 6,3 → 16,6 | 75,0 → 110,0 | 4,2 → 7,3 | 0,32 → 0,81 |

| Caso | Risposta r | ΔFC (bpm) | Δcontrattilità (pp) | ΔRVS (mmHg·min/L) | ΔPAM (mmHg) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Normovolemia | 0,000 | 0,0 | 0,0 | 0,00 | 0,0 |
| Ipovolemia lieve | 0,091 | 3,2 | 1,4 | 0,95 | 8,5 |
| Ipovolemia moderata | 0,341 | 12,0 | 5,1 | 3,55 | 22,6 |
| Ipovolemia severa | 0,690 | 24,2 | 10,4 | 7,18 | 28,1 |
| Vasoplegia simulata | 0,376 | 13,2 | 5,6 | 3,91 | 33,7 |
| Contrattilità ridotta | 0,367 | 12,9 | 5,5 | 3,82 | 25,7 |
| Riserva ridotta | 0,133 | 4,7 | 2,0 | 1,38 | 8,2 |
| Ripristino della volemia | 0,000 | 0,0 | 0,0 | 0,00 | 0,0 |
| Stress combinato | 0,999 | 35,0 | 15,0 | 10,39 | 10,4 |

PAM minima in ipovolemia moderata e massima durante il ripristino
- Ipovolemia moderata, 0% di riserva – 51,2 mmHg a 45,0 s
- Ipovolemia moderata, 100% di riserva – 70,1 mmHg a 4,0 s
- Ripristino della volemia, 0% di riserva – 89,0 mmHg a 45,0 s
- Ripristino della volemia, 100% di riserva – 95,4 mmHg a 2,5 s

| FC (bpm) | Fattore di riempimento | VS (mL) | GC (L/min) |
| ---: | ---: | ---: | ---: |
| 75 | 1,000 | 70,0 | 5,25 |
| 110 | 1,000 | 70,0 | 7,70 |
| 140 | 0,786 | 55,0 | 7,70 |
| 170 | 0,647 | 45,3 | 7,70 |
<!-- END GENERATED -->

Nella seconda tabella, a 45 s, le variazioni di FC, contrattilità effettiva, RVS e PAM sono espresse rispetto al braccio a riserva zero. `r` è lo stato riflesso del braccio attivo. Gli ultimi valori di riempimento sono una prova separata a ingressi nominali con FC imposta.

## Riscontro sulla segnalazione di Claude

- **Ipovolemia lieve.** A 45 s la PAM si avvicina al nominale, con FC in aumento di soli 3,2 bpm. La GC resta a 4,72 L/min rispetto ai 5,25 L/min nominali.
- **Ipovolemia moderata e severa.** A 45 s il riflesso aumenta la PAM di 22,6 e 28,1 mmHg, ma la GC con compensazione resta rispettivamente a 3,52 e 2,30 L/min. Nel caso moderato la PAM più bassa precede il recupero parziale. Per lo stesso stimolo, una riserva del 20% limita la FC a 79,7 bpm e la PAM a 59,4 mmHg.
- **Vasoplegia e contrattilità ridotta.** Nel primo caso la GC sale a 6,52 L/min nel modello. Nel secondo resta a 3,41 L/min anche quando la PAM recupera a 72,7 mmHg. Il comportamento va valutato tenendo conto dell’assenza di un accoppiamento tra RVS e postcarico ventricolare.
- **Stress combinato.** A 45 s la risposta è quasi satura. La FC arriva a circa 110 bpm, ma PAM e GC restano a 16,6 mmHg e 0,81 L/min. Questo caso distingue il limite di efficacia dal caso di sola ipovolemia severa.
- **Ripristino.** Il precarico recupera più rapidamente del tono riflesso. Nel protocollo la PAM raggiunge temporaneamente 95,4 mmHg a 2,5 s a riserva intatta. Serve un giudizio sul transitorio, oltre che sul valore finale.

La segnalazione è coerente con una risposta poco visibile della FC negli stimoli lievi e con la modesta leva della contrattilità. Le altre traiettorie mostrano che la risposta pressoria può essere consistente pur lasciando un deficit di gittata. Un aumento indistinto del guadagno cambierebbe entrambi i comportamenti e il transitorio di ripristino.

## Quesiti per Fabio

1. Per ciascun caso, quali scostamenti plausibili di FC, PAM, VS e GC desideri vedere all'inizio, in compensazione e dopo il ripristino? Quali servono all'obiettivo didattico, vista la differenza tra pressione e gittata?
2. Quale meccanismo è troppo debole nella sessione osservata da Claude? Per valutarlo servono gli ingressi, la sequenza di attivazione, la riserva e il tempo simulato.
3. Il profilo di recupero, la risposta massima nello stress combinato e la dissociazione PAM/GC sono adatti agli scenari previsti? L’ampiezza e la durata del picco dopo ripristino richiedono un criterio concordato.
4. Se si decide di ritarare, definire prima intervalli attesi per ciascun meccanismo e tempo. I candidati da confrontare sono guadagni, tempi separati, gestione del riferimento e modello di riempimento/postcarico. Confrontare ogni candidato con questa baseline.

**Esito clinico in attesa di Fabio.** La relazione è pronta per la revisione nel repository. L’analisi quantifica il modello didattico. Il giudizio clinico spetta al revisore.
