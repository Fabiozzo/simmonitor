# SIMTACT Medical 2.26-dev · Percorsi della regia

## Creare e condurre il primo caso

1. In **Casi**, crea un caso e scegli **Dinamica** o **Ibrida**. Indica patologia, gravità e andamento stabilizzato o progressivo. Il riepilogo aggiornato mostra la configurazione essenziale. Puoi cominciare duplicando un esempio per ottenere fasi e obiettivi già pronti.
2. Scrivi l'ingresso e aggiungi una fase di rivalutazione. Per esercitarti sul controllo emorragico, usa un caso ibrido con emorragia progressiva e associa **Controlla il sanguinamento** alla seconda fase. Salva il caso. Le condizioni iniziali già proposte bastano per questo percorso.
3. Avvia il caso dalla libreria. In **Live** tieni in vista anteprima del monitor, vitali e controllo della fase. Apri **Terapie** per registrare il supporto previsto dall'esercitazione. Apri i controlli respiratori o la rianimazione quando servono.
4. Avanza alla seconda fase per applicare l'azione prevista. In **Esami**, scegli un reperto associato oppure esegui un prelievo. Il referto generato resta legato al momento del prelievo. Dopo il tempo di preparazione simulato, scegli modello e destinatario e pubblica il risultato.
5. Concludi il caso per tornare alla sessione libera. Per rieseguire la stessa prova dalle condizioni iniziali, usa il riavvio del caso.

Se l'editor segnala un ingresso non rappresentabile, torna ai vitali iniziali, controlla FC e rapporto fra pressione sistolica e diastolica e usa un ingresso adulto sinusale compatibile. Le impostazioni avanzate permettono di salvare una compromissione preesistente con lattato, bicarbonato, PaCO₂ ed emoglobina. La durata pregressa imposta la storia del substrato. I risultati metabolici preesistenti vanno inseriti negli appositi campi. [Autorità e compatibilità](SCENARIO-ENGINE.md)

## Durante l'esercitazione

| Operazione | Effetto osservabile |
| --- | --- |
| Avanza fase | Presenta note e reperti della nuova fase. In un caso ibrido può applicare l'azione prevista. |
| Ripeti fase | Ripresenta il contesto e può richiedere una NIBP. L'azione già eseguita resta acquisita. |
| Pausa | Ferma il tempo simulato e mantiene lo stato raggiunto. |
| Riprendi | Continua dallo stato raggiunto e riacquisisce il clock quando la regia proprietaria si è scollegata. |
| Manuale | Cede il clock e consente di impostare i vitali. La ripresa riattiva il modello quando l'ingresso è rappresentabile. |
| Imposta vitali temporanei | In una fase ibrida, mostra i valori prescritti per la durata impostata. La fisiologia sottostante continua. |
| Riavvia | Ricarica l'ingresso predisposto e crea un nuovo svolgimento. Le terapie iniziali ripartono dal tempo zero. |

Con due regie, entrambe possono seguire lo scenario. Se una regia ha già avanzato o cambiato il controllo, il comando basato su una revisione precedente viene rifiutato. La seconda regia vede la revisione corrente e può scegliere il prossimo comando. [Motore degli scenari](SCENARIO-ENGINE.md)

## Sei esempi sintetici

Le condizioni e gli interventi qui descritti appartengono alle esercitazioni del simulatore. Ogni esempio si può duplicare e modificare.

| Esempio | Obiettivo didattico | Scenario iniziale | Interventi ed esito atteso del modello |
| --- | --- | --- | --- |
| Shock emorragico progressivo | Seguire perdita, pressione e perfusione. | Emorragia moderata progressiva da 8 min, riserva 75%, Hb 12,8 g/dL e lattato 2,4 mmol/L. | Il supporto può sostenere la pressione mentre la perdita continua. La seconda fase controlla la fonte e conserva la perdita accumulata. |
| Shock distributivo a fenotipo settico | Distinguere PAM e perfusione tissutale. | Profilo moderato progressivo da 18 min, riserva 85%, temperatura 38,4 °C e lattato 3,2 mmol/L. | Confrontare perfusione ed EGA durante il supporto. La risposta pressoria può coesistere con un difetto microcircolatorio. |
| Shock cardiogeno sinistro | Collegare contrattilità, congestione e supporto. | Profilo severo stabilizzato, riserva 50%, SpO₂ iniziale 92% e lattato 2,9 mmol/L. | Osservare la risposta di portata ed EGA durante il supporto inotropo e respiratorio. Lo shunt contribuisce all'ossigenazione. |
| Insufficienza ventricolare destra | Riconoscere il flusso anterogrado ridotto. | Profilo severo stabilizzato, riserva 60%, SpO₂ iniziale 96% e lattato 2,6 mmol/L. | Confrontare pressione e perfusione variando il supporto e il carico respiratorio. La risposta dipende da riempimento e carico polmonare. |
| Embolia polmonare | Distinguere ostruzione vascolare e spazio morto. | Profilo moderato stabilizzato, riserva 75%, PaCO₂ iniziale 34 mmHg ed EtCO₂ iniziale 27 mmHg. | La seconda fase lascia il 25% della causa iniziale. Seguire flusso, capnografia ed EGA nella rivalutazione. |
| Pneumotorace iperteso | Collegare pressione pleurica, compliance e ritorno venoso. | Profilo severo progressivo da 3 min, riserva 65%, SpO₂ iniziale 90%. | La seconda fase rimuove la causa. Il modello riduce il carico pleurico e consente il recupero di compliance e portata. |

## Prova con formatori

Una prova su smartphone dovrebbe osservare se un formatore riesce a creare, salvare e condurre il primo caso usando i soli controlli principali. Restano da osservare chiarezza della distinzione tra pausa e controllo manuale, azioni di fase applicate in presenza di due regie, riconoscibilità del destinatario dei referti e usabilità con dispositivi touch reali. I sei esempi offrono un punto di partenza per la revisione didattica e fisiologica. [Modelli e coefficienti](DISEASE-MODELS.md)
