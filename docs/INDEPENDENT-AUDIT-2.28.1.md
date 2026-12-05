# Risposta alla revisione indipendente 2.28

Revisione originale di `d71eaf2`. Pacchetto ricevuto in `review-test/`, con rapporto, otto script e checksum verificati. Il primo confronto usa `31cd5a2`, candidato 2.28.1 prima dell'intervento. Le modifiche qui descritte sono verificate in locale con dati sintetici.

## Matrice R1–R14

| Rilievo | Stato | Evidenza e residuo |
| --- | --- | --- |
| R1 · Rollback alla 2.15 | Parzialmente risolto | Lo script originale ha confermato anche da 2.28.1 che l'allarme pendente svuota la stanza con la 2.15 originale. Il candidato protetto 2.15.1 conserva il DO recente, blocca l'accesso a quella stanza e consente il roll-forward con stato e storico. Provato con Miniflare durante una sessione. Staging remoto ancora da collaudare. |
| R2 · Clock irregolare | Corretto | I tick validi consumano tutto l'intervallo server prima dei 4 s, in passi fino a 0,5 s. A 4 s scatta la pausa e la ripresa non recupera il tempo della disconnessione. Coperti anche gli intervalli RCP a cavallo dei comandi e i campioni EGA. |
| R3 · Stanza DEV e saturazione | Corretto per il caso riprodotto | Venti posti partecipanti e quattro posti regia conteggiati separatamente. Le connessioni da sole non aprono esercitazioni. In un run il traffico di connessione occupa al massimo 32 righe. Le osservazioni di allarme mantengono posto rispetto alle connessioni e le perdite restano conteggiate. |
| R4 · Capacità debriefing | Corretto | Giornata di 15 prove conservate. Dal dodicesimo run compare l'avviso nella lista. Il sedicesimo è rifiutato con istruzioni di esportazione e rimozione esplicita di un run concluso. Il test esegue entrambe le transizioni. |
| R5 · Esaurimento codici | Parzialmente risolto | Una prenotazione senza stato scade dopo 15 minuti. L'allocatore aggrega IPv6 per /64. Gli ingressi dei dispositivi demo hanno limiti temporanei per prefisso e stanza. Restano possibili abusi distribuiti e saturazione del dominio dei codici. Regole di zona, Turnstile e sei cifre restano decisioni separate. |
| R6 · Doppio intervento | Corretto per il doppio tocco riprodotto | Una scarica identica sulla stessa connessione e sullo stesso run riusa l’ID per 450 ms. Una nuova intenzione dopo la finestra usa un altro ID. Comandi distinti da due regie rimangono distinti. Terapie in attesa bloccano riattivazioni, mostrano esito incerto al nuovo socket e non vengono reinviate. |
| R7 · Errore D1 | Corretto localmente | Una batch raggruppa le sessioni cookie uguali. In caso di errore, socket verificati e non scaduti ricevono fino a 10 s di tolleranza oltre la verifica periodica, con retry ogni 2 s. Rifiuto esplicito o scadenza causano revoca al controllo. Il percorso di upgrade richiede accesso verificato. Il tempo della singola batch va misurato in staging. |
| R8 · D1/R2 e residui DO | Parzialmente risolto | Journal, quota e riconciliazione erano già in 2.28.1. La cancellazione disattiva il tenant, svuota e revoca i DO registrati e può riprendere dopo un errore. Restano da inventariare su uno staging autorizzato le stanze storiche mai riaperte dopo l'introduzione dell'indice. Gli orfani R2 vengono segnalati per riconciliazione e rimangono fuori dalla quota finché non vengono risolti. |
| R9 · Lattato | Confermato; calibrazione rinviata | Riprodotti emorragia, cardiogeno sinistro e cardiogeno destro con gli script originali e una verifica permanente di bilancio. Nessuna modifica dei coefficienti o soglia universale. Vedere l'analisi sotto. |
| R10 · Registro terapie | Corretto per il rifiuto silenzioso | A capacità esaurita il motivo è `capacity`; la regia mostra come procedere. Il test verifica la riserva per terminare un'infusione. Compattare in modo da eliminare dati del journal attivo richiede mantenere ricevute, storico, infusione ed effetti distinti. Rinviato. |
| R11 · Ricevute | Corretto per le riconnessioni | Le chiavi di connessione hanno lo spazio separato. Un evento accettato può includere `operationId` nel rapporto per correlazioni future. Le ricevute restano limitate. Il test verifica che riconnessioni ripetute non espellano la scarica precedente. |
| R12 · Rotazione superadmin | Corretto localmente; MFA rinviata | Le nuove sessioni super durano otto ore. Una prova vincolata al token e al segreto corrente invalida le precedenti, anche quando si imposta una nuova epoca di rotazione. Le sessioni emesse prima della migrazione richiedono un nuovo login. Password e risorse reali restano fuori dal collaudo. |
| R13 · Link e client legacy | Confermato e documentato | Gli inviti regia con solo codice richiedono una nuova prenotazione con link privato. I dispositivi continuano a raggiungere le stanze valide col codice. La libreria demo storica resta in lettura. I vecchi client possono inviare lo stato manuale, e per i casi dinamici devono ricaricare il client corrente. Avvisare i formatori prima del rollout. |
| R14 · Migrazioni e persistenza | Parzialmente risolto | La scrittura monolitica era già sostituita da blocchi versionati in 2.28.1. D1 aggiunge tabelle tramite DDL idempotente, abilita la nuova prova amministrativa al login e registra i DO al primo upgrade. La migrazione numerata con la toolchain D1 e l'estrazione del router rimangono proposte. |

## Risultati indipendenti

Le copie eseguibili degli script sono state preparate fuori dal repository, adattando i percorsi e, nelle copie di verifica finale, la lettura delle nuove risposte. Alcuni harness originali si aspettano ancora l'esito difettoso: l'harness rollback cerca un frame `init` anche quando il candidato protetto rifiuta l'upgrade, e quello DEV tenta di leggere il primo run anche quando la lista è vuota. I test permanenti verificano questi nuovi esiti direttamente.

| Script | Risultato sul candidato iniziale e dopo la correzione |
| --- | --- |
| `rollback.mjs` | La 2.15 originale parte leggendo la stanza e la cancella al primo allarme, anche su storage 2.28.1. La 2.15.1 protetta risponde 409; al roll-forward il test trova l'annotazione e la generazione originali. |
| `clock-drift.mjs` | Tick esatti su 600 s invariati; a 520 ms lo scenario passa da 577 s a circa 600,1 s. Con jitter ±60 ms passa da circa 543 s a circa 600,2 s. A 1 s passa da 300 a 600 s; a 3,9 s da 77 a circa 600,6 s. L'ultimo tick dello script può oltrepassare il tempo nominale del test. Scenario e metabolismo concordano. |
| `dev-lockout.mjs` | Nella prova iniziale la regia autorizzata ottiene 429. Nel candidato corretto ottiene 101 anche a posti partecipanti esauriti, e la lista senza seed è vuota. Nella finestra successiva, 356 dei 400 tentativi dalla stessa origine sintetica hanno ricevuto 429. |
| `runs-cap.mjs` | Prima conserva cinque esercitazioni su sette; dopo le conserva tutte. Il test permanente arriva a quindici ed esercita il rifiuto del sedicesimo. |
| `double-shock.mjs` | Due chiamate dirette senza ID producono ancora due scariche per compatibilità e per azioni distinte. La regressione permanente verifica il client reale a 150 ms, l'ID stabile e lo scarto del replay sul server. |
| `journal-cap.mjs` | Il motivo del rifiuto passa da `invalid` a `capacity`, con conservazione della chiusura dell'infusione. |
| `lactate.mjs`, `cases-sanity.mjs` | Stesse traiettorie dei tre casi riprodotte sul candidato corrente. I casi affrontati e le prove normali restano riproducibili. |

## R9 · Bilancio dei casi riportati

| Caso sintetico | Lattato iniziale → finale | Evidenza |
| --- | --- | --- |
| Emorragico senza intervento, 60 min | 2,40 → 1,96 mmol/L | Minimo 1,89 a 30 min, PA finale 64/50, DO₂ circa 459 mL/min, SvO₂ 45,7%. |
| Cardiogeno sinistro, 20 min | 2,9 → circa 2,5 mmol/L | PA 59/46, SpO₂ 77%, trasferimento 0,76 e clearance 1,05 mmol/min. |
| Cardiogeno destro, 20 min | 2,6 → circa 2,1 mmol/L | PA 74/57, trasferimento 0,69 e clearance 1,06 mmol/min. |

L'inizializzazione semina la concentrazione arteriosa dallo scenario e quella tissutale dal modello. Il bilancio testato distingue produzione nel tessuto, trasferimento dipendente dal flusso e clearance dal compartimento ematico. L'estrazione v2 dipende da perfusione e utilizzo; l'arteria può scendere quando la clearance supera il trasferimento, anche con produzione tissutale e andamento emodinamico sfavorevoli. Nell'emorragia a 60 minuti l'estrazione è circa 0,52 e la VO₂ calcolata resta pari alla domanda, pur con SvO₂ bassa. La limitazione didattica richiede revisione della calibrazione di trasporto, stress e clearance con Fabio. Il dato EGA sul lattato in questi casi va presentato come limite del simulatore e non come prova di miglioramento. I coefficienti e le traiettorie restano quelli esistenti. [Dossier metabolico](REVIEW-METABOLISM-2.24.1.md)

## Candidato 2.15.1 e prove locali

```sh
rollback_dir=$(mktemp -d)
git archive 55050f2 | tar -x -C "$rollback_dir"
node scripts/rollback/prepare-2.15.1.mjs "$rollback_dir"
SIMTACT_ROLLBACK_WORKER="$rollback_dir/src/worker.js" node --test tests/history-upgrade.integration.mjs
```

Il generatore verifica l'impronta di Worker e pagina della 2.15. La 2.15.1 rifiuta upgrade, scritture e pulizia su stanze riconosciute come recenti. Su stanze legacy elimina dopo la scadenza reale, anche in presenza di un allarme anticipato. Sospende inoltre le mutazioni amministrative e media e l'accesso media diretto dei dispositivi durante il fallback. Le stanze recenti restano indisponibili fino al roll-forward. Il test sintetico riapre lo stesso storage con la build corrente, legge il debrief e riprende la generazione dopo un comando esplicito. Questa è una build di recupero, separata da main e dalle risorse remote.

[Kickoff 2.29 e mockup](UX-2.29.md) · [Gate](PRODUCTION-READINESS.md)

## Verifiche eseguite

- `node --test --test-isolation=none tests/*.test.mjs` con 248 test passati.
- Otto integrazioni su Miniflare locale con `dev-room`, `device-telemetry`, `staging-multi`, `history-upgrade` e le build 2.28 e 2.15.1 archiviate. Una nona prova mirata ha verificato che il rifiuto del sedicesimo run non chiude il socket, consente ancora di esportare il primo run e lascia riprendere dopo la cancellazione esplicita.
- Cinque dossier con `--check` per patologie, RSI, metabolismo/RSI, metabolismo e cardiopolmonare. I risultati numerici dei dossier sono invariati.
- `node scripts/review-reliability.mjs` completato con 30, 60 e 120 minuti simulati e zero eventi prioritari persi. Circa 88,9, 251,4 e 742,2 MB JSON scritti nelle tre stanze.
- Pilot browser sintetico in Chromium, Firefox e WebKit, su 360, 390, 768 e 1440 px. Restano da eseguire il pilot con formatori e le prove fisiche.
- `wrangler deploy --dry-run --config wrangler.dev.jsonc` verificato sul profilo senza D1/R2. Candidato, patch di fallback e mockup rimangono nel workspace. Il deploy pubblico non è stato eseguito.
