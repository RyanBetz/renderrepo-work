# RenderRepo work service

Headless project management for humans and AI agents. This package is the local work service. It runs on Node.js 22.23.4 and SQLite. It does not need any other RenderRepo service.

From this directory, confirm `node -v` prints `v22.23.4` first. Then:

```sh
npm ci --ignore-scripts --no-audit
npm run build
npm run setup
npm run seed
npm run http
```

Open the landing page, guides and console on the origin that `npm run http` printed. Default HTTP is `http://127.0.0.1:4317/`. Sign in with a key from `.local/workspace`. Reviewers paste `reviewer.key`. Workers paste `worker.key` or `peer.key`. The console keeps the key in memory. If port 4317 is taken, set `RR_PORT` and open that port.

`npm run seed` loads **Station atlas**. **Verify station names** and **Draft legend** start ready. **Publish the map** starts blocked until both of those tasks are approved. Independent tasks can proceed concurrently under different owners.

In another terminal, `npm run demo` runs the isolated parallel walkthrough in `.local/demo-workspace`. It does not reset `.local/workspace`. The demo does not call a model or launch agents. Return to the open console tab for the seeded board; it refreshes while the tab stays open. A full page reload signs you out.

After sign-in, a reviewer sees **Waiting for review**, **Active work**, **Ready work** and **Blocked work**. A worker opens **Ready work** and **My claims**. Search and sort the loaded tasks on a project. Blocked tasks name unfinished prerequisites. The current view refreshes automatically. If a claim expires, the task page asks you to reload and reclaim.

Generate a local MCP client definition with `npm run --silent mcp-config -- worker`. To bring an existing repository, run `npm run bring -- /absolute/path/to/repository examples/import.example.json`, then `npm run client-setup -- worker /absolute/path/to/repository`.

The complete adoption path is [quick start](docs/QUICKSTART.md), [bring a repository](docs/PROJECT.md), [demo](docs/DEMO.md), [payoff](docs/PAYOFF.md), [tutorial](docs/TUTORIAL.md), [MCP setup](docs/AGENTS.md), and [operations](docs/OPERATIONS.md). Scanner classification and the distributable boundary are in [SCAN.md](docs/SCAN.md) and [PACKAGING.md](docs/PACKAGING.md).

HTTP binds to loopback only. Every authenticated actor can read the workspace. This is software for one trusted machine. RenderRepo coordinates task state. External clients execute the work.
