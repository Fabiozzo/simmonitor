# A2.3d · Tre profili sperimentali di BPCO riacutizzata

In **Regia → Esempi fisiologici** cercare «BPCO riacutizzata». Ai casi esistenti si aggiungono tre varianti dinamiche duplicabili. Il profilo è visibile nel titolo, da considerare nel briefing. La fase di rivalutazione lascia evolvere il paziente. In NIV la CO₂ si valuta tramite EGA. Nessun esito è associato al nome o al minuto di simulazione.

## Ipotesi di lavoro

Stesso paziente sintetico di 71 anni, FR 30/min, SpO₂ 86%, PaCO₂ 8,53 kPa, bicarbonato 32,2 mmol/L. FiO₂ iniziale 0,24, senza erogazione automatica della NIV. La variabilità fisiologica è attiva negli esempi. La tabella indica i parametri scelti per confrontare i meccanismi.

| Variante | R cmH₂O·s/L | C mL/cmH₂O | RC s | Riserva iniziale | Forza relativa |
|---|---:|---:|---:|---:|---:|
| Riserva conservata | 22 | 60 | 1,32 | 85% | 100% |
| Iperinflazione dinamica | 25 | 70 | 1,75 | 85% | 100% |
| Debolezza diaframmatica | 22 | 60 | 1,32 | 60% | 93% |

La costante RC maggiore rallenta lo svuotamento. La PEEP intrinseca dipende anche dal tempo espiratorio e dal volume corrente. Nel terzo caso la minore forza si somma alla riduzione della riserva. Questa è un’ipotesi semplificata sulla forza complessiva dei muscoli inspiratori. Il modello non isola il diaframma dagli accessori.

Nella copia del caso, in **Configurazione avanzata del paziente → Respirazione iniziale**, la riserva descrive lo stato di partenza e può recuperare. La forza inspiratoria relativa resta stabile e moltiplica sia il contributo spontaneo al volume sia il carico tollerabile della [A2.3c](A2-3C-FATICA.md). Il limite 30–100% è tecnico, con 100% implicito nei casi precedenti. Nessuna conversione da ecografia o pressione transdiaframmatica. La pressione erogata dal ventilatore resta indipendente dalla forza.

## Confronto riproducibile

NIV immediata con PEEP 5 cmH₂O, FiO₂ 0,30, altezza 174 cm e variabilità disattivata. Risultati a 60 minuti. I valori di supporto sono condizioni di prova del software.

| Variante | ΔPS cmH₂O | FR/min | PEEPi cmH₂O | VA L/min | PaCO₂ kPa | pH |
|---|---:|---:|---:|---:|---:|---:|
| Riserva conservata | 6 | 23 | 2,92 | 3,34 | 7,33 | 7,369 |
| Iperinflazione dinamica | 6 | 30 | 4,83 | 2,65 | 9,15 | 7,289 |
| Debolezza diaframmatica | 6 | 31 | 3,81 | 2,52 | 9,70 | 7,268 |
| Riserva conservata | 10 | 19 | 2,01 | 3,80 | 6,32 | 7,423 |
| Iperinflazione dinamica | 10 | 21 | 3,44 | 3,60 | 6,77 | 7,398 |
| Debolezza diaframmatica | 10 | 20 | 2,23 | 3,70 | 6,57 | 7,409 |

A ΔPS 6 le ultime due varianti trattengono CO₂ per meccanismi diversi. A ΔPS 10 la PaCO₂ scende in tutte. Nel caso con debolezza a ΔPS 7 sale inizialmente a 8,77 kPa a 15 minuti e poi scende a 8,00 a un’ora. Questi andamenti non definiscono soglie di successo o criteri di intubazione.

Con variabilità attiva e cinque minuti prima della NIV, la VA spontanea è rispettivamente 2,62, 2,36 e 1,46 L/min. L’ultima variante raggiunge SpO₂ 76% e rimane severa. La prima ipotesi con riserva 40% e forza 75% in aria ambiente azzerava la VA entro due minuti. Per offrire tempo didattico si sono modificati sia i parametri muscolari sia la FiO₂ iniziale comune. Il contributo di ciascuna modifica a questo confronto preliminare non è isolato.

## Evidenze e limiti

[Marchioni et al., Critical Care 2018](https://doi.org/10.1186/s13054-018-2033-x) riportano in 75 pazienti un maggior rischio di insuccesso della NIV in presenza di disfunzione diaframmatica ecografica (RR 4,4). [Marchioni et al., 2019](https://doi.org/10.2147/COPD.S219125) descrivono una correlazione inversa fra pressione transdiaframmatica e PEEP intrinseca dinamica nei pazienti con insuccesso. [Hess, 2023](https://doi.org/10.4187/respcare.11069) descrive i meccanismi dell’intrappolamento. I profili isolano per la didattica fenomeni spesso concomitanti. Le percentuali impostate sono sperimentali. Nessuna stima della probabilità individuale di insuccesso. Rimane aperta la sovrastima del recupero osservata in A2.3c.

## Riproduzione e verifiche

```sh
node scripts/a2-phenotypes.mjs
node --test tests/a2-phenotypes.test.mjs
node --test tests/*.test.mjs
node --test tests/{dev-room,device-telemetry,history-upgrade,observer-access,presentation-access}.integration.mjs
```

408 test superati, 5 integrazioni superate, 5 verifiche storiche saltate per archivi assenti. Verificati i 15 esempi in quattro lingue, la continuità JSON e la proiezione al ventilatore. Logica del campo avanzato provata con DOM simulato. Chromium assente, verifica grafica ancora da eseguire. Nessun deploy.
