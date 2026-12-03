# SIMTACT Medical 2.21-dev · Resuscitation Engine

The 2.20.1-dev design review approved continued educational development with the existing baroreflex v2 tuning. This sprint adds opt-in adult arrest, CPR and return of spontaneous circulation (ROSC). The [trajectory dossier](REVIEW-RESUSCITATION-2.21.md) is submitted to Fabio for clinical review. It separates the qualitative guidance from ERC and AHA 2025 from the simulator's experimental coefficients.

## Session and control

- The engine runs on a free adult patient. The instructor can simulate arrest with an organized or a disorganized ECG. ECG rhythm and rate are session properties. The [pure resuscitation engine](../public/resuscitation-core.js) stores phase, normalized myocardial activity and separate spontaneous and compression-generated flows. Myocardial activity during recovery is relative to that patient's pre-arrest function.
- The [session adapter](../src/session-resuscitation.js) captures the pre-arrest hemodynamic inputs and a pressure and flow reference. The Durable Object validates the Regia role and the run token, persists one state revision at a time and uses the existing physiology lease. Only its owner advances the simulation. The owner can move an active haemodynamic run to arrest with the same lease. Authorized regie in that session can operate resuscitation through the current run.
- CPR generates an arterial pressure envelope independently of ECG. Interrupting compressions stops compression flow immediately. Residual pressure and EtCO₂ decay on their own time scales. The arterial projection can reach zero, and separate device logic determines whether NIBP succeeds and whether a pleth/SpO₂ signal is available.
- The ventilation toggle supplies a binary input to the capnography model. While resuscitation owns the projected pressure, respiratory rate and EtCO₂, ventilator settings continue to operate the simulated device. Gas exchange is outside this handoff.
- The instructor applies a viable ECG and separately confirms ROSC. This starts spontaneous flow and myocardial recovery toward the stored pre-arrest reference, including hypotensive references. A retained dynamic haemodynamic trajectory can be restored by the owner after ROSC if the patient meets the usual eligibility rules. This explicit handoff restores the retained model's values and can change the displayed targets before resuscitation recovery has settled.
- Owner disconnect or lease expiry pauses the trajectory. During arrest/CPR the simulated pressure and compressive perfusion go to zero on pause. During ROSC the last sample freezes. Reconnect adopts the server state. Explicit resume acquires a fresh run and proceeds without wall-clock catch-up. Manual vital or case changes leave resuscitation immediately and retain the established override precedence.

## Instructor and monitor

The Live panel and mobile CPR shortcut provide phase controls, ECG change, simulated ventilation, separate flow readouts and the manual controls. Operating text is available in IT, DE, FR and EN. Existing scenario schemas and participant device layouts carry forward.

Device telemetry remains ephemeral and carries each monitor's displayed numeric readings, NIBP, ART and alarms. An optional perfusion-source and compression-rate field provides context for waveform reconstruction. The preview identifies the context as simulated and the waveforms as reconstructed. Disconnect returns the preview to the local target projection. Updated regie still accept legacy device samples. For full resuscitation waveform behavior, update both the monitor and the regia to 2.21-dev. A cached 2.20 regia can fall back to local projection when a resuscitation sample adds the optional field.

## Verification

- The baseline passed 54 automatic tests. The release passed all 70 tests with `node --test --test-isolation=none tests/*.test.mjs`, and all nine files with `node --test tests/*.test.mjs`. Coverage includes separate electrical, mechanical and perfusion states, zero/low pressure, CPR stop and resume, non-owner and stale ticks, ROSC with preserved disease, legacy/manual override and ART telemetry.
- `node --test --test-isolation=none tests/device-telemetry.integration.mjs` passed. The bundled Worker ran in Miniflare with synthetic D1 data. The test covered same-origin control, tenant/session/role isolation, old device telemetry, clock handoff, rejection of stale and unauthorized commands, disconnect, fresh lease acquisition, no catch-up and explicit ROSC.
- Playwright with headless Chromium and local Wrangler exercised two regie, an ICU monitor and an EM7 connection. Verified arrest with electrical rhythm and no pulse, CPR ART and EtCO₂, NIBP in progress then failed during CPR and successful after ROSC, interruption, asset preview expand/close, clock pause and reconnect, preservation of effective volume and handoff to the conventional model. Manual changes and the existing ventilated pneumothorax scenario and its next phase reached the monitor. No page errors were observed.
- A second Chromium run covered eight responsive configurations, including IT/DE/FR/EN at 360 × 800, plus 390 × 844, 768 × 1024, 1440 × 900 and 667 × 375 landscape. Checked the CPR shortcut, touch target size, overflow, rhythm and compression settings, manual focus and preview expand/Escape/focus return. Desktop and mobile screenshots were captured. A focused 390 × 844 run covered 15 pairs of rapid compression settings, emulated touch taps and an offline manual pressure edit.
- The trajectory report matches `node scripts/review-resuscitation.mjs` exactly. JavaScript syntax and `git diff --check` passed. The Wrangler dry-run with `wrangler.dev.jsonc` listed only `SESSION`, `LIBRARY` and `ASSETS`.

## DEV deployment · 2026-12-03

Code commit `d9e60ab` was pushed to `simtact/physiology-command-center` and published with `npx wrangler deploy --config wrangler.dev.jsonc`. Cloudflare Worker version `5077140a-8db4-41bf-9676-09d5178882b0` uses only `SESSION`, `LIBRARY` and `ASSETS`. [Worker DEV](https://simtact-dev.fabiolanzi.workers.dev)

The post-deployment check retrieved all six changed assets and verified a byte-for-byte match. `/api/me` confirmed DEV standalone mode and `/api/media` returned 404. A fresh synthetic DEV WebSocket session reached organized electrical arrest at 0/0, generated pressure and compression flow after an owner tick, and returned to manual control. The development branch and isolated Worker were the only publication targets.

## Remaining work

The model currently uses binary ventilation, an illustrative pressure and flow envelope during compressions and a simple post-arrest recovery. Its myocardial indicator is an independent normalized output, with no separate pseudo-PEA, ventricular mechanics or oxygen transport model. A symptomatic or monitored change, shock or drug event cannot independently confirm ROSC. Automatic pacing capture is suspended while resuscitation owns the patient. The trajectory dossier lists the parameters and cases that require clinical review.

The baroreflex backlog retains arterial afterload, venous recruitment, configurable pressure setpoint and independent response time constants. Synthetic Miniflare tenant tests exercise shared routing. The separate multi-tenant staging gate remains open before any future merge to main. [Prerequisite review](REVIEW-2.21-PREREQUISITES.md)

Browser verification used headless Chromium. Physical touch devices, Safari, Firefox and long-duration load remain unverified.
