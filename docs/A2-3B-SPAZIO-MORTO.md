# A2.3b · Spazio morto nella BPCO e in NIV

**Decisione.** Conserviamo i 30 mL effettivi della maschera già presenti nel simulatore. La risposta ai due confronti della [A2.3](A2-3-BPCO.md) si sposta in direzioni opposte rispetto agli obiettivi. Il parametro resta interno alle prove. Nessun nuovo comando in regia e nessuna modifica alle impostazioni dei casi.

## Che cosa calcola il motore

Il [modello respiratorio](../public/respiratory-core.js) ora contabilizza i flussi in L/min nel campo interno ventilationBudget della BPCO dinamica in respiro spontaneo, NIV e NIV-ST. Il bilancio viene ricalcolato ad ogni passo e alimenta lo scambio gassoso. Un’ostruzione completa delle vie aeree azzera la ventilazione e rimuove il bilancio calcolato a via aerea aperta.

1. **Volume inspirato stimato.** In NIV il volume prima delle perdite viene moltiplicato per 1 − 0,8 × perdita espiratoria. È la precedente ipotesi del simulatore. La ventilazione espirata sul dispositivo usa invece tutta la perdita. Per questo il denominatore del bilancio differisce dalla VE visualizzata.
2. **Anatomico.** Fino a 2,2 mL/kg di peso predetto per respiro, secondo la convenzione già presente nel codice. A 174 cm nel profilo maschile sono 153,2 mL.
3. **Strumentale.** Si sottrae al volume rimanente il contributo effettivo della maschera, nullo in respiro libero. Il valore interno nivMaskMl è limitato per prudenza numerica a 0–150 mL. Il limite è tecnico.
4. **Alveolare.** La quota lVd si applica al volume distale residuo. Quanto rimane determina la ventilazione alveolare efficace. Ogni contributo è limitato dal volume disponibile per quel respiro. Il calcolo separa cicli spontanei e obbligatori prima di sommarli in NIV-ST.

Esempio a 120 minuti, lVd 45%, maschera 30 mL. Su 9,794 L/min inspirati stimati, 3,371 sono anatomici, 0,660 strumentali, 2,593 alveolari inefficaci e 3,169 efficaci. La differenza di 0,001 deriva dagli arrotondamenti. Il campo storico deadSpace resta 1 − VA/VE espirata. Nessuno dei due calcoli equivale a una misura capnografica di Bohr o Enghoff. La PaCO₂ si legge in EGA, senza EtCO₂ in NIV.

## Sensibilità a parità di supporto

Due copie sintetiche con ΔPS 12, PEEP 5 cmH₂O e FiO₂ 0,22. Si conservano le condizioni iniziali della A2.3. La colonna a 120 minuti parte da 9,63 kPa e pH 7,29. Quella a 60 minuti parte da 8,19 kPa e pH 7,31. Sono due pazienti sperimentali distinti.

| lVd | Maschera effettiva mL | PaCO₂ a 120 min kPa | PaCO₂ a 60 min kPa |
|---:|---:|---:|---:|
| 25% | 0 | 6,01 | 5,75 |
| 25% | 30 | 6,32 | 6,15 |
| 25% | 60 | 6,64 | 6,51 |
| 45% | 0 | 7,06 | 6,96 |
| 45% | 30 | 7,56 | 7,47 |
| 45% | 40 | 7,82 | 8,05 |
| 45% | 45 | 7,99 | 8,46 |
| 45% | 50 | 8,64 | 8,95 |
| 45% | 60 | 10,20 | 10,21 |
| Riferimento pubblicato | — | 8,36 | 6,79 |

Con lVd 45%, passando da 30 a 50 mL lo scarto assoluto del primo caso scende da 0,80 a 0,28 kPa. Nel secondo sale da 0,68 a 2,16 kPa. A 60 mL nel primo caso la FR passa da 22 a 33/min rispetto a 30 mL e la VA efficace scende da 3,17 a 2,38 L/min. Questa forte amplificazione richiede una verifica della risposta del drive e del volume corrente alle alte frequenze prima di cambiare le impostazioni. Il punto di transizione non è una soglia clinica.

## Evidenza e limiti

- [Physiology, Lung Dead Space](https://www.ncbi.nlm.nih.gov/books/NBK482501/) distingue spazio morto anatomico e alveolare. Il coefficiente anatomico adottato resta un’approssimazione individuale.
- [Signori et al., Respiratory Care](https://doi.org/10.4187/respcare.06269) e [Influence of leaks and mask design on CO₂ clearance](https://pmc.ncbi.nlm.nih.gov/articles/PMC13504840/) motivano la separazione della maschera. Disegno, flusso e perdite influenzano la reinalazione. I valori della griglia sono ipotesi di sensibilità, indipendenti dal volume geometrico e dagli indici di reinalazione misurati al banco. Il simulatore non ricostruisce il flusso attraverso le valvole né il lavaggio della maschera.
- [Cortegiani et al., tabella 3](https://doi.org/10.1186/s13054-020-03409-0) e [Shaheen et al., tabella 14](https://doi.org/10.4103/ejb.ejb_112_17) forniscono rispettivamente la media a due ore tra chi completa la NIV e la media a un’ora nel sottogruppo con successo. Non misurano i parametri necessari per distinguere le tre componenti nel singolo soggetto. Taratura clinica ancora aperta.

## Riproduzione con Node 24

```sh
node scripts/a2-dead-space.mjs
node scripts/a2-copd.mjs
node --test tests/a2-dead-space.test.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

Le tabelle A2.3 sono identiche prima e dopo la modifica. Superati 400 test e 5 integrazioni. Saltate 5 verifiche storiche per archivi assenti. Nessuna prova grafica o pubblicazione. Solo simulazione didattica.
