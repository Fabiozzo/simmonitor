# SimMonitor

Monitor multiparametrico per simulazione didattica. Una pagina con due viste:

- **Regia** (`#regia-NNNN`), sul telefono del formatore: ritmo, parametri, casi con storyboard.
- **Monitor** (`#monitor-NNNN`), sull'iPad: tracce e valori in tempo reale, allarmi sonori.

Strumento didattico, non è un dispositivo medico. I layout ricordano monitor reali ma non usano marchi o loghi.

## Struttura

- `public/index.html`: l'app completa (HTML, CSS, JS in un file).
- `src/worker.js`: Worker Cloudflare.
  - `GET /ws/NNNN`: WebSocket della sessione (Durable Object `Session`, conserva l'ultimo stato per 7 giorni).
  - `GET/PUT/DELETE /api/casi[/id]`: casi personali (Durable Object `Library`).
- `wrangler.jsonc`: configurazione.

## Pubblicazione su Cloudflare

Workers & Pages → Create → Import a repository → questo repository. Comando di build vuoto, comando di deploy `npx wrangler deploy`. Ogni push su `main` ripubblica.

Se Cloudflare segnala "This project is disconnected from your Git account" (Settings → Builds), i push non vengono pubblicati: premere **Manage** e dare all'app Cloudflare su GitHub l'accesso a questo repository.

## Nuova versione

Aumentare `APP_VERSION` e `APP_DATE` in `public/index.html`. Chi ha l'app aperta vede in prima pagina l'avviso "È disponibile la versione …" con il pulsante Aggiorna.

Facoltativo: per proteggere il salvataggio dei casi imposta un PIN in Settings → Variables and Secrets, come secret `EDIT_PIN`. In regia il PIN si inserisce nella scheda Casi.

## Lingue

Italiano, tedesco, francese e inglese. La lingua si sceglie in prima pagina (ricordata sul dispositivo); alla prima apertura segue la lingua del browser. Ogni testo dell'interfaccia passa da `T('testo italiano')`: le traduzioni sono nell'oggetto `TRD` (testo italiano → [de, fr, en]) e quelle dei casi precaricati in `CASE_TR`, entrambi in `public/index.html`. Un testo nuovo senza traduzione compare in italiano.

## Sviluppo locale

```
npm install
npm run dev
```
