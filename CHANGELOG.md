# SIMTACT Medical — development changelog

The original SimMonitor history remains in Git. This file records SIMTACT DEV milestones, not production releases. All physiology remains an unvalidated educational approximation.

## 2.35-dev — 2026-12-17 (experimental DEV candidate)

- Includes the published 2.34-dev A1–A3 consolidation: 22 cases, four languages, integrated adult physiology, 1092 A2 samples and A3 benchmarking. Frozen previous DEV: 34bc980.
- A4 opt-in clinical refinement for COPD, left-heart edema and sepsis V2. A3 remains default for existing and newly authored cases unless the instructor selects A4. No automatic migration.
- 1296 A4 observations; 471/471 unit tests, 5/5 available integration tests, 5 historical checks unavailable; Chromium and DEV dry-run passed for 5a770e2.
- Experimental, not clinically validated. COPD lower-support hypercapnia and severe septic extraction remain open; compare models in A5.
- Publication subject to deployment verification; PROD unchanged.

## 2.34-dev — 2026-12-17

- Published A1–A3 physiological consolidation; 466 unit tests, 5 available integration tests and browser smoke. Frozen release commit 34bc980; deployment CI 50008616352.

## 2.33-dev — 2026-12-06

### Menu della Regia essenziale

- Il menu mostra cinque voci: Scenari, Monitor e allarmi, Collegamenti e inviti, Debriefing, Impostazioni avanzate. «Scenario e fasi» si aggiunge solo con un caso caricato.
- Allarmi, unità della CO₂ e guasti simulati dei sensori passano nella pagina Monitor e allarmi.
- Fisiologia (manuale o integrata, transizione dei vitali, volume), patologie e archivio esami passano nelle Impostazioni avanzate, insieme ai parametri specialistici.

### Menu della Regia senza doppioni e pagina Impostazioni avanzate

- Toglie dal menu le voci già raggiungibili dalla pagina principale: Ventilatore (Azioni → Respirazione), Impostazioni esami (Azioni → Esami) e Interventi ed eventi (Rianimazione, Terapie, Registra evento). «Scenario e fasi» compare solo con un caso caricato. «Archivio esami» compare solo quando l'archivio della struttura è attivo.
- Raccoglie in una pagina «Impostazioni avanzate» le riserve del baroriflesso, i parametri del modello emodinamico, le impostazioni avanzate delle patologie, la meccanica fine del polmone e le impostazioni metaboliche. I pannelli di tutti i giorni mostrano solo i comandi comuni; preset del polmone e respiro spontaneo restano in Respirazione.

### CO₂ in kPa come unità predefinita

- Le nuove sessioni mostrano e impostano EtCO₂ in kPa. Il valore resta salvato in mmHg; la scelta mmHg rimane nelle impostazioni del monitor e viene ricordata dal browser.
- Il referto EGA usa le unità SI (PaCO₂ e PaO₂ in kPa) quando la sessione è in kPa, finché il formatore non sceglie altre unità.

### Revisione Claude: menu della Regia ed EGA sintetica

- Raggruppa il menu della Regia per scopo: Paziente e scenario, Dispositivi, Registro e debriefing. Separa la fisiologia e le patologie dagli allarmi e dai sensori del monitor. Mostra «Torna alla regia» solo dalle altre pagine e toglie dal menu i pulsanti dei ritmi già presenti accanto ai vitali.
- Collega l'EGA sintetica ai vitali correnti. Con SpO₂ al massimo la PaO₂ segue la FiO₂. Pressione media bassa o indice di shock elevato aumentano il lattato e consumano il bicarbonato. In arresto la PaO₂ dipende dalla ventilazione e non dal saturimetro. Una PaCO₂ cronica impostata nel profilo diventa il valore basale e segue la ventilazione.

- Rende il selettore di paziente e scenario operativo dalla testata, con conferma al cambio durante un'esercitazione. Porta nelle righe dei vitali le misurazioni e aggiunge l'ischemia accanto al ritmo.
- Apre i cinque pannelli sotto le azioni. Esami riunisce EGA, ECG a 12 derivazioni, reperti associati e storico, con anteprima e pubblicazione per destinatario.
- Rende immediato il prelievo EGA anche in manuale, con provenienza fisiologica, programmata o sintetica e snapshot di acquisizione. [Contratto EGA](docs/METABOLISM.md#ega-universale-in-233-dev)

## 2.32-dev — 2026-12-06

- Semplifica la Regia predefinita con testata compatta, anteprima comprimibile, vitali e ritmo pertinenti alla modalità e sei azioni operative.
- Raccoglie configurazione, dispositivi, inviti, controlli specialistici e accesso al Debriefing nel menu e nei pannelli dedicati. Mantiene il collegamento ai comandi e ai dati esistenti.

## 2.31-dev — 2026-12-06

- Semplifica il Debriefing con cronologia sintetica, feedback di Regia e Observer, conclusioni e obiettivi formativi. Mantiene visibili le possibili corrispondenze e le correzioni.
- Sposta terapie, procedure, confronto EGA e trend in sezioni a richiesta. Mostra i campioni conservati prima e dopo l’intervento con origine e orario.
- Aggiunge una vista da proiettare, un invito privato e revocabile per una singola esercitazione conclusa e un rapporto stampabile. Mantiene le esportazioni JSON e CSV. [Guida e verifiche](docs/DEBRIEFING.md)

## 2.30-dev — 2026-12-06

- Aggiunge Observer con invito privato revocabile, cronometro sincronizzato dell’esercitazione e registrazione da smartphone, tablet e desktop.
- Rende disponibile lo stesso registratore in Regia, con categorie di pari livello, scorciatoie e farmaci preferiti configurabili. Supporta inserimenti retrospettivi e correzioni con traccia originale.
- Mostra le osservazioni nel Debriefing esistente. Mantiene distinte la provenienza delle osservazioni, quella dei dispositivi e i comandi applicati. [Contratto e verifica](docs/SPRINT-2.30.md)

## 2.29.1-dev — 2026-12-06

- Completa i referti EGA SIMTACT e POCT con elettroliti, glicemia, Hb, Hct stimato e gap anionico. Indica provenienza, formule e unità.
- Salva i valori basali nella preparazione dello scenario o nel profilo del paziente in Regia. Il prelievo immediato acquisisce i valori basali correnti e i risultati del motore. I campioni già salvati mantengono i dati originali.
- Conserva la conferma esplicita di pubblicazione e la cronologia con i valori basali separati dalle integrazioni del singolo campione. [Contratto EGA 2.29.1](docs/METABOLISM.md#completamento-ega-2291)

## 2.29-dev — 2026-12-06

- Porta in Regia il layout approvato della Revisione 1. Usa l’anteprima esistente, input numerici e slider sincronizzati, azioni contestuali, barra mobile e comandi di fase, modalità e pausa.
- Mantiene ROSC esplicito, modalità manuale e modifiche temporanee autorevoli nei casi ibridi. Rende visibili parametri, tempo residuo ed esito della modifica. Registra le osservazioni dal compilatore condiviso e aggiunge preferiti locali alle terapie.
- Rende immediato il prelievo EGA da uno stato metabolico valido. Anteprima e pubblicazione rimangono esplicite. Le sessioni prive di stato metabolico mostrano il motivo dell’indisponibilità.
- Predispone un secondo DEV con namespace nuovi e conserva le stanze del primo ambiente nel loro Worker. [Incremento e verifica](docs/SPRINT-2.29.md)

## 2.28.1-dev — 2026-12-05

- Persiste la cronologia in blocchi versionati e conserva gli eventi prioritari nello stesso commit di stato e clock. Verifica aggiornamento dalla 2.28, riapertura e ripristino locale da copia.
- Riserva le quote D1 in modo atomico e registra le transizioni di upload e cancellazione R2. Aggiunge verifica delle firme, retry con chiave idempotente e riconciliazione locale.
- Riduce i frame dello schermo durante i tick senza variazioni di pubblicazione. Rafforza CSP e log, e aggiorna la toolchain dopo la scansione delle dipendenze.
- Le evidenze e lo stato del candidato sono riportati nel [resoconto 2.28.1](docs/SPRINT-2.28.1.md).

### Follow-up audit indipendente, candidato locale

- Clock server con sottopassi per jitter e ritardi recuperabili. Pausa esplicita dopo perdita di autorità.
- Riserva dei posti regia, scadenza prenotazioni inutilizzate, debriefing con capacità esplicita e ricevute separate per le connessioni.
- Protezioni di doppio tocco, feedback sul registro terapie pieno, rivalidazione socket in batch e revoca delle sessioni superadmin alla rotazione.
- Candidato 2.15.1 di recupero, verifica del lattato sui tre casi riportati e progetto UX 2.29 per approvazione. [Matrice ed evidenze](docs/INDEPENDENT-AUDIT-2.28.1.md)

## 2.28-dev — 2026-12-05

- Added independent budgets for prioritized debriefing events and progressively compressed trends. Context, resolution and retention loss are visible in the debriefing and its exports.
- Protected DEV instructor access with a private invitation and restricted participant state and diagnostic attachments to their role and publication scope. Added session revocation checks, bounded message intake and concurrent D1 migration and password reset safeguards.
- Made clock and connection state visible in the instructor header and versioned the offline shell. Added isolated local multi-tenant staging, a device asset inventory and the instructor pilot protocol. [Sprint and verification](docs/SPRINT-2.28.md) · [Release gates](docs/PRODUCTION-READINESS.md)

## 2.27-dev — 2026-12-05

- Added a server-ordered history for free sessions and traditional, dynamic and hybrid exercises. Accepted interventions, device observations, simulated transitions and instructor CRM notes carry distinct provenance.
- Added bounded trend sampling, restart archives, simulated resuscitation counters, access to recorded findings, JSON and CSV exports and a printable report. Canonical physiology, temporary overrides and device readings remain separate.
- Added a four-language Debriefing tab and quick CRM notes in Live. History is scoped to the session and instructor role. [Sprint](docs/SPRINT-2.27.md) · [Event contract](docs/EVENT-ENGINE.md) · [Debriefing guide](docs/DEBRIEFING.md)

## 2.26-dev — 2026-12-05

- Added the scenario editor and authoritative runtime for traditional, dynamic and hybrid adult cases. Authored phases preserve the shared clock, therapy and compartments while applying bounded effects once per run.
- Added six localized synthetic cases and a guided initial patient setup with optional metabolic and respiratory parameters and initial therapies. The instructor can advance, repeat, pause, resume, take manual control and restart explicitly.
- Enabled dynamic arterial blood gas sampling inside physiological scenarios alongside case findings and existing SIMTACT and POCT templates. [Sprint](docs/SPRINT-2.26.md) · [Scenario engine](docs/SCENARIO-ENGINE.md) · [Instructor workflows](docs/INSTRUCTOR-WORKFLOWS.md)

## 2.25-dev — 2026-12-05

- Added experimental shock substrates with severity, compensatory reserve, prior duration and progression. Haemorrhage, vasoplegia, left and right ventricular dysfunction, pulmonary embolism and tension pneumothorax feed the shared physiological engines. Causal controls and supportive interventions remain distinct.
- Added opt-in metabolic V2 with separate tissue perfusion and oxygen utilization, independent acid equivalents and sample-time perfusion quality. Existing sessions retain their physiological defaults.
- Added a progressive-disclosure Diseases panel for free adult sessions. The case library preserves an additive contract for future dynamic and hybrid phase execution. [Sprint](docs/SPRINT-2.25.md) · [Models](docs/DISEASE-MODELS.md) · [Trajectory dossier](docs/REVIEW-DISEASE-MODELS-2.25.md)

## 2.24.1-dev — 2026-12-05

- Added nine educational PK/PD profiles for sedation, analgesia, neuromuscular blockade and selective reversal. Central respiratory drive, muscle function and awareness are separate. Existing drug profiles retain their coefficients.
- Added quick oxygen and manual ventilation controls in Therapies. Spontaneous, manual and mechanical support share the integrated mechanics, gas stores and clock through induction, apnea, CPR and ROSC. The instructor keeps priority over the vital controls.
- Fixed a WebSocket cleanup race when the runtime detached a socket during asynchronous session storage access.
- Extended the metabolic audit through 30 simulated minutes and verified initialization with existing hyperlactatemia and acid–base disturbance. The review retains the 2.24 coefficients and records the limited lactate and base excess response in prolonged shock. [Sprint and verification](docs/SPRINT-2.24.1.md) · [RSI dossier](docs/REVIEW-RSI-2.24.1.md) · [Metabolic audit](docs/REVIEW-METABOLISM-2.24.1.md)

## 2.24-dev — 2026-12-04

- Added oxygen transport, effective oxygen and CO₂ stores, lactate production and clearance, and acid–base balance on the existing integrated clock. Apnea now evolves through gas mass balances, with distinct room air, preoxygenation, apneic oxygen and complete obstruction cases.
- Separated arterial saturation from the pulse oximeter's ability to measure in low pulsatile flow. Preserved resuscitation, drug and legacy scenario behavior at their existing entry points.
- Added one-click simulated arterial blood gas sampling, session history, sample-time results, optional manual analytes and explicit publication in the Diagnostics tab. Generic SIMTACT and local POCT templates use the same structured result. [Sprint and verification](docs/SPRINT-2.24.md) · [Model](docs/METABOLISM.md) · [Trajectory dossier](docs/REVIEW-METABOLISM-2.24.md)

## 2.23-dev — 2026-12-04

- Added opt-in integrated physiology for the free adult patient. The connected ventilator, spontaneous drive, haemodynamics, gas exchange, CPR and therapy share the existing session state and clock.
- Added bounded venous return and ventricular load coupling, with separate airway and estimated pleural pressures, intrinsic PEEP, recruitment and overdistension. Arterial gas estimates evolve on simulated time.
- The connected ventilator supplies ventilation during CPR when in use. The existing simplified control remains available without it. Ventilator changes retain patient state, therapy and manual override. Existing scenario phases and device calculations retain their legacy behavior.
- Added simple breathing controls and expandable gas estimates in IT/DE/FR/EN. [Sprint and verification](docs/SPRINT-2.23.md) · [Model and assumptions](docs/CARDIOPULMONARY.md) · [Trajectory dossier](docs/REVIEW-CARDIOPULMONARY-2.23.md)

## 2.22.1-dev — 2026-12-03

- Fixed the compensation start from manual vitals. A representable patient keeps the current HR, SBP and DBP on the first physiological sample. The nominal baroreflex reference and tuning carry forward.
- The first eligible administration from Therapies starts physiology and records the therapy in one operation. Active drug effects and manual priority are preserved. [Sprint and verification](docs/SPRINT-2.22.1.md)

## 2.22-dev — 2026-12-03

- Added deterministic PK/PD for six medicines and crystalloids with IV/IO boluses, titratable infusions, explicit units and perfusion-dependent delivery on the existing clock.
- Added responsive instructor therapy controls, a chronological ledger and explicit suppression. The session preserves active therapy across arrest, CPR, ROSC and conventional haemodynamics. Legacy actions retain manual precedence.
- Added reproducible comparative trajectories and exact neutral-treatment regression against 2.21.1-dev. [Sprint and verification](docs/SPRINT-2.22.md) · [Model and sources](docs/PHARMACOLOGY.md) · [Trajectory dossier](docs/REVIEW-PHARMACODYNAMICS-2.22.md)

## 2.21.1-dev — 2026-12-03

- Added pre-arrest substrate and independent rate, depth and recoil to simulated CPR. The shared clock records no-flow, low-flow and compression fraction, alongside right atrial pressure and an estimated coronary perfusion gradient.
- Added adjustable alveolar ventilation, pseudo-PEA, independent post-ROSC myocardial function and shock, separately selected electrical and mechanical outcomes, and a continuous handoff to retained conventional haemodynamics.
- Added instructor CPR presets and advanced controls in IT/DE/FR/EN, retained measured telemetry, and prepared neutral physiological interfaces for future drug effects. [Sprint 2.21.1](docs/SPRINT-2.21.1.md) · [Paired trajectories](docs/REVIEW-RESUSCITATION-2.21.1.md)

## 2.21-dev — 2026-12-03

- Added opt-in adult arrest, CPR and explicit ROSC with separate ECG, myocardial activity and spontaneous and compression-generated perfusion. Holds the conventional baroreflex and preserves the pre-arrest disease inputs using the existing session clock.
- Added responsive instructor CPR controls in IT/DE/FR/EN and updated simulated ART and telemetry to represent low or absent pressure and compression pulsations. Existing manual and authored scenarios keep their current behavior.
- Froze the baroreflex v2 tuning after the positive design review. Recorded the experimental resuscitation parameters and generated representative trajectories for clinical review. [Sprint 2.21](docs/SPRINT-2.21.md) · [Trajectory dossier](docs/REVIEW-RESUSCITATION-2.21.md)

## 2.20.1-dev — 2026-12-03
- Fixed the Regia rollback during an in-flight manual override using server revisions and edit acknowledgements. [Prerequisite review](docs/REVIEW-2.21-PREREQUISITES.md)
- Added a pathology-independent nominal MAP reference, separate dynamic reserves and continuous filling for new baroreflex runs. Retained the original trajectory when resuming persisted v1 and kept static scenarios compatible.
- Regenerated the nine paired scenarios against the prior model. Documented afterload and venous recruitment for cardiopulmonary integration. [Clinical review](docs/REVIEW-BAROREFLEX-2.20.1.md)
- Verified synthetic multi-tenant routing and retained the separate staging gate. [Release verification](docs/RELEASE-2.20.1.md)

## 2.20-dev — 2026-12-02
- Added ephemeral numeric telemetry for individual connected monitors, including NIBP, ART, alarms, audio, sensors and layout.
- Reused the session WebSocket with role and schema validation, bounded cadence and explicit stale-data fallback. Preserved the physiology clock and legacy client protocol.
- Added a monitor selector, freshness state and labelled reconstructed traces to the expandable instructor view in IT/DE/FR/EN. See [sprint 2.20](docs/SPRINT-2.20.md).

## 2.19-dev — 2026-12-01
- Added opt-in systemic baroreflex with paced intrinsic inputs, bounded reserve and explicit manual takeover.
- Added Durable Object clock ownership, persisted pause and explicit resume. Manual vitals, scenario phases and ventilation take priority.
- Made connected clients use server-ordered edits and re-adopt authoritative state on reconnect. Dynamic HR/BP targets bypass the monitor ramp.
- Integrated the baseline review from Claude. Fixed the update banner for `-dev` versions and completed IT/DE/FR/EN monitor preview labels and numeric formatting.
- Unified APRV and DuoPAP timing between respiratory calculations and waveforms. Preserved the pressure headroom above PEEP and corrected the emergency constant-flow high-pressure cutoff.
- Verified legacy and dynamic workflows in Node and local Chromium. Published and verified on the isolated DEV Worker. Clinical review remains pending. See [sprint verification](docs/SPRINT-2.19.md) and the [baseline review](docs/REVIEW-2.18.md).

## 2.18-dev — 2026-12-01
- Added serializable haemodynamic inputs, opt-in linked model, HR/BP targets and per-key transition timing.
- Relative effective-volume changes; manual override and unsupported modes unlink the model.
- Removed redundant desktop Live vitals strip; retained mobile/other-tab summary and added MAP in local preview.
- Added regression tests for state round trip, volume response and link eligibility. Selected pure-function checks and JS syntax verified; full browser/integration QA pending.
- No continuous integrator, baroreflex, or confirmed actual remote telemetry.

## 2.17-dev — 2026-12-01
- Reorganized Live workspace into scenario/device, preview/physiology and interventions/events.
- Local passive animated monitor projection, expandable, using shared waveform functions.
- Mobile section shortcuts, collapsed technical settings, manual controls panel and device counts.
- Instructor screenshot confirms basic desktop layout; comprehensive browser and mobile QA not recorded.

## 2.16-dev — 2026-12-01
- Initial separated physiology core, regression tests and responsive Command Center.
- Extracted pressure-headroom and APRV/DuoPAP time helpers; experimental static haemodynamic calculator.
- Isolated wrangler.dev.jsonc, Worker simtact-dev; first DEV deployment confirmed by instructor. No production D1/R2 bindings.

## Documentation handoff — 2026-12-01
- Added AGENTS.md, roadmap, physiology model description, design principles and 2.19 sprint specification.
- Documentation only; version remains 2.18-dev. No production changes or deployment.
