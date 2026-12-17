# A2.6a–f · Shock emorragico e ipovolemico

## Scope e compatibilità
Nuovo modello sperimentale `hemorrhageModel:2`, selezionabile nella Regia e nell'editor scenari (quattro lingue). Esempio integrato separato «Emorragia · V2». I casi esistenti e i salvataggi legacy continuano con le equazioni precedenti: nessuna migrazione o ritaratura silenziosa. L'implementazione è dedicata all'emorragia adulta; non introduce un nuovo profilo di disidratazione non emorragica.

## A2.6a – Bilancio ematico
La perdita ematica cumulativa e il volume/massa Hb di riferimento sono frazioni della volemia nominale (70 mL/kg). Bilancio: volume = 1 − perdita + cristalloide trattenuto + refill + volume emoderivati. La massa Hb iniziale vale 1: massa corrente + massa rimossa = 1 + massa Hb somministrata. Il sanguinamento rimuove massa alla concentrazione del compartimento miscelato. Il volume nativo, refill ed emoderivati modificano il driver di volume; i cristalloidi entrano attraverso il supporto già esistente, una sola volta. La proiezione emodinamica conserva i suoi limiti (non è un misuratore di litri). Il tetto legacy di perdita cumulativa 76% non viene esteso: la simulazione non rappresenta una sostituzione multipla dell'intera volemia.

## A2.6b – Compenso
Il baroriflesso rapido rimane invariato. Il nuovo indice reversibile di riserva riduce la capacità di reclutare compenso in funzione del deficit residuo e del rapporto VO2/domanda sistemico; nominalmente 1800 s di esaurimento, recupero 600 s con fonte chiusa e disponibilità adeguata. Non rappresenta una soglia di arresto o la risposta autonomica individuale.

## A2.6c – Refill e fluidi
Il refill endogeno segue il 38% del deficit residuo con costante nominale 1800 s e limite 25% della volemia iniziale. È un trasferimento da un serbatoio interstiziale implicito, non nuova somministrazione o diuresi negativa. Diminuisce se il deficit viene corretto. Per V2 il volume del cristalloide in Hb deriva dallo stesso offset del modello di circolo (PK oppure compartimento renale, se attivo). Il bilancio renale conserva i propri compartimenti, senza aggiungere nuovamente refill o emoderivati. Non è un modello Starling dimensionale o di permeabilità capillare.

## A2.6d – Emoderivati
Azione causale separata dalla farmacologia: `{type:'transfuse',product:'rbc'|'plasma'|'whole-blood',ml,id}`. Miscelazione istantanea del volume completato e della massa Hb; concentrazioni nominali illustrate 20/0/13 g/dL. Non si prescrivono unità, velocità o rapporti clinici. La massa Hb è normalizzata al riferimento dell'istruttore; modificare Hb di riferimento durante una sessione non è una misura di laboratorio e può riscalare il modello. Il plasma è solo un volume senza Hb: nessuna coagulazione, citrato, calcio, temperatura, reazione trasfusionale o compatibilità. Registro limitato a 64 comandi, ID univoci; replay non applicato. I prodotti sono annotati nel registro della patologia e non nel journal PK. Disponibili in Regia e come azioni di fase ibrida; non ancora esportati nel debriefing terapeutico.

## A2.6e – Controllo e risanguinamento
Per V2, il tasso di perdita è modulato da un fattore illustrativo basato sulla PAM precedente (0,35 + 0,65 × PAM/90, limitato a 0,15–1,4), oltre al gate di flusso. Controllo = chiusura della fonte senza azzerare perdita/massa; risanguinamento esplicito della fonte precedente tramite `rebleed`. Un profilo stabilizzato senza tasso di sanguinamento non viene riaperto. Nessuna trombosi, fibrinolisi o emostasi anatomica automatica. I fluidi e gli emoderivati non chiudono la fonte.

## A2.6f – Confronto
Banco 165 rilevazioni (3 gravità × 11 bracci × 5 tempi) su perdita attiva, controllo, cristalloidi, prodotti, risanguinamento, riserva ridotta, scompenso e legacy. Test di massa, continuità metabolica, disponibilità ossigeno, gate no-flow, ripetizione comandi e replay JSON. Azioni sintetiche, non protocolli terapeutici. Gli esiti della CI e il confronto quantitativo vanno registrati prima della chiusura tecnica.

## Riferimenti
- Rossaint et al., 2023, European guideline on major bleeding and coagulopathy following trauma, sixth edition: https://doi.org/10.1186/s13054-023-04327-7 (controllo della fonte, supporto e distinzione emoderivati).
- Clinical review: Hemorrhagic shock: https://pmc.ncbi.nlm.nih.gov/articles/PMC1065003/ (emodiluizione e massa Hb).
- Physiology of Human Hemorrhage and Compensation: https://doi.org/10.1002/j.2040-4603.2021.tb00162.x (riserva e variabilità individuale).
- The physiologic power of fluid circulation and implications for fluid therapy: https://pmc.ncbi.nlm.nih.gov/articles/PMC13274250/ (refill transcapillare).
I riferimenti supportano i meccanismi, non i valori numerici del motore. Non è una validazione clinica o una guida alla gestione di pazienti.
