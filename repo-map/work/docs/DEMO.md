# Deterministic handoff demo

This is the first complete workflow. It uses the real API and MCP server. It does not call a model, edit `examples/station-atlas`, or invent live agent activity.

Use Node **22.23.4**. From `repo-map/work` after the [quick start](QUICKSTART.md) install, build, setup, seed and HTTP start. To inspect the seeded board first, open the console on the same origin. Then, in another terminal:

```sh
npm run demo
```

If this is a new checkout and HTTP is not running yet, start with setup, seed and HTTP as in the quick start. Do not run the demo against a workspace that already finished Station atlas.

`npm run seed` creates **Station atlas** if it is missing. Task descriptions point at `examples/station-atlas`, a harmless CSV with one wrong station name.

## What the demo shows

1. **Verify station names** is ready because it has no prerequisites. **Publish the map** stays blocked. Claiming the blocked task fails.
2. `worker` claims the ready task. The owner is `worker`.
3. `peer` tries the same observed version. The competing claim is rejected. Ownership does not change.
4. The worker records progress and an evidence reference, then submits an incomplete result. The notes stay on the task. RenderRepo does not open the CSV.
5. The reviewer rejects the result. The reason stays in activity. The worker reclaims, revises and submits again.
6. Approval marks the first task done and makes **Publish the map** ready.
7. A new API process reads the same project, activity and remaining ready work.

The demo then prints four PASS lines and the project ID. **Draft legend** and **Publish the map** remain ready so a later console or MCP session can continue.

## Inspect the result

Return to the open console tab. It refreshes while the tab stays open. A full page reload signs you out; paste `reviewer.key` again if that happens. If HTTP was not already running, start `npm run http` and open the [console](/console/) on that origin. Default HTTP is `http://127.0.0.1:4317/`. If you set `RR_PORT`, open that port instead.

Open **Station atlas**. The approved task shows the result, notes and evidence. The activity list keeps the rejection reason. **Publish the map** is ready.

A worker can claim the remaining ready work in the console or over MCP. See [agent setup](AGENTS.md).

## Reset

Stop HTTP and any MCP client first.

```sh
npm run demo:reset
npm run setup
npm run seed
```

`demo:reset` deletes `.local/workspace`, recreates the actor keys and an empty database. `npm run setup` is safe to run again. Then seed the sample project.

If the demo reports that Station atlas is not at the start of the handoff, reset and seed again. Do not reuse a half-finished workspace.

## What this is not

The demo is deterministic coordination traffic. A later Cursor agent CLI session can follow the [live coding-agent workflow](LIVE.md) with an existing Cursor login. Other clients are not claimed. That later run is separate from this script and uses `.local/live-workspace`. RenderRepo does not execute the agent or sandbox file edits. After `demo:reset`, copy the new `reviewer.key` before signing in again.
