# SIMTACT Medical · Visione verso la 3.0

*Train together. Act as one.*  
**Simulate the patient, not the monitor.**

12 dicembre 2026 · Obiettivo di prodotto per la simulazione didattica. I comportamenti qui descritti sono requisiti da dimostrare. Per lo stato delle prove vedere il [piano di audit](TECHNICAL_AUDIT_PLAN.md).

## La prova dei cinque minuti

Un formatore apre il caso dinamico di BPCO riacutizzata e consegna il ventilatore ai partecipanti. Per cinque minuti simulati osserva il team senza toccare la regia. A parità di stato iniziale e seme ripete il caso cambiando un solo intervento. In debriefing può ricostruire cosa ha fatto il team, cosa ha ricevuto il paziente e cosa hanno mostrato gli strumenti. Una risposta piccola o assente deve essere spiegabile. Il formatore può sempre sospendere o correggere la simulazione.

## Cosa deve essere condiviso

Una sessione mantiene un paziente, un tempo simulato e un ordine delle modifiche accettate. Il ventilatore propone impostazioni, il modello calcola la risposta, i sensori producono misure e gli schermi le rappresentano. L'anteprima in regia è una proiezione. Va distinta dalla conferma di ciò che il dispositivo ha effettivamente ricevuto.

| Azione | Regola di prodotto |
|---|---|
| Nuovo caso | Sostituire il profilo del paziente ed eliminare i residui del precedente. Esplicitare se il caso prescrive anche impostazioni iniziali del ventilatore. |
| Ventilatore già acceso | In assenza di prescrizioni mantenere le impostazioni accettate e ricalcolare le misure sul nuovo paziente. Il cambio di patologia da solo non gira le manopole. |
| Riconnessione | Recuperare la revisione corrente. Un messaggio vecchio non ripristina il paziente precedente. |
| Modifica manuale | Mostrare cosa controlla il formatore, quali effetti sono sospesi e come tornare alla dinamica. Distinguere un valore imposto sul display da un cambiamento del paziente. |
| Pausa e ripresa | Congelare tempo e processi fisiologici. Riprendere senza recuperare il tempo reale trascorso in pausa. |

## Tre esperienze da preservare

- **Manuale o a copione.** Il formatore stabilisce l'evoluzione. I casi storici restano riproducibili. Il titolo di un caso non attiva automaticamente una patologia.
- **Dinamica.** Il paziente evolve a partire dal profilo esplicito, dalle riserve e dagli interventi. Prima dell'avvio è visibile se il ventilatore agisce sul paziente.
- **Ibrida.** Il formatore può assumere il controllo selettivo. La priorità manuale è visibile e reversibile, con rientro verificato sul singolo parametro.

## Variabilità e leggibilità

La variazione del battito, il ciclo respiratorio e le dinamiche lente nascono nel paziente. Il sensore può introdurre ritardo, mediazione e artefatti separati. La pressione invasiva segue il battito, il bracciale conserva l'ultima misura con orario. Due schermi con la stessa sorgente e lo stesso filtro devono concordare allo stesso istante simulato. Il seme e la fase degli oscillatori fanno parte dello stato ripristinabile.

L'interfaccia standard offre preset, stato del collegamento e comandi essenziali. I coefficienti rimangono fuori dal flusso ordinario. Conservare accessibilità, touch e IT/DE/FR/EN.

## Responsabilità e limiti

Il responsabile di prodotto approva gli obiettivi didattici. Un revisore clinico valuta traiettorie e limiti, un tecnico indipendente verifica manutenzione e recupero. Le prove devono poter essere ripetute senza le chat di sviluppo. Solo casi fittizi. LIVE, assistenza a pazienti reali e XR rimangono fuori dal perimetro. [Percorso verso la 3.0](MASTER_ROADMAP.md).
