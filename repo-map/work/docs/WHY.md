# Why RenderRepo exists

RenderRepo is a local coordination layer for a human reviewer and coding agents. A worker or MCP client discovers ready work, claims it exclusively, records context, and submits a result. A reviewer rejects or approves. Approval unlocks dependent tasks.

It does not run a model, edit a repository, open a pull request, or sandbox an agent.

## The workflow it improves

A developer running one or more coding agents needs answers that a conversation transcript does not keep reliably:

- Which task is actually ready
- Who owns it right now
- Why a second agent must not start the same task
- What evidence accompanied the work
- Why a result was rejected
- What became available after approval
- What a later session can resume from disk

## Who has this problem

Developers who already use coding agents on one trusted machine, and who want a human approval step before the next task starts. This is a local workflow. It is not a hosted team tracker.

## Why not the usual alternatives

| Alternative | What it already does | What it does not provide here |
| --- | --- | --- |
| GitHub Issues + GitHub MCP | Issues, up to 10 assignees, sub-issues, blocking-dependency markers, comments and artifacts. Official MCP tools can read, update and assign issues. | Assignment is not an exclusive lease. GitHub documents multiple assignees and no claim lock. A blocked marker does not by itself stop a client from acting. Closing an issue is not a separate human approval of a submitted result. GitHub MCP needs a GitHub account and network access. |
| A task file in Git | Durable, reviewable text next to the code | No atomic claim across processes. Two agents can edit the same file or start the same item. |
| A hosted project manager | Boards, assignees, comments, notifications | Account signup, network service, and usually no local MCP claim/lease/review protocol of this shape. |

These comparisons are about coordination mechanics, not product quality. GitHub Issues remain the better place for public discussion and repository history.

## The implemented advantage

The work service stores one SQLite workspace and applies the same rules over the console, loopback HTTP, JSON lines and MCP:

- Readiness is computed. A task stays **blocked** until every prerequisite is **approved**.
- A claim is atomic and versioned. A competing claim of the same observed version fails.
- A claim is a lease. Only the current holder can renew, note, submit or release. An expired or replaced `claimId` is fenced.
- Submit moves work to **review**. A reviewer who is not the current owner can reject or approve. Approval is final and can unlock dependents.
- Notes, evidence references, rejection reasons and results stay in activity after restart.

## What a stranger can try

Seed the sample project, open the console, and run the deterministic demo. The demo uses the real API and MCP server. It does not call a model or edit `examples/station-atlas`. A separate live run used the Cursor agent CLI over MCP on an isolated live workspace: it edited a fixture copy, survived a competing claim, revised after rejection, and resumed in later sessions. See the [live coding-agent workflow](LIVE.md). Claude Desktop was not connected. After the demo, do not point that live run at the finished default workspace.

See the [demo](DEMO.md) and [quick start](QUICKSTART.md). The sample files are `examples/station-atlas/stations.csv` and `examples/station-atlas/README.md`.

## Limits

Coordination state is not a security sandbox. Approval metadata does not stop an external agent from modifying files. Anyone who can read the workspace keys can act as that actor. HTTP stays on loopback. Read [limitations](LIMITATIONS.md).
