# Cardiopulmonary Integration — 2.23-dev

This experimental model supports adult simulation and clinical design review. The evidence below supports physiological relationships. Constants and simulated trajectories require independent review before calibration claims.

## Authority and transitions

The session Durable Object owns patient state and the existing lease. Eligible instructor ticks advance up to 0.5 simulated seconds. State revisions order edits from multiple instructors and connected devices. Updates to settings are inputs to the next tick. A paused or disconnected instructor leaves the last sample in place until explicit resume. Ventilator drawing, alarm audio, sensor timing and Device Telemetry retain their own display behavior.

| Session mode | Pressure and heart rate | Respiration and gas | Therapy and device measurement |
| --- | --- | --- | --- |
| Manual and authored phases | Manual values and scenario targets, with the established ventilator effects where applied | Existing scenario/ventilator projection and interpolation | Existing actions and monitor telemetry |
| Older dynamic runs | Stored haemodynamics and reflex version | Existing pre-integration eligibility rules and behavior | Existing therapy clock, where active |
| Integrated conventional physiology | Conventional haemodynamics with a single flow/atrial pressure correction. Reflex senses the resulting mean pressure | Respiratory core uses spontaneous drive or the connected ventilator and advances blood gas estimates | Existing PK/PD advances once, with previous perfusion for delivery. Monitor telemetry remains separate |
| Arrest, CPR, ROSC with ventilator in use | Resuscitation model owns pressure, electrical state and distinct spontaneous/compression perfusion. Conventional reflex is held | Ventilator mechanics supply breaths and alveolar ventilation, resuscitation supplies pulmonary flow. The resulting EtCO₂ is shared by the resuscitation projection and monitor | Existing therapy clock and device telemetry |
| Arrest, CPR, ROSC without ventilator use | Resuscitation model | Existing simplified ventilation control | Existing therapy clock and device telemetry |
| Clock paused | Last conventional sample until resume or manual edit. A CPR pause stops active compressions as before | Gas and therapy time stop. Loss of pulmonary flow can end modeled capnography at pause | Device display continues to report observations |

Integrated mode is available for a free adult patient in sinus rhythm, including with a connected running ventilator. The first eligible action in Therapies can activate it. Both routes use the 2.22.1 fit and retain current HR, SBP and DBP at activation. The nominal reflex reference remains 89 mmHg. The gas store starts from current saturation and EtCO₂, with PaCO₂ inferred as EtCO₂ + 4 mmHg for a positive reading or 40 mmHg otherwise. PaO₂ is inferred by inverting the saturation curve, which is poorly constrained near 100%. The simulator takes another sample on the next tick. An unrepresentable initial pressure/rate combination leaves the patient under the existing control.

A running ventilator publishes settings on the session WebSocket. The first running device is the source until standby or disconnect. Participant monitors carry display measurements. The device event publishes settings, while the session derives effective mechanics, perfusion and simulated gas values. A manual vital edit ends the integrated run. Scenarios continue through their existing scripted path. During explicit ROSC and handoff, the model retains the disease profile, therapy state and gas store. Conventional pressure and flow blend from the current resuscitation sample over the existing six simulated seconds when a conventional trajectory is eligible for handoff.

During CPR, high-flow oxygen leaves the instructor's simplified breaths control available. A patient-side disconnection while a powered ventilator is assigned produces no machine-delivered breaths. The simulated capnography reflects the ensuing apnea when spontaneous breaths are absent.

A new O₂ boost in integrated mode lasts 120 simulated seconds and pauses with the model. A boost that started in legacy mode has no simulated time remaining at activation. The configured FiO₂ carries forward.

## Respiratory mechanics

`respiratory-core.js` uses the existing single-compartment breath timing, elastic/resistive calculations, volume and pressure limits, adaptive modes and alarms. Legacy device predictions retain their established behavior. The integrated path derives minute ventilation from expired volumes, and alveolar ventilation subtracts anatomical/circuit dead space, applies the alveolar dead-space factor and discounts leak. For unsupported spontaneous breaths, anatomical dead space is 2.2 mL/kg predicted weight. Selected effort rate, compliance, resistance and expiratory time determine tidal volume and trapping. The instructor can select spontaneous breathing or apnea. High-flow oxygen can support oxygenation during spontaneous breathing. An apnea or an absent capnographic signal has a separate presentation state from a measured low EtCO₂.

| Quantity | Simulator approximation |
| --- | --- |
| Mean alveolar pressure, cmH₂O | Extrinsic PEEP + intrinsic PEEP + the duty-weighted elastic pressure rise, using half the inspiratory increase. Airway pressure includes resistive load |
| Mean pleural pressure, cmH₂O | `−3.2 + C/(C+90) × mean alveolar pressure − 0.10 × muscle pressure × spontaneous fraction`. The tension pneumothorax event adds 12 cmH₂O |
| Transpulmonary pressure | Mean alveolar pressure minus modeled pleural pressure |
| Recruitable fraction | Preset recruitability × `clamp((total PEEP−3)/10, 0, 1)` |
| Overdistension proxy | `clamp((transpulmonary pressure−11)/12, 0, 1)` |
| Shunt fraction | Baseline shunt × remaining unrecruited fraction + a low-PEEP increment up to 0.03 + `0.06 × overdistension`, bounded to 0–0.80 |

These are cycle means. Chest wall compliance is a fixed 90 mL/cmH₂O. Pneumothorax also uses the existing changes to compliance, shunt and dead space. Experimental studies support considering lung inflation and transmural pressure independently in cardiovascular responses to ventilation. [Versprille and Jansen, 1985](https://pubmed.ncbi.nlm.nih.gov/4069980/) · [Jardin et al., 1989](https://pubmed.ncbi.nlm.nih.gov/2650880/) · [Buda et al., 1979](https://www.nejm.org/doi/abs/10.1056/NEJM197908303010901)

## Circulatory coupling

`cardiopulmonary-core.js` estimates a coupled operating point using linearized venous return and filling around the existing cardiac output. The reference baseline already includes the legacy volume, inotropy, obstruction and intrinsic rate inputs. The operating point adds sensitivity to pleural pressure and ventricular load. The conventional model applies the resulting factor to stroke volume and uses the resulting right atrial pressure in MAP. It advances the usual baroreflex once. The coupled projection uses the existing inotropy term and a single ventilation-related correction.

| Quantity | Experimental computation |
| --- | --- |
| Effective volume index | Existing volume % + therapy’s bounded effective preload contribution, clipped to 30–130. Administered volume remains independently recorded in mL |
| Stressed / unstressed | Baseline stressed volume `30 + 0.52 × (index−100)`. The vasoconstrictor response shifts up to ±12 points with a 2.4 s time constant. Unstressed is the remainder |
| Mean systemic filling pressure (Pmsf) | `3 + 0.37 × stressed` mmHg |
| Resting right atrial pressure estimate | `5 + 0.047 × (index−100) + 0.04 × (100−RV function)` mmHg. For the load calculation, pleural change is relative to −4.3 cmH₂O, converted at 0.735559 mmHg/cmH₂O and filtered with a 3 s time constant |
| Pulmonary vascular resistance (PVR) | `2 × (1 + 0.45 × collapse − 0.49 × recruitment + 0.90 × overdistension + 0.025 × auto-PEEP)` Wood units, bounded 1–6, with a 4.5 s time constant. Collapse scales from shunt 0.05 to 0.60 |
| Ventricular load | Right = PVR / 2. Left = systemic vascular resistance / 16 − pleural change / 84, bounded to 0.25–2.4. Each filling response follows an inverse load gain `1 / (1 + k × (100/function) × (load−1))`, using `k=0.60` for RV and `k=0.18` for LV with bounded gains. Session defaults infer RV sensitivity from obstruction and LV sensitivity from contractility |
| Flow factor and return gradient | With `G₀ = max(0.25, unredistributed Pmsf − resting RAP)`, the linear intersection gives `(Pmsf − resting RAP − pleural change + 7) / (G₀ + 7/(RV gain × LV gain))`. The factor is bounded to 0–1.55, approaches target over 2.5 s and is limited by `Pmsf/G₀`. Return gradient is `G₀ × factor` and estimated RAP is `Pmsf − gradient` |

In this representation recruitment can lower PVR, while higher pleural pressure can reduce filling and overdistension can raise RV afterload. A single direction of change for all PEEP increments would hide these competing effects. Under severe obstruction the model can reach very low flow while preserving electrical rate. Rhythm, arrest and ROSC remain under instructor control. The gradients and load terms are simplified proxies motivated by experimental physiology. [Guyton, 1955](https://pubmed.ncbi.nlm.nih.gov/14356924/) · [Permutt et al., 1961](https://pubmed.ncbi.nlm.nih.gov/13734447/) · [Jardin et al., 1981](https://www.nejm.org/doi/full/10.1056/NEJM198102123040703)

## Gas exchange and pharmacology

This section records the 2.23 equations retained for the older integrated protocol. In the 2.24 integrated workflow the same respiratory core supplies mechanics, and the session advances a single compartment-based gas projection with the new metabolism module. [Metabolism and blood gas](METABOLISM.md)

Alveolar ventilation and pulmonary perfusion enter independently. PaCO₂ trends toward `0.863 × VCO₂ / VA_eff`, bounded 10–130 mmHg, with `VA_eff = VA × (0.2 + 0.8 × clamp(Q/4.2, 0, 1))`. VCO₂ is a fixed teaching estimate of 3 mL/min per kg predicted weight with a bounded temperature adjustment. The experimental capnographic estimate subtracts `2 + 26 × alveolar dead-space fraction` mmHg from PaCO₂ and attenuates the result by `min(1, Q/3.5)`. EtCO₂ is capped at the current PaCO₂ estimate. During absent breaths, near-zero alveolar ventilation or absent flow the modeled EtCO₂ becomes zero.

Oxygen uses a simplified alveolar gas equation, `PIO₂ − PaCO₂/0.8`, with `PIO₂ = FiO₂ × 713 mmHg`, plus a low V/Q penalty. Approximate arterial oxygen content uses a fixed haemoglobin of 13 g/dL, the legacy saturation curve, bound oxygen and dissolved oxygen. Incomplete exchange reduces content according to shunt and an illustrative 5–8 mL/dL extraction range. The target PaO₂ is obtained by inversion. PaCO₂ approaches its target with a 35 s time constant (55 s with negligible ventilation), PaO₂ with 16 s on rises and 26 s on falls, and SaO₂ and measurable EtCO₂ with 3 s. These lags and flow coefficients were selected for reproducible teaching trajectories. The oxygen dissociation relationship is grounded in the classic equation. [Severinghaus, 1979](https://journals.physiology.org/doi/10.1152/jappl.1979.46.3.599)

Therapy keeps the existing drug profiles, administration ledger and simulated time through ventilation, CPR and ROSC. Respiratory interfaces accept bounded depression, sedation, analgesia and neuromuscular block effects. The current drug catalog supplies neutral values to these interfaces. [Pharmacology](PHARMACOLOGY.md)

## Respiratory support and RSI (2.24.1-dev)

The session combines intrinsic drive with a pain stimulus of up to 12 breaths/min. Analgesia scales the pain component. The depression index from PK/PD reduces the combined drive. Low respiratory reserve increases this depression by up to a factor of 1.7. The session applies the PK/PD depression once. Sedation and muscle weakness remain separate outputs. The amplitude of a spontaneous breath is scaled by available muscle strength times the square root of residual ventilatory effort. Muscle strength below 0.12 suppresses spontaneous breaths. These parameters are experimental. A breath can move less gas than its effective dead space.

The existing pressure-control calculation also handles the instructor's manual bag command. The experimental bag delivers 10 breaths/min with an inspiratory pressure of 12 cmH₂O above zero PEEP and an I:E of 1:2. The connected active ventilator takes precedence and supplies its own settings. The oxygen control supplies room air or supplemental oxygen to unsupported breathing and to the bag. Complete airway obstruction still gates gas exchange. Spontaneous, manual and mechanical support supply the same alveolar ventilation input to the 2.24 compartments. During resuscitation the integrated model uses the appropriate existing perfusion source on the same clock. [RSI dossier](REVIEW-RSI-2.24.1.md)

## Scope and next work

- Cycle means and one effective circulation leave separate RV/LV stroke volumes, pulmonary blood storage, transit time and beat-level or breath-phase interactions for later work. Dedicated RV and LV function inputs exist in the pure module for review. The session exposes the existing contractility and obstruction inputs.
- CPR perfusion stays with the resuscitation model. With assigned mechanical ventilation the positive mean pleural pressure, converted to mmHg and bounded to 30 mmHg, replaces the simplified ventilatory term in the right atrial pressure estimate for CPP. The conventional venous/afterload solver is held during this phase. Dynamic effects of airway pressure on compression-generated flow need separate study.
- Closed-loop respiratory drive, selectable setpoint and separate baroreflex time constants stay on the roadmap. The 2.24 metabolism adds effective CO₂ transport, oxygen stores, haemoglobin, lactate, acid–base and arterial samples. [Sprint 2.24](SPRINT-2.24.md)
- Review qualitative trajectories and edge cases before further educational tuning. [Reproducible clinical review dossier](REVIEW-CARDIOPULMONARY-2.23.md)
