# Why RenderRepo exists

Headless project management for humans and AI agents.

RenderRepo is a local project manager that people and coding agents share through the console, API and MCP. You organize projects and tasks, coordinate independent work, keep context across sessions, and review submitted results before dependent tasks proceed.

It does not run a model, launch agents, sandbox an agent, or recreate a coding IDE. Registered repositories are inspected with fixed read-only Git commands.

## What you accomplish

- Organize projects and their tasks.
- Coordinate multiple agents working on independent tasks.
- Preserve context across sessions and handoffs.
- See ownership, progress, blockers, and results.
- Review submitted work before dependent tasks proceed.
- Access the same project state through API, MCP, and the optional console.

A project can have multiple ready or active tasks. Exclusive ownership applies per task. Only tasks with unmet prerequisites remain blocked. Approving a task can make zero, one, or several dependent tasks ready.

## The workflow it improves

A developer running one or more coding agents needs answers that a conversation transcript does not keep reliably:

- Which tasks are actually ready
- Who owns each active task right now
- Why a second agent must not start a task that already has an owner
- What evidence accompanied the work
- Why a result was rejected
- Which dependent tasks became available after approval
- What a later session can resume from disk

## Who has this problem

Developers who already use coding agents on one trusted machine, and who want shared project state with a human review step before dependent work proceeds. This is a local workflow. It is not a hosted team tracker.

## Why not the usual alternatives

| Alternative | What it already does | What it does not provide here |
| --- | --- | --- |
| GitHub Issues + GitHub MCP | Issues, up to 10 assignees, sub-issues, blocking-dependency markers, comments and artifacts. Official MCP tools can read, update and assign issues. | Assignment is not an exclusive lease. GitHub documents multiple assignees and no claim lock. A blocked marker does not by itself stop a client from acting. Closing an issue is not a separate human approval of a submitted result. GitHub MCP needs a GitHub account and network access. |
| A task file in Git | Durable, reviewable text next to the code | No atomic claim across processes. Two agents can edit the same file or start the same item. |
| A hosted project manager | Boards, assignees, comments, notifications | Account signup, network service, and usually no local MCP claim/lease/review protocol of this shape. |

These comparisons are about coordination mechanics, not product quality. GitHub Issues remain the better place for public discussion and repository history.

## The implemented mechanisms

The work service stores one SQLite workspace and applies the same rules over the console, loopback HTTP, JSON lines and MCP:

- Readiness is computed. A task stays **blocked** until every prerequisite is **approved**.
- A claim is atomic and versioned. A competing claim of the same observed version fails. Other ready tasks stay available.
- A claim is a lease. Only the current holder can renew, note, submit or release. An expired or replaced `claimId` is fenced.
- Submit moves work to **review**. A reviewer who is not the current owner can reject or approve. Approval is final and can make eligible dependents ready.
- Notes, evidence references, rejection reasons and results stay in activity after restart.

Those mechanisms sit under the product path. Visitors do not need the protocol to understand the work.

## What a stranger can try

Seed the sample project, open the console, and run the deterministic demo. The seeded **Station atlas** board starts with two ready tasks and one task blocked on both. The demo uses isolated data, the real API and MCP server, and no model. A separate live run used the Cursor agent CLI over MCP on an isolated live workspace. See the [live coding-agent workflow](LIVE.md). Claude Desktop was not connected.

See the [demo](DEMO.md) and [quick start](QUICKSTART.md). The sample files are `examples/station-atlas/stations.csv` and `examples/station-atlas/README.md`.

## Limits

Coordination state is not a security sandbox. Approval metadata does not stop an external agent from modifying files. Anyone who can read the workspace keys can act as that actor. HTTP stays on loopback. RenderRepo coordinates external agents. It does not automatically launch or parallelize their execution. Read [limitations](LIMITATIONS.md).
