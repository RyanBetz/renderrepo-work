# RenderRepo 0.3 next release

0.2 proved the local workflow. 0.3 makes that workflow understandable and repeatable for a person and an agent on one trusted machine.

This release stays local. It does not add internet hosting, tenant isolation, notifications, or a hosted account.

## User problems

1. First-run sign-in does not explain actors, key files, or the review loop.
2. A worker lands on a project list instead of ready work.
3. A reviewer has no single place to see submitted work waiting for review.
4. Blocked tasks, expired claims, version conflicts and rejected work do not say what to do next.
5. The console does not refresh when another client changes the workspace.
6. Activity is readable but not navigable.
7. Docs describe the loop, but the first-run path from landing page to a completed review is thin.
8. Packaging and scanner findings still block an honest distribution story.

## In scope

### Console

- First-run panel: workspace directory, reviewer/worker/peer keys, what each role can do, and the claim-review-approve loop.
- Role home: workers see ready work and their active claims; reviewers see tasks waiting for review.
- Project task list: title search, sort by priority or updated time, blocked prerequisite names, owner and claim deadline.
- Task page: remaining claim time, last rejection reason, next available action, human recovery text for stale version, stale claim, forbidden and disconnected errors.
- Refresh the current view on an interval and after the window becomes visible again.
- Activity items that belong to a task open that task.
- Keyboard-reachable controls, labeled filters, and useful empty states.

### Reliability

- Tests for pagination boundaries, activity order, interrupted HTTP requests, retry after a lost reply, and HTTP/MCP/console consistency after reject and approve.
- No schema change unless a listed console journey cannot be built from the current API.

### Docs, landing, packaging

- One adoption path: landing → quick start → first project → agent connection → completed review → backup.
- Practical MCP/HTTP examples for discover, claim, evidence, reject recovery.
- Landing page describes implemented 0.3 console behavior and uses current screenshots.
- Classify tracked and history scanner findings without printing secret values.
- Document the distributable work-package boundary and whether the documented build needs excluded files.

## Out of scope

- Public bind, TLS, multi-tenant auth, per-project ACLs
- Company-memory import
- Collaboration runner
- History rewrite, credential rotation, push, or hosted deploy

## Completion criteria

| ID | Done when |
| --- | --- |
| C1 | A new reviewer can sign in from the console first-run text and create a project without reading another file first. The text names the key file and the next step. |
| C2 | A signed-in worker sees ready tasks and can claim one from that queue. A reviewer sees submitted tasks waiting for review. |
| C3 | On a project, a person can filter, search by title, and sort the loaded tasks. Blocked tasks name their unfinished prerequisites. |
| C4 | Task pages explain blocked, expired, rejected, conflict and forbidden states with the next action. |
| C5 | With two browser sessions, a claim in one session appears in the other within one refresh cycle without a manual reload. |
| C6 | Activity on a project opens the related task. |
| C7 | New reliability tests pass for pagination edges, activity order, retry/idempotency and HTTP/MCP agreement after review. |
| C8 | Fresh-copy quick start, console first project, MCP claim/submit, reviewer accept, restart and backup/restore succeed using only documented commands. |
| C9 | Landing, docs and console agree on Node version, ports, key files, loopback limits and the review loop. |
| C10 | Scanner findings are classified. Work-package tracked files remain free of live secrets. Owner decisions are listed, not invented. |
| C11 | `npm run check`, `build`, `test`, `test:tcp`, `test:docs` and `test:browser` pass on Node 22.23.4. |

## File ownership during this release

- Console agent: `web/console.tsx` only
- Reliability agent: new files under `test/` only
- Docs agent: `docs/*.md` except `NEXT_RELEASE.md`, `PROGRESS.md`, `RELEASE_CHECKLIST.md`, `VERIFICATION.md`; `web/landing.html`; root `README.md`
- Integrator: `web/site.css`, `src/*`, `scripts/*`, package metadata, checklists, screenshots, review and validation
