# RenderRepo local-release checklist

Durable status for the headless work product in `repo-map/work`.
A later session should start here, then re-run the commands named in each section before changing a status.

Updated: 2026-12-28 18:05 America/New_York  
Runtime used for this audit: Node `v22.23.4`  
Default shell Node may be older and must not be used.

## Show HN demonstration

| ID | Status | Evidence |
| --- | --- | --- |
| D1 | Verified | Differentiation recorded in `WHY.md`. Wedge: exclusive leased claims plus human approval. |
| D2 | Verified | Seeded Station atlas and fixture `examples/station-atlas`. |
| D3 | Verified | `npm run demo` printed the seven STEP observations and four PASS lines. |
| D4 | Verified | Console inspection showed owner, notes, evidence, rejection and unlocked dependent. |
| D5 | Verified | Restart and a later MCP `peer` session resumed remaining ready work. |
| D6 | Verified | Clean-copy install path completed. Warm-cache times are in `VERIFICATION.md`. |
| D7 | Verified | Current work-package Gitleaks scan: 0 findings. Values were not printed. |
| D8 | Agent review completed | Later independent onboarding and critical re-checks completed the distributed path. Earlier blockers on Node 20 startup and live-workspace isolation were fixed. |
| D9 | Verified | Cursor agent CLI `2026.12.23-045d656` completed a live MCP workflow on an isolated Station atlas fixture: claim, file edit, check, evidence, reject, revise, approve, dependent unlock, later-session resume. Competing `peer` claim returned `stale_version`. |

## Commands executed for this pass

| Command | Result |
| --- | --- |
| `npm run check` | Exit 0 |
| `npm run build` | Exit 0, 39 public files |
| `npm test` | 28 passed |
| `npm run test:tcp` | 1 passed |
| `npm run test:docs` | 3 passed; generated example links are local |
| `npm run test:browser` | Landing, docs, console review lifecycle, queues, search, refresh and claim expiry; re-run after later packaging and docs fixes |
| Node-start and live-path re-run | `npm run check` 0; `npm test` 28; docs/tcp/browser passed; Node 20 recovery message; isolated live prepare |
| Clean copy install | install, seed, demo |
| Isolated console | Station atlas inspectable after demo |
| Restore after seed+demo | Station atlas states matched |

## Implemented and verified

### Core

- SQLite init/migrate, foreign/newer database refusal
- Projects, tasks, priorities, owners, versions, timestamps
- Dependency add/remove, cycle rejection, blocked/ready derivation
- Claim, renew, release, expiry fencing, competing-claim serialization
- Notes, submit, reviewer reject/approve, comments
- Actor authentication, role denials, validation, filtering, pagination
- Idempotent replay, key reuse conflict, stale version/claim errors
- JSON lines, loopback HTTP and MCP sharing the same service rules

### Demonstration and docs

- Seeded sample project and deterministic demo
- Quick start, reset, MCP config generation
- Landing page leads with the demonstration and limits
- Unpublished Show HN draft in `LAUNCH.md`

## Implemented but unverified

- Hosted GitHub Actions results until the reviewed release repository is pushed.
- A GUI coding-agent client connection. The Cursor agent CLI was exercised over MCP. Claude Desktop was launched earlier, but login blocked the session and the RenderRepo MCP process did not start.
- Human usability. Independent checks so far are agent reviews.
- First-download install time. Recorded times used a warm npm cache.
- Screen recording. `ffmpeg` was not installed.

## Missing or defective

Local product checks passed after the Node-start, isolated live-path, same-origin docs and README origin fixes. Independent onboarding and critical re-checks found no remaining product blocker on a distributed copy. Show HN traction is not claimed: no human users have tried the release.

Known product limits, not treated as unfinished features:

- One trusted host. Every authenticated actor can read the workspace.
- HTTP is loopback only.
- Console keys stay in memory, so a full page reload requires sign-in again.
- Coordination state is not a security sandbox.
- Company-memory data is not imported automatically.

## Externally blocked

Owner decisions still required before public distribution:

- Confirm or complete rotation of credentials that appeared in leftover historical files. A clean product snapshot does not revoke those credentials. Rotation is not claimed here.
- Keep unrelated private repositories private. Do not publish leftover history.
- Whether private GitHub security reporting is enabled
- No monitored security or conduct email is asserted
- Personal origin story, if the Show HN submission should include one

## Next commands

```sh
export PATH="$HOME/.nvm/versions/node/v22.23.4/bin:$PATH"
cd repo-map/work
npm run check
npm run build
npm test
npm run test:tcp
npm run test:docs
npm run test:browser
# Use a disposable RR_HOME. Do not reset a default workspace that holds real work.
export RR_HOME="$(mktemp -d)/workspace"
npm run setup
npm run seed
npm run demo
npm run http
```
