# Sprint 2.19-dev — dynamic haemodynamics and baroreflex

Status on 2026-12-01: implemented and verified locally on the development branch. Published to DEV after the baseline follow-up. Clinical review pending.

## Objective
An adult free patient in sinus rhythm responds progressively to changes in effective circulating volume, contractility and vascular tone. A fall in arterial pressure stimulates compensatory chronotropy and vasoconstriction, with optional bounded inotropy. Restoration of pressure relaxes the response. Compensatory capacity can be impaired. The model must not magically restore pressure under severe shock. This is a didactic lumped model, not a claim of validated human physiology.

## Step 0 — baseline and blockers
La [revisione 2.18-dev](REVIEW-2.18.md) registra le osservazioni di Claude, il confronto con i manuali e i riscontri di regressione.

Run Node tests and local browser smoke tests, including preview rendering, 360/390 px mobile, monitor connection, phase changes, direct HR/BP overrides and ventilation activation. Inspect concurrency and server persistence in src/worker.js. Fix reproducible critical defects first. Record feedback and regression evidence in docs, not only chat. Existing one-shot and linked modes must remain functional.

## Step 1 — pure model
Add a deterministic state transition API (e.g. initializeAutonomicState, stepAutonomicState(state, dt, inputs), deriveHemodynamics). Distinguish intrinsic inputs from reflex state; retain existing hemodynamics() for compatibility. Store versioned bounded serializable state. A reference pressure should match the chosen baseline on initialization or be explicitly configured; do not trigger compensation in a normal baseline merely because of an arbitrary default reference. HR, SVR, contractility and reference MAP need clear units. Guard non-finite data, extreme values and invalid dt.

Candidate approach (proposed, not validated): normalized pressure error e = (MAPref - MAP)/MAPref; bounded response targets based on e, configurable gains/reserve and saturation; first-order response x_next = x + (x_target - x)*(1-exp(-dt/tau)). Calculate effective HR/SVR/contractility from intrinsic inputs plus bounded reflex modifiers, then use a revised algebraic circulation model. Use separate time constants if justified. Distinguish systemic baroreflex from local organ autoregulation; the latter is not part of this sprint. Check negative feedback sign and convergence. Document and clinically review numerical assumptions rather than treating illustrative gains/time constants as established physiology.

## Step 2 — simulation clock and ownership
Use one authoritative tick writer per session. Prefer a single regia owner with a robust lease/epoch or session Durable Object arbitration; inspect current synchronization first. Do not start independent competing clocks in every tab. If authority cannot be safely implemented this sprint, keep dynamic model local/explicitly single-controller and block shared activation rather than risking oscillating writes. Pause/unlink safely on authority loss, invalid state, scenario phase, rhythm change, manual HR/BP override, unsupported patient class, active/applied ventilation or disconnect. Define resume/reconnect semantics explicitly: no hidden wall-clock catchup or surprise jumps. Use bounded timestep and coalesced state messages. Avoid a second monitor interpolation of already dynamic outputs (set per-key trend appropriately). Keep unrelated respiratory transitions unchanged.

## Step 3 — interface
Add an explicit compensation toggle in the patient engine (default off for old sessions). Display intrinsic HR, effective HR, effective SVR, CO/MAP, and concise compensation status; show difference between patient state and target projection. Provide controls for reflex reserve and manual takeover, and explain why a link is unavailable/unlinked. Retain relative volume event controls; do not imply that +10 points is a specific infusion volume. Keep mobile interaction compact and keyboard accessible, all four languages. No major new device skins or drug library in this sprint.

## Step 4 — test matrix and acceptance
Automated tests for equilibrium, correct compensatory sign, recovery after volume restoration, reduced reserve vs intact reserve, severe shock not normalized, stable trajectories across step sizes, bounded finite results with extreme inputs, serialization and legacy state compatibility. Include regression tests for existing APRV/pressure helpers. Test competing controllers, disconnect, resume, manual override and phase/ventilation ownership. Verify monitor output evolves progressively and preview is correctly labelled. Inspect desktop and mobile screenshots. Document exact tests and any untested cases. Clinical reviewer approves qualitative trajectories and tuning before production use.

## Out of scope
Actual remote telemetry, CPR/ROSC, drug kinetics, integrated ventilation, pediatric physiology, clinical dosing, organ autoregulation. These are roadmap items, not to be silently added.

## Release
Bump APP_VERSION/APP_DATE only once changes are integrated; update CHANGELOG and PHYSIOLOGY. Commit to DEV, never main. Deploy DEV only with exact command in AGENTS.md after tests and review; if credentials unavailable, provide the command, do not work around access. Report commit, changes, limitations and test evidence.


## Implementation and verification — 2026-12-01

### 2.18-dev review

- The original seven Node tests passed. Chromium smoke on the pristine baseline covered the local preview at 360 and 390 px, monitor connection, direct HR/BP override, a built-in scenario with a phase change and activation of ventilation. Those flows worked.
- Code inspection identified full-state writes ordered by each Regia clock, a reconnect path that could keep an unacknowledged local state, and a live same-browser path that could show edits before the server accepted them. Existing monitor ramps also kept running when an unchanged target was handed from an active ramp to a zero-duration transition. These paths now use server ordering, authoritative initialization on reconnect, and explicit immediate HR/BP transitions when dynamics take control.

### Ownership and reconnect

The Durable Object serializes live commits and owns the ordered revision, persisted trajectory and clock lease. It binds the clock to the activating Regia socket and to a unique run. The owner requests a step about every 500 ms. The server verifies both identifiers, rejects early ticks and caps each step at 0.5 s. Dynamic edits preserve other controls and relative volume changes accumulate against the server setpoint. Only HR, SBP and DBP use zero-duration monitor transitions during dynamics. Respiratory transition settings keep their existing behavior.

Owner disconnect or four seconds without an accepted heartbeat freezes the last targets and persists the trajectory. Reconnect adopts the stored state without replaying local edits or advancing simulation time. Explicit reactivation resumes the paused trajectory on an eligible patient. Manual overrides or unsupported states clear it. A throttled or suspended owner tab can consequently pause an active run. Older clients may send complete snapshots for their existing controls. The server treats accepted legacy snapshots during a dynamic run as manual takeovers.

### Tests and remaining limits

- `node --test tests/*.test.mjs` and `node --test --test-isolation=none tests/*.test.mjs` passed. The second command reports all 16 individual tests. Coverage includes legacy state, APRV and pressure headroom, equilibrium, directional response, recovery, reduced reserve, severe shock, finite bounds, serialization, relative events, ownership, pause/resume and manual, phase and ventilation priority.
- Local Wrangler with `wrangler.dev.jsonc` and isolated storage served the Playwright/Chromium checks. The browser exercised one-shot and linked modes, two Regie competing for authority, live target evolution on a participant monitor, HR/BP override, socket reconnect, heartbeat expiry, a built-in phase transition and ventilation. Preview canvas drawing, resize, modal expand/Escape and focus return were checked at 360, 390, 768, 1024 and 1440 px, and at 667 × 375 px in landscape. IT/DE/FR/EN labels and page overflow were checked at 360 px. Desktop and mobile screenshots were captured and reviewed.
- Tested with headless Chromium and the DEV bindings. Physical touch devices, Safari/Firefox, long-duration load, production tenant bindings and clinical calibration remain to be verified. The first local verification preceded the [DEV deployment](REVIEW-2.18.md#pubblicazione-dev).
