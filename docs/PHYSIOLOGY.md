# Physiology Core — current model and clinical requirements

## Status
Educational approximation only; not clinically validated. The project is not for patient care. Clinical plausibility must be assessed independently of numerical/software correctness.

## Implemented baseline (2.18-dev)
Pure functions in public/physiology-core.js. Inputs: effective volume %, contractility %, SVR %, intrinsic HR bpm, obstruction %, arterial compliance ml/mmHg. Baseline HR 75, stroke volume 70 ml, SVR 16 mmHg·min/L, fixed CVP 5 mmHg, compliance 1.65 ml/mmHg.

Equations (simplified):
- Preload factor = V/100 below baseline; above baseline 1 + 0.4*(V/100 - 1), capped at 1.12.
- Filling factor = min(1, 110/HR).
- SV = 70 * preload * contractility/100 * (1 - obstruction/100) * filling.
- CO = HR * SV / 1000 [L/min].
- MAP = CVP + CO * SVR, where SVR = 16 * SVR%/100.
- PP = SV/compliance; DBP = max(0, MAP - PP/3); SBP = DBP + PP.

These are algebraic surrogates, not a validated circulation model. Fixed CVP, simplified ventricular function, no true afterload dependence, no dynamic vascular compartments, no reflexes, no oxygen delivery or drug kinetics. Extreme pressure combinations may be rejected rather than simulated. Rounded SBP/DBP-derived MAP can differ from raw model MAP, especially at limits.

Session state: hemo = {linked, inputs, transition}. Null/absent state preserves legacy behavior. Changes to linked model send HR/SBP/DBP targets with per-key monitor transition (5–120 s). The monitor interpolates separately; the local preview shows targets. No continuous physiology clock yet. Relative volume buttons change effective-volume percentage points, NOT mL, blood loss or clinical fluid dosing.

Link allowed only for free adult patient, sinus rhythm, HR >0, no active/applied ventilation. Direct edits of HR/pressure, rhythm, case/phase or patient class take precedence and unlink. Ventilation activation unlinks to avoid conflicting writers. Manual one-shot calculation remains available under existing safeguards. Test these invariants before expanding scope.

## Respiratory baseline
The legacy `physio()` adapter now delegates to the pure single-compartment device calculation in `respiratory-core.js`. It keeps the established waveforms, timing, pressures, alarms, compliance/resistance, and legacy gas/effect predictions. Legacy authored scenarios use these predictions. Review device behavior against the manuals and clinician-reviewed examples. The integrated path is described below.

## Controlled autonomic response (2.19-dev)

Compensation is opt-in. The static calculator and linked target transitions retain the 2.18 equations. On fresh activation, the versioned autonomic state starts with the selected intrinsic inputs and their derived MAP as reference. Starting from another patient target can move the monitor to the chosen model baseline. Intrinsic HR is in bpm. Vascular tone and contractility are percentages of their nominal values. MAP is in mmHg and SVR in mmHg·min/L.

The active model filters changes to the chosen intrinsic inputs with a 2 s time constant. It derives MAP from those inputs and the preceding reflex response, then calculates a signed pressure error `(reference MAP − derived MAP) / reference MAP`. The response target is twice that error, saturated to ±1 and multiplied by the 0–100% reflex reserve. The response follows this target with a 6 s time constant. At full positive response, the model can add up to 35 bpm, 65 percentage points of nominal vascular tone and 15 percentage points of contractility before applying the existing input limits. A pressure above reference reduces these contributions. The gain, time constants and adjustment limits are illustrative engineering values chosen for a visible, bounded teaching response. They have no clinical calibration or reviewer approval.

For dynamic calculations the pulse-pressure split is bounded to keep DBP non-negative and preserve derived MAP. The monitor receives separately rounded HR and pressures, with at least 1 mmHg between projected SBP and DBP. The projection stops if SBP exceeds 260 or DBP exceeds 180 mmHg. The monitor still applies its own sensor, NIBP and display behavior. The instructor preview in 2.20-dev selects the connected monitor’s displayed values. Its local fallback projects targets, and the fallback MAP is reconstructed from rounded targets and can differ from raw patient MAP. Telemetry leaves the patient state and the simulation clock unchanged. This is systemic pressure feedback. Local organ autoregulation, respiratory coupling, drugs, oxygen transport and electrical/mechanical dissociation remain outside the model.

Example model trajectories with a 0.5 s step and a 100% reserve unless specified:

| Inputs and elapsed simulated time | HR (bpm) | MAP (mmHg) | CO (L/min) | SVR (mmHg·min/L) |
| --- | ---: | ---: | ---: | ---: |
| Nominal baseline | 75 | 89 | 5.25 | 16.0 |
| Volume at 55%, after 1 s | 76 | 78 | 4.42 | 16.4 |
| Volume at 55%, after 45 s | 87 | 74 | 3.52 | 19.6 |
| Volume at 55%, after 45 s, 20% reserve | 80 | 59 | 3.13 | 17.4 |
| Volume restored to 100%, after 45 s | 75 | 89 | 5.25 | 16.0 |
| Volume 30%, contractility 20%, vascular tone 25%, after 120 s | 110 | 17 | 0.81 | 14.4 |

Relative volume actions change effective-volume setpoints in percentage points. Clinical review should assess the qualitative trajectories, especially the fixed CVP, simplified filling and afterload assumptions, and the behavior at extreme pressures.

The [2.21 prerequisite review for Fabio](REVIEW-BAROREFLEX-2.21.md) compares nine paired trajectories and identifies the timing, reserve and filling behavior that needs clinical review.

## Incremental autonomic model (2.20.1-dev)

New dynamic runs use state version 2. The reference MAP is the nominal 89 mmHg (75 bpm × 70 mL × 16 mmHg·min/L, with unit conversion and 5 mmHg CVP). It is independent of the selected intrinsic inputs at activation. Each effector has its own signed response in −1 to +1. With the existing shared pressure error and 6 s time constant, the effector's target is the bounded pressure stimulus multiplied by the global reserve and its own reserve, each expressed as a fraction of 100%. The default global and individual reserves are all 100%. A zero chronotropic reserve allows pressure compensation through vascular tone and contractility with no reflex HR increment. A pressure error drives the reflex, so effective volume alone does not determine the HR response.

The v2 stroke volume uses a continuous filling factor. Within the existing 30–200 bpm range, available filling time is `60 / HR − 0.24 s`. The accrued fraction is `1 − exp(−time / 0.15 s)`, normalized at 75 bpm. The 0.24 s systolic occupancy and 0.15 s filling time constant are illustrative choices that preserve the nominal patient and remove the constant output above 110 bpm. They have no clinical calibration. The existing gains, intrinsic filter, response filter, pressure conversion and projection limits carry forward. The v2 comparison and both deferred coupling evaluations are in the [clinical review for Fabio](REVIEW-BAROREFLEX-2.20.1.md).

Stored v1 dynamic or paused trajectories keep their original reference, single response and filling law through reconnect and resume. Stopping that trajectory and activating afresh starts v2. Static calculations and authored phases keep their previous behavior. Effective volume is still the experimental preload input. An arterial-afterload coupling and an independent redistribution of venous stressed volume are deferred to cardiopulmonary integration.

The 2.20.1-dev design review accepted v2 for further educational development. Its tuning is frozen. A configurable pressure setpoint and independent response time constants remain on the backlog.

## Resuscitation Engine (2.21-dev)

The instructor can explicitly start resuscitation for a free adult patient. Session rhythm and electrical rate, relative myocardial activity, spontaneous flow and compression-generated flow are separate. An organized ECG can coexist with zero flow. Stopping compressions ends external flow immediately while residual arterial pressure and EtCO₂ decay. The simulated ART envelope can reach 0/0 mmHg. Pleth, SpO₂ and NIBP retain their simulated pulse/sensor constraints.

The existing session clock advances one domain at a time. Resuscitation owns arterial pressure, respiratory rate and EtCO₂ while active. Conventional baroreflex is suspended. The prior disease inputs and available pre-arrest pressure and flow are retained across arrest, compression interruptions and ROSC. The instructor confirms ROSC after selecting an organized rhythm with a positive rate, with recovery toward the stored baseline. Where a previous dynamic run is available and the patient still meets the eligibility rules, the clock owner can explicitly restore it after ROSC. Manual vital overrides and authored scenario phases take priority.

The model has a binary simulated ventilation control. It provides pressure and capnographic trends for teaching, with illustrative flow and pressure parameters. Cardiopulmonary gas exchange, coronary/cerebral perfusion pressure, rhythm-specific contractile dynamics and drug or shock outcomes require separate models. The [trajectory dossier](REVIEW-RESUSCITATION-2.21.md) documents the coefficients, results, clinical review questions and official ERC and AHA 2025 sources.

## Resuscitation refinement (2.21.1-dev)

The version 2 model adds a pre-arrest substrate for CPR, which includes effective volume, obstruction and vascular tone. Response depends on independent compression rate, depth and recoil. Diastolic arterial pressure and estimated right atrial pressure give an illustrative coronary perfusion gradient. No-flow, low-flow and compression fraction use the same session clock. The ventilation input now controls a continuous alveolar proxy, with device measurement kept separate from pulmonary flow and respiratory activity.

Pseudo-PEA permits residual myocardial contraction and low flow. Explicit ROSC starts recovery toward an independently selected post-arrest myocardial function. Shock can persist after ROSC. Electrical defibrillation and pacing outcomes keep their own controls. An explicit conventional handoff retains the current projected sample and blends with the paused haemodynamic trajectory over six simulated seconds. [Paired trajectory dossier and assumptions](REVIEW-RESUSCITATION-2.21.1.md)

## Pharmacodynamics (2.22-dev)

An optional therapy state advances on the existing session lease and clock. The pharmacology module resolves quantities and rates, models perfusion-dependent arrival and elimination, and supplies separately bounded effector offsets. Conventional haemodynamics applies the offsets before calculation and the unchanged baroreflex senses the resulting pressure. During arrest, zero pulmonary flow prevents further arrival at the effective compartment. During CPR and ROSC the retained therapy acts through the resuscitation model's effect channels. Crystalloid volume in mL is tracked separately from its saturating contribution to effective preload.

Sinus rate and AV conduction are separate outputs. The selected rhythm and explicit ROSC remain under instructor control. Legacy manual actions still use their original path and relinquish the physiological clock on override. Both baseline models retain exactly the same trajectories with neutral effects. [Pharmacology and evidence](PHARMACOLOGY.md) · [Trajectory dossier](REVIEW-PHARMACODYNAMICS-2.22.md)

## Patient State Continuity (2.22.1-dev)

Fresh conventional physiology fits the authoritative patient HR, SBP and DBP before acquiring the clock. It keeps the nominal 89 mmHg reference and starts with neutral reflex responses. It uses the existing pressure split and equations for stroke volume, resistance, compliance and ventricular filling. The fit interprets pulse pressure as SBP minus DBP and the corresponding mean pressure as DBP plus one third of pulse pressure. The existing 5 mmHg central venous pressure assumption carries forward. A single set of vitals does not uniquely identify volume, contractility and resistance. The fit uses the existing profile and its limits to choose a state, keeping specified advanced parameters. The first projection must reproduce all three canonical vital values.

For an unknown obstruction the default is zero. The inversion first finds an intrinsic rate that gives the current displayed rate after drug effects. It looks for a feasible stroke volume close to the volume and contractility in the profile. It solves arterial compliance from pulse pressure and resistance from mean pressure and cardiac output, holding configured fields fixed. When necessary it searches within the rounding intervals of the displayed vital readings and verifies the result with the normal projector. Inferred values can be fitted again after a later manual override. A configured intrinsic rate remains the subsequent target, reached through the existing driver filter.

Current pharmacological offsets participate in the inversion and continue to act through the usual channels. The fit uses the session patient state. Device telemetry remains a measurement stream. An eligible therapy can acquire the same clock while applying its initial administration, with the same continuity checks. [Sprint and verification](SPRINT-2.22.1.md)

## Cardiopulmonary integration (2.23-dev)

Integrated conventional physiology accepts a running ventilator. It also models spontaneous breathing and apnea without one. The Durable Object combines bounded venous return and ventricular load, airway and estimated pleural pressures, effective breaths and gas exchange on the same simulated clock as drug effects. There is one vital projection for each active mode. With the ventilator in use during CPR, the resuscitation model still owns perfusion and the respiratory core supplies breaths and gas exchange. An explicit ROSC and conventional handoff retain active therapy and the patient substrate. Authored phases use the legacy path and manual vitals retain priority. [Authority matrix, formulae and limitations](CARDIOPULMONARY.md) · [Representative trajectories](REVIEW-CARDIOPULMONARY-2.23.md)

## Metabolism and dynamic blood gas (2.24-dev)

The current integrated workflow takes alveolar ventilation and the authoritative flow on each existing session tick. Effective oxygen and CO₂ stores, oxygen transport, bounded extraction, lactate and acid–base determine one arterial gas projection. Apnea preserves a depleting alveolar oxygen reserve and accumulates CO₂ according to input and exchange. During no-flow, tissue stores can change independently of arterial gas, and arterial oxygen remaining in the blood contributes zero systemic delivery. Device SpO₂ is conditional on pulsatile signal and instrumentation. Arterial samples retain their sample-time values; readiness follows simulated time. Prior manual, authored and older-client paths retain their existing gas behavior. [Model and coefficients](METABOLISM.md) · [Trajectory dossier](REVIEW-METABOLISM-2.24.md)

## Sedation, analgesia and RSI (2.24.1-dev)

The therapy state supplies separate effects on awareness, analgesia, central respiratory drive and neuromuscular strength. Residual respiratory drive can coexist with paralysis and absent spontaneous ventilation. The existing mechanical and gas models consume effective ventilation from spontaneous breathing, manual support or the connected ventilator. Airway obstruction limits exchange regardless of the support selected. One clock advances the drug compartments, physiological state and EGA readiness through arrest, compressions and ROSC. [Pharmacology](PHARMACOLOGY.md#sedazione-analgesia-e-blocco-neuromuscolare-2241-dev) · [RSI dossier](REVIEW-RSI-2.24.1.md)

The prolonged metabolic audit checks tissue and blood lactate, production, transfer, clearance, the acid–base balance and post-ROSC washout. The detected amplitude limits in these synthetic cases remain documented for review. [Extended metabolic dossier](REVIEW-METABOLISM-2.24.1.md)

## Integrated disease models (2.25-dev)

An instructor can select one substrate for a free adult session. Disease modifies the cardiovascular driver targets, lung inputs and tissue oxygen and metabolism model. The same clock advances treatment and disease through arrest, compressions and ROSC. Pausing or taking manual control freezes disease evolution. The new metabolic model keeps separate acid equivalents and provides the perfusion context of a simulated arterial sample. Children and authored phase execution retain the existing path. [Disease models](DISEASE-MODELS.md) · [Trajectory dossier](REVIEW-DISEASE-MODELS-2.25.md)

## Future validation examples
- Normovolemic steady state, graded hemorrhage with initially maintained pressure then decompensation; volume restoration and recovery.
- Distributive shock with low SVR and varying cardiac reserve; cardiogenic shock with impaired contractility; obstructive shock with impaired filling.
- Oxygenation, ventilation and perfusion dissociate appropriately; HR and electrical rhythm do not guarantee mechanical flow.
- Review capnography, ART and clinical plausibility of CPR transitions across the simulated compression and ventilation settings.
- Therapeutic effects depend on mechanism, dose, route, timing, reserve and context. No automatic successful ROSC or fixed universally beneficial response.
- Dynamic laboratory specimen reflects sample-time physiology, not result-display time.

For new numerical parameters, record units, source, rationale, limitations and reviewer status. Label invented tuning values as illustrative. Never use clinical dose guidance as a substitute for a simulation model.
