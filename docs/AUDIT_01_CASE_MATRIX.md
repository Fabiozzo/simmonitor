# Audit 01 · Matrice dei casi tradizionali

12 dicembre 2026 · Estensione del primo audit a cura dello stesso revisore. [Sorgenti a9625d14](https://github.com/Fabiozzo/simmonitor/commit/a9625d14d2fb71f62a2065aa3785abf1a2ba3c21). [Rapporto iniziale](TECHNICAL_AUDIT_01.md).

## Perimetro ed esito

La collezione CASES contiene 19 casi tradizionali con almeno una fase. Solo f-pnx e f-ps3 indicano lung nella prima fase. Fra i 18 possibili casi successivi a f-pnx, **17 conservano vevt uguale a pnx** nello stato della regia sia senza ventilatore sia con ventilatore acceso. f-ps3 azzera l'evento e serve da controllo negativo. Non sono inclusi casi personali o scenari dinamici.

Casi con persistenza: f-tachi-ps, f-tachi-studio, f-bradi-reparto, f-bradi-casa, f-ps2, f-anafilassi, f-tep, f-sc1, f-sc2, f-sc3, b-fv, b-pea, b-shock, b-resp, b-anaf, b-tv, b-fa.

| Ingresso in b-resp | Profilo | Evento | SpO₂ locale senza ventilatore | SpO₂ locale con NIV |
|---|---|---|---:|---:|
| Stanza nuova | normale | assente | 86 | 98 |
| Da f-pnx | ards | pnx | 86 | 40 |
| Da f-ps3 | bpco | assente | 86 | 93 |

Senza ventilatore la saturazione iniziale identica può nascondere tre stati respiratori diversi. Il confronto isola la regia usando i metodi applicativi reali e sostituendo invio di rete e cambio scheda con funzioni vuote. La proprietà s è ricreata per ogni sequenza. Il risultato non dimostra che 17 monitor remoti mostrino un valore errato. Nel primo audit la sequenza verso b-resp è stata verificata anche in browser.

## Riproduzione

Dalla radice del checkout di riferimento, in Bash con Node. La sonda legge il codice del commit come la suite ventilator.test.mjs. Non richiede servizi esterni. È una caratterizzazione del comportamento precedente alle correzioni.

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
const missing=cases.filter(c=>!Object.hasOwn(c.fasi[0].stato||{},'lung'))
console.log(cases.length,missing.length,missing.map(c=>c.id))
for(const on of [false,true]){
 const run=(before,id)=>{
  const r=Object.create(Regia)
  r.s=clean({...DEF,vent:on?cleanVent({...VDEF,on,mode:'NIV',fio2:21,dps:10,peep:5}):null})
  r.push=()=>{}
  r.showTab=()=>{}
  for(const key of [before,id].filter(Boolean)) r.startCase(cases.find(c=>c.id===key))
  const {lung,lC,lR,vevt,drive,spo2}=r.s
  return {lung,lC,lR,vevt,drive,spo2}
 }
 for(const before of [null,'f-pnx','f-ps3']) console.log(on,before,run(before,'b-resp'))
 console.log('pnx',cases.filter(c=>c.id!=='f-pnx'&&run('f-pnx',c.id).vevt==='pnx').length)
}
END
```

## Criterio di regressione proposto

Per ogni nuovo caso confrontare il profilo respiratorio ottenuto da una stanza pulita con quello ottenuto dopo f-pnx e f-ps3 a pari impostazioni. Escludere i campi che il caso dichiara esplicitamente persistenti. Verificare separatamente il mantenimento dello stato tra fasi dello stesso caso e il ripristino del paziente al riavvio. Il titolo da solo non determina il profilo. La scelta di una variante dinamica BPCO va verificata separatamente.
