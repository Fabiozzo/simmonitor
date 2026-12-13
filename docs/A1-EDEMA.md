# Edema polmonare cardiogeno · prova dinamica

In regia scegliere **Edema polmonare cardiogeno · dinamico**. Il caso adulto è duplicabile e disponibile in IT, DE, FR ed EN. Il profilo è selezionabile anche nell'editor e nel pannello Patologie. Lo shock cardiogeno sinistro precedente resta separato.

## Prova per il formatore

1. Avviare il caso senza supporto. Registrare pressione arteriosa, FR e prima EGA. I reperti descritti nel testo del caso sono iniziali.
2. Confrontare due repliche a parità di FiO₂, con e senza supporto. Osservare tempi diversi per la variazione della frequenza e il recupero della compliance.
3. Dopo la stessa durata di NIV, confrontare il proseguimento con l'interruzione. La fase di rivalutazione non ripristina lo stato del paziente. In NIV la CO₂ si verifica sull'EGA, senza EtCO₂ sul monitor.
4. Nel debriefing confrontare ossigenazione e portata. Registrare anche eventuali oscillazioni eccessive, recupero troppo rapido o peggioramento non plausibile.

## Che cosa evolve

La gravità determina la disfunzione di base del ventricolo sinistro. Se l'evoluzione spontanea è disattivata resta fissa la gravità della patologia sottostante. Congestione e distress continuano a rispondere alla meccanica e alla perfusione. La variabilità cardiorespiratoria è attiva nell'esempio.

- In `public/disease-core.js` la disfunzione riduce contrattilità e riserva funzionale sinistra. La congestione aumenta lo shunt e riduce la compliance. Il distress aumenta il tono arterioso.
- In `src/session-disease.js` la congestione dipende da gravità, postcarico sinistro, volume venoso sotto tensione e pressione pleurica del passo precedente. L'indice è limitato fra 0 e 1. Le costanti di tempo sono 95 s per l'accumulo e 240 s per la riduzione. Il distress risponde a congestione, ipossiemia e assistenza effettiva con una costante di 14 s. Gli indici restano sospesi durante la gestione della rianimazione.
- In `public/respiratory-core.js` il maggior sforzo spontaneo rende la pressione pleurica media più negativa. L'assistenza effettiva tiene conto delle perdite. Il motore circolatorio usa la pressione risultante nel calcolo del ritorno venoso e del postcarico sinistro. Il comando del ventilatore non imposta direttamente valori vitali.
- Il modello è qualitativo. Mancano una misura anatomica dell'acqua extravascolare, la pressione di incuneamento, il bilancio renale e una separazione completa fra disfunzione sistolica e diastolica. Le costanti sono ipotesi di simulazione. Il contributo del volume e la risposta emodinamica alle pressioni richiedono revisione clinica.

## Confronto ripetibile

Eseguire `node scripts/edema-response.mjs` e `node --test tests/edema-response.test.mjs`. Primo minuto in comune. La prova software mantiene la FiO₂ al 21% e usa NIV con PEEP 8 e supporto 8 cmH₂O. La variante ad alta pressione usa PEEP 20. Questi ingressi isolano gli effetti meccanici e non sono indicazioni terapeutiche.

| Decorso | Minuto | FR/min | Compliance mL/cmH₂O | PaO₂ kPa | PaCO₂ kPa | Portata L/min |
|---|---:|---:|---:|---:|---:|---:|
| Prima del bivio | 1 | 30 | 32,25 | 6,97 | 4,89 | 4,33 |
| Senza supporto | 6 | 34 | 26,27 | 6,20 | 5,49 | 4,46 |
| NIV | 6 | 23 | 36,44 | 9,10 | 4,35 | 3,79 |
| NIV ad alta pressione | 6 | 22 | 39,78 | 9,45 | 4,16 | 3,02 |
| NIV sospesa al minuto 6 | 11 | 34 | 27,63 | 6,42 | 5,19 | 4,42 |
| NIV proseguita | 11 | 21 | 38,36 | 9,58 | 4,21 | 3,81 |

Nel profilo scelto la riduzione del ritorno venoso prevale sul beneficio del minor postcarico sinistro in termini di portata anche a pressione intermedia. Verificare con il revisore clinico se questa risposta e la velocità della ricaduta sono plausibili per il paziente descritto. Nessuna soglia clinica è derivabile da queste traiettorie.

Riferimenti qualitativi per il meccanismo di carico e scarico ventricolare e per il reclutamento alveolare

- [Grübler et al., Basic concepts of heart-lung interactions during mechanical ventilation, 2017](https://doi.org/10.4414/smw.2017.14491)
- [Bello et al., Non-invasive ventilation in cardiogenic pulmonary edema, 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6186545/)
- [Jozwiak et al., Heart–Lungs interactions, 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11319696/)
