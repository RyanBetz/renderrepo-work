# Packaging

This repository is the distributable local product: the work package plus the public project files.

## What is included

- `repo-map/work/` source needed to install, build, test and run the local service: `src/`, `web/`, `docs/`, `scripts/`, `examples/`, `test/`, `package.json`, `package-lock.json`, TypeScript configs, `.env.example`, `.gitignore` and `THIRD_PARTY_NOTICES.txt`
- Root `README.md`, `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `AGENTS.md`, `CLAUDE.md` and `.gitignore`
- Community files under `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md` and `.github/workflows/work.yml`

## What is left out

- Unrelated applications and Git history from another checkout
- `node_modules`, `dist`, `.local`, databases, key files, `.env` and logs
- Internal session notes and unpublished drafts
- Local tooling that is not part of the product release

A recipient should be able to follow the root README: enter `repo-map/work`, install with the lockfile, build, set up `.local/workspace`, seed Station atlas, start loopback HTTP, inspect the branching console board, and then run the isolated deterministic demo. A logged-in Cursor agent CLI can then follow `docs/LIVE.md`.

## Does `npm run build` need files outside the package?

No. From `repo-map/work`, `npm run build` runs the package TypeScript compile and `scripts/build.mjs`. That build reads:

- package `src/`, compiled into `dist/`
- `web/console.tsx`, `web/landing.html`, `web/site.css`, `web/site.js`, `web/mark.svg` and screenshots
- Markdown listed by the build script under `docs/`
- installed dependencies from this package’s lockfile

Root files are still required for a complete source distribution and for the documented install story. Generated docs serve local copies of the example client, demo script and README.

`npm run check`, `setup`, `http`, `backup` and `restore` operate inside `repo-map/work` after dependencies are installed. Tests may use loopback sockets. They do not need MongoDB, Slack, GitHub or Stripe.

See [SCAN.md](SCAN.md) and [RELEASE.md](RELEASE.md).
