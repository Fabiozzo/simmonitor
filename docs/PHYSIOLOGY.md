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
Existing physio() and ventilation code in index.html use a single-compartment model, compliance/resistance, ventilation alveolar approximation, shunt/recruitment and gas-exchange approximations. Helpers for pressure headroom and APRV/DuoPAP time were extracted. Unit tests do not establish full mode fidelity; review ventilator behavior against device manuals and clinician-reviewed examples. Known limitations to revisit: fixed Hb, simplified EtCO2/perfusion relation, equilibrium CO2 approximation, drive set manually, binary hypovolemia, no unified spontaneous breathing model.

## Next model: controlled autonomic response
See [sprint 2.19](SPRINT-2.19.md). Distinguish intrinsic HR/vascular tone/contractility from bounded reflex increments, and measured MAP from reference MAP. Baroreflex is systemic pressure feedback; local organ autoregulation is a different mechanism and remains out of scope until explicitly modelled.

## Future validation examples
- Normovolemic steady state, graded hemorrhage with initially maintained pressure then decompensation; volume restoration and recovery.
- Distributive shock with low SVR and varying cardiac reserve; cardiogenic shock with impaired contractility; obstructive shock with impaired filling.
- Oxygenation, ventilation and perfusion dissociate appropriately; HR and electrical rhythm do not guarantee mechanical flow.
- CPR model separates spontaneous circulation from compression-generated perfusion. Verify capnography, ART and transitions independently.
- Therapeutic effects depend on mechanism, dose, route, timing, reserve and context. No automatic successful ROSC or fixed universally beneficial response.
- Dynamic laboratory specimen reflects sample-time physiology, not result-display time.

For new numerical parameters, record units, source, rationale, limitations and reviewer status. Label invented tuning values as illustrative. Never use clinical dose guidance as a substitute for a simulation model.
