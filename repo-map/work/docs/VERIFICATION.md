# RenderRepo local verification

On 2026-12-28 the standalone work service was tested on macOS with Node 22.23.4. These notes record commands actually run for the 0.3 local release and the Show HN demonstration path.

## Show HN demonstration path

A clean copy of `repo-map/work`, without `node_modules`, `dist` or `.local`, was installed in `/tmp/rr-showhn-zxAa6M`. The npm cache on this machine was already populated from earlier installs of the same lockfile. Times below are from that warm-cache run. They are not a first-download measurement.

| Step | Observed time |
| --- | --- |
| `npm ci --ignore-scripts --no-audit` | 0.52 s real |
| `npm run build` | 1.21 s real |
| `npm run setup` | 0.38 s real |
| `npm run seed` | 0.11 s real |
| `npm run demo` | 0.28 s real |
| Wall clock for those five commands | about 2 s after the copy existed |

Conditions: macOS, Node `v22.23.4`, npm `10.9.9`, loopback only, no model account.

The demo printed the seven STEP observations, four PASS lines, and left Station atlas inspectable. A reviewer console session on isolated `127.0.0.1:4372` showed the approved result, notes and evidence, rejection reason, owner `worker`, and **Publish the map** ready. A later MCP session as `peer` listed **Draft legend** and **Publish the map** as ready and claimed **Draft legend**. Backup and restore of a separate demo workspace preserved those task states.

`npm run --silent mcp-config -- worker` produced JSON with absolute paths and did not print key contents.

The included stdio MCP client in `examples/client.mjs` was exercised. Claude Desktop was launched after a temporary local MCP config was written. The app opened a login page, the RenderRepo MCP process did not start, and the original Claude config was restored. Claude Desktop interoperability is not claimed.

No screen recording was made. `ffmpeg` was not installed. Screenshots in `web/screenshots/` were recaptured from the running service.

## Earlier 0.3 installation and user workflow

A clean copy of the then-current `repo-map/work` tree was installed with the documented commands in `/tmp/rr-fresh03c.ruZBx7`.

| Exercise | Observed result |
| --- | --- |
| `npm ci --ignore-scripts --no-audit` | Installed 43 packages |
| `npm run check` and `npm run build` | Both passed |
| `npm run setup` | Created `.local/workspace` with the three key files |
| Console first project | Reviewer created a project, two tasks and a prerequisite |
| MCP claim, note and submit | Documented MCP loop moved the first task to review |
| Reviewer reject and approve | Rejection recovery, reclaim, resubmit and dependent unlock succeeded |
| Worker approve | HTTP 403 `forbidden` |
| Restart and restore | Project state remained |
| `npm test` | 26 passed |
| `npm run test:tcp` | Loopback listener authenticated, reported readiness and closed |
| `npm run test:docs` | Generated pages, hashed docs links and quick-start scripts passed |
| `npm run test:browser` | Landing, docs, console review lifecycle, queues, search and refresh passed on desktop and phone |

## Secret and license scan

Scanner values were not printed.

- Current work package files: 0 Gitleaks findings
- Tracked work package files: 0
- Tracked full checkout: 15 findings, classified as CI, test or example fixtures
- Git history: 96 findings, including 38 exposed historical credentials

These history findings require owner rotation and review. History was not rewritten. Details are in [SCAN.md](SCAN.md). The MIT license is present.

## Limits of this run

- GitHub Actions was not executed. Nothing was pushed.
- An unauthenticated request to the unrelated private repository returned 404.
- Source export from `HEAD` cannot include the current uncommitted files.
- No repository was published or externally deployed.
- The collaboration runner stayed stopped and was not used as verification.
- Agent review is not human usability research. No real-user feedback was collected.
- Quick-start agent review completed the published path after using `RR_PORT` because 4317 was occupied.
- Correctness agent review reproduced the demo path and found no demo-correctness blocker. Follow-up fixes covered incomplete seed reuse, reset wording and claim language.
- After those fixes, an isolated demo still printed the seven STEP lines and four PASS lines. `npm test` 26, `test:tcp` 1, `test:docs` 3 and `test:browser` passed. HTTP on `127.0.0.1:4317` was restarted to serve the rebuilt site.

## Live Cursor agent workflow

On 2026-12-28 the Cursor agent CLI `2026.12.23-045d656`, already logged in, was connected to RenderRepo MCP as `worker` against isolated workspace `/tmp/rr-live-agent.EEN5YO`. Reviewer credentials were not placed in the worker environment or prompts.

- Session 1 discovered ready/blocked work, claimed **Verify station names**, changed `stations.csv` from `South Terminus` to `South Terminal`, ran `node check.mjs` (`PASS`), recorded evidence, and submitted.
- A `peer` competing claim of the same observed version on **Draft legend** returned `409 stale_version`.
- The reviewer rejected the first result for omitting the final CSV body. A second agent session read that reason, reclaimed, and resubmitted the CSV body plus check output.
- Approval unlocked **Publish the map**. A third session recovered the done/ready states and the rejection reason, then claimed **Draft legend** and wrote `LEGEND.md`.
- Isolated console on `127.0.0.1:4391` showed the review queue, rejection reason, notes, approved result, and unlocked dependent.
- Claude Desktop was not connected in this pass.

## Continuation checks on 2026-12-28 evening

These commands were re-run after the live workflow notes and the later documentation and packaging fixes. Node `v22.23.4`. Values of keys and scanner matches were not printed.

| Command | Result |
| --- | --- |
| Re-query `/tmp/rr-live-agent.EEN5YO` | Fixture `check.mjs` still `PASS`. Verify done, Publish ready, Draft legend in review. Activity still contains the Cursor agent claim, evidence, rejection, revision, approval and later legend submit. |
| Competing claim on that live workspace | Worker claimed **Publish the map**. Peer claim of the same observed version returned `409 stale_version`. Owner stayed `worker`. The task was then released so the live project remained inspectable. |
| `npm run check` | Exit 0 |
| `npm test` | 26 passed, including MCP annotations that mark reads idempotent and writes not unconditionally idempotent |
| `npm run test:docs` | 3 passed. Generated agent docs now link to `/examples/client.mjs` instead of a private GitHub blob URL |
| `npm run test:tcp` | 1 passed |
| `npm run test:browser` | Landing, docs, console review lifecycle, queues, search, refresh and claim expiry on desktop and phone |
| Isolated `npm run demo` | Seven STEP lines and four PASS lines |
| `npm run distribute -- /tmp/rr-dist2.gVuSax` | Working-tree copy without keys, databases, `.local`, legacy apps or the collaboration runner. Gitleaks 8.30.1: 0 findings |
| Independent install of `/tmp/rr-dist.6nVxnC` | Warm-cache `npm ci` 0.57 s, build 1.34 s, setup 0.43 s, seed 0.13 s, demo 0.32 s. Demo printed the seven STEP lines and four PASS lines |
| Work-package Gitleaks dir scan | Findings only under `.local`. Current product files: 0 |
| Browser on `127.0.0.1:4317` | Landing, live docs, packaging Source link, console sign-in, mobile width 390 with no horizontal overflow, first Tab focuses Skip to content |
| Default console workspace | Reviewer signed in. Station atlas remains from an earlier handoff: Verify done, Publish ready, Draft legend ready. This default project was not reset |
| GitHub unauthenticated | The unrelated private repository and the former blob links still return 404 |
| LaunchAgent | Collaboration job remains disabled. `local.dataflowdb.atlas.keepalive` was left running |

The warm-cache distribution times are not a first-download measurement and are not a five-minute install claim. No screen recording was made. `ffmpeg` was not installed. Agent review is not human usability research.

## Continuation checks after onboarding-path fixes

These commands were re-run after the first-run path, key-copy wording, console list order and screenshot recapture. Node `v22.23.4`. Values of keys and scanner matches were not printed.

| Command | Result |
| --- | --- |
| `npm run check` | Exit 0 |
| `npm test` | 26 passed |
| `npm run test:tcp` | 1 passed |
| `npm run test:docs` | 3 passed, including landing `node -v`, `RR_PORT` and `pbcopy` |
| `npm run test:browser` | Landing, docs, console review lifecycle, queues, search, refresh and claim expiry on desktop and phone |
| Isolated `npm run demo` | Seven STEP lines and four PASS lines |
| `npm run distribute -- /tmp/rr-dist3.CwG1ak/bundle` | No keys, databases, `.env`, `.local`, legacy apps or collaboration runner. Gitleaks: no leaks found |
| Independent install of that copy | Warm-cache `npm ci` 0.50 s, build 1.34 s, setup 0.36 s, seed 0.11 s, demo 0.26 s. Seven STEP lines and four PASS lines. Backup and restore kept Station atlas open |
| Recaptured screenshots | `docs.png` shows the current quick start, including `pbcopy`. `console-ready.png` shows first-run Verify station names. `console-review.png` shows Waiting for review and Station atlas |
| Browser on `127.0.0.1:4317` | Landing install commands start HTTP before the demo. Docs search for backup found Operations. Console rejected a fake key. Reviewer home listed Station atlas above Create project. Project page listed tasks above Create task. Default Station atlas was not reset |
| Live fixture `/tmp/rr-live-agent.EEN5YO` | `check.mjs` still `PASS`. South Terminal present. Worker MCP config does not mention `reviewer` |
| GitHub unauthenticated | The unrelated private repository still returns 404 |
| LaunchAgent | Collaboration job remains disabled. `local.dataflowdb.atlas.keepalive` was left running |

A clean distribution copy of the published path (`node -v`, `npm ci`, build, setup, seed, HTTP on `RR_PORT=4396`, seed-state read, demo) finished in 2.69 s on this machine with a warm npm cache. That number excludes human reading, key paste and first download. It is not a five-minute install claim.

Independent onboarding re-check and the Show HN critical review were still running when this ledger was updated.

## Continuation checks after Node-start and live-path fixes

These commands were re-run after Node 22.23.4 refusal messages, isolated live workspace defaults, same-origin docs links and screenshot recapture. Node `v22.23.4`. Values of keys and scanner matches were not printed.

| Command | Result |
| --- | --- |
| `npm run check` | Exit 0 |
| `npm test` | 28 passed, including Node 20 refusal for setup, seed, demo and live prepare, plus isolated `live:prepare` |
| `npm run test:docs` | 3 passed, including generated same-origin `/console/` links and live-workspace docs |
| `npm run test:tcp` | 1 passed |
| `npm run test:browser` | Landing, docs, console review lifecycle, queues, search, refresh and claim expiry on desktop and phone |
| Isolated `npm run demo` | Seven STEP lines, four PASS lines, and a return-to-open-tab inspect line |
| Node 20 `scripts/run.mjs init` and `dist/main.js init` | Exit 1 with `RenderRepo needs Node 22.23.4`. No `node:sqlite` error |
| Occupied 4317 | `HTTP listener failed. Port 4317 is already in use. Stop that process or set RR_PORT to a free port.` |
| Isolated `live:prepare` after demo | Created **Station atlas live** in a separate home. Finished **Verify station names** then refused reuse and asked for reset |
| `npm run distribute -- /tmp/rr-dist4.30092/bundle` | Includes `scripts/runtime.mjs` and `scripts/live-prepare.mjs`. No keys, databases or `.env`. Gitleaks: no leaks found |
| Independent install of that copy | Warm-cache `npm ci` 0.49 s, build 1.13 s, setup 0.34 s, seed 0.10 s, demo 0.25 s. Node 20 on the copy printed the recovery message. Live prepare created **Station atlas live** with `South Terminus` and left the demo workspace separate |
| Recaptured screenshots | `landing.png` and `docs.png` recaptured from the rebuilt local service. `docs.png` shows same-origin console links and the occupied-port recovery |
| Browser on `127.0.0.1:4317` | Landing, isolated live docs, same-origin `/console/` links, `/docs/quickstart.html` alias, console sign-in |
| Isolated restore | Backup of a finished demo workspace restored Station atlas as open |
| Node 20 `npm run seed`, `live:prepare` and `backup` | Exit 1 with the Node 22.23.4 recovery message |
| Isolated console on `127.0.0.1:4397` | Reviewer signed in. Station atlas listed. Width 390 had no horizontal overflow. First Tab focused Skip to content |
| Live fixture `/tmp/rr-live-agent.EEN5YO` | `check.mjs` still `PASS`. South Terminal present. Worker MCP config does not mention `reviewer` |
| Default console workspace | Station atlas, Console atlas and Docs example remain. This default project was not reset |
| GitHub unauthenticated | The unrelated private repository still returns 404 |
| LaunchAgent | Collaboration job remains disabled. `local.dataflowdb.atlas.keepalive` was left running |

The warm-cache distribution times are not a first-download measurement and are not a five-minute install claim. No screen recording was made. Agent review is not human usability research.

## Independent re-checks after the Node-start and live-path fixes

These are agent reviews, not human usability research.

- [Onboarding re-check] completed the distributed first-run path after Node 22.23.4 and `RR_PORT` recovery. Node 20 printed the recovery message. Live prepare created **Station atlas live** without touching the finished demo workspace. Remaining stall: root README still had a clickable `http://127.0.0.1:4317/console/` link. That link was then removed.
- [Critical re-check] independently re-ran the Cursor CLI live loop on a distributed copy, created a non-seeded Harbor atlas project, and found no remaining product blocker excluding owner publication gates.

After those reviews, root and work READMEs tell readers to open the origin HTTP printed. `package.json` engines now require Node `>=22.23.4 <23`. Troubleshooting quotes the full occupied-port message. At width 390, the focused skip link no longer overlaps the nav. `npm run check`, `npm test` 28, `test:docs`, `test:tcp` and `test:browser` passed. HTTP on `127.0.0.1:4317` serves the rebuilt site.

Show HN traction is not claimed. Historical credentials remain an owner action, and no human users have tried the release.
