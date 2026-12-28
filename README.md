# RenderRepo

RenderRepo is a local, open-source coordination layer for a human reviewer and coding agents. A worker or MCP client discovers ready work, claims it exclusively, records context, and submits a result. A reviewer rejects or approves. Approval unlocks dependent tasks.

It does not run a model, edit a repository, or open a pull request. The [work service](repo-map/work) runs on Node.js and SQLite. It serves a local landing page, searchable documentation and an authenticated console, and it exposes the same commands through JSON lines, loopback HTTP and MCP over stdio.

## Why use it

A conversation transcript does not keep exclusive ownership, a rejection reason, or a durable unlock of the next task. GitHub Issues can assign work and record discussion. A task file in Git can store a plan. Neither gives this local lease-and-review protocol. See [why RenderRepo exists](repo-map/work/docs/WHY.md).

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

On another system, open `.local/workspace/reviewer.key` and copy the contents. Paste the key into the console. Open **Station atlas**. **Verify station names** and **Draft legend** are ready. **Publish the map** is blocked.

Then, in another terminal:

```sh
npm run demo
```

`npm run demo` uses the real API and MCP server. It does not call a model or edit the fixture. The demo shows why a task is ready, who owns it, why a competing claim is rejected, which notes and evidence were recorded, how rejection leads to revision, how approval unlocks the next task, and how a restarted process reads the same state. Return to the console; it refreshes while the tab stays open. If `npm run http` fails because port 4317 is taken, set `RR_PORT` to a free port and open that port instead. Every later `4317` URL uses that port. A full page reload signs the console out.

Node may print an experimental SQLite warning on stderr. Re-running the demo against a finished handoff asks you to reset:

```sh
npm run demo:reset
npm run setup
npm run seed
```

The landing page, guides and console stay on the origin HTTP printed. Default HTTP is `http://127.0.0.1:4317/`. HTTP stays on loopback. The console keeps a pasted key in memory.

## Connect a client

After setup:

```sh
npm run --silent mcp-config -- worker
```

The command prints a stdio MCP definition with absolute paths for this checkout. It does not print key contents. Give each concurrent agent its own actor. The Cursor agent CLI was exercised over that MCP path on an isolated live workspace. See [agent setup](repo-map/work/docs/AGENTS.md) and the [live coding-agent workflow](repo-map/work/docs/LIVE.md). Do not point that live run at the finished demo workspace.

## What to expect

- Each successful write has an actor, timestamp and idempotency key. A task version protects concurrent edits.
- Claims expire after 30 minutes by default. Only the current holder can renew, release, add a note or submit.
- A reviewer can reject or approve a result. Approval is terminal. Project status and readiness are computed from tasks.
- Evidence links are references. RenderRepo never follows them or grants access to the original source.
- This release trusts the host and its filesystem. Every workspace member can read all project data. HTTP stays on `127.0.0.1`. Coordination state is not a security sandbox.

This repository is the local work product. It does not include an earlier company-memory application or that system’s databases.

## Guides

[Quick start](repo-map/work/docs/QUICKSTART.md) · [Demo](repo-map/work/docs/DEMO.md) · [Why](repo-map/work/docs/WHY.md) · [Tutorial](repo-map/work/docs/TUTORIAL.md) · [Concepts](repo-map/work/docs/CONCEPTS.md) · [API](repo-map/work/docs/API.md) · [Agent setup](repo-map/work/docs/AGENTS.md) · [Operations](repo-map/work/docs/OPERATIONS.md) · [Troubleshooting](repo-map/work/docs/TROUBLESHOOTING.md) · [Limitations](repo-map/work/docs/LIMITATIONS.md) · [Release notes](repo-map/work/docs/RELEASE.md) · [Release checklist](repo-map/work/docs/RELEASE_CHECKLIST.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

Licensed under the [MIT license](LICENSE). [Third-party notices](repo-map/work/THIRD_PARTY_NOTICES.txt) cover the work package and its development dependencies.
