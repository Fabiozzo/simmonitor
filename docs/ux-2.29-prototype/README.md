# Revisione UX 2.29

Apri il [sito di revisione](https://simtact-ux-229-review.curvedmedal7.chatgpt.site/review.html) oppure apri [review.html](review.html) da una copia locale. La pagina consente di aprire un mockup alla volta e di vedere le rispettive catture desktop e smartphone.

| Schermata | Mockup | Desktop 1440 px | Smartphone 390 px |
| --- | --- | --- | --- |
| Regia | [Scenario ibrido](console.html) · [Sessione manuale](console.html?modalita=manuale) | [Scenario ibrido](screenshots/regia-desktop.png) | [Sessione manuale](screenshots/regia-smartphone.png) |
| Preleva EGA | [Mockup](ega.html) | [Scelta della fonte](screenshots/ega-desktop.png) | [Compilazione manuale](screenshots/ega-smartphone.png) |
| Observer | [Mockup](observer.html) | [Pulsanti e registro](screenshots/observer-desktop.png) | [Registrazione rapida](screenshots/observer-smartphone.png) |
| Debriefing | [Mockup](debrief.html) | [Riepilogo](screenshots/debriefing-desktop.png) | [Riepilogo](screenshots/debriefing-smartphone.png) |

[Analisi e criteri di approvazione](UX-2.29.md) · [Prima bozza](bozza.html)

I file HTML, CSS e JavaScript costituiscono i sorgenti del sito statico. I controlli della Regia sono dimostrativi e si ripristinano alla ricarica. Le altre tavole mostrano moduli, stati e pannelli navigabili con dati sintetici. Il ramo di revisione è circoscritto alla progettazione e alle evidenze visive.

## Verifiche

Chromium a 1440, 768, 390 e 360 px. Verificati trascinamento, tastiera, immissione precisa, riscontro di PA incoerente, stati di autorità, pausa, perdita di telemetria di esempio, collegamenti locali, 16 stati EGA e apertura dei pannelli Observer e Debriefing. Passati i 32 file della baseline con `node --test tests/*.test.mjs`. La prova con un formatore su dispositivi fisici rimane aperta.
