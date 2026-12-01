# Sprint 2.19-dev — dynamic haemodynamics and baroreflex

Status: specification only; not implemented at documentation handoff. Work on DEV branch. Begin by reviewing existing implementation, known limitations and any feedback from other agents. Preserve 2.18 behavior when reflex mode is off.

## Objective
An adult free patient in sinus rhythm responds progressively to changes in effective circulating volume, contractility and vascular tone. A fall in arterial pressure stimulates compensatory chronotropy and vasoconstriction, with optional bounded inotropy. Restoration of pressure relaxes the response. Compensatory capacity can be impaired. The model must not magically restore pressure under severe shock. This is a didactic lumped model, not a claim of validated human physiology.

## Step 0 — baseline and blockers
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
