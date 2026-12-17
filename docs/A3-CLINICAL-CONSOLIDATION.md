# A3 · Consolidamento clinico e release candidate

Baseline immutata A2.8: commit d2ecdef, CI 49996290765 SUCCESS, 464/464 unitari, 5 integrazioni eseguite con successo, 5 verifiche storiche non eseguite per archivi assenti, 1092 rilevazioni. Nessun coefficiente del motore di produzione viene ritarato in A3 senza evidenza. Nessuna nuova patologia.

## A3.1 — Registro
`scripts/a3-parameters.mjs`: catalogo iniziale di 13 coefficienti ad alta priorità, con unità, valore nominale, file e ancoraggio univoco, intervallo esplorativo, classificazione e riferimento. La verifica fallisce se il codice si discosta dall'ancoraggio. Non è ancora un inventario esaustivo di tutti i literal, né sposta le costanti a runtime (evita di cambiare ordine di caricamento o compatibilità). Le fonti motivano i meccanismi, non validano i guadagni illustrativi. Gli intervalli ±20% sono ipotesi di sensibilità, non intervalli clinici.

## A3.2 — Sensibilità
`scripts/a3-sensitivity.mjs`: 8 parametri con perturbazione singola bassa/alta in una copia temporanea isolata dei sorgenti. Nuovo processo Node per ogni variante. Riferimento nominale per ciascun fixture; differenza degli endpoint a 30 minuti, nessuna ricerca del risultato clinico desiderato e nessuna modifica al working tree. I 5 coefficienti non sottoposti a perturbazione sono esplicitamente registrati senza fixture. Analisi locale OAT, non identificabilità globale, correlazioni o distribuzione probabilistica.

## A3.3 — Coorti sintetiche
`scripts/a3-clinical.mjs`: griglie deterministiche di severità, riserva compensatoria emorragica, riserva renale cardiogena, fenotipo settico, dead space e gas iniziali BPCO. 93 endpoint a 15 minuti; casi appaiati per confronto tra interventi; 9 emorragie, 9 sepsi, 6 ostruttivi, 6 cardiogeni e 9 BPCO (39 configurazioni di partenza). Non una coorte clinica campionata e non prevalenze/risultati individuali. La sensibilità e i riferimenti utilizzano ulteriori fixture separati.

## A3.4 — Riferimenti quantitativi
- 3CPO, Gray et al. 2008, PMID 18614781: vantaggio a 1 h della NIV combinata rispetto all'ossigeno: PaCO2 0,70 kPa (IC95 0,4–0,9), pH 0,03 (0,02–0,04), FC 4/min (1–6). Confronto nominale e griglia di 6 casi appaiati con PaCO2 e pH iniziali variati. Media aritmetica dei bracci CPAP/bilevel, non analisi statistica del trial. L'IC pubblicato è dell'effetto medio clinico, non un intervallo per singolo paziente simulato. Il modello non viene ritarato usando questo confronto.
- Edmark et al. 2003, PMID 12502975: tempi a SpO2 90% 213±69, 303±59, 411±84 s. Riutilizza le condizioni aggregate della A2.2b; è una verifica di riferimento già usato, non validazione esterna indipendente.
- Cortegiani et al. 2020, PMID 33317579, tabella 3, NIV per protocollo: PaCO2 72,2 → 62,7 mmHg in 2 h. Riferimenti Shaheen successo/insuccesso ripresi da A2.3f (DOI 10.4103/ejb.ejb_112_17, tabella 14, ricontrollata nel PDF originale, p. 335; gruppi NIV n=19 successo, n=6 insuccesso). Griglia di tre dead space per ciascun riferimento, senza selezionare ex post il caso migliore. Impostazioni uniformi approssimano, non replicano, i protocolli.
- Shock: Convertino PMID 33577122 (variabilità della riserva), Chadda PMID 12441754 (lavoro respiratorio), Ince et al. PMID 27931655 (coerenza macro/micro): riferimenti qualitativi, non soglie numeriche di validazione. Non sono disponibili serie individuali per taratura quantitativa indipendente dello shock.

Il report espone tutti gli scarti. Nessun confronto è una prova di validità clinica; eventuali discrepanze non sono nascoste da clamp o dalla scelta retrospettiva di casi.

## A3.5 — Stabilità
Cinque replay di 20 min (sano, BPCO, SCAPE, sepsi e misto), snapshot JSON dopo 10 min, confronto integrale dello stato finale, finitezza degli endpoint e vincolo VO2≤DO2. Misure CPU per passo e dimensione snapshot, non latenza di rete o prestazione Cloudflare reale. Conservare i risultati di CI. Test dei bilanci precedenti restano obbligatori. Aggiunta verifica isolata di convergenza dei core metabolico e circolatorio a 0,5/0,25/0,125 s, due livelli di perfusione; il motore di sessione conserva il passo fisso. Non è uno stress test di concorrenza.

## A3.6 — Collaudo
Workflow separato `a3-release-candidate.yml`: build Worker DEV in dry run, Chromium reale e Worker locale isolato, viewport 360/768/1440, Regia, monitor ICU, T1 ed EM7, ricezione WebSocket, propagazione di una modifica FC manuale a tutti e tre i dispositivi e riconnessione monitor. Runner Ubuntu 24.04 esplicito per compatibilità con Chromium/Playwright. Screenshot e report archiviati. Non verifica automaticamente la correttezza visiva delle onde, tutti i comandi clinici o un formatore umano. Le regressioni WebSocket esistenti continuano nel workflow fisiologico. Collaudo hardware, test osservato con formatore e revisione grafica manuale restano gate aperti.

## A3.7 — Release gate
Nessun deployment automatico. Il candidato è costruito esclusivamente con wrangler.dev.jsonc e --dry-run. Pubblicazione DEV solo dopo CI verde, controllo diff e credenziali autorizzate, e valutazione delle discrepanze cliniche. Non cambiare APP_VERSION/APP_DATE fino a una release effettiva. Nessun merge a main, nessun ambiente PROD. La release consolidata non è dichiarata pronta finché non sono verificati esiti e blocchi. La fase A3 rimane aperta per calibrazione indipendente e collaudo reale; questo documento definisce la prima tornata riproducibile.

### Correzioni dell'infrastruttura di prova
La prima sensibilità falliva per un ancoraggio con due occorrenze di 0,45; ristretto al solo coefficiente infiammatorio. La prima build DEV dry-run è riuscita, ma Playwright 1.58.2 non supportava il nuovo runner Ubuntu 26.04; fissato Ubuntu 24.04. Nessuna di queste modifiche cambia la fisiologia.

## Esiti verificati — 17 dicembre 2026

Candidato tecnico **0d2c024d8bf8ead5ba2ed627ac4ef28dcbf7c78c**:
- [Regressione fisiologica 50006620959](https://github.com/Fabiozzo/simmonitor/actions/runs/50006620959): SUCCESS, 466/466 test unitari, 5/5 integrazioni eseguite; 5 storiche saltate per archivi non disponibili. 1092 osservazioni A2, 93 nuovi endpoint di coorte, 33 prove di riferimento, 5 replay di 20 minuti, 6 confronti di convergenza, 8 analisi OAT (16 varianti più 6 nominali distinti).
- [Browser e build DEV 50006620747](https://github.com/Fabiozzo/simmonitor/actions/runs/50006620747): SUCCESS. Chromium reale su Worker locale, 3 viewport × 4 ruoli, ricezione dei messaggi di stato, FC impostata in Regia propagata ai tre dispositivi, riconnessione ICU. Artefatto con 12 screenshot, report e bundle dry-run: [17093417411](https://github.com/Fabiozzo/simmonitor/actions/runs/50006620747/artifacts/17093417411). Bundle 539,79 KiB (gzip 133,91 KiB). Nessuna pubblicazione remota.
- [Prima CI A3 verde 50006284433](https://github.com/Fabiozzo/simmonitor/actions/runs/50006284433): conferma dei confronti clinici e sensibilità prima dell'aggiunta della convergenza; la successiva CI mantiene stessi meccanismi.

### Sensibilità locale
Differenza valore alto meno basso (±20% attorno al nominale), a 30 minuti, un solo parametro modificato.

| Coefficiente | Endpoint maggiormente informativo | Differenza |
|---|---|---:|
| Capacità muscolare BPCO | PaCO2 | −2,084 kPa |
| Capacità muscolare cardiogena | PaCO2 | +0,015 kPa |
| Costante clearance edema | PaO2 | −0,212 kPa |
| Deficit low V/Q embolico | PaO2 | −1,260 kPa |
| Refill emorragico | PAM | +2,333 mmHg |
| Penalità microcircolatoria settica | VO2 / lattato | −57,593 mL/min / +1,305 mmol/L |
| Leak settico | CO / DO2 | −0,227 L/min / −39,341 mL/min |
| Tempo riserva condivisa mista | Endpoint campionati | invariati nel fixture |

L'assenza di variazione negli endpoint non dimostra che il parametro sia irrilevante: la funzione min della riserva può mascherarne l'effetto e non si è campionata direttamente la riserva. Le variazioni non sono misure di incertezza clinica.

### Confronti quantitativi (nessuna ritaratura)
**Edmark**: 60/80/100% O2, 242/314/403,5 s simulati contro 213/303/411 s medi osservati; scarti +29/+11/−7,5 s, tutti entro una DS descrittiva. Riferimento già usato in A2.2b; non test indipendente.

**3CPO**: media di sei casi sintetici appaiati e condizioni nominali identiche ai precedenti banchi (ossigeno e NIV FiO2 40%; CPAP 8 e bilevel 8+8).

| Beneficio a 1 ora | Studio: media (IC95%) | SIMTACT media (min–max griglia) |
|---|---|---|
| PaCO2 (kPa) | 0,70 (0,40–0,90) | 0,407 (0,374–0,438) |
| pH | 0,030 (0,020–0,040) | 0,0252 (0,0235–0,0265) |
| FC (/min) | 4 (1–6) | 1 (1–1) |

Caso nominale: PaCO2 ossigeno 5,961, CPAP 6,150, bilevel 4,969 kPa. Il beneficio aggregato maschera una modesta penalità CPAP. L'IC del trial non è un criterio per la validazione della distribuzione simulata.

**BPCO**: per i tre livelli di spazio morto 35/45/50%, PaCO2 finale simulata (kPa):
- Cortegiani NIV per protocollo a 2 h: 6,81/7,56/8,48 vs 8,36 osservato.
- Shaheen successo a 1 h: 6,71/7,47/8,78 vs 6,79 osservato.
- Shaheen insuccesso a 1 h: 6,90/7,66/8,81 vs 10,27 osservato. pH a lVd 45% = 7,384 vs 7,27 osservato.
Il sottogruppo NIV con insuccesso è piccolo (6 pazienti). Nel trial Shaheen il supporto medio era IPAP 14,2 ed EPAP 6,8 cmH2O; FR iniziale media 35,3 nei successi e 45 negli insuccessi. Il banco uniforme ΔPS 12/PEEP 5 e FR 28 non riproduce tale protocollo; prima di calibrare capacità e fatica occorre allineare questi ingressi e distinguere severità e comorbidità. La differenza non va attribuita unicamente a un coefficiente.

### Numerica e prestazioni
Replay integrale identico 5/5. Nel run 50006284433, 0,072–0,134 ms CPU/step (2400 passi per fixture), snapshot 6271–9126 B. Sano a 20 minuti: PaO2 11,80879 → 11,80652 kPa, PaCO2 5,20921 → 5,20860 kPa; CO 5,25 → 5,24162 L/min. Non è latenza effettiva di un Worker remoto.
Convergenza 0,5 s vs 0,125 s nei due core isolati: massimo scarto assoluto PaCO2 0,00074 kPa, PaO2 0,00226 kPa, pH 0,00005; strokeFactor identico al livello di arrotondamento a cinque decimali dopo 120 s. Non dimostra convergenza globale del sistema accoppiato.

## Decisione e priorità di accettazione

Prima tornata A3 completata tecnicamente, non chiusura clinica definitiva. La build è pronta per una revisione sperimentale; **rilascio remoto non effettuato**. Non è stato verificato l'accesso a Cloudflare, né autorizzato un deployment automatico via CI. Blocchi residui prima di chiamare il prodotto clinicamente consolidato:
1. BPCO: sovrastima del recupero in NIV non riuscita. Allineare protocolli e stratificare riserva/forza/ventilazione prima della calibrazione; non usare il nome del sottogruppo come input fisiologico.
2. Sepsi: elevata sensibilità del limite di estrazione, acquisire riferimenti indipendenti per DO2/VO2, lattato e SvO2 stratificati per flusso; evitare di sommare due penalità non identificabili.
3. Edema: rivedere CPAP e pattern respiratorio, mantenere distinta la portata e non inseguire una media di trial.
4. Collaudo fisico e osservazione istruttore non esperto: Regia/monitor/T1/EM7, quattro lingue, EGA, NIV senza EtCO2, perdita, cambio caso, sospensione/ripresa e riconnessione. Gli screenshot sono da revisionare visivamente; il test automatico non certifica UX.
5. Estendere il registro agli altri coefficienti, coorti e confronto esterno indipendente. Nessun esito clinico individuale o probabilità di successo attribuiti alle simulazioni.

La revisione documentale di chiusura non modifica il candidato eseguibile. Non introdurre nuovi modelli prima di consolidare questi punti.
