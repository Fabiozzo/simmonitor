# A4 — Clinical refinement: paired hypotheses, not clinical certification

## Baseline and release isolation

2.34-dev is published on simtact-dev (frozen 34bc980, CI 50008616352 SUCCESS). The A4 branch must not deploy to this Worker automatically. A4.1a baseline 2d2e39e, CI 50015360110 SUCCESS, 467 unit tests, 5 integration tests, 5 unavailable historical checks. The 72 trajectories / 432 observations of the matched COPD protocol replace the former interpretation that NIV success is universally overestimated.

At one hour, Shaheen aggregate success/failure PaCO2 6.79/10.27 kPa. Baseline matched mean pressure PS 7.4: 8.55–18.31 / 13.55–20.34 kPa. Prior bench PS12: 6.75–12.85 / 9.26–13.81 kPa. Static group mean pressures are not individual titration trajectories; no outcome labels determine model inputs.

## A4.1b — Respiratory neuromechanics (candidate)

Explicit opt-in `clinicalRefinement:1` on COPD, the four left-heart edema profiles, or sepsis V2 (including its three mixed substrates). Existing cases without the flag retain the prior equations; no automatic migration. Regia advanced controls and scenario editor offer A3 baseline / A4 experimental (four languages). No change to public DEV yet.

In COPD the experimental additional inspiratory effort channel responds to CO2 above the authored baseline (45–85 mmHg) and acidemia, with depth gain limited to 25%; the rate feedback, persistent strength and reversible reserve remain independent. The volume used in the pressure-time load estimate blends half the desired 5 mL/kg with half the actual spontaneous-breath displacement before leak. The total displacement is the mechanical load from which support is subtracted; it is not all attributed to patient effort. Mandatory-only breaths do not accumulate patient-generated pressure-time load. Oxygen deficit can increase fatigue rate by up to 50%, with the existing supply-dependent recovery. No target PaCO2, outcome classifier or pH clamp. The core sends the existing tidalTransmission to the ventilator clients. Limit: still an effective one-compartment lung, not an actual flow-limited, cycling or trigger-asynchrony model. The additional effort may increase fatigue in patients with low strength; sign and magnitude must be measured, not assumed.

## A4.2 — Extraction overlap (candidate)

The previous extraction ceiling Emax × p × u (microvascular perfusion and utilization indices) remains baseline. Candidate Emax × min(p,u) × (0.5 + 0.5 × max(p,u)), between independent serial penalties and fully overlapping limitations. Identical when either index equals 1, monotone in each, retains zero extraction at zero capacity and cannot exceed baseline Emax. This is a structural sensitivity hypothesis (50% overlap), not an estimate of mitochondrial dysfunction. Tissue washout and clearance remain separate; no direct change to lactate or SvO2. Actual consumption stays limited by delivery, demand and stores. High SvO2 may still coexist with low VO2.

## A4.3 — Edema pressure response (candidate)

A previous-step recruitment index augments the bounded depth response by up to 35% before the existing combined depth cap (0.65–1.15). Applies to spontaneous patient effort, not to pressure-generated tidal displacement. Previous recruitment already improves effective compliance; the additional depth term is a deliberately separate hypothesis that may overlap with it and must be rejected if the paired results do not support it. Recruitment remains pressure dependent; no CPAP-specific target benefit. Compare oxygen, CPAP and bilevel including higher PEEP to detect oxygen/flow divergence. The 3CPO reference remains an aggregate benchmark, not a target for each patient or a fit to the trial.

## A4.4/5 — Factorial and therapeutic interactions

`scripts/a4-refinement.mjs` repeats the full 432-point protocol with candidate enabled; baseline data are generated independently by the previous script. In addition, paired A3/A4 factorial: 4 COPD admission/strength combinations × 4 pressure/leak arms, 3 septic phenotypes × 6 support arms, 4 edema profiles × 5 pressure arms, 4 times, 2 revisions = 432 further endpoints. All cases retained, no selection of favorable results. Four-time samples 1, 5, 15, 60 min. Difference-in-differences of pressure × leak on PaCO2 and pressor × inotrope on CO are descriptive interactions, not statistical estimates. Combined fluid, vasoactive and infection-source support compared without implying a treatment protocol. Existing A2 tests of independent causal interventions and fluid/Hb/oxygen balance still run. The non-3CPO edema fixture enables the flag immediately after offline initialization before the common 60 s equilibration, not via a live patient edit. No multifactorial clinical population or distribution inferred.

## A4.6 — Gates

Commit 14af93b contains candidate, UI and matrix. CI 50020799441, browser 50020799426. Finite gas/flow, VO2≤DO2, reserve and fluid closure, flag validation, apnea, serialization and source-control tests. Regression must be green; independently review paired trajectories and the extreme septic, COPD and LV shock cases before promoting the flag to default. A3 coefficient registry remains a partial inventory; these new coefficients are documented illustrative values, not externally calibrated. No remote 2.35-dev release until the candidate is reviewed and release separately authorized.

## Literature and limits

- O'Donnell et al., work of breathing in COPD, doi:10.1152/japplphysiol.00008.2009 (resistive, elastic and threshold loads).
- Patient–ventilator interaction during NIV in simulated COPD, doi:10.4187/respcare.04141 (cycling and synchrony; not yet represented explicitly).
- Oxygen supply dependency in septic shock, PMID 9539067, and oxygen consumption in sepsis, PMID 8319458: clinical heterogeneity, not validation of the 50% overlap.
- Chadda et al., PMID 12441754; Gray et al. 3CPO, PMID 18614781: unload work and compare interventions; no validation of the depth coefficient.
- Shaheen et al., doi:10.4103/ejb.ejb_112_17: the small failure subgroup and adaptive pressure protocol limit inference.

All hypotheses are for educational simulation. Quantitative calibration remains open; numerical improvement on one metric does not prove increased clinical fidelity. A5 physical acceptance is still required.


## Measured A4 closure (17 Dec 2026)
Candidate 5a770e2: [physiology CI 50021125143](https://github.com/Fabiozzo/simmonitor/actions/runs/50021125143) SUCCESS: 471 unit tests passed; 5 integration tests passed, 5 historical checks unavailable. [Chromium CI 50021125230](https://github.com/Fabiozzo/simmonitor/actions/runs/50021125230) SUCCESS. All 1296 A4 samples generated. Earlier isolated fatigue fixture failed because it had no disease config; optional access fixed without weakening tests.

| Endpoint after 60 min | A3 | A4 | Clinical comparator where available |
|---|---:|---:|---:|
| COPD reported-success admission, mean-pressure PaCO2 range (kPa) | 8.55–18.31 | 8.176–19.149 | 6.786 |
| COPD reported-failure admission, mean-pressure PaCO2 range (kPa) | 13.55–20.34 | 11.192–19.849 | 10.266 |
| COPD reported-failure admission, PS12 PaCO2 range (kPa) | 9.26–13.81 | 7.932–13.497 | 10.266 |
| 3CPO nominal mean CPAP/bilevel CO2 benefit (kPa) | 0.401 | 0.639 | 0.70 |
| 3CPO nominal pH benefit | 0.0251 | 0.0391 | 0.03 |
| 3CPO nominal HR benefit (/min) | 1 | 1 | 4 |
| 3CPO nominal CPAP PaCO2 (kPa) | 6.150 | 5.781 | not directly estimated here |
| Mixed cardiodepressive sepsis, untreated VO2 (mL/min) | 76.89 | 89.80 | no matched clinical data |
| Mixed cardiodepressive sepsis, untreated SvO2 (%) | 84.04 | 81.25 | no matched clinical data |
| Mixed cardiodepressive sepsis, untreated lactate (mmol/L) | 17.01 | 15.75 | no matched clinical data |
| Vasoplegic sepsis, untreated lactate (mmol/L) | 9.57 | 7.99 | no matched clinical data |

Decision: retain A4 opt-in for experimental DEV. Edema nominal CO2 contrast is closer to 3CPO, but pH contrast overshoots the mean, HR remains unchanged and CPAP pressure-time load can rise. COPD results mixed: strong subjects improve at matched pressures, but weak subjects may deteriorate and the success range remains above the observed mean; insufficient to replace A3. Septic VO2 increases without imposed normalization; the severe mixed phenotype remains extreme. No promotion to default. No retrospective coefficient fitting. A5 must compare both revisions in real use; clinical validation remains open.
