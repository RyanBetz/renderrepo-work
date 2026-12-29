# RenderRepo release notes

## Current implemented release

Release **0.4.0** is a local developer preview. It is headless project management for humans and AI agents. Reviewers can import a repository-bound task batch. Workers and agents claim ready work, resume from a handoff, and submit structured evidence. Reviewers inspect reported and verified facts, then reject or approve. Independent tasks can be ready or active together. JSON lines, loopback HTTP and MCP share one authenticated command layer. The same HTTP process serves a landing page, searchable documentation and a human console.

This version targets a trusted single host. Workspaces are separate directories. HTTP binds to `127.0.0.1`. Every authenticated actor can read the workspace. Company-memory data is not converted automatically. Node 22.23.4 is the tested runtime. Use the [migration and restore instructions](OPERATIONS.md) before upgrading.

The demonstration paths are the seeded **Station atlas** project, the isolated parallel [demo](DEMO.md), the labeled simulated [payoff demo](PAYOFF.md), and the live agent workflow in [LIVE.md](LIVE.md). See [why](WHY.md). RenderRepo does not run a model, launch agents, or sandbox an agent. There are no hosted accounts.

Hosted CI for the 0.4.0 release commit `b576e28` passed: [RenderRepo work run 52539693341](https://github.com/RyanBetz/renderrepo-work/actions/runs/52539693341). Local checks are in [VERIFICATION.md](VERIFICATION.md).

## 0.4

0.4 keeps the 0.3 lease and review guarantees and makes an existing repository the first-class path.

- `npm run bring` imports a validated task batch bound to one selected repository.
- `handoff` returns a versioned packet of recorded facts for a fresh session.
- `review` distinguishes agent-reported checks from Git facts RenderRepo inspected.
- `npm run client-setup` writes a worker MCP config into the selected repository without printing keys.
- `npm run payoff` is simulated execution through real interfaces around actual file changes.
- The seeded Station atlas board starts with two independent ready tasks. **Publish the map** stays blocked until both are approved.
- `npm run demo` uses isolated `.local/demo-workspace` data and does not reset `.local/workspace`.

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
- [SCAN.md](SCAN.md) records the product-tree scanner result. [PACKAGING.md](PACKAGING.md) states the distributable boundary.

Evidence is in [VERIFICATION.md](VERIFICATION.md).

## Release checklist

See the [release checklist](RELEASE_CHECKLIST.md) for verified, unverified and limited items.

## Distribution boundary

This repository is the work package plus the root README, license and community files. Details are in [PACKAGING.md](PACKAGING.md).

The MIT license is unchanged. No monitored security email is asserted.
