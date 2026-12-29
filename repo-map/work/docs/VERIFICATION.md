# RenderRepo verification

## 0.4.0 on 2026-12-29

macOS, Node 22.23.4. Commands actually run against a temporary clean copy of the proposed 0.4.0 release files:

- `npm ci --ignore-scripts --no-audit`
- `npm run check`, `npm run build`, `npm test` (41 tests), `npm run test:tcp`, `npm run test:docs`, `npm run test:browser`
- `npm run setup` and repeated `npm run migrate`
- `npm run seed`, isolated `npm run demo`, and labeled `npm run payoff`
- `npm run bring` and `npm run client-setup -- worker` on a disposable repository
- Backup and restore over the public API
- Node 20.15.0 recovery message without a `node:sqlite` error
- Occupied-port guidance naming `RR_PORT`
- `npm run --silent mcp-config -- worker` omitted key contents
- Browser inspection of the landing hero, quick start and console first-run text

The clean copy did not include `.local`, keys, databases, `node_modules` or `dist`. The existing checkout workspace was left unchanged.

Live-client evidence from the same 0.4 work, recorded before this clean-copy pass:

- Independent 0.3 baseline on a disposable `shop-labels` repository: no repository field, no acceptance field, `handoff` and `review` unknown
- `agent` CLI `2026.12.23-045d656` listed 23 MCP tools after enable
- Live sessions A, B and C completed partial progress, handoff resume, competing-claim rejection, structured submit, console revision, commit `ad23feb`, resubmit, approval, and unlock of **Publish catalog**
- Console review of that live task showed what changed, agent-reported checks, verified Git facts, and remaining uncertainty
- A second import of the live repository returned `repository_in_use`

`npm run payoff` is simulated execution through real interfaces. It is not a live model run. Grok Build desktop was not separately driven. Hosted CI for commit `b576e28` passed at https://github.com/RyanBetz/renderrepo-work/actions/runs/52539693341.

## 0.3 on 2026-12-28

On 2026-12-28 the work service was tested on macOS with Node 22.23.4. These notes record commands actually run for the 0.3 release and the demonstration path.

## Demonstration path

A clean checkout was installed with the README commands. The npm cache on the test machine was already populated from earlier installs of the same lockfile. Recorded times are from that warm-cache run. They are not a first-download measurement.

| Step | Observed time |
| --- | --- |
| `npm ci --ignore-scripts --no-audit` | about 0.5 s |
| `npm run build` | about 1.2 s |
| `npm run setup` | about 0.4 s |
| `npm run seed` | about 0.1 s |
| `npm run demo` | about 0.3 s |

Conditions: macOS, Node `v22.23.4`, npm `10.9.9`, loopback only, no model account.

The 0.3 demo printed the seven STEP observations and four PASS lines, and left Station atlas inspectable. Backup and restore of a finished demo workspace preserved those task states.

`npm run --silent mcp-config -- worker` produced JSON with absolute paths and did not print key contents.

The included stdio MCP client in `examples/client.mjs` was exercised. Claude Desktop was launched after a temporary local MCP config was written. The app opened a login page, the RenderRepo MCP process did not start, and the original Claude config was restored. Claude Desktop interoperability is not claimed.

No screen recording was made. Screenshots in `web/screenshots/` were recaptured from the running service.

## Checks

| Command | Result |
| --- | --- |
| `npm run check` | Exit 0 |
| `npm run build` | Exit 0, 39 public files |
| `npm test` | 28 passed |
| `npm run test:tcp` | 1 passed |
| `npm run test:docs` | 3 passed |
| `npm run test:browser` | Landing, docs and console journeys passed |
| Isolated `npm run demo` | Seven STEP lines and four PASS lines |
| Node other than 22.23.4 | Exit 1 with the recovery message. No `node:sqlite` error |
| Occupied default port | Listener reports that the port is already in use and names `RR_PORT` |
| Clean-history distribution scan | Gitleaks 8.30.1: 0 findings |

## Live Cursor agent workflow

The Cursor agent CLI `2026.12.23-045d656`, already logged in, completed an MCP workflow as `worker` on an isolated Station atlas fixture: claim, file edit, check, evidence, reject, revise, approve, dependent unlock, and later-session resume. A competing `peer` claim returned `stale_version`. Claude Desktop was not connected in that pass.

## Limits of this record

- Agent review is not human usability research. No real-user feedback was collected.
- Warm-cache install times are not a first-download measurement.
- No human usability study was run.
