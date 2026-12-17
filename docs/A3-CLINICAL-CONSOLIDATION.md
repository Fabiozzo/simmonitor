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
- Cortegiani et al. 2020, PMID 33317579, tabella 3, NIV per protocollo: PaCO2 72,2 → 62,7 mmHg in 2 h. Riferimenti Shaheen successo/insuccesso ripresi da A2.3f (DOI 10.4103/ejb.ejb_112_17, tabella 14; da ricontrollare sul testo originale prima di accettazione clinica). Griglia di tre dead space per ciascun riferimento, senza selezionare ex post il caso migliore. Impostazioni uniformi approssimano, non replicano, i protocolli.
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
