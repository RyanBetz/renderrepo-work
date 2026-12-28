# Live coding-agent workflow

This is the model-driven path. It uses a real coding-agent client over MCP. It is separate from the [deterministic demo](DEMO.md), which needs no model account.

This repository exercised the Cursor agent CLI `2026.12.23-045d656`, logged in with an existing Cursor account. Claude Desktop was not successfully connected. Other clients are not claimed.

RenderRepo does not run the model. The agent client discovers work, claims it, edits files, and submits. A human reviewer rejects or approves. Coordination state is not a sandbox: the agent process can still read local files.

Do not run this path against the default demo workspace. After `npm run demo`, **Station atlas** is finished and its task titles collide with the live fixture. Use the isolated live workspace below.

## What was demonstrated

On an isolated copy of `examples/station-atlas`:

1. The Cursor agent listed projects and tasks over MCP, saw **Station atlas live**, saw **Verify station names** ready and **Publish the map** blocked, and claimed the ready task.
2. A competing `peer` claim of the same observed version returned `stale_version`. Ownership stayed with `worker`. A later check on the same live workspace repeated that conflict on **Publish the map**. Failed competing claims are not written to activity.
3. The agent changed `south` from `South Terminus` to `South Terminal`, ran `node check.mjs`, recorded progress and `memory:evidence:station-atlas-csv`, and submitted.
4. The reviewer rejected the first result because it omitted the final CSV body. The reason stayed in activity. **Publish the map** stayed blocked.
5. A new Cursor agent session read the rejection, reclaimed, resubmitted the CSV body and check output, and stopped.
6. Approval marked the first task done and made **Publish the map** ready.
7. A third session recovered those states from MCP, including the rejection reason, then claimed **Draft legend** and submitted `LEGEND.md`.

The worker environment and prompts did not contain `reviewer.key`.

## Reproduce it

Use Node **22.23.4**. From `repo-map/work` after install and build:

```sh
export RR_HOME="$PWD/.local/live-workspace"
export RR_LIVE_FIXTURE="$PWD/.local/live-fixture"
npm run setup
npm run live:prepare
mkdir -p .local/live-fixture/.cursor
npm run --silent mcp-config -- worker > .local/live-fixture/.cursor/mcp.json
```

`setup` creates keys in the isolated live workspace. `live:prepare` copies a fresh fixture, including the intentional `South Terminus` mismatch, and creates **Station atlas live**. It does not touch `.local/workspace`. `mcp-config` writes absolute paths for this checkout and the live workspace. It does not print key contents.

Then, from the copied fixture, with the Cursor agent CLI already logged in:

```sh
cd .local/live-fixture
agent mcp enable renderrepo-work
agent mcp list-tools renderrepo-work
```

Give the worker only that MCP server. Keep `reviewer.key` from `.local/live-workspace` with the human. Ask the agent to open **Station atlas live**, discover ready work, claim **Verify station names**, correct the CSV, run `node check.mjs`, record evidence, and submit. Review the result as the reviewer. A later `agent` session can resume from the same live workspace.

If HTTP is also running for the console, point it at the same live home:

```sh
RR_HOME="$PWD/.local/live-workspace" npm run http
```

If `agent` is missing or not logged in, use the deterministic demo. Do not invent a live run.

To start over, stop live clients, remove `.local/live-workspace` and `.local/live-fixture`, then repeat setup and `live:prepare`.

## Limits

- The tested client is the Cursor agent CLI, not every editor or desktop app.
- The first useful path without a model remains `npm run demo`.
- Anyone who can read the workspace keys can act as that actor.
- Approval metadata does not stop an external process from changing files.
