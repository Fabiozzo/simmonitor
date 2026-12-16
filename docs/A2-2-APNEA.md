# A2.2 · Apnea e ripresa della ventilazione

> Nota del 16 dicembre 2026. I valori seguenti documentano la versione precedente. Vedi [A2.2b](A2-2B-TARATURA.md) per la nuova cinetica della CO₂ e il confronto a parità di riserve polmonari.

**Correzione tecnica verificata. Taratura dopo preossigenazione ancora aperta.** Il caso di prova è l'[adulto B](A2-1C-RISPOSTE.md) con variabilità disattivata per il confronto principale. Le prove di ripresa includono anche la variabilità attiva. Tempi e impostazioni servono solo a riprodurre il simulatore didattico. Non costituiscono tempi di sicurezza per una persona.

## Avvio e comandi

- In uno scenario con FR 14 e drive esplicitamente zero, senza ventilatore, il motore ripartiva a 14 atti/min. Adesso rispetta lo zero anche dopo il riavvio. Un drive assente continua a ereditare la FR.
- In sessione libera un comando esplicito della regia prima dell'avvio viene conservato dal server. Un vecchio stato completo con drive predefinito zero e FR positiva mantiene il comportamento precedente. L'intenzione non si può ricostruire dai soli dati di quel salvataggio.
- Lo stimolo doloroso simulato non annulla il comando esplicito di arresto del respiro spontaneo. La ventilazione assistita resta disponibile. Il campione iniziale viene conservato fino al primo passo del motore. La modifica non interviene sulle equazioni dei gas.
- Per verificare in regia, avviare l'adulto sano, interrompere il respiro spontaneo, osservare l'assenza di atti, prelevare una EGA e ripristinare il respiro. Confrontare con un secondo esercizio usando il supporto ventilatorio. Durante l'apnea EtCO₂ zero nel motore indica assenza di espirazione misurabile. La PaCO₂ rimane disponibile nell'EGA.

## Prova principale in aria ambiente

Dopo 180 secondi di stabilizzazione, 75 secondi senza drive, poi ripresa spontanea in aria ambiente. Pressioni in kPa. Il tempo decorre dal comando di apnea. Il campione a 75 secondi precede la ripresa.

| Secondi | FR | SpO₂ % | PaO₂ | PaCO₂ | pH |
|---:|---:|---:|---:|---:|---:|
|0|14|97|11,81|5,21|7,406|
|30|0|96|10,48|5,87|7,365|
|60|0|89|7,60|6,18|7,347|
|75|0|83|6,27|6,31|7,340|
|76|14|82|6,20|6,27|7,342|
|90|14|83|6,28|5,94|7,361|
|135|14|91|8,29|5,73|7,373|
|375|14|97|11,78|5,57|7,383|

La SaO₂ interna raggiunge il minimo di 81,3% a 80,5 secondi. Il ritorno del flusso precede il recupero delle riserve. La vecchia osservazione di PaCO₂ a 107 mmHg e saturazione al 15% dopo 75 secondi non si riproduce in questo profilo. Non è un confronto a condizioni identiche con la versione storica.

La PaCO₂ sale di circa 0,97 kPa nel primo minuto. [Stock e colleghi](https://pubmed.ncbi.nlm.nih.gov/2516732/) descrivono circa 1,60 kPa nel primo minuto e 0,45 kPa/min in seguito in pazienti anestetizzati con ostruzione. L'incremento iniziale simulato è inferiore anche nella prova ostruita. Il modello separa le riserve tissutali e arteriose. L'ingresso passivo di O₂ non elimina CO₂.

## Confronti a parità di tempo

A 75 secondi, con FiO₂ 1 durante la sola apnea, SpO₂ 96% a vie pervie e 76% con ostruzione completa. La PaCO₂ raggiunge 6,31 kPa in entrambi. Dopo cinque minuti di ripresa, le prove separate con ventilazione manuale simulata e controllata raggiungono rispettivamente SpO₂ 96% e 97%, PaCO₂ 5,94 e 5,74 kPa. Frequenze e volumi differiscono, perciò le prove non misurano la superiorità di una modalità.

## Sensibilità alla riserva di ossigeno

FiO₂ iniziale diversa per tre minuti. All'inizio dell'apnea la fonte torna all'aria ambiente. Primo campione con SpO₂ arrotondata ≤ 90%. Il riferimento di [Tanoubi, Drolet e Donati](https://doi.org/10.1007/s12630-009-9084-z) indica tempi orientativi in adulti sani con protocolli differenti.

| FiO₂ iniziale | Vie pervie | Ostruzione completa | Riferimento orientativo |
|---|---:|---:|---:|
|0,21|56,5 s|48,5 s|60 s|
|0,60|307 s|252 s|210 s|
|0,80|434 s|355 s|300 s|
|1,00|561,5 s|458 s|414 s|

La differenza dopo FiO₂ 1 raggiunge 147,5 secondi a vie pervie. Il modello attribuisce circa 427 mL STPD di O₂ all'ingresso passivo in aria ambiente fino alla soglia. L'ostruzione azzera il contributo e anticipa la soglia di 103,5 secondi. Rimane uno scarto di 44 secondi. L'ostruzione è una prova di sensibilità, non un sostituto della condizione clinica di riferimento.

**Priorità successiva.** Confrontare a parità di protocollo capacità funzionale residua, denitrogenazione, consumo, pervietà e incremento della PaCO₂. Evitare di forzare la soglia con un timer o con un coefficiente ricavato da un solo confronto.

## Riproduzione

- [Misure](../scripts/a2-apnea.mjs) con `node scripts/a2-apnea.mjs`.
- [Regressioni](../tests/a2-apnea.test.mjs) con `node --test tests/a2-apnea.test.mjs`. Tre difetti riprodotti prima della correzione. Le prove controllano anche la continuità delle riserve, la ripresa da JSON durante apnea e recupero, e l'assenza di eliminazione di CO₂ senza ventilazione.
- `node --test tests/*.test.mjs` e `node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs` in Bash. Prova WebSocket da seed con zero storico a comando esplicito, attivazione e primo passo. Cinque prove storiche richiedono archivi non disponibili. Nessuna prova grafica, nessun deploy.
