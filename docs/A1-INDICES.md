# A1 · Variazione della pressione pulsatoria e della gittata sistolica

Modello didattico per adulti in scenario fisiologico. PPV e SVV sono osservazioni simulate. I coefficienti non sono validati per uso clinico.

## Come provare la funzione

1. Duplica un esempio fisiologico. Nella configurazione avanzata del paziente attiva **Variabilità cardiorespiratoria**. Se vuoi anche il bilancio dei cristalloidi, imposta la riserva renale. Salva e avvia la copia.
2. In regia attiva ART. Collega il ventilatore e seleziona la ventilazione invasiva controllata. Per la prova di simulazione scegli **Nessun respiro spontaneo** a ventilatore acceso. La presenza di sforzo viene valutata sul paziente simulato.
3. Controlla **Fisiologia cardiopolmonare**. La regia mostra la raccolta di tre respiri completi dopo lo scarto del primo ciclo parziale. Con FR 14 occorrono circa 13–18 s simulati, a seconda della fase di partenza. Vengono mostrate PPV e SVV in percentuale, oppure il motivo della mancata misura.
4. Sul monitor ICU abilita la PPV nel menu della pressione arteriosa. La PPV richiede un segnale utilizzabile, un canale sistemico (ABP, ART o Ao) e assenza di limitazioni. Durante l'azzeramento compare un trattino. La SVV rimane in regia perché il dispositivo non dispone di una misura indipendente della gittata. Nessun valore è ricostruito dalla sola sistolica, anche nei casi tradizionali.
5. Passa a NIV, ripristina un drive spontaneo oppure avvia il PLR. Osserva la sospensione degli indici. Alla ripresa servono cicli nuovi. Per confrontare le prove mantieni le altre condizioni costanti.

## Misura

Il server usa il tempo simulato. In ventilazione meccanica passiva ricostruisce ogni sistole anche quando due battiti cadono nello stesso passo. Il segnale respiratorio usa fase, volume espirato, pressione elastica (plateau meno PEEP totale), gradiente di ritorno venoso, congestione sinistra e sensibilità del ventricolo destro al postcarico. Il contributo ritardato interpola le insufflazioni precedenti con uno scarto di 2,5 battiti. Una componente vascolare modifica anche l'ampiezza della pressione pulsatoria.

Per ogni battito il motore applica alla gittata sistolica media del passo una modulazione respiratoria diretta e una ritardata. Le stesse componenti entrano nella pressione arteriosa simulata. La PP usa sistolica meno diastolica prima dell'arrotondamento finale. Il monitor riceve l'ultimo campione pressorio del passo. Il calcolo degli indici conserva anche i battiti intermedi. Le due grandezze condividono parte del modello e non rappresentano due conferme cliniche indipendenti.

Per ciascun respiro e per ciascuna grandezza X si calcola **200 × (Xmax − Xmin) / (Xmax + Xmin)**. La PPV usa la PP, la SVV usa la SV. Il risultato è la media mobile di tre escursioni percentuali, ciascuna con almeno tre battiti. Il calcolo non modifica il baroriflesso, la portata media o i gas ematici. I campioni e gli estremi restano nella sessione. Solo la PPV qualificata è trasmessa al monitor.

## Interpretazione

- **Misura sospesa** in assenza di ART, con sforzo spontaneo, NIV anche in backup, ventilazione manuale, ritmo non sinusale, bassa pulsatilità, disconnessione, arresto, transizione dopo ROSC, PLR o valori temporanei di scenario. Il cambio delle principali impostazioni ventilatorie azzera la finestra. La pausa congela il tempo e nasconde la misura.
- **Interpretazione limitata** con VT espirato inferiore a 8 mL/kg di peso predetto, compliance ≤30 mL/cmH₂O, rapporto FC/FR ≤3,6, profilo di insufficienza destra o embolia polmonare, oppure postcarico destro relativo superiore a 1,5. Dove i campioni sono sufficienti i valori restano visibili al formatore con le avvertenze. Il monitor mostra un trattino.
- Questi criteri sono scelte conservative per la didattica. Non sono obiettivi ventilatori. Non vengono assegnati colori o giudizi automatici sulla risposta ai liquidi. Cambi rapidi di terapia o patologia possono alterare gli estremi. Non sono modellati torace aperto, pressione addominale, smorzamento del catetere o algoritmi proprietari di analisi del contorno del polso.

[Raccomandazioni sul monitoraggio emodinamico](https://doi.org/10.1007/s10877-024-01132-7) e [revisione su risposta e tolleranza ai liquidi](https://pmc.ncbi.nlm.nih.gov/articles/PMC13678481/) forniscono il contesto qualitativo. La finestra, i guadagni e il criterio numerico di postcarico destro sono ipotesi del simulatore.

## Confronto riproducibile

Eseguire `node scripts/indices-response.mjs`. Prova sintetica a 60 s, senza progressione, FR 14/min, PEEP 5 cmH₂O, VT impostato 600 mL salvo indicazione diversa. I valori riportati sono calcolati prima dell'arrotondamento a percentuali intere in regia.

| Profilo | PPV | SVV | Monitor ICU con ART |
|---|---:|---:|---|
| Perdita ematica stabilizzata | 16,8% | 16,4% | 17% |
| Sepsi | 10,4% | 9,9% | 10% |
| Insufficienza destra | 15,7% | 15,1% | — |
| Scompenso congestizio | 9,1% | 7,7% | 9% |
| Perdita ematica, VT 420 mL | 10,5% | 9,8% | — |
| NIV-ST o sforzo spontaneo | — | — | — |

Nel secondo confronto lo script attiva il bilancio renale e duplica lo stato a 60 s. Nei successivi 300 s un ramo riceve 500 mL simulati di cristalloidi, l'altro prosegue senza apporto. A parità di tempo la SV media differisce del +11,0% nella perdita ematica e del −0,7% nell'insufficienza destra, pur con PPV iniziali vicine. Il confronto riguarda solo questi scenari.

Codice in `src/session-variability.js` e `src/session-indices.js`. Prove mirate con `node --test tests/dynamic-indices.test.mjs tests/monitor-telemetry-capture.test.mjs`. Il test WebSocket in `tests/device-telemetry.integration.mjs` verifica la rimozione immediata della PPV al passaggio in NIV-ST.
