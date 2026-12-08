# Bohoslužby

@AGENTS.md

Rules shared by every flywheel product live in the hub, github.com/Chartres/flywheel (locally
`~/my-git/flywheel`): `docs/FLYWHEEL-STANDARD.md`, `docs/standards/taste.md`,
`docs/standards/signals-contract.md` and the rest of `docs/standards/`.

This repo was stamped from the hub's Copier template (`templates/web`, answers in
`.copier-answers.yml`). The hub owns these files; change them there, and the nightly
`copier update` brings the change here as a pull request:
`.github/workflows/ci.yml` (the `gate` job; product jobs below it are yours),
`.github/dependabot.yml`, `.github/pull_request_template.md`, `CLAUDE.md`,
`src/platform/flywheel-client.ts` and its test, `src/platform/flywheel-events.*`,
`scripts/check-analytics.mjs`.
