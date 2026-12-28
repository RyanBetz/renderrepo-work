# RenderRepo release checklist

Status for the headless work product in `repo-map/work`.

Updated: 2026-12-28  
Runtime: Node `v22.23.4`

## Demonstration

| ID | Status | Evidence |
| --- | --- | --- |
| D1 | Verified | Differentiation recorded in `WHY.md`. Wedge: exclusive leased claims plus human approval. |
| D2 | Verified | Seeded Station atlas and fixture `examples/station-atlas`. |
| D3 | Verified | `npm run demo` printed the seven STEP observations and four PASS lines. |
| D4 | Verified | Console inspection showed owner, notes, evidence, rejection and unlocked dependent. |
| D5 | Verified | Restart and a later MCP `peer` session resumed remaining ready work. |
| D6 | Verified | Clean-copy install path completed. Warm-cache times are in `VERIFICATION.md`. |
| D7 | Verified | Product-tree Gitleaks scan: 0 findings. |
| D8 | Agent review completed | Independent onboarding and critical re-checks completed the distributed path. |
| D9 | Verified | Cursor agent CLI completed a live MCP workflow on an isolated Station atlas fixture. |

## Commands

| Command | Result |
| --- | --- |
| `npm run check` | Exit 0 |
| `npm run build` | Exit 0, 39 public files |
| `npm test` | 28 passed |
| `npm run test:tcp` | 1 passed |
| `npm run test:docs` | 3 passed |
| `npm run test:browser` | Landing, docs and console journeys passed |
| Clean checkout install, seed, demo, HTTP | Passed on Node 22.23.4 |

## Implemented and verified

- SQLite init/migrate, foreign/newer database refusal
- Projects, tasks, priorities, owners, versions, timestamps
- Dependency add/remove, cycle rejection, blocked/ready derivation
- Claim, renew, release, expiry fencing, competing-claim serialization
- Notes, submit, reviewer reject/approve, comments
- Actor authentication, role denials, validation, filtering, pagination
- Idempotent replay, key reuse conflict, stale version/claim errors
- JSON lines, loopback HTTP and MCP sharing the same service rules
- Seeded sample project and deterministic demo
- Quick start, reset, MCP config generation
- Landing page, console and generated documentation

## Unverified or limited

- Human usability. Independent checks so far are agent reviews.
- First-download install time. Recorded times used a warm npm cache.
- Claude Desktop. Login blocked that client; interoperability is not claimed.
- Screen recording.

## Known limits

- One trusted host. Every authenticated actor can read the workspace.
- HTTP is loopback only.
- Console keys stay in memory, so a full page reload requires sign-in again.
- Coordination state is not a security sandbox.
- Company-memory data is not imported automatically.
- No monitored security or conduct email is asserted.

## Next commands

```sh
cd repo-map/work
npm ci --ignore-scripts --no-audit
npm run check
npm run build
npm test
npm run test:tcp
npm run test:docs
npm run test:browser
export RR_HOME="$(mktemp -d)/workspace"
npm run setup
npm run seed
npm run demo
npm run http
```
