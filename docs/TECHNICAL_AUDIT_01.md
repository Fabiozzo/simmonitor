# SIMTACT Medical · Audit tecnico 01

12 dicembre 2026 · [Sorgenti a9625d14](https://github.com/Fabiozzo/simmonitor/commit/a9625d14d2fb71f62a2065aa3785abf1a2ba3c21) · [Piano e ID delle prove](TECHNICAL_AUDIT_PLAN.md) · [Roadmap](MASTER_ROADMAP.md)

**Decisione proposta.** Bloccare la promozione del candidato a pilota. Correggere prima il cambio paziente e l'inizializzazione respiratoria. Conservare gli algoritmi correnti come riferimento fino a quando il confronto tra due esecuzioni parte davvero dallo stesso stato. Nessuna modifica al runtime in questo audit.

## 1 · Risultato principale · S01 e S02

Tre contesti Chromium separati comunicano via WebSocket con il Worker locale. Regia, monitor ICU e ventilatore T1, poi la stessa prova con EM7. Sono dispositivi simulati. Si usano le funzioni applicative di avvio caso e conferma dei comandi. Il test non verifica ogni gesto sulle manopole. NIV, FiO₂ 21%, supporto 10, PEEP 5, collegamento attivo. Dati sintetici per verificare il software.

| Prima di avviare BPCO riacutizzata (b-resp) | Profilo rimasto al ventilatore | Resistenza | Compliance effettiva | SpO₂ obiettivo della regia |
|---|---|---:|---:|---:|
| Profilo normale | Normale | 10 | 50 | 98% |
| Preset ARDS | ARDS | 12 | 25 | 81% |
| Caso PNX iperteso in paziente ventilato (f-pnx) | ARDS con effetto PNX | 12 | 12,5 | 40% |
| Caso BPCO riacutizzata e sepsi (f-ps3) | BPCO | 22 | 60 | 93% |

I due ventilatori hanno riprodotto la stessa tabella. La prima fase di b-resp specifica SpO₂ 86%. Il bersaglio ricalcolato differisce dal valore visibile durante la transizione. Dopo f-pnx il monitor aveva già ricevuto 40 mentre il numero derivato era ancora 95 dopo circa 850 ms. Non interpretare questi risultati come intervalli clinici attesi.

**Prima divergenza verificata.** [b-resp](../public/index.html#L1740-L1746) omette il profilo. [cleanPhase](../public/index.html#L1958-L1967) conserva i campi respiratori storici solo se trova lung. [applyPhase](../public/index.html#L3786-L3799) produce un aggiornamento parziale che [Regia.set](../public/index.html#L3516-L3546) sovrappone al paziente corrente. Il precedente vevt rimane attivo. [ventHook e ventApply](../public/index.html#L4157-L4202) ricalcolano i vitali se il ventilatore è collegato. Il difetto precede il trasporto verso il display. Nel caso f-pnx la compliance di base 25 diventa 12,5 per effetto di [lungProperties](../public/respiratory-core.js#L21-L28).

**Criterio di chiusura.** Distinguere nuovo paziente da fase successiva. Inizializzare i campi del paziente e i residui degli effetti precedenti senza azzerare automaticamente le impostazioni dell'apparecchio. Conservare il caso storico con una regola esplicita per le fasi a copione. Fornire un profilo dichiarato per la variante reattiva. Ripetere la tabella anche con ventilatore avviato dopo il caso e verificare il secondo passaggio di fase.

## 2 · Dipendenza dall'ordine di avvio · S01

Prova distinta, senza caso attivo. Paziente predefinito, selezione esplicita del preset polmonare BPCO, NIV come sopra e attivazione cardiopolmonare con metabolismo. Invertito l'ordine su entrambi gli apparecchi. I campioni iniziali sono osservazioni dopo pochi secondi reali, con tempi di avvio diversi. Le differenze numeriche indicano un problema di inizializzazione e non misurano l'effetto di un trattamento.

| Ordine | T1 · SpO₂ | EM7 · SpO₂ | Stato osservato nella replica strumentata |
|---|---:|---:|---|
| Ventilatore prima | 36% | 37% | EM7 con drive 0 e FR totale 12 |
| Fisiologia prima | 97% | 97% | T1 con drive 14 e FR totale 14 |
| Drive fissato a 14, ventilatore prima | 90% | 90% | Drive 14 |
| Drive fissato a 14, fisiologia prima | 97% | 97% | Drive 14 |

[DEF](../public/index.html#L1890-L1893) parte con rr 14 e drive 0. [startCardiopulmonary](../src/session-cardiopulmonary.js#L43-L52) conserva zero se il ventilatore è attivo o è già intervenuto. Altrimenti può ripiegare sulla FR. I gas iniziali dipendono dai vitali presenti, che il percorso storico può aver già modificato. Fissare il drive riduce la differenza senza eliminare il secondo effetto. Per attribuire il residuo occorre acquisire i gas appena prima del passaggio e confrontare a pari tempo simulato.

**Criterio di chiusura.** Distinguere drive assente, spontaneo e apnea intenzionale. Inizializzare una sola volta da un profilo dichiarato. Usare un test con clock controllato a parità di storia terapeutica. Vietare la correzione indiscriminata di ogni zero a 14.

## 3 · FiO₂, monitor e controllo manuale · R01 e S03

- Nei due client ventilatore il passaggio da 21 a 40 è arrivato alla regia e alla meccanica integrata come 0,40. Nei primi secondi la SpO₂ intera è rimasta talvolta invariata. Non è stata riprodotta una perdita sistematica del comando.
- Nel percorso storico con preset BPCO la disattivazione di vlink ha consentito la modifica da 40 a 21 mantenendo il bersaglio a 99. Riattivando il collegamento il bersaglio è passato a 93. Lo stato del collegamento deve essere evidente.
- In modalità libera integrata, modificare soltanto la sistolica con Regia.set({sys:140}) ha rimosso cardioPulmonary su entrambi i dispositivi. La successiva FiO₂ 50 è stata gestita dal percorso storico. [applySessionEdit](../src/session-physiology.js#L320-L341) prevede il passaggio manuale globale. È una differenza rispetto al controllo selettivo desiderato. Un override di fase gestito da [scenarioVitals](../src/session-scenario.js#L164-L173) ha semantica diversa.
- [Editor](../public/index.html#L4004) · Con il preset BPCO selezionato, currentPhaseState().lung è risultato assente prima del collegamento e bpco dopo. Confermato al punto di acquisizione dei valori su entrambe le prove. Salvataggio definitivo e riapertura della specifica variante ancora da collaudare (R02).

### Confronto controllato di cinque minuti

Sessione Node con drive esplicito 14 e parametri BPCO. Dopo 30 secondi a 21% si duplica lo stato e si cambia solo la FiO₂. Valori riportati come PaO₂ simulata in mmHg e SpO₂ di stato in percentuale. I cinque minuti riguardano il motore di sessione, senza browser.

| Modello | FiO₂ | 5 s | 60 s | 300 s |
|---|---:|---:|---:|---:|
| Cardiopolmonare | 21% | 61,5 / 91 | 56,9 / 89 | 55,2 / 88 |
| Cardiopolmonare | 40% | 85,3 / 95 | 144,6 / 99 | 145,8 / 99 |
| Con metabolismo | 21% | 58,2 / 90 | 58,2 / 90 | 59,0 / 90 |
| Con metabolismo | 40% | 59,9 / 91 | 92,2 / 97 | 150,2 / 99 |

La risposta dipende dal modello attivo. Il campione a 5 secondi non basta per giudicare il collegamento. La plausibilità delle due traiettorie richiede revisione clinica indipendente. R03 resta aperta per la prova didattica completa.

## 4 · Mappa per il subentro tecnico

| Percorso | Responsabilità e dipendenze | Punto da controllare |
|---|---|---|
| Regia e casi | [index.html](../public/index.html#L3767) e [command-center.js](../public/command-center.js#L589) inviano modifiche o comandi. [scenario-core.js](../public/scenario-core.js#L134) prepara i valori iniziali dinamici. | Separare ingresso in caso, cambio fase e semplice modifica di un campo. |
| WebSocket e stato | [Worker Session](../src/worker.js#L1275-L1319) distingue ventilatore osservato, impostazioni attive, blocco manuale e proprietario. [session-access](../src/session-access.js#L81-L105) filtra le viste. | Registrare revisione, sorgente e motivo di accettazione, senza token. Un evento in cronologia non prova l'applicazione. |
| Percorso storico | [onVentEvent](../public/index.html#L4203) ricalcola in regia e ripubblica. Il ventilatore usa legacyPhysio con impostazioni locali. | Un unico evento può modificare più vitali. Verificare due regie contemporanee e assenza di regia. |
| Dinamica | [session-physiology](../src/session-physiology.js#L187) coordina il tempo. [session-cardiopulmonary](../src/session-cardiopulmonary.js#L75) combina terapia, malattia e ventilatore e sceglie lo scambio gassoso. | Un solo aggiornamento per passo. Separare drive, frequenza totale, ventilazione efficace e gas. |
| Terapie e scenari | session-therapy, session-disease, session-metabolism, session-resuscitation e session-scenario modificano stato, effetti, fasi e priorità. | Documentare per ogni comando se cambia il paziente, la proiezione o entrambi. |
| Visualizzazione | [Monitor](../public/index.html#L2791) interpola i valori. [Vent.receive](../public/index.html#L4325) acquisisce le impostazioni alla prima adozione e ricalcola con i propri comandi. | Verificare separatamente stato accettato, obiettivo, numero visualizzato e curva. |
| Persistenza | Session e Library su Durable Objects. history-capture, session-history e history-storage per eventi e recupero. D1 e R2 nel profilo multi-struttura locale. | Verificare separatamente il recupero dello stato remoto secondo il [checkpoint](DEV-STATE-CHECKPOINT.md). |

**S04 aperto.** Il client può [ritrasmettere](../public/index.html#L4579) impostazioni discordanti. La ricezione server dipende da sorgente, modalità e stato di blocco. I test di riconnessione della regia non dimostrano che un ventilatore in ritardo sovrascriva lo stato. Servono due ventilatori concorrenti, perdita del primo, riavvio e ritorno con revisione precedente.

## 5 · Variabilità e debito tecnico

[Monitor.derived](../public/index.html#L2854-L2860) arrotonda sistolica e diastolica correnti. [artVal](../public/index.html#L3117-L3132) disegna pulsazioni tra questi estremi. Esistono variazioni locali degli intervalli cardiaci e del ventilatore tramite Math.random (righe 3033, 4550, 4624 e 4963). [NIBP](../public/index.html#L2840) campiona separatamente. Nel confronto Node la PA era 111/76 a tutti gli istanti tabulati. Non dimostra che la PA sia costante in ogni patologia.

Prima di V01–V03 definire battiti, fase respiratoria, seme e tempo nel paziente condiviso. Distinguere rumore dello strumento, filtro e valore reale simulato. Collaudare ripresa, due monitor, assenza di polso e stabilità prolungata. Nessuna ampiezza clinica approvata in questa fase.

Il file index.html contiene 5.804 righe e 611.906 byte, il Worker 1.662 righe. Il rischio principale è che l'avvio di un paziente attraversi punti di scrittura con regole diverse. Estrarre per prima una funzione pura di inizializzazione del caso, poi documentare la transizione tra i due motori. Evitare una riscrittura globale. Conservare la compatibilità di casi e cronologia.

## 6 · Evidenze di collaudo

- Node 24.24.0, dipendenze da lockfile, 32 file unitari, 248 prove superate. Copertura Node dei file caricati pari al 92,62% delle righe, 90,75% dei rami e 95,29% delle funzioni. Il prospetto non comprende index.html né worker.js come file misurati direttamente.
- Nove prove di integrazione distinte superate. Prima esecuzione con sette successi e due omissioni per baseline mancanti. Ripetuta la suite storica con 2e576fe e copia di 55050f2 preparata tramite lo script di rollback con verifica hash. Tre successi nella ripetizione, uno già contato. Miniflare, archivi sintetici, nessun accesso remoto.
- Suite instructor-browser con profilo pilota superata su Chromium headless 158.0.8127.0, IT 360, DE 390, FR 768, EN 1440 e orientamento orizzontale. Inclusi cambio regia, monitor, ventilatore, terapie, archivi e rianimazione simulata. Le prove aggiuntive descritte sopra usano le funzioni del client via Playwright. Nessuna prova su apparecchi fisici, Safari o Firefox in questa sessione.
- Sorgenti acquisiti al commit indicato tramite GitHub. Per il runtime locale, il rilevamento delle interfacce di rete di Node è stato limitato al loopback per consentire l'avvio di Wrangler. Chromium fornito separatamente. Nessuna modifica all'applicazione.

### Ripetere il confronto controllato

Dalla radice del checkout, dopo npm ci, eseguire in Bash. Per i test generali usare `node --test --experimental-test-coverage tests/*.test.mjs`. Per le integrazioni seguire [SPRINT-2.28.1](SPRINT-2.28.1.md) con entrambe le variabili SIMTACT_BASELINE_WORKER e SIMTACT_ROLLBACK_WORKER. Usare soltanto archivi di prova locali.

```sh
node --input-type=module <<'END'
import {validatedVentilator,setIntegratedVentilator} from './src/session-cardiopulmonary.js'
import {requestCompensation,tickPhysiology} from './src/session-physiology.js'
const vent=fio2=>validatedVentilator({mode:'NIV',on:true,h:174,sex:'m',peep:5,dps:10,fio2})
const p={pz:'ADULTO',caseId:'',hr:78,sys:120,dia:80,rhythm:'sinus',rr:14,drive:14,spo2:93,etco2:42,vlink:true,lung:'bpco',lC:60,lR:22,lShunt:5,lRecl:10,lVd:25,lVq:25,vent:vent(21)}
const tick=w=>tickPhysiology(w.state,w.clock,'owner',w.clock.at+500)
for(const metabolism of [false,true]){
 let base=requestCompensation(p,{cardiopulmonary:true,...(metabolism?{metabolism}: {})},null,'owner',1000,'run')
 for(let i=0;i<60;i++)base=tick(base)
 for(const fio2 of [21,40]){
  let w=structuredClone(base)
  w.state=setIntegratedVentilator(w.state,vent(fio2))
  for(let i=1;i<=600;i++){
   w=tick(w)
   const c=w.state.cardioPulmonary
   if([10,120,600].includes(i)) console.log(metabolism,fio2,i/2,c.mechanics.fio2,c.gas.pao2.toFixed(1),w.state.spo2,w.state.sys,w.state.dia)
  }
 }
}
END
```

### Ripetere la sequenza più critica in browser

Avviare Wrangler locale con wrangler.dev.jsonc e Playwright disponibile come per [la suite di riferimento](../tests/instructor-browser.integration.mjs). In una shell Bash dalla radice della copia di prova, il comando riutilizza le funzioni della suite al commit indicato. Le colonne sono regia (caso, polmone, R, C, FiO₂, SpO₂, collegamento, PaO₂), ventilatore (FiO₂, polmone, R, C) e monitor (obiettivo e numero derivato). I tempi di rendering possono variare. La sonda osserva il comportamento senza asserire che sia corretto.

```sh
export SIMTACT_TEST_ORIGIN=http://127.0.0.1:8787
(
head -n 383 tests/instructor-browser.integration.mjs
cat <<'END'
try {
for(const name of ['Vent','VentEM']){
 const a=await newPage('it',1300),{code}=await createOwner(a)
 const m=await open(await newPage('it',1100),'/#monitor-'+code+'-icu')
 const start=async()=>a.evaluate(()=>Regia.startCase(CASES.find(c=>c.id==='b-resp')))
 const lung=async id=>a.evaluate(id=>document.querySelector('#rvLungs [data-id="'+id+'"]').click(),id)
 const snap=async label=>{await delay(850);console.log(name,label,JSON.stringify([await a.evaluate(()=>{const s=Regia.s;return [s.caseId,s.lung,s.lR,s.lC,s.vent?.fio2,s.spo2,s.vlink,s.cardioPulmonary?.gas?.pao2]}),await v.evaluate(n=>{const x=n==='Vent'?Vent:VentEM;return [x.v.fio2,x.s.lung,x.P?.R,x.P?.C]},name),await m.evaluate(()=>[Monitor.s.spo2,Monitor.derived().spo2])]))}
 const v=await open(await newPage('it',1400),(name==='Vent'?'/#vent-':'/#ventem-')+code)
 const fi=async fio2=>v.evaluate(([n,fio2])=>{let x=n==='Vent'?Vent:VentEM;x.commit({...x.v,on:true,mode:'NIV',fio2,dps:10,peep:5},'test')},[name,fio2])
 await fi(21);await delay(800)
 for(const id of ['f-pnx','b-resp','f-ps3','b-resp']){await a.evaluate(id=>Regia.startCase(CASES.find(c=>c.id===id)),id);await snap(id)}
 for(const p of [a,m,v])await p.context().close()
}
console.log(errors.slice(0,4))
}finally{await browser.close()}
END
) | node --input-type=module
```

## 7 · Ordine delle correzioni e revisione indipendente

1. Scrivere una regressione per f-pnx → b-resp e f-ps3 → b-resp. Verificare profilo, evento residuo, fase successiva e impostazioni preservate. Correggere solo l'inizializzazione.
2. Separare apnea esplicita e valore mancante. Verificare su entrambi i ventilatori il primo campione prima e dopo l'attivazione, congelando il tempo per il confronto.
3. Correggere la cattura del profilo nell'editor. Provare salvataggio, esportazione e riapertura in modalità storica e dinamica.
4. Rendere visibili motore attivo, collegamento e portata del controllo manuale. Testare la ripresa senza doppia scrittura. Completare S04 prima di modificare il protocollo di sincronizzazione.
5. Far ripetere le prove a un revisore tecnico senza chat e sottoporre al revisore clinico le traiettorie abbinate. Registrare divergenze, commit e correzioni. Restano aperti V01–V03, il collaudo remoto e il pilota umano.

La priorità è una scelta progettuale. Questo audit riguarda il percorso paziente e i relativi rischi di manutenzione. Non certifica sicurezza, validità clinica o idoneità al rilascio.
