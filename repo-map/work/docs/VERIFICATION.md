# RenderRepo verification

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

The demo printed the seven STEP observations and four PASS lines, and left Station atlas inspectable. Backup and restore of a finished demo workspace preserved those task states.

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
| `npm run test:browser` | Landing, docs, console review lifecycle, queues, search, refresh and claim expiry |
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
