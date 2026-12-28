# Packaging

The distributable local product is the work package plus the repository’s public project files.

## What to distribute

Include:

- `repo-map/work/` source needed to install, build, test and run the local service: `src/`, `web/`, `docs/`, `scripts/`, `examples/`, `test/`, `package.json`, `package-lock.json`, TypeScript configs, `.env.example`, `.gitignore` and `THIRD_PARTY_NOTICES.txt`
- Root `README.md`, `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `AGENTS.md`, `CLAUDE.md` and `.gitignore`
- Community files under `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md` and `.github/workflows/work.yml`

Leave out:

- Unrelated applications, historical reports and Git history from another checkout
- Local tags and ignored secret dumps
- `node_modules`, `dist`, `.local`, databases, key files and `.env`
- Internal session notes `docs/PROGRESS.md` and `docs/PLAN.md`
- Any local collaboration runner, which is not part of the product release

A recipient should be able to follow the root README: enter `repo-map/work`, install with the lockfile, build, set up `.local/workspace`, seed Station atlas, start loopback HTTP, inspect the console, and then run the deterministic demo. A logged-in Cursor agent CLI can then follow `docs/LIVE.md`.

## Does `npm run build` need files outside the package?

No. From `repo-map/work`, `npm run build` runs the package TypeScript compile and `scripts/build.mjs`. That build reads:

- package `src/`, compiled into `dist/`
- `web/console.tsx`, `web/landing.html`, `web/site.css`, `web/site.js`, `web/mark.svg` and screenshots
- Markdown listed by the build script under `docs/`
- installed dependencies from this package’s lockfile

Root files are still required for a complete source distribution and for the documented install story. Generated docs serve local copies of the example client, demo script and README so those links work without a public repository.

`npm run check`, `setup`, `http`, `backup` and `restore` likewise operate inside `repo-map/work` after dependencies are installed. Tests may use loopback sockets. They do not need MongoDB, Slack, GitHub or Stripe.

## Source export tool

`repo-map/work/tools/export_source.py` still allowlists an older file set and is not part of this distribution.

From `repo-map/work`, `npm run distribute -- /absolute/empty/destination` copies the current working tree into a new directory: the work package plus the public root, license and community files. Public root overlays in `repo-map/work/distribution/` replace checkout-specific guidance. The copy leaves out `node_modules`, `dist`, `.local`, keys, databases, internal session notes and unrelated applications. Install that copy independently. See [SCAN.md](SCAN.md) before publishing any tree that includes leftover history.

## Release status

0.3 is the current local release. Packaging notes here describe the intended bundle. See [RELEASE.md](RELEASE.md).
