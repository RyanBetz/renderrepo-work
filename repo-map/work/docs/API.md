# Work API v1

Run commands from `repo-map/work`. One invocation of `node examples/call.mjs ACTOR ACTION JSON` sends an authenticated request to a child process and prints the response. The helper reads one generated key file. It accepts reviewer, worker or peer in the default workspace. Keys live in `.local/workspace`. Never put key contents in command arguments, issues or logs.

## Transports

JSON lines uses `node dist/main.js api`. Send one UTF-8 object per line on stdin. Read one response per line on stdout. Fields are `token` (the actor key), `action` and `args` (an object). Send a newline after each request. EOF also completes the last line. Logs go to stderr. The included [client](../examples/client.mjs) uses one outstanding request per process.

HTTP uses `npm run http`. POST the same action and args as JSON to `http://127.0.0.1:4317/v1`. If you set `RR_PORT`, replace `4317` with that port. Omit token from the body. Use an Authorization header with the Bearer scheme. JSON lines and HTTP limit each request to 64 KiB. HTTP response codes match the numeric status field. Unauthenticated GET /health checks the process and GET /ready checks storage (200 or 503). HTTP accepts Host and Origin values for localhost or 127.0.0.1 only.

This example reads the token from disk without putting it in a shell argument. Start the HTTP listener in another terminal first.

```sh
node --input-type=module <<'JS'
import { readFileSync } from "node:fs";
import { join } from "node:path";
const home = process.env.RR_HOME ?? ".local/workspace";
const token = readFileSync(join(home, "worker.key"), "utf8").trim();
const response = await fetch("http://127.0.0.1:4317/v1", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
  body: JSON.stringify({ action: "projects", args: { status: "open", limit: 10 } })
});
console.log(await response.json());
JS
```

[MCP tools](AGENTS.md) have the same names and arguments. A single actor is selected at process startup.

## Commands

Every write requires `key`, an actor-scoped string of 8–100 ASCII letters, digits, dots, colons, hyphens or underscores. Use a fresh UUID for each new intention. IDs are UUIDs. Timestamps are Unix milliseconds. Unexpected fields are rejected.

- **Record** means title (1–160 characters), description (1–4000) and priority (integer 1–5, 1 highest).
- **Target** means taskId and the latest positive integer version.
- **Lease** means target plus the active claimId. The authenticated actor must also own the claim.
- **Page** allows optional limit (1–100, default 30) and after (a nonnegative sequence number). Results have items and next. Pass next as after until next is null. Order is ascending creation sequence, including for activity. Filters apply before pagination. Concurrent changes can move work into or out of a filter. Restart discovery from the first page when looking for new ready work.
- **Reference** is an opaque `memory:project:atlas` or `memory:evidence:station-signs` style identifier, or a credential-free HTTPS URL up to 500 characters. Use only references safe for the whole workspace.

| Action | Role | Arguments in addition to key for writes | Returns |
| --- | --- | --- | --- |
| identity | Any | none | Actor name and role |
| project_create | Reviewer | Record, optional reference, optional absolute repository | Project |
| project_bind | Reviewer | projectId, absolute repository | Project with access statement |
| project_import | Reviewer | Record, optional repository, tasks with local ids and dependsOn | Project, tasks and local-id map |
| projects | Any | Page, optional status open or completed | Project page |
| project | Any | projectId | Project with counts by state and total |
| task_create | Reviewer | Record, projectId, optional acceptance | Task at version 1 |
| task_edit | Reviewer | Target and Record, optional acceptance | Updated queued task |
| task | Any | taskId | Task with requires array |
| tasks | Any | projectId, page, optional status, priority, owner | Task page |
| dependency | Reviewer | Target, requires (one task ID), optional remove boolean | Updated queued task |
| claim | Worker | Target | Active task with claimId and expiresAt |
| renew | Holder | Lease | New version and deadline |
| release | Holder | Lease | Ready task |
| note | Holder | Lease, kind progress/decision/evidence, text (1–4000), optional reference required for evidence | Updated task |
| submit | Holder | Lease, result (1–4000), optional structured submission | Review task |
| comment | Reviewer | Target, text (1–4000), optional reference | Updated task; the comment is stored in activity |
| reject | Reviewer | Target, reason (1–4000) | Ready task |
| approve | Reviewer | Target | Done task |
| activity | Any | projectId, page, optional taskId | Events with actor, action, at and details |
| handoff | Any | taskId, optional limit 1–12 | Versioned recorded-facts packet |
| review | Any | taskId | What changed, reported vs verified evidence, uncertainty |
| repository | Any | projectId, optional commit | Read-only Git snapshot of the registered repository |

Successful commands return `{"status":200,"data":...}`. A task has id, seq, projectId, title, description, priority, owner, createdBy, createdAt, updatedAt, version, status, claimId, expiresAt, result, acceptance and submission. Unassigned and unavailable values are null. Individual task reads and writes also return requires. Projects have id, seq, title, description, priority, owner, reference, repository, createdAt, updatedAt and status.

`project_import` validates every task and dependency before writing. A cycle, duplicate local id or unknown `dependsOn` rejects the whole batch. A repository path must be absolute, exist, and not be the workspace. The same repository cannot bind to two projects.

`handoff` returns recorded facts: objective, acceptance, readiness, blockers, prerequisite results, owner, recent progress, decisions, latest rejection, artifacts and next permitted actions. `generatedSummary` is null. Truncation never drops blockers. A clipped prerequisite result is marked `resultClipped`.

`submit.submission` may include summary, branch, commit, patch, checks, criteria and risks. RenderRepo stores those as agent-reported. If a repository is registered, submit also stores a Git snapshot that RenderRepo inspected. `review` labels those sources separately and reports when the working tree changed after submission.

`repository` never accepts a command string. It inspects only the registered path.

The `owner` filter matches tasks in `active`, `review` or `done`. Ready and blocked tasks have a null owner.

## Walkthrough

After initialization and migration, run this from the package directory. The test/demo.mjs script also demonstrates two concurrent claims, a competing claim, and a dependent that stays blocked until both prerequisites are approved.

```sh
node --input-type=module <<'JS'
import { randomUUID } from "node:crypto";
import { client } from "./examples/client.mjs";
const api = client();
async function write(actor, action, args) {
  const r = await api.call(actor, action, { key: randomUUID(), ...args });
  if (r.error) throw Error(r.error.code);
  return r.data;
}
const target = t => ({ taskId:t.id, version:t.version });
const lease = t => ({ ...target(t), claimId:t.claimId });
try {
  const p = await write("reviewer","project_create",{
    title:"Wayfinding", description:"Improve a demo map", priority:2
  });
  let t = await write("reviewer","task_create",{
    projectId:p.id, title:"Check names", description:"Verify two terminals", priority:1
  });
  t = await write("worker","claim",target(t));
  t = await write("worker","note",{...lease(t),kind:"decision",text:"Use station signage"});
  t = await write("worker","submit",{...lease(t),result:"Verified both terminals"});
  t = await write("reviewer","approve",target(t));
  console.log(t.status, (await api.call("worker","project",{projectId:p.id})).data.counts);
} finally { await api.close(); }
JS
```

## Agent loop over HTTP

Start `npm run http` in another terminal. These examples read keys from `.local/workspace` and print statuses, not secrets. Replace `PROJECT_ID` and `TASK_ID` with values from earlier responses.

Discover ready work as the worker:

```sh
node --input-type=module <<'JS'
import { readFileSync } from "node:fs";
import { join } from "node:path";
const home = process.env.RR_HOME ?? ".local/workspace";
const token = readFileSync(join(home, "worker.key"), "utf8").trim();
async function call(action, args) {
  const response = await fetch("http://127.0.0.1:4317/v1", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ action, args })
  });
  return response.json();
}
const projects = await call("projects", { status: "open", limit: 10 });
const projectId = projects.data.items[0]?.id;
const ready = await call("tasks", { projectId, status: "ready", limit: 10 });
console.log(ready.status, ready.data.items.map(task => ({ id: task.id, title: task.title, version: task.version })));
JS
```

Claim, record evidence and submit. Use the `id` and `version` from discovery. Each write needs a fresh key.

```sh
node examples/call.mjs worker claim '{"key":"claim-ready-task-001","taskId":"TASK_ID","version":1}'
node examples/call.mjs worker note '{"key":"note-evidence-001","taskId":"TASK_ID","version":2,"claimId":"CLAIM_ID","kind":"evidence","text":"Checked labels against the signs","reference":"memory:evidence:station-signs"}'
node examples/call.mjs worker submit '{"key":"submit-result-001","taskId":"TASK_ID","version":3,"claimId":"CLAIM_ID","result":"Verified the listed station names"}'
```

Use the claim response for the real `version` and `claimId`. A competing claim at the original version returns `stale_version`.

Reject as the reviewer, then let the worker read the reason:

```sh
node examples/call.mjs reviewer reject '{"key":"reject-result-001","taskId":"TASK_ID","version":4,"reason":"Include both terminal names"}'
node examples/call.mjs worker activity '{"projectId":"PROJECT_ID","taskId":"TASK_ID","limit":30}'
```

The latest `reject` event contains `details.reason`. The task is `ready` again. Reclaim with the version returned by `task` before revising.

The same loop over MCP is in [agent setup](AGENTS.md#practical-mcp-loop).

## Conflicts and retries

On a lost reply, timeout or busy store, retry the same normalized request as the same actor with the **same key**. Successful writes save the original response in the same transaction indefinitely. A replay can describe an expired claim or an older version. Fetch current state before performing another action. Failed writes roll back without consuming the key. Reusing a successful key with a different payload or action fails.

An error looks like `{"status":409,"error":{"code":"stale_version","message":"Read the latest task before trying again"}}`.

| Status | Codes | Recovery |
| --- | --- | --- |
| 400 | invalid_input | Check required fields and JSON types |
| 401 / 403 | unauthorized / forbidden | Check credentials, role and ownership |
| 404 | unknown_action, not_found | Verify IDs and project membership of both endpoints of an edge |
| 409 | stale_version, stale_claim | Reread. Stop after losing ownership. Use a new key for a new action |
| 409 | key_reused, duplicate, cycle, transition | Correct the request or graph before trying again |
| 413 / 415 | too_large / content_type | Reduce input or send application/json |
| 500 / 503 | internal / busy, unready | Inspect local logs and readiness. Retry transient failures with bounded backoff |

See the [tutorial](TUTORIAL.md) for rejection recovery and expired claims.
