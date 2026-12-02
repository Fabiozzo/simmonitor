# Revisione 2.21 · compatibilità multi-tenant e piano di staging

## Esito della revisione locale

La telemetria continua a usare il WebSocket della pagina. Il Worker confronta l’header `Origin` del browser con l’origine dell’URL richiesto, includendo schema, hostname e porta. In modalità multi-tenant, verifica il cookie e il ruolo all’upgrade. Su un sottodominio riconosciuto da `BASE_DOMAIN`, il tenant del cookie deve coincidere con il tenant del sottodominio. Il Durable Object è individuato dal tenant autenticato e dal codice di sessione. Il Worker conserva un namespace distinto per la demo.

| Percorso verificato | Risultato atteso e osservato |
| --- | --- |
| Host personalizzato indipendente dalla base dei sottodomini | Login con codice struttura, cookie locale all’host, WebSocket con la stessa origine |
| Sottodominio del cliente | Login sul tenant del sottodominio anche se il client indica un altro tenant nel corpo della richiesta |
| Stesso tenant e stesso codice da due host ammessi | Regie autenticate ricevono il medesimo campione dal monitor |
| Origine del sottodominio fratello, schema o porta diversi | Upgrade rifiutato con 403 anche in presenza di un cookie valido per l’host richiesto |
| Cookie valido di un altro tenant, anche con Origin corretto | Upgrade rifiutato con 401 |
| Tenant diverso con lo stesso codice, altro codice nello stesso tenant, demo con lo stesso codice | Nessun campione ricevuto dal monitor del tenant di prova |
| Ruolo dispositivo che richiede Regia | Upgrade rifiutato con 403 |
| Regia o ventilatore che tenta di pubblicare un campione | Il campione viene rifiutato. Monitor e ventilatore non ricevono il flusso della Regia |

Il test `node --test --test-isolation=none tests/device-telemetry.integration.mjs` usa il Worker effettivo in Miniflare con D1 sintetico in memoria e host sotto `.test`. Il login effettivo restituisce cookie `HttpOnly`, `SameSite=Lax`, `Secure` su HTTPS e senza attributo `Domain`. Il test riusa ciascun cookie sull’host di emissione per verificare l’upgrade. La protezione originaria rimane invariata. I client WebSocket senza `Origin`, usati anche per integrazioni, passano comunque per l’autorizzazione del Worker. Il test locale non verifica il comportamento dei cookie nel browser attraverso DNS, TLS e routing Cloudflare reali.

Il codice riconosce direttamente `<slug>.<BASE_DOMAIN>`. Un alias esterno a quel dominio può servire la stessa applicazione e selezionare la struttura tramite login. L’associazione automatica di un hostname esterno arbitrario a un tenant richiederebbe una mappatura dedicata. L’isolamento applicativo verificato non implica che tali alias siano già configurati su Cloudflare.

## Piano di staging prima del merge

1. **Risorse separate.** Approvare una configurazione dedicata, ad esempio `wrangler.staging-multi.jsonc`, per un Worker `simtact-staging-multi`. Collegare esclusivamente un nuovo D1 al binding `DB`, un nuovo bucket R2 al binding `MEDIA` e Durable Object `SESSION` e `LIBRARY` nel namespace del Worker di staging. Riprendere lo schema e le migrazioni del codice. Conservare separatamente il DEV attuale e il suo file `wrangler.dev.jsonc`. [Riferimento Cloudflare per configurazione e binding](https://developers.cloudflare.com/workers/wrangler/configuration/)
2. **Indirizzi.** Scegliere una zona destinata allo staging, impostare `BASE_DOMAIN` sulla base approvata e configurare due sottodomini sintetici più un alias indipendente per il percorso con codice struttura. Usare Custom Domains espliciti nello staging. Verificare che ogni hostname risolva verso il Worker di staging e che il browser apra `wss://` sullo stesso host della pagina. [Riferimento Cloudflare per Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. **Fixture.** Creare due tenant sintetici e utenti distinti per admin, formatore e dispositivo. Riutilizzare intenzionalmente uno stesso codice sessione nei due tenant. Preparare casi, risultati e asset creati per il test. Usare credenziali dedicate allo staging attraverso i secret del Worker e disabilitare integrazioni non necessarie come l’invio di email. Il primo passaggio usa solo binding locali. [Riferimento Cloudflare per sviluppo locale e binding](https://developers.cloudflare.com/workers/local-development/)
4. **Gate di verifica.** Registrare nome e binding risolti dal dry-run della sola configurazione di staging. Verificare nella pagina l’autenticazione, i cookie host-only, il rifiuto cross-origin tra host apparentati, le prove positive per i tre host, la segregazione tra tenant, ruoli e sessioni e la separazione demo. Su R2, caricare un file sintetico per tenant e verificare che l’altro tenant non lo elenchi né lo scarichi. Coprire riconnessione, pulsante Manuale, clock e passaggio a proiezione locale durante un’interruzione di telemetria.
5. **Evidenza e chiusura.** Allegare alla revisione il commit servito, i nomi dei binding di staging e gli esiti della matrice. Il merge su `main` resta subordinato a un collaudo positivo con routing TLS e binding D1/R2 realmente isolati, verificato dal responsabile del progetto.

Questa revisione non ha creato risorse pubbliche, collegato D1/R2 remoti, pubblicato Worker o modificato infrastruttura di produzione.
