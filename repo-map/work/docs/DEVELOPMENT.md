# Development

Work from `repo-map/work` on Node 22.23.4.

```sh
npm ci --ignore-scripts --no-audit
npm run check
npm run build
npm test
npm run test:tcp
npm run test:docs
npm run test:browser
```

`npm test` rebuilds first. TCP and browser checks need loopback. Browser checks also need Chrome. Set `CHROME_PATH` if Chrome is not in a default location. The work-package CI workflow runs `test:browser` with `/usr/bin/google-chrome`. Documented HTTP examples use `127.0.0.1:4317`.

Keep validation in `src/contracts.ts`, rules in `src/service.ts`, and migrations in `src/storage.ts`. Add a versioned migration instead of editing schema 1 after release. Cover roles, leases, retries and the user workflow.

Markdown under `docs/` is the documentation source. `npm run build` generates the browsable site and command schemas. Update [API](API.md) when a command changes. [SCAN.md](SCAN.md) and [PACKAGING.md](PACKAGING.md) are part of the generated docs nav.

Do not commit `.local`, keys, databases, `dist` or `.env`. Use synthetic projects.

`npm run build` reads package sources, web assets and Markdown under this directory. See [PACKAGING.md](PACKAGING.md) for the distributable boundary and the older source-export allowlist.

Contribution process: [CONTRIBUTING.md](../../../CONTRIBUTING.md).
