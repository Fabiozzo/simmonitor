# A2.7a–f · Shock distributivo, sepsi e coerenza emodinamica

## Prerequisito
A2.6a–f: commit 44d1c86, [CI 49991743964](https://github.com/Fabiozzo/simmonitor/actions/runs/49991743964) SUCCESS: 453/453 test unitari, 5 integrazioni passate, 5 archivi storici non disponibili, 842 rilevazioni. Il modello emorragico legacy rimane invariato.

## Scope
Modello adulto sperimentale `sepsisModel:2`, con `sepsisPhenotype:'hyperdynamic'|'vasoplegic'|'mixed'`. Opt-in in Regia e nell'editor, quattro lingue e tre esempi aggiuntivi. Scenari legacy e salvataggi precedenti non migrano. Il termine "iperdinamico" indica una funzione di pompa relativamente conservata con vasodilatazione, non una portata cardiaca imposta o una garanzia di CO superiore a una soglia.

## A2.7a – Macroemodinamica e fenotipi
Il motore autonomico, il circuito cuore-polmone e la farmacologia esistenti restano responsabili di flusso e pressione. L'infiammazione modula separatamente SVR, tono venoso e depressione contrattile. Perdita contrattile nominale 8/24/68 punti × indice pump; vasoplegia relativa 0,70/1/1. Nessun target PAM o CO artificiale. Noradrenalina e dobutamina utilizzano i moduli PK/PD già presenti.

## A2.7b – Perdita capillare e compartimenti
Il proxy di perdita plasmatica nativa evolve verso 0,20 × infiammazione (tau nominale 1800 s in fase attiva); riduce la volemia effettiva senza rappresentare emorragia. È redistribuzione, non eliminazione di acqua. L'infusione utilizza una sola volta il bilancio renale/vascolare esistente. La frazione di espansione vascolare dei cristalloidi a equilibrio viene ridotta da 0,25 a 0,25 × (1 − 0,60 × infiammazione), con scambio più rapido. Il bilancio del liquido somministrato resta intake − urine = vascular + interstitial. Il pool nativo redistribuito è un indice separato; non è un modello Starling dimensionale, né comprende la dinamica di albumina/Hb. L'indice di acqua polmonare segue carico infiammatorio, perdita e liquido trattenuto, con risposta ritardata di compliance e shunt. Non equivale a diagnosi o classificazione di ARDS.

## A2.7c – Microcircolazione e utilizzazione di ossigeno
La perfusione macro precedente (PAM e CO) concorre al reclutamento microcircolatorio, ma l'infiammazione limita il recupero; il carico di edema e un piccolo termine illustrativo di elevata esposizione vasopressoria possono ulteriormente limitarlo. Il termine vasopressorio non implica danno universale da noradrenalina, né deriva da una curva dose-risposta clinica. Il modello separa indice microcircolatorio, utilizzazione cellulare e clearance; riutilizza il limite di estrazione del modello metabolico V2 (prodotto degli indici e del limite di estrazione di base). Il bilancio DO2/VO2 rimane sistemico, senza una seconda sottrazione di consumo. Una SvO2 elevata può coesistere con deficit di utilizzazione, ma non è un indicatore diagnostico isolato. Non simula densità capillare misurata o funzione mitocondriale individuale.

## A2.7d – Metabolismo, respirazione e rene
Domanda metabolica, componente adrenergica/infiammatoria di lattato, clearance, debito di ossigeno e acidosi rimangono distinte. Temperatura e domanda infiammatoria sono ingressi separati; non è introdotta una curva di febbre. La risposta respiratoria integra infiammazione, pH, PaCO2 e SaO2 del campione precedente (tau nominale 18 s), rispettando apnea, arresto e controllo del ventilatore. L'indice di suscettibilità renale modula la filtrazione del motore esistente, senza forzare oliguria o anuria. Non simula creatinina, SOFA o AKI individuale.

## A2.7e – Controllo della fonte
Azione `{type:'control-infection'}`, solo nel modello V2. La fonte viene disattivata, ma l'infiammazione decade con tau nominale 7200 s; perdita, microcircolo, funzione di pompa, clearance e rene seguono le proprie dinamiche. L'azione non rappresenta un antibiotico specifico, cinetica microbica o successo clinico garantito. Nessun reset dei compartimenti metabolici.

## A2.7f – Verifica
`node scripts/a2-sepsis.mjs --json`: 3 fenotipi × 8 bracci (controllo non trattato, cristalloidi, vasopressore, esposizione maggiore, inotropo, combinazione, controllo fonte, combinazione + fonte) × 5 tempi (5 s, 1, 5, 15, 60 min) = 120 campioni. Gli input sono sintetici, non protocolli di gestione della sepsi. Verifiche: macro/micro dissociation, controllo fonte ritardato, bilancio fluidi, DO2/VO2, vincoli degli indici, apnea e replay JSON. Totale atteso dei banchi = 962. Candidato 562ba58, [CI 49994772359](https://github.com/Fabiozzo/simmonitor/actions/runs/49994772359): esito e traiettorie da riportare prima della chiusura.

## Riferimenti qualitativi verificati
- Cardiovascular Responses During Sepsis: https://doi.org/10.1002/j.2040-4603.2021.tb00154.x — eterogeneità del fenotipo emodinamico, disfunzione cardiaca e redistribuzione del flusso.
- The microcirculation and its measurement in sepsis: https://pmc.ncbi.nlm.nih.gov/articles/PMC5665123/ — disfunzione endoteliale, leak e perfusione eterogenea.
- Monitoring coherence between the macro and microcirculation in septic shock: https://pubmed.ncbi.nlm.nih.gov/32332288/
- Research progress on microcirculatory disorders in septic shock: https://pmc.ncbi.nlm.nih.gov/articles/PMC11309632/
- Bench-to-bedside review: Sepsis is a disease of the microcirculation: https://pmc.ncbi.nlm.nih.gov/articles/PMC1065042/ — limiti di lattato e SvO2 come indicatori unici.

I coefficienti, le costanti temporali e le soglie interne sono ipotesi didattiche, non derivazioni quantitative dei riferimenti. Nessuna validazione clinica, nessuna indicazione terapeutica e nessun rilascio implicito.

### Prima esecuzione del banco
Il banco dei 120 campioni è passato. La regressione ha rilevato un nome di fase troppo lungo (>60 caratteri) in un esempio V2; viene abbreviato senza cambiare il caso fisiologico. La correzione del drive limita inoltre il nuovo clamp ai soli profili embolico e settico, mantenendo la semantica preesistente altrove.

A 60 minuti, nel fenotipo vasoplegico, il controllo non trattato produce PAM 54 mmHg, CO 4,88 L/min, micro 0,422 e lattato 9,57 mmol/L. Il braccio pressore produce PAM 67, CO 4,73, micro 0,516 e lattato 8,00. Il braccio combinato con controllo della fonte produce PAM 85, CO 7,77, micro 0,718 e lattato 1,93. Sono traiettorie sintetiche, non valori attesi per un paziente. Nel fenotipo misto non trattato, SvO2 84% coesiste con lattato 17,01 e VO2 76,89 mL/min; è un estremo del modello di estrazione, non una previsione clinica. La moltiplicazione dei limiti di perfusione/utilizzazione può amplificare la gravità del difetto e richiede futura calibrazione quantitativa. Nessuna forzatura dei valori di lattato o saturazione.
