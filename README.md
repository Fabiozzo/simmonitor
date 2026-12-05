# SimMonitor

Monitor multiparametrico per simulazione didattica. Una pagina con due viste:

- **Regia** (`#regia-NNNN`), sul telefono del formatore: ritmo, parametri, casi con storyboard.
- **Monitor** (`#monitor-NNNN`), sull'iPad: tracce e valori in tempo reale, allarmi sonori.

Strumento didattico, non è un dispositivo medico. I layout ricordano monitor reali ma non usano marchi o loghi.

## Struttura

- `public/index.html`: l'app completa (HTML, CSS, JS in un file).
- `public/admin.html`: pannello super-admin (clienti) e amministrazione della struttura (utenti, logo, password).
- `src/worker.js`: Worker Cloudflare.
  - `GET /ws/NNNN`: WebSocket della sessione (Durable Object `Session`, conserva l'ultimo stato per 7 giorni).
  - `GET/PUT/DELETE /api/casi[/id]`: casi personali (Durable Object `Library`).
- `wrangler.jsonc`: configurazione.

## Versione multi-cliente (dalla 2.0)

Quando il Worker ha il database D1 `DB`, il sito diventa multi-cliente:

- **Clienti (strutture)** con nome, logo, colore e spazio per i file. Si creano dal pannello `/admin.html` entrando come super-admin (utente `admin`, password = secret `SUPERADMIN_PASSWORD`).
- **Utenti per cliente** con tre ruoli: `admin` (utenti e logo), `formatore` (regia, casi, esami), `dispositivo` (solo monitor, ventilatore e schermo partecipanti, per i tablet del corso).
- **Casi** salvati per cliente in D1 (tabella `cases`). Il pulsante "Importa i casi della versione precedente" copia in un cliente i casi del vecchio archivio comune.
- **Esami del caso**: radiografie, ECG, ecografie (video), PDF in R2 (`MEDIA`, cartella per cliente); esami di laboratorio come dati in D1. Dalla scheda Esami della regia si mostrano sul monitor, sullo **schermo partecipanti** (`#schermo-NNNN`) o su entrambi. Nel caso si possono collegare gli esami e mostrarne uno all'inizio di una fase.
- **Indirizzo del cliente**: senza dominio, `https://<sito>/?c=<codice>` (oppure il codice nel login). Con un dominio proprio imposta la variabile `BASE_DOMAIN` (es. `simmonitor.ch`) e una route `*.simmonitor.ch/*` sul Worker: ogni cliente apre `https://<codice>.simmonitor.ch` e il campo codice sparisce dal login.
- Le tabelle si creano da sole alla prima richiesta (`ensureSchema` in `src/worker.js`).
- Sicurezza: password PBKDF2, cookie HttpOnly per 30 giorni, blocco dopo 10 tentativi errati in 15 minuti, header `x-sm` obbligatorio sulle modifiche, ogni sessione live separata per cliente.

- **Email e password dimenticata** (dalla 2.2): ogni utente può avere un'email; si accede con nome utente o email. "Password dimenticata?" nel login manda un link valido 2 ore; l'amministratore può inviare a un utente un link valido 72 ore (anche alla creazione, senza scegliere la password). Invio tramite Resend: secret `RESEND_API_KEY` e variabile `MAIL_FROM` (es. `SimMonitor <noreply@tuodominio.ch>`). Senza queste due impostazioni il link "Password dimenticata?" non compare.
- **Demo** (dalla 2.2): dal login "Apri la demo" usa regia, monitor e ventilatore con i casi di esempio, senza accesso; le sessioni demo sono separate (`demo-NNNN`), niente salvataggi né esami.
- **Limiti di allarme sul defibrillatore/monitor** (dalla 2.3): toccando un parametro (FC, NIBP, ART, EtCO2/FR, SpO2, Temp) si apre la finestra dei limiti con Allarmi attivati/disattivati, superiore e inferiore con le frecce, OK/Annulla. Toccando la campanella in alto si vede la tabella di tutti i limiti. I limiti di FC, SpO2 inf., NIBP e FR vanno anche alla regia; ogni modifica compare nel registro della regia.

Da 2.28 le sessioni demo assegnano un invito privato alla regia. Il codice a quattro cifre collega i dispositivi partecipanti. Sul Worker DEV senza `DB` l'archivio precedente è in sola lettura e le copie private appartengono alla stanza che le ha create. Usa esclusivamente dati sintetici. [Uso e limiti del DEV](docs/SECURITY-REVIEW.md#superficie-dev-pubblica)

## Pubblicazione su Cloudflare

La configurazione del ramo di sviluppo è `wrangler.dev.jsonc`. Solo dopo il collaudo, il rilascio DEV usa `npx wrangler deploy --config wrangler.dev.jsonc`. `wrangler.staging-multi.jsonc` serve al collaudo locale sintetico. La configurazione predefinita riguarda la produzione, con gate e autorizzazioni separati. [Stato dei rilasci](docs/PRODUCTION-READINESS.md)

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

## Manuali di riferimento

Indice dei manuali operatore usati per le verifiche (defibrillatore, monitor posto letto, ventilatori) e sezioni utili: [docs/manuali.md](docs/manuali.md). I PDF non sono nel repository.
