# A6 — SIMTACT Physiology Lab

Status: foundations candidate, 2026-12-17. Educational and computational research only; not a clinical decision tool.
Baseline: 91b1c1e47d5e9ff65abe5933246176498791b72c (A5 documentation commit on consolidation-a1). A4 technical evidence: 5a770e2, 471 unit and 5 integration tests passed, five historical checks unavailable; A3 default, A4 opt-in. A5 acceptance remains independent and open.

## Roadmap and exit gates
| Phase | Deliverable | Gate |
|---|---|---|
| A6.0 | Audit, manifest, architecture, isolated CI and hosting configuration | No Medical changes; regression green |
| A6.1 | Shared offline runtime, clock, interventions, snapshots | Equivalent trajectories, replay and serialization |
| A6.2 | Variable and coefficient registry, units, provenance | Read-only observation, no fabricated variables |
| A6.3 | Explorer, patient builder, plots, timeline, export | Usable independent Lab preview, approved UX |
| A6.4 | Paired A3/A4 and multi-arm experiments | Matched inputs and explicit revision |
| A6.5 | A2–A4 benchmark adapters and discrepancy reports | Complete cases, traceable references |
| A6.6 | Synthetic cohorts, correlated sampling, parallel execution | Deterministic sampling, bounded resources |
| A6.7 | Local/grid/factorial sensitivity, then global screening | Numerical reference tests; disclose assumptions |
| A6.8 | Constrained calibration, independent evaluation, uncertainty | No automatic promotion |
| A6.9 | Model Atlas and portable experiment manifests | Reproducibility and documented limitations |
| A6.10 | Scientific, technical, UX and release audit | Explicit release approval |

Each tranche records exact commit, tests actually run, results, limitations and deployment status. No production changes, no deployment during clinical sessions, no clinical certification based on CI. Preserve four languages and progressive disclosure in Medical. Lab UX approval before major UI implementation. See A6-ARCHITECTURE.md, A6-ENGINE-AUDIT.md and A6-SCIENTIFIC-VALIDATION.md.
