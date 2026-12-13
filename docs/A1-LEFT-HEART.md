# Tre fenotipi di insufficienza cardiaca sinistra

In regia aprire **Casi** e scegliere uno dei tre esempi dinamici. Per una variante usare **Duplica e modifica**. I tre profili sono selezionabili anche in **Patologie**. Sono disponibili in italiano, tedesco, francese e inglese. I casi precedenti «Shock cardiogeno sinistro» ed «Edema polmonare cardiogeno · dinamico» conservano i loro parametri.

| Caso | Indizio iniziale | Meccanismo prevalente | Domanda per il debriefing |
|---|---|---|---|
| SCAPE · edema polmonare ipertensivo | Ortopnea improvvisa, sudorazione, peso stabile | Il distress aumenta il tono arterioso e venoso. Una quota maggiore del volume esistente è sotto tensione. | Come cambia la pressione quando si riduce lo sforzo? |
| Scompenso cardiaco congestizio | Dispnea da giorni, edemi e aumento ponderale | Il volume efficace è elevato. La congestione si riduce lentamente. | Quanto persiste la congestione dopo il sollievo respiratorio? |
| Shock cardiogeno con edema polmonare | Polso debole, estremità fredde, oliguria riferita | Marcata perdita di contrattilità e bassa portata | Ossigenazione e perfusione migliorano insieme? |

I reperti iniziali sono narrativi. Peso e diuresi non sono misurazioni calcolate. Le presentazioni cliniche possono sovrapporsi. Per il contesto fisiopatologico vedere [ESC 2021, §11.2, tabella 21](https://academic.oup.com/eurheartj/article/42/36/3599/6358045) e [Grübler et al., 2017](https://doi.org/10.4414/smw.2017.14491). La selezione dei tre esempi e tutti i coefficienti sono scelte didattiche di SIMTACT.

## Modello e riproducibilità

I profili `scape`, `hf-congestion` e `lv-shock` usano il [circuito della congestione](A1-EDEMA.md). In `public/disease-core.js` la gravità scala la perdita di contrattilità e il carico emodinamico. La riserva scelta dal formatore resta indipendente. In `src/session-disease.js` si aggiornano congestione e distress dal passo precedente. I tempi di accumulo e riduzione sono rispettivamente 40/135, 240/600 e 105/300 secondi. Gli indici di volume sono relativi. Il valore 120,16 nello scompenso non è ricavato dai 4 kg del testo clinico. Mancano diuresi dinamica e bilancio idrico completo.

Eseguire `node scripts/left-heart.mjs` e `node --test tests/left-heart.test.mjs`. Ogni caso usa un minuto iniziale comune alle sue repliche. Segue un confronto software a FiO₂ 21% fra respirazione spontanea e NIV con PEEP 8 e supporto 8 cmH₂O. Il valore 20 per la PEEP è una prova di stress. Al minuto 6 si confrontano inoltre prosecuzione e sospensione fino al minuto 11. Gli ingressi sono condizioni di test e non indicazioni terapeutiche. Durante NIV la CO₂ è disponibile tramite EGA. La tabella usa lo stato di base al minuto 6 prima delle oscillazioni visualizzate.

| Profilo | Supporto | PA mmHg | Portata L/min | PaO₂ kPa | Congestione 0–1 |
|---|---|---:|---:|---:|---:|
| SCAPE | Spontaneo | 181/107 | 5,20 | 7,32 | 0,66 |
| SCAPE | NIV | 144/86 | 4,38 | 11,47 | 0,21 |
| Congestizio | Spontaneo | 110/77 | 4,64 | 6,18 | 0,82 |
| Congestizio | NIV | 98/70 | 3,99 | 8,57 | 0,58 |
| Shock | Spontaneo | 71/60 | 3,08 | 5,01 | 0,98 |
| Shock | NIV | 61/53 | 2,54 | 7,49 | 0,61 |

## Punti da validare clinicamente

- In tutte e tre le repliche la portata scende con il supporto. Verificare il peso del ritorno venoso rispetto allo scarico del ventricolo sinistro, soprattutto nello SCAPE.
- Nello shock la pressione differenziale è molto stretta e il lattato arterioso simulato passa da 4 a 3,84 mmol/L con NIV al minuto 6. Controllare produzione, trasporto e clearance prima di usare la direzione del lattato come criterio didattico.
- La ricaduta dopo la sospensione dipende dalla congestione residua e dal carico circolatorio. Verificare velocità e intensità con il revisore clinico.
