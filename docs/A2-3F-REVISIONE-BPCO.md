# A2.3f · Revisione complessiva della BPCO

**Decisione del 16 dicembre 2026.** Chiusa la revisione tecnica sul branch di consolidamento. Rimangono aperte la verifica grafica sul sistema completo e la taratura clinica quantitativa, soprattutto nell’insuccesso della NIV. Conserviamo i parametri preesistenti e la sensibilità sperimentale all’ossigeno disattivata. Nessun deploy. Uso didattico sperimentale.

## Tre correzioni riproducibili

1. **NIV-ST collegata.** Con frequenza impostata a 12/min, rapporto I:E 1:2 e 11 atti spontanei, il vecchio calcolo usava la frequenza dei soli atti mancanti. Ne risultavano 20 s di inspirazione in un ciclo di 5 s. Ora l’atto obbligatorio dura 1,67 s in inspirazione e 3,33 s in espirazione. Per l’auto-PEEP il tempo inspiratorio medio è ponderato per il numero di atti dei due tipi. Motore e dispositivo collegato condividono il calcolo. La modalità storica scollegata rimane invariata e conserva il limite precedente. Test su 177 combinazioni miste di frequenza e I:E.
2. **Arresto e ritorno della circolazione.** In una prova con sei minuti di NIV e alta FiO₂ la saturazione arteriosa di riferimento passava da 86% a circa 100% al ritorno della circolazione. La quota alveolare inefficace tornava da 36,04% a 25% all’arresto. Ora il motore conserva il riferimento individuale e sospende l’adattamento V/Q durante arresto e compressioni. L’effetto Haldane conserva la sua dipendenza dal flusso. È una scelta di continuità numerica, da verificare clinicamente.
3. **Ventilazione manuale semplificata nella rianimazione.** Si eliminano le componenti del bilancio spontaneo che non descrivevano il flusso manuale. Il rapporto di spazio morto riportato è ora coerente con la relazione preesistente VA = 0,65 × VE. Il valore 35% appartiene solo a questa approssimazione.

## Verifica trasversale

[Procedura automatica](../scripts/a2-copd-audit.mjs) con 3 profili × 3 sensibilità all’ossigeno (0, 25, 100) × 2 FiO₂ (30%, 100%) × 2 modalità (NIV, NIV-ST) × 2 ΔPS (6, 10 cmH₂O). Sono 72 coppie deterministiche, non pazienti indipendenti. Variabilità disattivata. PEEP 5 cmH₂O.

- Minuto 2, avvio del supporto dopo respiro spontaneo.
- Minuto 10, perdita simulata del 45%. Al minuto 12 la VA è scesa in tutte le 72 combinazioni.
- Minuto 12, in un ramo si ripristina la tenuta dopo serializzazione JSON e si impostano ΔPS 12 e FiO₂ 30%. L’altro prosegue con la perdita e le impostazioni precedenti. La prova misura l’effetto combinato.
- Minuto 22, la PaCO₂ è inferiore nel ramo corretto in 72 coppie su 72. In 18 controlli, sei per profilo, il segnale pulsossimetrico è diventato inaffidabile almeno una volta. Nessun evento analogo nel ramo corretto. La PaCO₂ confrontata è quella interna al modello. Una perdita di segnale non assegna un esito clinico.

In 2.880 campionamenti a intervallo di un minuto, si verificano bilancio ventilatorio, riserva, positività dei valori, identità della PaCO₂ fra metabolismo e compartimento cardiopolmonare, concordanza fra calcolo del dispositivo e motore per VT espirato, VE, auto-PEEP e frequenza. In NIV e NIV-ST la proiezione riserva la CO₂ all’EGA. L’audit verifica i dati proiettati e il calcolo grafico sottostante. Non misura latenza di rete né tempi di rendering.

## Taratura e limiti

[Confronto riproducibile](../scripts/a2-copd-references.mjs). Valori finali di PaCO₂ in kPa, stesso ΔPS 12, PEEP 5, FiO₂ 22% e maschera efficace 30 mL. Si variano i gas iniziali secondo le medie pubblicate e si ripete lo stesso intervallo di spazio morto in tutti i gruppi.

| Riferimento | Media pubblicata | lVd 25% | 35% | 40% | 45% | 50% |
|---|---:|---:|---:|---:|---:|---:|
| Cortegiani, NIV a 2 h | 8,36 | 6,32 | 6,81 | 7,09 | 7,56 | 8,48 |
| Shaheen, successo a 1 h | 6,79 | 6,15 | 6,71 | 6,99 | 7,47 | 8,78 |
| Shaheen, insuccesso a 1 h | 10,27 | 6,37 | 6,90 | 7,15 | 7,66 | 8,81 |

Fonti [Cortegiani et al., tabella 3](https://doi.org/10.1186/s13054-020-03409-0) e [Shaheen et al., tabella 14](https://doi.org/10.4103/ejb.ejb_112_17). In tutti e cinque i punti il modello sovrastima la riduzione di CO₂ nel sottogruppo con insuccesso. A lVd 45% lo scarto è −2,61 kPa e il pH è 7,384 contro 7,27. Avvicinare il primo confronto aumentando lVd a 50% allontana quello dei successi di quasi 2 kPa. Non è giustificato modificare il valore universale o condizionarlo all’esito desiderato.

[Robinson et al.](https://pubmed.ncbi.nlm.nih.gov/10806149/) riportano con O₂ al 100% una variazione media di +1,11 kPa nei soggetti con ritenzione e −0,17 negli altri. A 20 minuti le variazioni simulate sono +1,08, +1,39 e +2,29 kPa con sensibilità 0, 25 e 100. Il caso continua a deteriorarsi anche senza l’opzione sperimentale. Le differenze rispetto al ramo parallelo al 30% sono −0,29, +0,01 e +0,85 kPa. Questi due confronti rispondono a domande diverse. Il modello non ha ancora riprodotto il sottogruppo senza ritenzione in termini di variazione dal basale.

### Cosa serve per chiudere la taratura

Serie longitudinali indipendenti con gas iniziali, EGA ripetute, FR, VT espirato, VE, perdite, FiO₂, pressioni effettive, attività muscolare e stato di coscienza. Separare taratura e verifica su pazienti diversi e riportare gli scarti anche negli insuccessi. Nessuna probabilità individuale di fallimento si può ricavare dalle simulazioni attuali.

## Riproduzione con Node 24

```sh
node scripts/a2-copd-audit.mjs
node scripts/a2-copd-references.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

416 test superati, comprese le [quattro regressioni](../tests/a2-copd-audit.test.mjs). Cinque integrazioni riuscite, cinque verifiche storiche saltate per archivi assenti. Il browser Chromium locale è privo dell’eseguibile. Prima del rilascio verificare in DEV il cambio caso a ventilatore già acceso, il passaggio NIV/NIV-ST, le perdite e la riconnessione con regia e dispositivo separati. Controllare l’EGA in kPa e mmHg e l’assenza di EtCO₂.

### Documenti di dettaglio

[Gasometrie e risposta alla NIV](A2-3-BPCO.md) · [Spazio morto](A2-3B-SPAZIO-MORTO.md) · [Fatica](A2-3C-FATICA.md) · [Fenotipi](A2-3D-FENOTIPI.md) · [Ossigeno](A2-3E-OSSIGENO.md)
