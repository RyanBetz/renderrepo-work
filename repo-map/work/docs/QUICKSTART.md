# Quick start

This is the first step after the landing page. Use Node **22.23.4** and the npm bundled with it. Confirm with `node -v`. If that is not `v22.23.4`, install Node 22.23.4, put it first on `PATH`, and check again. From a fresh checkout:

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
2. Open **Verify station names**. It is ready because it has no prerequisites. **Draft legend** is also ready. **Publish the map** is blocked.
3. In another terminal, run `npm run demo`. The script claims the task over MCP, rejects a competing claim, records evidence, rejects an incomplete result, approves the revision, and restarts a process against the same workspace. It does not call a model.
4. Return to the console. It refreshes while the tab stays open. Confirm the owner, notes, rejection reason, approved result and unlocked dependent. A full page reload signs you out; paste the reviewer key again if that happens.
5. Optional: generate an MCP client config with `npm run --silent mcp-config -- worker`. The included MCP client, the demo, and the Cursor agent CLI were exercised. Follow the [live coding-agent workflow](LIVE.md) only with an already logged-in client. That path uses a separate `.local/live-workspace`, not the finished demo project.

The [demo guide](DEMO.md) lists the seven observations. The [tutorial](TUTORIAL.md) walks through the same loop by hand. See [the API](API.md) and [agent setup](AGENTS.md). No Slack, GitHub, Stripe or model account is required for the deterministic path. A full page reload signs the console out, because the key stays in memory.

## Reset and cleanup

Stop HTTP with Ctrl+C. State remains in `.local/workspace` until you reset it.

```sh
npm run demo:reset
npm run setup
npm run seed
```

`demo:reset` recreates the workspace keys. Running `setup` again is safe.

To keep a copy before reset, stop every client and follow [backup and restore](OPERATIONS.md#migration-backup-and-restore).
