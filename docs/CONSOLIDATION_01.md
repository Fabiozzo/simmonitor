# SIMTACT Medical · Registro consolidato 01

12 dicembre 2026 · [Audit iniziale](TECHNICAL_AUDIT_01.md) · [Prima matrice](AUDIT_01_CASE_MATRIX.md) · [Roadmap](MASTER_ROADMAP.md)

**Decisione proposta per A1.** Correggere prima l'isolamento del paziente nei casi tradizionali. Tenere separati il calcolo fisiologico e la taratura delle risposte. Il pilota autonomo rimane sospeso. La revisione indipendente 01 ricevuta dal responsabile di prodotto è la fonte dei rilievi R1–R11. Le verifiche aggiuntive sotto sono locali e ripetibili.

## Rettifiche al primo audit

- I 17 casi con evento pnx residuo si riferiscono all'uscita da f-pnx nelle fasi 1–3. L'ultima fase cancella l'evento ma lascia il profilo ARDS. Non usare l'assenza dell'evento come unica prova di isolamento.
- f-ps3 elimina pnx ma può trasmettere il profilo BPCO. f-anafilassi introduce asma nella quarta fase. Come controllo senza ventilazione usare f-tachi-ps → b-resp.
- Il ritardo con drive esplicito 14 è distinto dalla perdita dell'apnea. Secondo la revisione, a 900 secondi la PaO₂ converge a 59 in entrambi gli ordini, la PaCO₂ arriva a 46 e 47. Le traiettorie iniziali restano differenti. Non è una validazione clinica.

## Ripetizione della matrice

[Base a9625d1](https://github.com/Fabiozzo/simmonitor/commit/a9625d14d2fb71f62a2065aa3785abf1a2ba3c21) e [2.33-dev 7ed418b](https://github.com/Fabiozzo/simmonitor/commit/7ed418bbfa07615d9a581c0619eb801e2a3eb765). Node 24.24.0. Per ciascuna versione, 19 casi × 18 successori diversi. Primo caso fino all'ultima fase. Nuovo caso confrontato con la sua prima fase in stanza pulita. Stessi risultati sulle due revisioni.

| Stato locale diverso dalla stanza pulita | Senza dispositivo | NIV usata e poi in standby |
|---|---:|---:|
| Profilo respiratorio o evento | 50/342 | 50/342 |
| Indicatore di ventilazione pregressa vAppl.act | 0/342 | 342/342 |
| Struttura trk serializzata | 0/342 | 342/342 |
| Almeno uno fra SpO₂, EtCO₂ e FR | 0/342 | 324/342 |
| SpO₂ | 0 | 307 |
| EtCO₂ | 0 | 324 |
| FR | 0 | 18 |

Le righe si sovrappongono. Le 18 transizioni verso f-sc2 mantengono i tre numeri anche in standby, pur conservando lo stato interno. Esempio di isolamento di R2 senza cambio di polmone: f-tachi-ps → b-resp produce SpO₂ 86 ed EtCO₂ 54 senza uso precedente, 96 e 30 dopo standby. Il confronto riguarda i valori locali di regia. La prova non ha esercitato la rete o il display. Il revisore ha inoltre verificato il trasporto di R1 su una stanza sintetica con Worker reale al commit di base.

## Registro e sequenza di lavoro

| Ordine | Evidenza | Condizione di chiusura |
|---|---|---|
| A1 · R1, R2, R5 | Riprodotti profilo e memoria del ventilatore. Il revisore segnala anche residui al riavvio. | Stessa inizializzazione per nuovo caso e riavvio. Nessun residuo di profilo, evento, vAppl o trend. Stesse impostazioni fisiche del ventilatore. |
| A1 · R4 | Persistenza nello stato Worker segnalata in prova unitaria. Visibilità da verificare. | Con dati sintetici marcati, nessuna terapia, EGA, impostazione metabolica o delle vie aeree, stato neurologico o riserva del paziente precedente nel nuovo stato attivo. Preservare l'archivio dell'esercizio precedente. |
| A1 · R3, R5 | Il collegamento può ricalcolare i vitali entrando in fase. | Prima proiezione uguale al copione anche a ventilatore acceso. Accettare poi le modifiche intenzionali. Il ritorno di fase ripristina il profilo dichiarato senza cancellare l'intero paziente. |
| A2 · R6–R8 | Drive assente e apnea condividono lo zero. Alcuni test codificano l'asimmetria. | Separare assente, spontaneo e apnea. Inizializzare i gas una volta sola. Confrontare i due ordini a pari tempo e storia. Apnea significa assenza di atti spontanei, distinguere gli atti erogati dal ventilatore. |
| A3 · R11 | Acquisizione errata nell'editor. Persistenza da verificare. | Salvare e riaprire lo stesso caso con dispositivo assente, attivo e in standby. Distinguere profilo, settaggi e misure. |
| A4 · S04 | Concorrenza tra ventilatori ancora aperta. | Verificare cambio di sorgente, perdita, riconnessione e rifiuto di stati obsoleti con due dispositivi. |
| A5 · R10 | Controllo manuale globale e reinizializzazione alla ripresa segnalati. | Bloccare solo il parametro scelto e dimostrare continuità di gas, metabolismo, clock e riserve al rilascio. |
| Trasversale · R9 | Risposta alla FiO₂ presente in simulazione controllata. | Ripetere il confronto appaiato per ogni modifica. Nessuna ritaratura basata sul solo numero visualizzato. |

## Primo intervento circoscritto

1. Aggiungere prima la prova f-tachi-ps → NIV → standby → b-resp. Verificare che fallisca sul riferimento per memoria residua. Ripeterla con dispositivo presente ma mai acceso come controllo. Confrontare i dati clinici con una stanza nuova, escludendo settaggi, identificativi e contatori.
2. Distinguere esplicitamente nuovo paziente, riavvio e navigazione di fase. Il solo confronto dei codici caso non identifica il riavvio. Ripulire gli effetti attribuibili al paziente, conservare i comandi del dispositivo. Provare stato regia, aggiornamento accettato da applySessionEdit e campi disponibili nella vista deviceState del ventilatore. Nessuna modifica dei coefficienti.
3. Estendere ai 342 passaggi e ai 19 riavvii. Includere f-pnx prima e ultima fase, f-ps3, f-anafilassi fase 4 e ritorno alla prima fase. Ripetere su T1 ed EM7 simulati con ventilatore assente, standby e acceso. Distinguere conferma delle impostazioni da modifica effettiva.
4. I 17 casi senza profilo iniziale esplicito richiedono definizioni compatibili con la patologia e approvazione clinica. Il confronto con una stanza pulita dimostra isolamento, non appropriatezza del profilo. Evitare deduzioni dal titolo. Prima di implementare, verificare il ramo di integrazione attivo per preservare le modifiche successive alla base.

**Precauzione per prove supervisionate prima della correzione.** Una stanza nuova per ogni esecuzione, anche se si ripete il caso. Caricare prima il caso, poi accendere il ventilatore. Evitare il ritorno di fase in f-anafilassi. Queste misure non risolvono l'ambiguità del drive. Restano aperti collaudo remoto e validazione umana.

## Sonda riproducibile

Dalla radice di ciascun checkout. Solo regia in memoria, invio e cambio scheda sostituiti da funzioni vuote. Il confronto serializzato di trk è diagnostico. Per i test di accettazione confrontare i campi per valore.

```sh
node --input-type=module <<'END'

import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';

const load = name => readFileSync('public/'+name, 'utf8');
const app = load('index.html').split('<script>\n')[1].split('\nAppShell.init();')[0];
const context = createContext({
  navigator:{language:'it'}, window:{addEventListener() {}}, performance:{now:()=>0},
  document:{documentElement:{},getElementById:()=>({addEventListener() {},classList:{toggle() {}}})}
});
runInContext(load('physiology-core.js'), context);
runInContext(load('respiratory-core.js'), context);
runInContext(app, context);
const evaluate = source => runInContext(source, context);
const {Vent, VentEM, Regia, clean, cleanVent, physio, DEF, VDEF, CASES, EM_MODES} =
  evaluate('({Vent, VentEM, Regia, clean, cleanVent, physio, DEF, VDEF, CASES, EM_MODES})');

const cases=CASES.filter(c=>!c.diseaseScenario && c.fasi.length)
function sample(a,b,mode){
 const r=Object.create(Regia)
 r.s=clean({...DEF,vent:null})
 r.push=r.showTab=()=>{}
 if(a){
  r.startCase(a)
  for(let i=1;i<a.fasi.length;i++)r.applyPhase(a,i)
  if(mode==='standby')for(const on of [true,false])
   r.onVentEvent({v:{...VDEF,on,mode:'NIV',fio2:21,dps:10,peep:5}})
 }
 r.startCase(b)
 return r.s
}
for(const mode of ['absent','standby']){
 let act=0,targets=0,same=new Set(),n=0, lung=0, vitals=0, affected=new Set(),counts={spo2:0,etco2:0,rr:0}
 for(const a of cases)for(const b of cases)if(a!==b){
  const u=sample(null,b,mode),v=sample(a,b,mode)
  n++
  if(['lung','lC','lR','lShunt','lRecl','lVd','lVq','vevt'].some(k=>u[k]!==v[k])){lung++;affected.add(b.id)}
  if(Object.keys(counts).some(k=>u[k]!==v[k]))vitals++;else same.add(b.id)
  if(v.vAppl.act!==u.vAppl.act)act++
  if(JSON.stringify(v.trk)!==JSON.stringify(u.trk))targets++
  for(const k in counts)counts[k]+=Number(u[k]!==v[k])
  if(a.id==='f-tachi-ps'&&b.id==='b-resp') console.log(mode,[u.spo2,u.etco2],[v.spo2,v.etco2],v.vAppl.act)
 }
 console.log(mode,{n,act,targets,same:[...same],lung,affected:affected.size,vitals,counts})
}
END
```
