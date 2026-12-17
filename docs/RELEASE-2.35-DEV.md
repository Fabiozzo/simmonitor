# 2.35-dev — Clinical Refinement

Frozen executable baseline 5a770e2, validated by CI 50021125143 and 50021125230. Only metadata, release procedure and documentation added. A4 remains opt-in. Release exclusively to existing simtact-dev Worker, no main merge, no PROD change, no destructive session or storage operations. Previous frozen release 34bc980 is the rollback reference; rollback requires a separately authorized deployment. No new credentials required if existing Actions secrets remain valid. Workflow verifies target, credentials, unit/integration tests, dry run and published version. A successful pipeline is necessary before claiming deployment.

Clinical decision and quantitative results: docs/A4-CLINICAL-REFINEMENT.md. A5 physical acceptance and independent clinical review remain outstanding. Educational simulation only.
