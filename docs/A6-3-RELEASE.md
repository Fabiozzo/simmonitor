# Physiology Lab 0.3-preview — release procedure

Validated candidate c963cff53a8c32247e6694a4270b18344e06c680, CI 50146842133: Lab tests, 471 Medical unit tests, five integration tests (five historical checks skipped), browser smoke at 1440/768/390 px and Wrangler dry-run successful.

Product owner authorized first Lab publication. Enable workers.dev only for the dedicated simtact-lab Worker. Preview URLs remain disabled. This endpoint serves synthetic educational experiments and contains no Medical bindings. It is publicly accessible unless separately protected by Cloudflare Access; no identifiable patient data. No deployment from this commit alone.

After this commit's CI passes, in an authenticated checkout of simtact/physiology-lab:

```sh
npm ci
node lab/build.mjs
npx --no-install wrangler whoami
npx --no-install wrangler deploy --config wrangler.lab.jsonc --dry-run
npx --no-install wrangler deploy --config wrangler.lab.jsonc
```

Verify the URL returned by Wrangler (expected https://simtact-lab.fabiolanzi.workers.dev), build.json and a short COPD experiment. If access needs restriction, configure Cloudflare Access before sharing. Never use an unqualified deploy command. No Medical release or merge is authorized.
