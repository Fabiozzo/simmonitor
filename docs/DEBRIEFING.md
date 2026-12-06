# Debriefing

## Durante l'esercitazione

La scheda Live conserva l'anteprima monitor e i comandi operativi. Gli ultimi eventi confermati compaiono nel riquadro della cronologia. Apri **Annota CRM**, scegli una categoria, scrivi una nota breve e, se serve, indica un punto positivo, un punto da discutere o un'osservazione neutra.

Le categorie sono leadership, comunicazione, comunicazione a circuito chiuso, distribuzione dei compiti, consapevolezza della situazione, processo decisionale, uso delle risorse e sicurezza. Le annotazioni sono visibili alle regie della sessione e confluiscono nei rapporti esportati. Usa esclusivamente dati sintetici.

## Dopo l'esercitazione

1. Apri **Debriefing** e scegli l'esercitazione. La panoramica mostra scenario, durata reale e stato. Un riavvio archivia l'esercitazione precedente. Da una sessione libera senza fisiologia in esecuzione puoi usare **Concludi esecuzione**.
2. Nella cronologia ogni riga riporta il tempo trascorso e la provenienza. Una corrispondenza confermata raccoglie comando e osservazione in un'unica riga. I possibili duplicati rimangono separati e segnalati. Seleziona un evento per vedere orario osservato, registrazione, tempo simulato quando presente e traccia delle correzioni. **Filtra la cronologia** dà accesso anche agli eventi tecnici.
3. Usa **Parametri prima e dopo** per leggere i campioni originali conservati vicino all'evento. **Vedi nei trend** apre il grafico sullo stesso istante. Le serie distinguono i valori del paziente simulato, i valori impostati temporaneamente e le letture del monitor. Gli estremi storici conservano i propri orari e i periodi senza campioni rimangono vuoti.
4. Apri **Terapie e procedure** per tempi, farmaci, infusioni, dose e via disponibili. In **EGA e reperti pubblicati** puoi confrontare più prelievi in unità comuni e consultare i reperti ancora in archivio. Il confronto indica la provenienza degli analiti e lascia vuote le celle prive di dati.
5. In **Osservazioni e feedback** trovi i punti positivi e gli aspetti da discutere indicati da Regia e Observer. Puoi aggiungere un'osservazione, anche al momento del cursore, e salvare separatamente conclusioni e obiettivi di apprendimento per quella prova.
6. **Presenta** apre la vista da proiettare. **Rapporto e opzioni** offre JSON, CSV degli eventi e **Stampa / PDF**. Il documento stampabile conserva cronologia, provenienza, correzioni, feedback, conclusioni, obiettivi e perdite di conservazione note.

**Metriche RCP** compare quando il modello ha registrato un episodio pertinente. No-flow, low-flow, durata dell'arresto, frazione di compressione, interruzioni e tempo al ROSC provengono dai contatori del modello. Gli shock osservati sui monitor e quelli confermati in regia hanno contatori distinti. Gli intervalli tra dosi usano il tempo simulato quando disponibile per entrambi i punti. Il formatore interpreta contributi, contesto e decisioni del team.

## Proiezione da un secondo dispositivo

Per un'esercitazione conclusa apri **Rapporto e opzioni → Invito alla presentazione**. Il link privato apre in sola lettura la sintesi di quella prova, con cronologia, osservazioni e obiettivi. La vista condivisa si aggiorna al ricaricamento. **Presenta** dalla Regia include anche i valori EGA. Grafici e allegati si consultano nelle rispettive sezioni della Regia. Puoi rigenerare o revocare il link. Scade insieme alla cronologia della prova e la sua validità non dipende dal codice pubblico.

## Conservazione e limiti

Ogni sessione conserva fino a quindici esecuzioni. Le esecuzioni concluse scadono dopo sette giorni, entro la durata residua della sessione. I trend più vecchi mostrano con cerchi vuoti gli estremi registrati in finestre da uno o cinque minuti, fino a quindici minuti sotto pressione di conservazione. Il testo sotto il grafico indica la risoluzione effettiva. Una lettura indisponibile resta distinta da una misura numerica.

Le ripetizioni di alcune osservazioni dei monitor compaiono nella cronologia con il loro conteggio. Le terapie, gli shock, il ROSC, i cambi di fase, le azioni sulle cause e le note CRM hanno precedenza sul traffico ripetitivo. Quando i limiti obbligano a rimuovere dati, il riepilogo, il JSON e il CSV riportano le perdite. Esporta una copia sintetica prima della scadenza se serve alla revisione. La riservatezza dei file esportati dipende da come il formatore li conserva o li condivide.

I rapporti sono marcati come documentazione di simulazione. I campioni numerici hanno frequenza inferiore alla visualizzazione Live e la disponibilità degli allegati dipende dall'archivio. Il futuro modulo clinico LIVE resta separato. [Contratto e limiti](EVENT-ENGINE.md)

## Verifica 2.31-dev

Il rilascio parte dalla 2.30-dev pubblicata. La prova d'aggiornamento riapre una copia SQLite creata con quel commit, conserva annotazioni e correzioni Observer e ritrova dopo il riavvio anche gli obiettivi aggiunti. I test Chromium coprono desktop, tablet e smartphone nelle quattro lingue, l'invito privato, il confronto di due EGA, i campioni selezionati e il PDF A4. La prova su dispositivi fisici con formatori resta aperta.
