# RenderRepo local release notes

## Current implemented release

Release **0.3** is the current local release. Reviewers define projects and tasks in the console. Workers and agents claim ready work, record evidence and submit results. Reviewers reject or approve. JSON lines, loopback HTTP and MCP share one authenticated command layer. The same HTTP process serves a landing page, searchable documentation and a human console.

This version targets a trusted single host. Workspaces are separate directories. HTTP binds to `127.0.0.1`. Company-memory data is not converted automatically. Node 22.23.4 is the tested runtime. Use the [migration and restore instructions](OPERATIONS.md) before upgrading.

The Show HN path is the seeded **Station atlas** demonstration, plus the live Cursor agent CLI workflow in the [live coding-agent workflow](LIVE.md). See the [demo](DEMO.md) and [why](WHY.md). RenderRepo does not run a model, edit a repository, or open a pull request.

## 0.3

0.3 keeps the 0.2 workflow and makes the everyday local path usable without extra explanation.

- Console first-run text names `.local/workspace`, `reviewer.key`, `worker.key` and the next step.
- Workers land on **Ready work**. Reviewers land on **Waiting for review**.
- Project lists support status, priority and owner filters, title search and sort. Blocked tasks name unfinished prerequisites.
- Task pages explain blocked, claimed, expired, rejected, conflict and forbidden states with the next action.
- Task pages also show why a task is ready and list notes and evidence separately from the full activity log.
- The current console view refreshes on an interval and when the window becomes visible again.
- Activity that belongs to a task opens that task.
- Sign-out returns to `/console/`, so the next sign-in reaches the role home.
- Docs search hides the page list, search results open the matching guide, and section links keep their anchors.
- Reliability tests cover pagination edges, activity order, interrupted HTTP bodies, retries and transport agreement after review.
- `npm run seed` creates the Station atlas project. Task descriptions point at `examples/station-atlas`. `npm run demo` completes a deterministic handoff on that project. `npm run --silent mcp-config -- worker` prints a local MCP client definition.
- [SCAN.md](SCAN.md) classifies scanner findings without secret values. [PACKAGING.md](PACKAGING.md) states the distributable boundary.
- [LAUNCH.md](LAUNCH.md) holds the unpublished Show HN draft.

Completion criteria and evidence are in `NEXT_RELEASE.md` and [VERIFICATION.md](VERIFICATION.md).

## Release checklist

See the durable [release checklist](RELEASE_CHECKLIST.md) for verified, unverified, missing and externally blocked items.

## Distribution boundary

The intended product bundle is the work package plus the root README, license and community files. Details are in [PACKAGING.md](PACKAGING.md).

A public distribution uses a clean-history copy of that bundle. It does not include the earlier company-memory application or leftover Git history from another checkout. Do not treat a scan of `repo-map/work` as clearance for a different repository. See [SCAN.md](SCAN.md).

The MIT license is unchanged. No monitored security email is asserted.

## History

This product tree is distributed without the leftover history of another checkout. History was not rewritten in that other checkout.
