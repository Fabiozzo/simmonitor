# A6 scientific validation

Separate numerical verification, physiological plausibility, literature comparison and clinical-operational acceptance. No automatic promotion of A4 or experimental coefficients. Use synthetic cases only.

Benchmark records: source identifier and citation, population and intervention context, endpoint and units, sampling time, summary statistic, uncertainty where reported, applicability/limitations, fixture and model commit. Distinguish measured comparator from model-generated value. Do not treat group means as individual patient targets. Preserve failed/outlier cases and missing values; never silently drop a trajectory.

Initial targets: A2 baseline/apnea and mass balances; A3 registry and sensitivity; A4 matched COPD (Shaheen), 3CPO edema and septic extraction hypotheses. A4 closure documents residual COPD hypercapnia, incomplete HR contrast, potentially increased CPAP work and extreme mixed-sepsis uptake/lactate. Treat these as investigation targets, not forced outputs.

Verify finite state, fluid and gas balance where applicable, VO2 <= DO2 for applicable model contexts, valid bounds, repeatability, snapshot replay and matched intervention timing. Retain existing tolerances; changes require explicit rationale. Track expected model limitations separately from numerical failures. Compare internal state and observed/device outputs separately (including no simulated NIV EtCO2 measurement).

Cohorts: report sampling algorithm, seed, distributions, correlations, rejection criteria and all failures. Synthetic distributions do not imply clinical population representativeness. Sensitivity: start with local and factorial designs; global methods require reference-function validation and appropriate treatment of dependent inputs. Calibration: preregister objective, parameter bounds, weights, training and independent evaluation sets; examine identifiability, uncertainty and cross-system regressions. Candidate configurations remain isolated from Medical. Clinical review remains human-led.
