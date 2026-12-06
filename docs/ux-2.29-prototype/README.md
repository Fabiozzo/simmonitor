# Revisione UX 2.29

Apri il [sito di revisione](https://simtact-ux-229-review.curvedmedal7.chatgpt.site/review.html) oppure apri [review.html](review.html) da una copia locale. La pagina consente di aprire un mockup alla volta e di vedere le rispettive catture desktop e smartphone.

| Schermata | Mockup | Desktop | Smartphone |
| --- | --- | --- | --- |
| Regia · Revisione 1 | [Scenario ibrido](console.html) · [Sessione manuale](console.html?modalita=manuale) | [1280 × 720](screenshots/regia-1280x720.png) · [1366 × 768](screenshots/regia-1366x768.png) · [1440 × 900](screenshots/regia-1440x900.png) | [360 × 800](screenshots/regia-360x800.png) · [390 × 844](screenshots/regia-390x844.png) |
| Preleva EGA | [Mockup](ega.html) | [Scelta della fonte](screenshots/ega-desktop.png) | [Compilazione manuale](screenshots/ega-smartphone.png) |
| Observer | [Mockup](observer.html) | [Pulsanti e registro](screenshots/observer-desktop.png) | [Registrazione rapida](screenshots/observer-smartphone.png) |
| Debriefing | [Mockup](debrief.html) | [Riepilogo](screenshots/debriefing-desktop.png) | [Riepilogo](screenshots/debriefing-smartphone.png) |

[Analisi e criteri di approvazione](UX-2.29.md) · [Prima bozza](bozza.html)

I file HTML, CSS e JavaScript costituiscono i sorgenti del sito statico. I controlli della Regia sono dimostrativi e si ripristinano alla ricarica. Le altre tavole mostrano moduli, stati e pannelli navigabili con dati sintetici. Il ramo di revisione è circoscritto alla progettazione e alle evidenze visive.

## Verifiche

Chromium a 1440, 768, 390 e 360 px. Verificati trascinamento, tastiera, immissione precisa, riscontro di PA incoerente, stati di autorità, pausa, perdita di telemetria di esempio, collegamenti locali, 16 stati EGA e apertura dei pannelli Observer e Debriefing. Passati i 32 file della baseline con `node --test tests/*.test.mjs`. La prova con un formatore su dispositivi fisici rimane aperta.

### Regia · Revisione 1

Layout desktop e smartphone approvato in `acae6cb`. Le tavole e le catture rimangono il riferimento per le prove di usabilità. [Approvazione e requisiti per l’implementazione](UX-2.29.md#regia-approvata)

La testata integra scenario, fase, controllo, connessione e pausa. Le misure dell’anteprima includono FC, SpO₂, FR, EtCO₂, temperatura, NIBP e ART con PAM. La regia mantiene i vitali accanto al monitor e apre le azioni in pannelli contestuali. Sul telefono, la barra inferiore rimane accessibile durante le modifiche.

I controlli riprendono gli intervalli dello stato e dell’editor di scenario, inclusi SpO₂ fino a 0 e temperatura fino a 25 °C. Il selettore contiene le 15 voci della regia, comprese le due varianti sinusali, e offre l’opzione TV con polso. I valori mostrati sono dimostrativi.

Verificata in Chromium a 1280 × 720, 1366 × 768, 1440 × 900, 360 × 800 e 390 × 844. Su smartphone la tastiera è stata simulata riducendo il viewport con il campo numerico attivo.
