# A6 engine audit — initial source inspection

Baseline 91b1c1e47d5e9ff65abe5933246176498791b72c. Scope: repository directory inventory, selected runtime entry points, diagnostic scripts, CI and deployment configs. This is not a full transitive dependency or execution audit.

| Source | Observed responsibility / boundary |
|---|---|
| public/physiology-core.js and other *-core.js | Existing shared primitives; globalThis exports require explicit import order; verify worker compatibility |
| src/session-physiology.js | tickPhysiology delegates to advanceClock; integrated orchestrator imports cardiopulmonary, disease, metabolism, therapy, resuscitation, renal, PLR and indices |
| src/session-scenario.js | issueScenario and scenarioVitals; authored patient initialization and observed vitals |
| src/session-cardiopulmonary.js | validatedVentilator and setIntegratedVentilator used by existing offline fixtures |
| src/session-variability.js | deterministic breath/cardiac phase modulation, distinct observedVitals projection |
| scripts/copd-response.mjs | existing start/advance/assist/mask adapter; 500 ms steps; no separate solver |
| scripts/a2-baseline.mjs | healthy initialization, 7200 steps, mass/flux closure, SHA256 replay; Node crypto/url imports |
| scripts/a3-parameters.mjs | partial coefficient catalogue; Node fs/path anchor checks |
| scripts/a3-sensitivity.mjs | isolated source perturbation using temp copies and child processes; never run this mechanism in browser or against Medical |
| scripts/a4-refinement.mjs | paired factorial, 432 endpoints, existing COPD protocol reuse; direct candidate flag edit is fixture-only |
| .github/workflows/physiology-validation.yml | A2–A4 matrices, unit and selected integration suites, archived diagnostic JSON |
| .github/workflows/a3-release-candidate.yml | dry-run Medical build and Chromium smoke; no deploy |

Existing scripts include apnea, equilibrium, COPD phenotypes/fatigue/dead space/oxygen, edema/SCAPE/3CPO, embolism, obstruction, hemorrhage, sepsis, mixed shock, A3 cohorts and A4 matched COPD. Reuse their fixtures and reference metadata; do not infer independent clinical validation.

## Open audit items before runtime gate
Traverse all transitive imports, global initialization, ambient time/randomness, Node/DOM/Cloudflare dependencies and circular imports. Inspect advanceClock ownership/timeout behavior and all supported intervention signatures. Verify parity against independently executed fixtures, reconnect and snapshot boundaries. Determine which scripts can run in browser and which require Node-generated artifacts. Verify actual deployed revision separately; branch baseline is not a deployment attestation.
