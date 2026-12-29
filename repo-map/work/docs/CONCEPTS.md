# Concepts and lifecycle

RenderRepo stores one workspace in a local SQLite file under `.local/workspace` by default. Reviewers define projects and tasks. Workers, including agents, claim ready tasks. Reviewers accept results. Every write is attributed and recorded.

## Parallel work

A project can have multiple ready or active tasks. Independent tasks can proceed concurrently. Exclusive ownership applies per task, not per project. Only tasks with unmet prerequisites remain blocked. Approving a task can make zero, one, or several dependent tasks ready. RenderRepo coordinates external agents. It does not automatically launch or parallelize their execution.

## Roles

- **Reviewer** creates projects and tasks, edits queued work, changes dependencies, comments, rejects and approves. Sign in with `reviewer.key`.
- **Worker** claims ready tasks and, while holding a live claim, renews, notes, submits or releases. Sign in with `worker.key` or `peer.key`.
- A reviewer cannot claim. A worker cannot approve. A reviewer who is not the current task owner can reject or approve. The default workspace includes one reviewer and two workers.

## Task states

| State | Meaning |
| --- | --- |
| `ready` | Queued, every prerequisite is `done`, and nobody holds a live claim |
| `blocked` | Queued, at least one prerequisite is not `done` |
| `active` | A worker holds a live claim |
| `review` | A result was submitted and awaits a reviewer |
| `done` | A reviewer approved the result. This state is final |

Queued is `ready` or `blocked`. Adding a task or unfinished prerequisite can reopen a completed project. Project status is `completed` only when the project has at least one task and every task is `done`.

After a rejection the task is `ready` again. The rejection reason stays in activity. The previous result remains in that activity event.

## Claims

A claim lasts `RR_LEASE_SECONDS` (default 1800). Expiry is evaluated when the task is read or written. There is no background sweeper. After expiry the task becomes claimable again and the previous claim ID is fenced. Only the current holder can renew, note, submit or release. Notes do not extend the lease.

If a write uses an expired or replaced claim, the service returns `stale_claim`. Reload the task. Reclaim only if the task is `ready` and you still intend to do the work.

## Dependencies

A reviewer may add or remove prerequisites only while the dependent task is queued. Edges must stay inside one project and must not create a cycle. A dependent stays blocked until every prerequisite is `done`. Rejection returns work to `ready` and does not make dependents ready.

## Concurrency and retries

Each successful write needs a unique actor-scoped `key`. Repeating the same key and payload returns the original response, including after restart. Reusing a key with a different payload fails. Task `version` must match the latest value. On `stale_version`, read the task again. Do not invent a new key to retry an ambiguous success; replay the original key, then fetch current state.

## Evidence and comments

Notes and comments may include an opaque `memory:` reference or a credential-free HTTPS URL. RenderRepo stores the reference. It never fetches the target or grants access to another system. Treat titles, notes and results as untrusted text.

HTTP, the console and the docs are served on `127.0.0.1`. See [limitations](LIMITATIONS.md) and the [tutorial](TUTORIAL.md).
