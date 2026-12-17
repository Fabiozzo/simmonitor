# A5 — Clinical-operational acceptance (DEV 2.35)

## Status and ownership
Technical A4 candidate 5a770e2 passed 471 unit and 5 integration tests (5 historical checks unavailable), paired benchmarks and Chromium smoke. Release candidate a1524bd is being deployed exclusively to DEV, CI 50023289546. Check displayed version before testing. A4 remains explicitly experimental and opt-in; A3 is default. No actual patient data, no real clinical use. Do not run a deployment during an instructor session.

## A5.1 — Device and session preflight
Use a fresh room and record browser/device, viewport, version, language, monitor and ventilator, scenario identifier, physiological revision. Prefer one laptop for Regia, separate monitor and T1/EM7 on physical devices. Check local and remote display, no clipped essential controls at mobile widths, alarm acknowledgments, manual vital propagation, ventilator mode/pressure/volumes, reconnect of a device, instructor pause/resume and scenario restart. Confirm a restart resets previous patient physiology; a reconnect does not. Verify CO2 in kPa and manual switch to mmHg; verify EGA captured at sampling time; confirm EtCO2 absent on NIV. Repeat core path on IT/DE/FR/EN. Record screenshots only of synthetic patients.

## A5.2 — Focused paired first session (priority)
Repeat each arm from the same authored case and baseline. Start a new session per revision; no switching equations mid-case, no forced vital overrides. Use scenario editor or advanced disease configuration to choose A4; leave it off for A3. If possible let a second reviewer compare traces without revision label. Time points: initial, 1, 5, 15 simulated min; for slow evolution additionally 60 min where feasible. Log delivered pressures, FiO2, leak, RR, VT, VE, intrinsic PEEP if available, SpO2, EGA (PaCO2/PaO2/pH), HR, pressure, perfusion; use internal diagnostic variables only if available. Record actual operator intervention timing. No fixed therapeutic instructions: settings are simulated instructor choices.

| ID | Case / challenge | Expected qualitative behavior | Reject / investigate |
|---|---|---|---|
| B1 | COPD, moderate reserve; baseline then NIV, change assistance | Variation in ventilation and respiratory burden; gradual gas response | Instant EGA reset, volume mismatch, high RR with no plausible effort explanation |
| B2 | COPD, low reserve/strength; introduce and correct mask leak | Less effective ventilation with leak; recovery not guaranteed; strength does not instantly return | Universal recovery, abrupt fatigue reset, NIV EtCO2 displayed |
| E1 | SCAPE; compare oxygen, CPAP and bilevel in independent sessions | Recruitment and gas effects distinct from flow; bilevel unloads work | Gas change independent of delivered support; CPAP identical to pressure support |
| E2 | LV shock; change PEEP and observe gas/pressure | Improved oxygenation may coexist with compromised flow | Oxygen improvement automatically normalizes pressure or perfusion |
| S1 | Severe vasoplegic sepsis; pressor then separate source control | Pressure response distinct from metabolic recovery; delayed lactate | Instant lactate or disease normalization |
| S2 | Cardiomyodepressive sepsis; compare A3/A4 in same starting state | Distinct delivery/uptake; residual tissue deficit plausible | Unexplained excessive SvO2/low VO2, negative oxygen balance, implausible acidosis |

## A5.3 — Cross-system acceptance (second session)
| ID | Case | Main qualitative check |
|---|---|---|
| H1 | Healthy adult | Stable natural signals, no drift requiring manual correction |
| R1 | RSI/apnea | Oxygen stores and preoxygenation affect gradual desaturation; mandatory breaths distinct from spontaneous drive |
| O1 | PE | Right-heart/flow and dead-space response distinct from oxygenation |
| O2 | Tension pneumothorax | Deterioration and relief causally separated, recovery not a global reset |
| H2 | Hemorrhage V2 | Control bleeding vs support, Hb/volume/oxygen transport distinct |
| M1 | Mixed sepsis + hemorrhage or PE | Separate causal actions; one shared circulation; therapy doesn't silently remove a cause |
| C1 | Arrest/ROSC | Continuous gas/metabolic state, rhythm and pulse coherent, no impossible instant recovery |
| T1 | Therapy and scenario workflow | Start/stop therapies, events, report sampling, scenario phases, pause/resume, reconnect |

## A5.4 — Feedback and severity
For each test record: case ID, revision, actual initial settings, intervention at simulated time, expected behavior, observed behavior, reproducibility (always/intermittent/once), screenshot or trace if useful, severity. S0 = safety/clinical misrepresentation or wrong patient/session; S1 = core physiology/device synchronization or major workflow problem; S2 = significant plausibility/UX issue; S3 = cosmetic. Mark pass, fail, uncertain or not run. Not run is not a pass. A test may be plausible in both revisions yet still lack calibration. Do not ask testers to derive coefficients or use clinical outcomes as fit targets.

## A5.5 — Acceptance decision
No untriaged S0/S1 before calling a candidate ready for expanded experimental testing. Retain A3 default until documented clinical comparison supports revision, even if all technical tests pass. A4 COPD success benchmark still too hypercapnic at group-average pressures; A4 septic mixed severe uptake/lactate remain extreme; edema PaCO2 contrast closer to 3CPO but HR benefit and work remain open. These are explicit review targets, not imposed patient outputs. Browser smoke covers only connectivity, HR propagation and reconnect; physical UI, manual clinical review and independent scientific validation require human acceptance. A6 Physiology Lab should reuse the deterministic offline diagnostic infrastructure, not introduce another independent physiology engine.

## Minimal reporting template
Date / tester / version / device(s) / language / room (temporary) / case / revision:
Intervention and elapsed simulated time:
Expected:
Observed:
Severity:
Reproducibility:
Screenshot or evidence (synthetic only):
Verdict: pass / fail / uncertain / not run.
