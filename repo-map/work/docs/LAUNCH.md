# Launch package

This is a draft. Do not submit it from this file.

This draft uses the implemented local workflow. It does not include a personal origin story. Add that only if the owner supplies it.

## Show HN title

Show HN: RenderRepo – local exclusive task claims and human review for coding agents

## Submission draft

RenderRepo is a local open-source coordination layer for a human reviewer and coding agents.

A worker or MCP client lists ready tasks, claims one exclusively, records notes and evidence references, and submits a result. A reviewer rejects or approves. Approval unlocks dependent tasks. The same SQLite workspace is available through a console, loopback HTTP, JSON lines and MCP.

It does not run a model, edit a repository, or open a pull request.

Try it on Node 22.23.4:

```
node -v
cd repo-map/work
npm ci --ignore-scripts --no-audit
npm run build
npm run setup
npm run seed
npm run http
```

Then open the console on the origin HTTP printed. Default HTTP is `http://127.0.0.1:4317/console/`. Paste `.local/workspace/reviewer.key`. On macOS, `pbcopy < .local/workspace/reviewer.key` copies it without printing. If port 4317 is taken, set `RR_PORT` and open that port. Then run `npm run demo` in another terminal.

The demo is deterministic. It uses the real API and MCP server and does not call a model. A separate live run used the Cursor agent CLI over MCP on an isolated fixture copy and `.local/live-workspace`. That run is documented in LIVE.md. Claude Desktop was not connected. If `node -v` is not `v22.23.4`, the service stops with a recovery message.

Source: clone this repository, then follow the README. The public URL belongs in the README once the reviewed release repository is public.

## Opening comment

This release is for the handoff problem that appears once more than one actor can start the same task.

A chat transcript can describe work. It does not keep exclusive ownership, a rejection reason, or a durable unlock of the next task. GitHub Issues can assign work, track dependencies and store discussion. A task file in Git can store a plan. Those are useful. They are not this local lease-and-review protocol.

The implemented mechanism is small:

- Readiness is computed from approved prerequisites.
- A claim is atomic and versioned. A competing claim of the same observed version fails.
- A claim is a lease. An expired or replaced claim ID is fenced.
- Submit moves work to review. A reviewer who is not the current owner rejects or approves.
- Notes, evidence references, results and rejection reasons survive process restart.

Limits:

- One trusted machine. Anyone who can read the workspace keys can act as that actor.
- HTTP stays on loopback.
- Evidence links are stored and never fetched.
- Coordination state is not a security sandbox. Approval metadata does not stop an external agent from modifying files.
- The included demo does not call a model. The live Cursor agent CLI run used an existing Cursor login.
- Claude Desktop was not connected.

Useful feedback:

- Can you complete the seeded demo and inspect Station atlas in the console?
- If you already have the Cursor agent CLI, can you complete the live fixture path in LIVE.md?
- Is the competing-claim failure understandable?
- After rejection, is the revision path clear?
- Which other stdio MCP client should be documented next?
- What did the docs claim that the running service did not do?

## Likely questions

**How is this different from GitHub Issues plus the GitHub MCP server?**  
GitHub Issues already provide up to 10 assignees, sub-issues, blocking-dependency markers, comments and artifacts. Official MCP tools can read, update and assign issues. Assignment is not an exclusive lease. Two clients can still act on the same open issue. Closing an issue is not a separate human approval of a submitted result. GitHub MCP needs a GitHub account and network access. RenderRepo is a local claim, lease and review service. Other tools can add leases on top of GitHub; this release keeps the queue, lease and review on one local machine.

**How does authentication work?**  
`npm run setup` writes actor keys and a hash registry in the workspace. HTTP uses a bearer key. MCP reads `RR_TOKEN_FILE`. The console keeps the key in memory. Anyone who can read those files can use them. This is not tenant isolation.

**What happens if two agents claim at once?**  
Writers take a SQLite `BEGIN IMMEDIATE` transaction. The claim checks the observed task version. The second claim of that version returns `stale_version`. After a successful claim, the task is `active` and owned by the first worker.

**Where is state stored?**  
One SQLite file in the workspace directory, default `.local/workspace`. Backup is a directory copy after every client stops. Restore copies into a new directory.

**Does MCP have different permissions from HTTP?**  
No. MCP, HTTP and JSON lines call the same `Service.request`. A worker key cannot approve. A reviewer key cannot claim.

**Is this safe to give an agent?**  
The service fences stale claims and role boundaries. It does not sandbox the agent process. A client with filesystem access can still edit files. Keep HTTP on loopback. Do not put secrets in notes.

## Storyboard and commands

No recording was made in this session: `ffmpeg` was not installed. Reproduce the demonstration with:

1. Confirm Node 22.23.4, then install, build, setup, seed and start HTTP as in the title draft.
2. Open the console, paste the reviewer key, open Station atlas, and show Verify station names ready and Publish the map blocked.
3. Run `npm run demo` and read the seven STEP lines.
4. Return to Station atlas. The console refreshes while the tab stays open. Show the approved result, notes and evidence, the rejection in activity, and Publish the map ready.
5. Stop HTTP, start it again, and confirm the same project state.
6. Optional: follow LIVE.md on the isolated `.local/live-workspace`. Do not reuse the finished demo workspace for that live run.

Keep keys out of screenshots and recordings.

## Feedback path

Ask people to file a bug with Node version, the command they ran, and the recovery message they saw. Do not ask them to paste workspace keys.
