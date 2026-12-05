# SIMTACT Medical — instructions for coding agents

## Mission and ownership
SIMTACT Medical (formerly SimMonitor) is a browser-based clinical simulation and interprofessional team-training platform. Product owner and clinical reviewer: Fabio; Stefano is a collaborating instructor who requested a monitor preview. It is an educational simulator, not a medical device or a clinical decision-support tool. Medical physiology and usability matter more than feature count. Rescue/XR is out of scope.

## Read before editing
- [Roadmap](docs/ROADMAP.md)
- [Physiology and limitations](docs/PHYSIOLOGY.md)
- [UX/design requirements](docs/DESIGN.md)
- [Next sprint: 2.19-dev](docs/SPRINT-2.19.md)
- [Changelog](CHANGELOG.md)
- [Original README](README.md) and [device manuals index](docs/manuali.md)

## Repository and deployment safety
- Work on `simtact/physiology-command-center` (or a feature branch from it). Check branch and git status before editing; preserve human and other agents' work. Do not force push, merge to main, reset others' work, or deploy production without explicit approval.
- Main is operational. DEV is https://simtact-dev.fabiolanzi.workers.dev; deployment config is `wrangler.dev.jsonc` (Worker simtact-dev, isolated Durable Objects, no production D1/R2). The repository and DEV may be publicly accessible: never put credentials, identifiable patient data, private clinical images or sensitive internal information here.
- For local testing: `npm ci` if lockfile is present, otherwise `npm install`; `node --test tests/*.test.mjs`; `npx wrangler dev --config wrangler.dev.jsonc`.
- Deploy DEV only after reviewing the exact config, branch, diff and passing tests: `npx wrangler deploy --config wrangler.dev.jsonc`. Never use unqualified npm run deploy or wrangler deploy, which target production. Do not assume automatic deployment exists.
- No passwords or tokens in chat, source, logs or commits. Use normal authenticated CLI. If blocked, state the blocker.

## Architecture
- `public/index.html`: existing vanilla JS application, router, Regia, Monitor, Vent/VentEM, scenario editor, synchronization, waveform and respiratory functions. Preserve IDs and behavior. Refactor incrementally, not a wholesale rewrite.
- `public/physiology-core.js`: pure deterministic physiology functions, exported via globalThis.SimtactPhysiology; no DOM, sockets or wall clock.
- `public/command-center.js` and `public/command-center.css`: instructor-only responsive workspace; do not alter participant device skins unintentionally.
- `public/monitor-preview.js`: silent target projection using existing waveform functions; not remote telemetry.
- `src/worker.js`: Cloudflare Worker, session and library Durable Objects, optional multi-tenant services.
- `tests/physiology-core.test.mjs`: Node native tests, no new framework required.

## Permanent design requirement — Progressive Disclosure

- Design the standard simulation workflow for instructors without specialist knowledge of pathophysiology, haemodynamics or pharmacokinetics. Prioritise simple, intuitive controls for common actions and use physiologically coherent presets where appropriate.
- Once the instructor enables a physiological mode, the engine handles interactions between systems automatically. Keep manual control of vital parameters available throughout the simulation and give manual overrides priority.
- Hide advanced variables by default and put specialist settings in expandable sections. Reserve model coefficients, equations and validation tools for the future Physiology Lab.
- Apply this requirement incrementally to new features as physiology development continues. Keep the general interface redesign and the Physiology Lab outside the scope of this rollout. See [DESIGN.md](docs/DESIGN.md#progressive-disclosure) and [ROADMAP.md](docs/ROADMAP.md#permanent-design-requirement).

## Permanent design requirement — UX-first development

- Design and test the instructor workflow before increasing physiological scope. Validate standard actions with an instructor unfamiliar with SIMTACT, using realistic teaching scenarios and desktop, tablet and phone.
- Obtain product approval on workflow and responsive mockups before implementation of major UI changes. Keep technical remediation separate from the 2.29 design phase.
- A non-expert instructor completing the core workflow is a blocking release gate for 3.0. Record observed completion, help needed, critical errors and retest evidence.

## Engineering rules
- Preserve existing manual and scripted scenarios; opt-in physiological automation; manual override wins.
- Keep patient state, device measurement, interventions, and instructor presentation separate. Distinguish actual simulated state from targets and device-observed state. Avoid duplicate interpolation and multiple writers.
- Keep all four languages (IT/DE/FR/EN); use T/TRD in legacy code and tr in Command Center, or a documented shared translation adapter.
- Desktop, tablet and smartphone are first-class. Preserve keyboard and touch accessibility, visible connection state and safe control placement.
- For every change: write tests first or alongside implementation; verify normal and adverse trajectories, serialization, reconnect, and existing behavior. Use browser testing at multiple viewport widths where available. Never call a model clinically validated on the basis of unit tests.
- Update APP_VERSION and APP_DATE in index.html, CHANGELOG, and affected docs for each actual release. Report exact tests run, failures, limitations, and deployment status. Do not claim success for tests not executed.
- Coordinate work between ChatGPT, Codex, Claude and the human reviewer using the branch, commits, docs and changelog; don't overwrite concurrent changes.
