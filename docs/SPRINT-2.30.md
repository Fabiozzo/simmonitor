# SIMTACT Medical 2.30-dev · Observer

L'Observer usa un invito privato di sessione emesso in **Configurazione e registro** dalla Regia. Si può aprire l'invito su un secondo dispositivo senza autenticarsi come formatore. La Regia può rigenerare o revocare l'invito e scollegare i dispositivi che lo usavano. Ogni sessione mantiene un solo invito attivo. I dispositivi che usano lo stesso invito condividono l'identità di registrazione.

Il cronometro misura il tempo trascorso dall'inizio dell'esercitazione, anche quando il simulatore è in pausa, e si ferma alla conclusione. I timer di categoria sono contestuali. Regia e Observer usano **Registra evento**, con categorie allo stesso livello, accesso alla cronologia e configurazione locale di scorciatoie e farmaci preferiti. Sullo stesso browser si possono impostare scorciatoie diverse per scenario.

Una registrazione descrive ciò che è accaduto nell'esercitazione e non impartisce comandi. Si può indicare un momento precedente e correggere un evento mantenendo la traccia originale. La Regia può correggere tutte le osservazioni. L'Observer può correggere quelle associate al proprio invito. Le corrispondenze con Regia o dispositivi richiedono un abbinamento esplicito, conservano entrambe le provenienze e lasciano visibili le ambiguità. La cronologia e le esportazioni restano nel Debriefing esistente. [Contratto del registro](EVENT-ENGINE.md#osservazioni-dalla-230)

La 2.30 parte dal checkpoint 2.29.1 e usa il Worker isolato DEV 229 con i binding di sessione e libreria esistenti. Il modulo usa dati sintetici per esercitazioni. Il futuro modulo clinico LIVE resta separato.

## Verifiche

- Suite Node con regressioni di sincronizzazione, diagnostica e fisiologia. Le integrazioni Miniflare coprono accessi, telemetria, storico e isolamento tenant. Una copia SQLite creata con il checkpoint 2.29.1 è stata riaperta con la 2.30 e conserva EGA e CRM oltre alla nuova traccia di correzione.
- In Chromium, il flusso Observer è stato verificato con contesti browser separati a 360, 390, 768 e 1366 px, in IT, DE, FR ed EN. La prova copre invito, cronometro, registrazione rapida, preferiti, retrodatazione, correzioni, correlazione da monitor, Debriefing e revoca. Il pilot Regia copre fino a 1440 px, due dispositivi, cambio modalità, RCP e ROSC, terapie, prelievo EGA e pubblicazione.
- Il bundle di rilascio usa esclusivamente `wrangler.dev-229.jsonc`, con `SESSION`, `LIBRARY` e `ASSETS`.

La prova con formatori su dispositivi fisici resta aperta.
