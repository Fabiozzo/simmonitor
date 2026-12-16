# A2.4d · Congestione emodinamica e liquido polmonare residuo

Prima tranche sperimentale. Il modello precedente collegava compliance e shunt al solo indice rapido di congestione. Questo confonde riduzione della pressione idrostatica con riassorbimento del liquido già presente.

## Meccanismo

- Il circuito precedente di congestione, tono vascolare, postcarico, redistribuzione e bilancio renale resta invariato.
- Un indice adimensionale `edemaFluid` segue lo stesso carico di formazione; la riduzione ha una costante di tempo nominale di 14 400 s. A carico nullo equivale a una riduzione di circa il 22% in un'ora.
- Il 35% della differenza positiva fra indice lento e indice rapido contribuisce alla penalità respiratoria preesistente di compliance e shunt. Non viene contato come volume circolante e non modifica direttamente i gas ematici o i vitali.
- Il reclutamento da pressione segue il modello precedente. Il nuovo indice non è una misura di EVLW, né una quantità conservata di liquido. Nei salvataggi precedenti parte dal valore di congestione già presente; nessuna migrazione obbligatoria.
- L'aggiunta non modifica direttamente il rapporto V/Q né i coefficienti del reclutamento. Questi restano da verificare separatamente.

## Riferimenti

- [Ware e Matthay, clearance del liquido alveolare nell'edema idrostatico](https://pubmed.ncbi.nlm.nih.gov/10517756/): clearance misurata variabile; nei pazienti con clearance massimale, media 25 ± 12%/h. Non giustifica una costante universale o la frazione 35%.
- [Resolution of Pulmonary Edema: Thirty Years of Progress](https://pmc.ncbi.nlm.nih.gov/articles/PMC4098087/): distingue il riassorbimento dalla formazione persistente.
- [ESC 2021](https://doi.org/10.1093/eurheartj/ehab368): distingue accumulo di volume e redistribuzione polmonare nei fenotipi di scompenso.
- [Noninvasive respiratory support in the emergency department](https://pmc.ncbi.nlm.nih.gov/articles/PMC10920951/): la PEEP non elimina direttamente tutto il liquido alveolare.

## Verifica

`node scripts/a2-scape-ventilation.mjs --json` registra anche indice residuo, compliance, shunt e lowVq nelle 192 osservazioni. `node --test tests/a2-edema.test.mjs tests/left-heart.test.mjs` controlla separazione dei meccanismi, regressioni e serializzazione. Il workflow fisiologico ripete l'intera suite. Esito quantitativo e taratura dei coefficienti da verificare sui risultati della CI; nessuna validazione clinica o autorizzazione al rilascio implicita.
