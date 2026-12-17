# SIMTACT 2.34-dev — Physiological Consolidation

Candidate frozen from A3 documentation commit 4524345 (validated executable 0d2c024, workflows 50006620959 and 50006620747). This branch is not the development branch for A4. Version metadata and one-shot DEV release workflow are the only executable differences; physiology is unchanged.

Target: https://simtact-dev.fabiolanzi.workers.dev, exclusively wrangler.dev.jsonc. No merge to main, no production deployment. The release workflow is restricted to the initial push from the frozen baseline, with no future automatic publication from feature branches. It checks the target, confirms the presence of standard GitHub Actions secrets without printing values, repeats unit/integration regression, dry-run and authenticated DEV deployment, then verifies the public version. If credentials or permissions are missing, no deploy is attempted. Do not put tokens in repository or chat.

If deployment is blocked, the authorized operator can check out this branch in an authenticated local clone/Codespace, run npm ci, node --test tests/*.test.mjs, and npx wrangler deploy --config wrangler.dev.jsonc. Verify version 2.34-dev on the public URL. Existing DEV sessions may require reload; do not delete Durable Objects or clear sessions.

Scope: experimental educational release, not clinical validation. See A3-CLINICAL-CONSOLIDATION.md. Manual real-device and instructor acceptance remain open. A4 must remain on the separate consolidation branch until reviewed.
