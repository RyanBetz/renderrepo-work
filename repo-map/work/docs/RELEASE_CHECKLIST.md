# RenderRepo release checklist

Status for the local work product in `repo-map/work`.

Updated: 2026-12-29
Runtime: Node `v22.23.4`
Version: 0.4.0 developer preview

## Demonstration

| ID | Status | Evidence |
| --- | --- | --- |
| D1 | Verified | Differentiation recorded in `WHY.md`. Headless project management with leased claims, parallel independent tasks, and human approval. |
| D2 | Verified | Seeded Station atlas starts with two ready tasks. **Publish the map** is blocked on both. |
| D3 | Verified locally | `npm run demo` printed the six parallel STEP observations and three PASS lines against isolated `.local/demo-workspace`. |
| D4 | Verified locally | Console inspection showed ready work, blocked unmet prerequisites, and review queues. |
| D5 | Verified locally | Restart preserved demo project state. |
| D6 | Verified | A temporary clean copy of the proposed 0.4.0 files installed from the lockfile and passed the supported checks. |
| D7 | Verified locally | Gitleaks 8.30.1 reported 0 findings on release history and candidate files. |
| D8 | Agent review completed | Independent onboarding and critical re-checks completed the distributed path. Human usability is unverified. |
| D9 | Verified | Cursor agent CLI completed a live MCP workflow on an isolated fixture. |

## Commands

Clean-copy results are recorded in [VERIFICATION.md](VERIFICATION.md). Hosted CI for 0.4.0 passed on commit `b576e28`.

| Command | Result |
| --- | --- |
| `npm ci --ignore-scripts --no-audit` | Clean-copy exit 0 |
| `npm run check` | Clean-copy exit 0 |
| `npm run build` | Clean-copy exit 0 |
| `npm test` | Clean-copy 41 passed |
| `npm run payoff` | Clean-copy simulated payoff PASS |
| `npm run test:tcp` | Clean-copy 1 passed |
| `npm run test:docs` | Clean-copy 3 passed |
| `npm run test:browser` | Clean-copy landing, docs and console journeys passed |
| Hosted CI | Passed on `b576e28`: https://github.com/RyanBetz/renderrepo-work/actions/runs/52539693341 |

## Implemented and verified locally

- SQLite init/migrate, foreign/newer database refusal
- Projects, tasks, priorities, owners, versions, timestamps
- Dependency add/remove, cycle rejection, blocked/ready derivation
- Claim, renew, release, expiry fencing, competing-claim serialization
- Independent tasks claimed concurrently by different workers
- Notes, submit, reviewer reject/approve, comments
- Actor authentication, role denials, validation, filtering, pagination
- Idempotent replay, key reuse conflict, stale version/claim errors
- JSON lines, loopback HTTP and MCP sharing the same service rules
- Seeded sample project and isolated deterministic demo
- Quick start, reset, MCP config generation
- Landing page, console and generated documentation
- Repository bind and atomic task-batch import
- Versioned handoff packets and structured review evidence
- Read-only Git inspection of the registered repository
- Worker `client-setup` and labeled simulated payoff demo

## Unverified or limited

- Human usability. Independent checks so far are agent reviews.
- First-download install time. Recorded times used a warm npm cache.
- Claude Desktop. Login blocked that client; interoperability is not claimed.
- Grok Build desktop. The verified live client is the `agent` CLI.
- Subsequent documentation commits are checked separately from the `b576e28` release run.
- Screen recording.

## Known limits

- One trusted host. Every authenticated actor can read the workspace.
- HTTP is loopback only.
- Console keys stay in memory, so a full page reload requires sign-in again.
- Coordination state is not a security sandbox.
- No hosted accounts.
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
