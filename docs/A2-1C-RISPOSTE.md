# A2.1c · Risposte dell’adulto sano B

**Ambito sperimentale.** Dal caso [Adulto sano a riposo](A2-1B-EQUILIBRIO.md) e dalle sue copie, la variabilità respiratoria agisce sulla portata e l'espansione vascolare può aumentare la diuresi. I due meccanismi si disattivano in presenza di patologia attiva o rianimazione. Il passaggio di fase conserva farmaci, volumi, raccolta e riserve già raggiunti. Alla rimozione della patologia i meccanismi tornano disponibili. Gli altri profili iniziali mantengono il modello precedente.

## Circolo e respiro

Con la variabilità attiva in ritmo sinusale e respiro spontaneo, lo stesso segnale respiratorio modula la frequenza e la gittata sistolica in direzione opposta. La frequenza entra nel calcolo del riempimento diastolico. Il fattore transitorio della gittata si applica solo al passo corrente. La pressione risultante entra nel baroriflesso e la portata determina il trasporto di ossigeno. La proiezione sul monitor aggiunge zero ai tre vitali già calcolati. L'override dell'istruttore rimane separato. In NIV, ventilazione controllata e manuale resta il comportamento precedente.

Il [lavoro di Elstad e colleghi](https://pubmed.ncbi.nlm.nih.gov/25381630/) motiva il confronto tra frequenza, pressione e gittata durante il respiro. Il modello usa una componente sinusale di ampiezza massima 3,2 battiti/min, una modulazione diretta fino al 3% della gittata e le componenti lente e battito per battito preesistenti. Le ampiezze sono ipotesi didattiche. Il campionamento ogni 0,5 secondi non permette di validare una traccia ECG o l'analisi spettrale della variabilità.

| Grandezza | Estremi nei 60 min | Media 5–10 min | Media 55–60 min |
|---|---:|---:|---:|
| FC, battiti/min | 71–80 | 75,00 | 75,10 |
| PAS, mmHg | 115–119 | 117,20 | 117,02 |
| PAD, mmHg | 73–77 | 74,82 | 74,80 |
| PAM ricavata dai valori arrotondati, mmHg | 87,33–90,67 | 88,94 | 88,87 |
| Portata, L/min | 5,106–5,352 | 5,243 | 5,232 |
| PaO₂, kPa | 11,747–11,840 | 11,792 | 11,804 |
| PaCO₂, kPa | 5,191–5,242 | 5,212 | 5,221 |

Controllo con variabilità disattivata sullo stesso caso per un'ora. FC 75, PA 117/75, portata da 5,250 a 5,234 L/min. SpO₂ arrotondata al 97% in entrambe le prove. Le oscillazioni pressorie sono più contenute rispetto alla precedente modulazione del display.

## Rene e bilancio

Il modello usa come punto di partenza la costante di eliminazione di 0,022 al minuto descritta per volontari sani svegli con Ringer da [Hahn](https://doi.org/10.1111/aas.13740). Si tratta di un adattamento a cristalloidi generici. Il simulatore non distingue le soluzioni, lo stato di idratazione precedente o le risposte ormonali.

Nel [calcolo renale](../src/session-renal.js) conta l'espansione vascolare positiva, limitata al saldo positivo dall'attivazione del modello. Il contributo all'obiettivo orario equivale a 60 × 0,022 × espansione in mL, con un tetto illustrativo di 15 mL/kg/h prima dei fattori di filtrazione e perfusione. Il ritardo di 75 secondi e la sottrazione delle urine dal compartimento vascolare erano già presenti. La diuresi cala progressivamente dopo lo stop perché il liquido residuo continua a redistribuirsi. In assenza di flusso il modello arresta la produzione.

**Urine cumulative in mL a 60 minuti.** Nove prove con variabilità attiva e infusione sintetica dal minuto 5 al minuto 10.

| Riserva del simulatore | Nessun carico | 250 mL | 500 mL |
|---|---:|---:|---:|
| 100% | 61,69 | 131,51 | 215,57 |
| 25% | 15,42 | 40,24 | 66,10 |
| 0% | 0 | 0 | 0 |

Con 500 mL e riserva piena, i 215,57 mL comprendono la diuresi di base. La differenza dal controllo è 153,88 mL. Restano 54,23 mL vascolari e 230,19 mL interstiziali rispetto al tempo zero. La velocità istantanea scende da 475,92 mL/h al minuto 10 a 135,56 al minuto 60. Non usare questi risultati per prevedere la diuresi di una persona o guidare terapie. Restano da confrontare le curve con misure indipendenti prima di estendere il modello ai casi patologici.

## Riproduzione

- `node scripts/a2-resting-response.mjs` per le misure con e senza variabilità e le nove prove di carico.
- `node --test tests/a2-resting-response.test.mjs` per i quattro test nuovi. Confronto della stessa proiezione a segnale acceso e rimosso, controllo del baroriflesso, passaggio a NIV, bilanci, ripristino JSON al minuto 30, flusso nullo, cambio di patologia e riserva renale.
- `node --test tests/*.test.mjs` con Node 24.24.0, 380 superati.
- `node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs` in Bash, cinque integrazioni superate e cinque prove storiche saltate per archivi mancanti. Nessuna prova grafica o su dispositivi fisici. Nessun deploy.
