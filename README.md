# RenderRepo

Headless project management for humans and AI agents.

Coordinate projects, run tasks in parallel, and carry context across agent sessions. One shared source of truth, accessible through your tools via API and MCP—with clear ownership and human review.

RenderRepo coordinates external agents. It does not launch them, run a model, sandbox an agent, or recreate a coding IDE. Clients execute the work. The [work service](repo-map/work) runs on Node.js and SQLite. It serves a local landing page, searchable documentation and an authenticated console, and it exposes the same commands through JSON lines, loopback HTTP and MCP over stdio.

## What you can do

- Organize projects and their tasks.
- Coordinate multiple agents working on independent tasks.
- Preserve context across sessions and handoffs.
- See ownership, progress, blockers, and results.
- Review submitted work before dependent tasks proceed.
- Access the same project state through API, MCP, and the optional console.

A project can have multiple ready or active tasks. Exclusive ownership applies per task, not per project. Only tasks with unmet prerequisites remain blocked. Approving a task can make zero, one, or several dependent tasks ready.

Atomic claims, leases, version checks and dependency rules are the mechanisms that make that coordination reliable.

## Why use it

A conversation transcript does not keep exclusive ownership, a rejection reason, a repository-bound handoff, or which dependent tasks become ready after review. GitHub Issues can assign work and record discussion. A task file in Git can store a plan. Neither gives this local lease, handoff and review protocol. See [why RenderRepo exists](repo-map/work/docs/WHY.md).

## Three paths

- **Clean start.** Seed Station atlas and inspect the branching board. Run the isolated parallel demo.
- **Existing project.** Select a local repository, import a validated task batch, and connect a worker client.
- **Daily resume.** A fresh session reads the handoff. A reviewer inspects what changed, what evidence was reported or verified, and what remains uncertain.

## Try the demonstration

Use Node **22.23.4** and its bundled npm on macOS or Linux. Confirm with `node -v` before installing. If that prints anything other than `v22.23.4`, install Node 22.23.4, put it first on `PATH`, and check again. The default `node` on some machines cannot load this service. Clone this repository from `https://github.com/RyanBetz/renderrepo-work`, then from the checkout root:

```sh
cd repo-map/work
npm ci --ignore-scripts --no-audit
npm run build
npm run setup
npm run seed
npm run http
```

`npm run setup` creates `.local/workspace` with `reviewer.key`, `worker.key` and `peer.key`. `npm run seed` creates the **Station atlas** project. Its task descriptions point at the sample files in `repo-map/work/examples/station-atlas`.

Open the console on the origin that `npm run http` printed. Default HTTP is `http://127.0.0.1:4317/console/`. If that port is taken, set `RR_PORT` and open that port instead. Copy the reviewer key without printing it:

```sh
# macOS
pbcopy < .local/workspace/reviewer.key
```

On another system, open `.local/workspace/reviewer.key` and copy the contents. Paste the key into the console. Open **Station atlas**. **Verify station names** and **Draft legend** are ready. **Publish the map** is blocked until both of those tasks are approved.

Then, in another terminal:

```sh
npm run demo
```

`npm run demo` uses the real API and MCP server against an isolated `.local/demo-workspace`. It does not call a model, edit the fixture, or reset `.local/workspace`. The open console on the default workspace keeps the seeded start state. A full page reload signs the console out.

To bring your own repository after setup:

```sh
npm run bring -- /absolute/path/to/repository examples/import.example.json
npm run client-setup -- worker /absolute/path/to/repository
```

`npm run payoff` is a separate deterministic scenario around actual file changes. It is labeled simulated execution through real product interfaces. The live agent path is in [LIVE.md](repo-map/work/docs/LIVE.md).

## Connect a client

After setup:

```sh
npm run --silent mcp-config -- worker
```

The command prints a stdio MCP definition with absolute paths for this checkout. It does not print key contents. Give each concurrent agent its own actor. `npm run client-setup -- worker /absolute/path/to/repository` writes that worker config into the selected repository. Keep `reviewer.key` with the human.

## What to expect

- Each successful write has an actor, timestamp and idempotency key. A task version protects concurrent edits.
- Claims expire after 30 minutes by default. Only the current holder can renew, release, add a note or submit. Other ready tasks stay available.
- A reviewer can reject or approve a result. Approval is terminal. Project status and readiness are computed from tasks.
- A registered repository is inspected with fixed read-only Git commands. Agent-reported checks are labeled separately from facts RenderRepo verified.
- Evidence links are references. RenderRepo never follows them or grants access to the original source.
- This release trusts the host and its filesystem. Every workspace member can read all project data. HTTP stays on `127.0.0.1`. Coordination state is not a security sandbox.

This repository is the local work product. It does not include an earlier company-memory application or that system’s databases.

## Guides

[Quick start](repo-map/work/docs/QUICKSTART.md) · [Bring a repository](repo-map/work/docs/PROJECT.md) · [Demo](repo-map/work/docs/DEMO.md) · [Payoff](repo-map/work/docs/PAYOFF.md) · [Why](repo-map/work/docs/WHY.md) · [Tutorial](repo-map/work/docs/TUTORIAL.md) · [Concepts](repo-map/work/docs/CONCEPTS.md) · [API](repo-map/work/docs/API.md) · [Agent setup](repo-map/work/docs/AGENTS.md) · [Operations](repo-map/work/docs/OPERATIONS.md) · [Troubleshooting](repo-map/work/docs/TROUBLESHOOTING.md) · [Limitations](repo-map/work/docs/LIMITATIONS.md) · [Release notes](repo-map/work/docs/RELEASE.md) · [Release checklist](repo-map/work/docs/RELEASE_CHECKLIST.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

Licensed under the [MIT license](LICENSE). [Third-party notices](repo-map/work/THIRD_PARTY_NOTICES.txt) cover the work package and its development dependencies.
