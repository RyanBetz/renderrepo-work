# Human and agent tutorial

This tutorial uses the default local identities and a realistic review loop on a two-task project. Independent tasks can also be ready together; the seeded **Station atlas** board and the [deterministic demo](DEMO.md) show that branching case. Start with the [quick start](QUICKSTART.md). After that, a logged-in Cursor agent CLI can run the [live coding-agent workflow](LIVE.md). Keep keys out of any transcript you share. Replace every `PROJECT_ID`, `TASK_ID`, `CLAIM_ID` and version with values from the previous response.

## 1. Reviewer prepares work

1. Open the [console](/console/) on the same origin as HTTP. Default HTTP is `http://127.0.0.1:4317/`. Copy the reviewer key without printing it (`pbcopy < .local/workspace/reviewer.key` on macOS), paste it, and create a project such as “Harbor atlas”. Do not reuse the seeded **Station atlas** title for this hand-built tutorial. If port 4317 is taken, set `RR_PORT` and open that port.
2. Add two tasks: “Verify station names” and “Publish the map”.
3. Open “Publish the map” and add “Verify station names” as a prerequisite. The second task shows **blocked** and names the unfinished prerequisite.

The same steps over the API, from `repo-map/work`:

```sh
node examples/call.mjs reviewer project_create '{"key":"tutorial-project-001","title":"Harbor atlas","description":"Prepare an accessible map","priority":2}'
```

Use the returned project ID for `task_create`, then `dependency`. Save each returned task `id` and `version`.

```sh
node examples/call.mjs reviewer task_create '{"key":"tutorial-task-verify-001","projectId":"PROJECT_ID","title":"Verify station names","description":"Check labels against the signs","priority":1}'
node examples/call.mjs reviewer task_create '{"key":"tutorial-task-publish-001","projectId":"PROJECT_ID","title":"Publish the map","description":"Publish after names are verified","priority":2}'
```

## 2. Agent discovers ready work

Configure MCP as described in [agent setup](AGENTS.md). The worker lists `projects`, then `tasks` with `projectId` and `status: "ready"`. Blocked tasks are omitted from that filter. In the console, a worker signs in with `.local/workspace/worker.key` and uses **Ready work**.

A competing worker should use `peer.key`. Give each concurrent agent its own actor.

## 3. Agent claims once

The worker calls `claim` with the observed `taskId` and `version` and a fresh idempotency key. Save `claimId`, the new `version` and `expiresAt`. A second worker claiming the same observed version receives `stale_version`. The console shows the owner and remaining claim time.

If the claim command returns `stale_version`, read the task again. If it is still `ready`, retry with the new version and a new idempotency key. If another worker already holds it, choose different ready work.

## 4. Agent records context and submits

While the claim is live, the holder adds a progress note, an optional decision, and an evidence note with a `memory:` identifier or a credential-free HTTPS URL. Each write returns the next version. Notes do not extend the lease. For long work, call `renew` before `expiresAt`.

Submit a verifiable result. Submission ends the claim and moves the task to **review**. The reviewer sees it under **Waiting for review**.

## 5. Reviewer rejects, then the worker recovers

In the console review queue, open the task, read the result and activity, and reject with a reason such as “Include both terminal names.” Rejection returns the task to **ready**, clears the current result from the task record, and stores the reason in activity. Dependents stay blocked.

The worker reads `activity` for that task, finds the latest `reject` event and its `reason`, then reclaims with the current version. Revise the work, record any new evidence, and submit again.

If the worker still holds an old `claimId` after rejection, later `note` or `submit` calls fail with `stale_claim`. Reload the task, reclaim if it is ready, and continue with the new claim.

## 6. Reviewer accepts

After the revised result is in review, the reviewer approves it. Approval is final. “Publish the map” becomes **ready** only after every prerequisite is **done**. On the seeded Station atlas project, that means both Verify station names and Draft legend.

## 7. Stale claim and version conflict

A claim lasts 30 minutes by default. Expiry is checked when the task is read or written. After expiry:

1. `task` shows the work as `ready` again, with a null claim.
2. The previous holder’s `submit` or `note` fails with `stale_claim`.
3. Another worker can claim the ready task. The old claim ID cannot submit.

A version conflict happens when two clients write the same task:

1. Both read version 3.
2. The first successful write returns version 4.
3. The second write with version 3 fails with `stale_version`.
4. Reload the task, then decide whether to retry with the latest version.

On an ambiguous network failure, replay the identical write with the original idempotency key, then fetch the current task. A replay can describe an older version. It does not prove current ownership.

In the console, an open task shows remaining claim time. After the deadline the page says the claim expired, hides holder actions, and asks you to reload. Reload, then reclaim if the task is ready. Follow the same recovery after `stale_version` or `stale_claim`.

## 8. Restart, backup and isolation

Stop the HTTP process and start it again. Projects, tasks and activity remain in `.local/workspace`.

Stop every HTTP, JSON lines and MCP process. Then back up and restore as described in [operations](OPERATIONS.md#migration-backup-and-restore):

```sh
npm run backup -- /absolute/empty/destination
npm run restore -- /absolute/backup /absolute/new-home
```

A request with no key or a wrong key fails with `unauthorized`. A worker attempting `approve` fails with `forbidden`. HTTP stays on loopback. The default port is `4317`. If that port is taken, set `RR_PORT` and use that port.
