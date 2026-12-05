# SIMTACT Medical — product roadmap

**Train together. Act as one.** Clinical Simulation & Team Training.

## Vision
Simulate the patient, not merely its monitor numbers. Realistic medical devices, credible patient responses, excellent instructor ergonomics, scenario control and human factors/debriefing. Rescue and XR are explicitly deferred.

## Permanent design requirement

Progressive Disclosure applies to every new feature. Standard scenarios must be operable without specialist physiological knowledge. Prioritise simple controls and physiologically coherent presets, automate interactions between enabled physiological systems, and keep manual vital control available. Keep specialist parameters in expandable sections that are closed by default. [Design requirements](DESIGN.md#progressive-disclosure)

Physiology development continues in roadmap order. Introduce Progressive Disclosure as features are added. The future **Physiology Lab** will provide access to coefficients, equations and model validation tools as a separate planned capability.

## UX-first development

The instructor workflow takes priority over new physiological capabilities. Validate real tasks with an instructor new to SIMTACT, approve responsive mockups with Fabio and keep the 2.29 design work separate from technical fixes. Completion by a non-expert instructor is a blocking gate for 3.0. [Design and approval](UX-2.29.md)

## Current development build — 2.28-dev
- Existing simulated monitor/defibrillator, ICU/spot monitor, ventilators, scenario library and branched phases, diagnostic-media features in multi-tenant environment.
- Instructor Live Command Center with desktop three-column layout, mobile shortcuts, persistent mobile vitals, selectable monitor telemetry with a local target projection fallback, device counts and recent events.
- Experimental algebraic haemodynamics, session-persisted inputs, explicit linkage to HR and BP targets and existing monitor interpolation. The legacy static workflow serves the free adult sinus-rhythm patient without active/applied ventilation. Existing scenarios remain manual/scripted.
- Optional dynamic baroreflex with fixed nominal reference, global and individual reserves, continuous ventricular filling and a session-owned clock. The positive v2 design review supports continued educational development. Tuning is frozen pending future model work.
- Opt-in adult resuscitation with distinct ECG, myocardial activity, spontaneous flow and compression flow. Arrest, CPR, ROSC and dynamic haemodynamics share one session clock.
- Refined resuscitation with substrate-dependent compressions, simulated time and coronary pressure estimates, adjustable ventilation, pseudo-PEA and post-ROSC shock. The handoff to the conventional model is continuous.
- Opt-in therapy panel with repeatable IV/IO boluses, titratable infusions and crystalloid delivery on the physiology clock. The educational PK/PD profiles are ready for clinical review.
- Patient state continuity when starting conventional physiology, with activation on the first eligible therapy and the existing manual override. [Sprint 2.22.1](SPRINT-2.22.1.md)
- Integrated physiology for a free adult patient with or without a ventilator. One session clock owns heart–lung coupling, gas dynamics, resuscitation and therapy. [Sprint 2.23](SPRINT-2.23.md) · [Model and review](CARDIOPULMONARY.md)
- Oxygen transport, alveolar and tissue gas stores, lactate, acid–base and dynamic arterial sampling on the shared clock. Published reports use selectable presentation for the same structured result. [Sprint 2.24](SPRINT-2.24.md) · [Model and review](METABOLISM.md)
- Sedation, analgesia, neuromuscular blockade and selective reversal with RSI support in Therapies. The extended metabolic audit quantifies the response through 30 simulated minutes. [Sprint 2.24.1](SPRINT-2.24.1.md) · [RSI dossier](REVIEW-RSI-2.24.1.md)
- Integrated shock substrates for free adult sessions with causal controls, opt-in metabolic V2 and shunt, dead space, perfusion and oxygen utilization inputs. The case library preserves the opt-in data contract. [Sprint 2.25](SPRINT-2.25.md) · [Disease models](DISEASE-MODELS.md)
- Scenario editor and runtime for traditional, dynamic and hybrid exercises. Six localized examples demonstrate initial patient setup, phase actions and dynamic diagnostics on the shared clock. [Sprint 2.26](SPRINT-2.26.md) · [Instructor workflows](INSTRUCTOR-WORKFLOWS.md)
- Versioned exercise history, bounded trends, instructor-only CRM observations, resuscitation counters and debrief exports. Live keeps the recent feed and quick notes. [Sprint 2.27](SPRINT-2.27.md) · [Debriefing](DEBRIEFING.md)
- Reliability and security consolidation, with retention tiers, private DEV instructor invitations, role-specific participant views, a local multi-tenant staging configuration and a guided instructor pilot. [Sprint 2.28](SPRINT-2.28.md) · [Release gates](PRODUCTION-READINESS.md)
- 2.28.1 candidate hardens storage, media consistency and release recovery. The shared DEV migration has a separate gate. [Sprint 2.28.1](SPRINT-2.28.1.md)
- DEV deployment isolated from production, no production D1/R2. Production feature parity cannot be inferred from DEV.

## Ordered work
| Stage | Deliverable | Status |
| --- | --- | --- |
| 1 | Extract pure physiology primitives; respiratory pressure/time regression tests | Initial implementation |
| 2 | Live Command Center; mobile; passive monitor preview | Initial implementation, browser QA incomplete |
| 3 | Linked haemodynamics | Initial implementation, no continuous integrator yet |
| 4 | Dynamic baroreflex and compensatory haemodynamics | [2.20.1 design review](REVIEW-BAROREFLEX-2.20.1.md) accepted for educational development. Configurable pressure setpoint and independent response time constants remain on the backlog. |
| 5 | Actual remote device telemetry, selectable monitors, alarms/NIBP state | [2.20 sprint](SPRINT-2.20.md) |
| 6 | Resuscitation model with separate electrical activity, myocardial contraction, perfusion, capnography and ROSC | [Sprint 2.21.1](SPRINT-2.21.1.md) and [paired trajectory dossier](REVIEW-RESUSCITATION-2.21.1.md) for clinical review |
| 7 | Therapeutic model with time-dependent effects for fluids, blood, vasopressors/inotropes and sedatives | [Sprint 2.22](SPRINT-2.22.md) adds seven profiles. [Sprint 2.24.1](SPRINT-2.24.1.md) adds nine profiles for sedation, analgesia, neuromuscular blockade and antagonism. Metabolic drugs and blood products remain planned. |
| 8 | Integrated cardiopulmonary interactions and spontaneous respiration | [2.23-dev](SPRINT-2.23.md) adds an experimental venous compartment and ventricular load coupling. Separate ventricular volumes, ventilation feedback on compression flow and calibrated disease profiles remain planned. |
| 9 | Oxygen transport, metabolism, acid-base, dynamic EGA/lab samples | [2.24-dev](SPRINT-2.24.md) adds effective gas and lactate stores, acid–base and arterial samples. The [extended metabolic audit](REVIEW-METABOLISM-2.24.1.md) tracks the limits of prolonged shock. Venous sampling, renal compensation, dynamic electrolytes, glucose and full tenant template configuration remain planned. |
| 10 | Physiologic disease presets and scenario integration; adult first, pediatric separately | [2.25-dev](SPRINT-2.25.md) adds four shock families. [2.26-dev](SPRINT-2.26.md) adds adult dynamic and hybrid execution, editor controls and six examples. Paediatrics remains planned. |
| 11 | Session event history, trends, CRM observations, debrief and export | [2.27-dev](SPRINT-2.27.md) includes a bounded simulation history and instructor reports. |
| ongoing | Device fidelity: ECG, pleth, ART, capnography, ventilator curves and artefacts | Planned / incremental |

Priorities can shift after instructor feedback; do not stack fragile features on an untested baseline. First fix regressions and verify the mobile console and session synchronization.

## Physiology backlog

- Metabolic calibration for extreme and prolonged shock.
- Blood products and advanced haemodilution.
- Independent ventricular compartments and chemoreflex feedback.
- Electrolytes, renal function and advanced electrophysiology.
- Additional disease profiles and paediatric physiology.

The future LIVE module for clinical algorithms and intervention documentation remains a separate project from the experimental physiology engine.

## Architecture direction
Patient state → derived physiology → sensor/device measurement → rendered instrument. Interventions and pathology change state; the instructor retains explicit override. Scenario phases can eventually set physiology or prescribe target values; existing case schemas stay compatible. Separate simulation time and rendering time. A device may intentionally report wrong or delayed values independently of the patient.

## Validation gates
1. Deterministic unit tests and integration tests.
2. Browser/device compatibility, mobile touch, disconnect/reconnect, two-device sessions and competing regia controls.
3. Clinician review with agreed expected trajectories and documented limits.
4. Instructor pilot with representative scenarios.
5. Production rollout only after explicit authorization.

Consider Pulse/BioGears as references or alternative engine research, not a commitment to migrate.
