# Quick start

Headless project management for humans and AI agents. This is the first step after the landing page. Use Node **22.23.4** and the npm bundled with it. Confirm with `node -v`. If that is not `v22.23.4`, install Node 22.23.4, put it first on `PATH`, and check again. From a fresh checkout:

```sh
cd repo-map/work
npm ci --ignore-scripts --no-audit
npm run build
npm run setup
npm run seed
npm run http
```

Open the [landing page](/), [these guides](/docs/), and the [human console](/console/) on the same origin that `npm run http` printed. Default HTTP is `http://127.0.0.1:4317/`. HTTP listens on loopback only. If `npm run http` reports that port 4317 is already in use, stop that process, or set `RR_PORT` to a free port and open that port. Clickable links in the served docs stay on the current origin. See [troubleshooting](TROUBLESHOOTING.md).

`npm run setup` creates `.local/workspace` with `reviewer.key`, `worker.key` and `peer.key`. `npm run seed` creates the sample **Station atlas** project. Task descriptions point at `examples/station-atlas`. The console keeps a pasted key in memory only. Copy the reviewer key without printing it:

```sh
# macOS
pbcopy < .local/workspace/reviewer.key
```

On another system, open `.local/workspace/reviewer.key` and copy the contents. Paste that value into the sign-in field. Do not paste keys into issues, screenshots or chat.

## First successful workflow

1. Sign in to the console with the reviewer key and open **Station atlas**.
2. Confirm **Verify station names** and **Draft legend** are ready. **Publish the map** is blocked and names both unfinished prerequisites.
3. In another terminal, run `npm run demo`. The script uses isolated `.local/demo-workspace` data. Two workers claim the two ready tasks, a competing claim fails, approving one prerequisite leaves **Publish the map** blocked, and approving both makes it ready. It does not call a model, launch agents, or reset `.local/workspace`.
4. Return to the console on the default workspace. It refreshes while the tab stays open. The seeded board is unchanged. A full page reload signs you out; paste the reviewer key again if that happens.
5. Optional: generate an MCP client config with `npm run --silent mcp-config -- worker`. The included MCP client and the demo were exercised. Follow the [live coding-agent workflow](LIVE.md) only with an already logged-in client. That path uses a separate `.local/live-workspace`.

The [demo guide](DEMO.md) lists the six observations. The [tutorial](TUTORIAL.md) walks through a review loop by hand. See [the API](API.md) and [agent setup](AGENTS.md). No Slack, GitHub, Stripe or model account is required for the deterministic path. A full page reload signs the console out, because the key stays in memory.

## Existing project

After setup, bring a repository you selected:

```sh
npm run bring -- /absolute/path/to/repository examples/import.example.json
npm run client-setup -- worker /absolute/path/to/repository
```

Read [bring a repository](PROJECT.md) for the access boundary, batch format and review packet. A later session should call `handoff` instead of asking you to repeat the briefing.

## Daily resume

Start HTTP against the same workspace, sign in, and open the unfinished task. The console shows the handoff next actions and, after submit, what changed, what was reported, what RenderRepo verified, and what remains uncertain. A worker client should call `handoff` before reclaiming.

## Reset and cleanup

Stop HTTP with Ctrl+C. State remains in `.local/workspace` until you reset it.

```sh
npm run demo:reset
npm run setup
npm run seed
```

`demo:reset` recreates the workspace keys. Running `setup` again is safe.

To keep a copy before reset, stop every client and follow [backup and restore](OPERATIONS.md#migration-backup-and-restore).
