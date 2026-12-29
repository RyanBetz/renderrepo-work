# Deterministic parallel demo

This is the first complete workflow. It uses the real API and MCP server. It does not call a model, edit `examples/station-atlas`, invent live agent activity, or launch worker processes.

Use Node **22.23.4**. From `repo-map/work` after the [quick start](QUICKSTART.md) install and build. To inspect the seeded board first, run setup, seed and HTTP, then open the console on the same origin. Then, in another terminal:

```sh
npm run demo
```

By default the demo uses isolated `.local/demo-workspace` data. It creates that workspace if needed, seeds **Station atlas**, and runs the walkthrough. It does not reset `.local/workspace`. If you set `RR_HOME`, the demo uses that workspace and expects Station atlas to be at the start of the graph.

`npm run seed` on the default workspace creates **Station atlas** if it is missing. Task descriptions point at `examples/station-atlas`, a harmless CSV with one wrong station name.

## What the demo shows

1. **Verify station names** and **Draft legend** are ready together. They have no prerequisites.
2. `worker` claims **Verify station names**. `peer` claims **Draft legend**. Both tasks are active at the same time.
3. `peer` tries the same observed version of **Verify station names**. The competing claim is rejected. Ownership does not change.
4. **Publish the map** depends on both initial tasks. Claiming the blocked task fails.
5. Approving **Verify station names** leaves **Publish the map** blocked, because **Draft legend** is not done.
6. Approving **Draft legend** makes **Publish the map** ready.

The demo then prints PASS lines and the project ID. RenderRepo coordinated the claims and review. It did not start the workers.

## Inspect the result

The default console workspace is unchanged. Open **Station atlas** there to see the start state: two ready tasks and one blocked task with both unmet prerequisites.

To inspect the finished demo, start HTTP against the isolated demo workspace:

```sh
RR_HOME=$PWD/.local/demo-workspace npm run http
```

Sign in with `.local/demo-workspace/reviewer.key`. Default HTTP is `http://127.0.0.1:4317/`. If you set `RR_PORT`, open that port instead. A full page reload signs you out.

A worker can claim **Publish the map** in that demo workspace. See [agent setup](AGENTS.md).

## Reset

The default `npm run demo` rebuilds only `.local/demo-workspace`. It does not touch `.local/workspace`.

To reset the default human workspace, stop HTTP and any MCP client first:

```sh
npm run demo:reset
npm run setup
npm run seed
```

`demo:reset` deletes `.local/workspace`, recreates the actor keys and an empty database. `npm run setup` is safe to run again. Then seed the sample project.

## What this is not

The demo is deterministic coordination traffic. A later Cursor agent CLI session can follow the [live coding-agent workflow](LIVE.md) with an existing Cursor login. Other clients are not claimed. That later run is separate from this script and uses `.local/live-workspace`. RenderRepo does not execute the agent or sandbox file edits.
