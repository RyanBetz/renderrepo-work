# Troubleshooting

Use Node **22.23.4**. Default HTTP is `http://127.0.0.1:4317/`. Keys are in `.local/workspace`.

- **Wrong Node version.** Package scripts and `dist/main.js` stop with `RenderRepo needs Node 22.23.4` when the running Node is not 22.23.4. Install Node 22.23.4, put it first on `PATH`, confirm with `node -v`, and retry. The default macOS or Homebrew Node on some machines is older and cannot load this service.
- **`node:sqlite` missing or unexpected syntax.** Confirm `node -v` prints `v22.23.4`. If a client invokes `dist/main.js` directly, use the same Node 22.23.4 executable.
- **`Run migrate` or startup failed.** From `repo-map/work`, run `npm run setup` for a new workspace. Do not delete a nonempty database to get past a version error.
- **HTTP cannot bind.** Another process may hold `RR_PORT` (default 4317). The listener reports `HTTP listener failed. Port 4317 is already in use. Stop that process or set RR_PORT to a free port.` Change the port or stop the other listener. After changing the port, open that port instead of 4317. Served docs links stay on the current origin. Opening a leftover `4317` URL can attach you to a different running workspace. Restricted sandboxes can forbid sockets; use JSON lines instead. Keep the listener on loopback.
- **Live path starts from a finished project.** Follow the [live coding-agent workflow](LIVE.md). Use `.local/live-workspace`, not `.local/workspace` or `.local/demo-workspace`.
- **ExperimentalWarning about SQLite.** Node prints this on startup. It is expected in this release and is not a failed install.
- **Console says disconnected.** Start `npm run http` from the same machine and origin, then reload. The console is served by that process.
- **401 unauthorized.** Paste the actor key from `reviewer.key`, `worker.key` or `peer.key` with no extra spaces. After a restore, confirm `actors.json` matches the key files.
- **403 forbidden.** A worker tried a reviewer action, or a reviewer tried to claim, or the authenticated actor does not own the live claim.
- **409 stale_version.** Another write changed the task. Reload the task, then retry with the latest `version` and a new idempotency key if this is a new intention. In the console, follow the recovery text and reload.
- **409 stale_claim.** The claim expired, was released, or was replaced. Stop using the old `claimId`. Reload the task. If it is `ready`, rediscover and reclaim. If another worker holds it, wait or choose other work. In the console, an open task hides holder actions after the deadline and asks you to reload, then reclaim if the task is ready.
- **Rejected work.** Read `activity` for the task and use the latest `reject` reason. Reclaim while the task is `ready`, revise, and submit again. Dependents stay blocked until approval.
- **409 cycle or duplicate.** Correct the dependency graph.
- **Docs or console 404.** Run `npm run build` so `dist/public` exists, then restart HTTP.
- **MCP client shows no tools.** Run `npm run --silent mcp-config -- worker` and paste the generated JSON. Point the client at Node 22.23.4 and `dist/main.js mcp`, with absolute `RR_HOME` and `RR_TOKEN_FILE`. Do not wrap the command in `npm run`, which can write banners into the protocol stream.
- **Demo says the workspace is missing.** The default demo creates `.local/demo-workspace`. If you set `RR_HOME`, run setup and seed in that workspace.
- **Demo says Station atlas is not at the start of the parallel demo.** Unset `RR_HOME` to use the isolated demo workspace, or point `RR_HOME` at a fresh workspace. Do not reset `.local/workspace` unless you intend to replace your own project data.
- **Backup or restore refused.** Stop every client. Backup destination and restore home must be new paths that do not already exist.

See the [tutorial](TUTORIAL.md) and [API conflicts](API.md#conflicts-and-retries).
