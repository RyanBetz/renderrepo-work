# RenderRepo 0.3 product brief and acceptance ledger

## People and problems

A technical lead needs one place to see what is blocked, who owns a task, and what result they are accepting. A worker needs a recoverable assignment and a way to report evidence. An agent needs a machine-readable queue with atomic claims, durable feedback and explicit completion. A maintainer needs a reproducible install, recovery and review path without exposing team data.

## Decisions and boundaries

Build on the existing coordination service, retaining the original memory deployment separately. Serve public documentation and a React console on the same loopback origin. Reuse the same authenticated commands over HTTP, MCP and JSON lines. No automatic administrator session, remote telemetry, cloud requirement or public write endpoint. Support one trusted local machine per workspace. Keep the console key in memory. Generate browsable guides from the release Markdown and command schemas from the actual validators. Keep demo state separate from real work. Require publication clearance independently of implementation and test results.

## Acceptance backlog

| ID | User-visible promise and measurable check | Implementation and evidence to collect |
| --- | --- | --- |
| A | A new visitor can follow the landing page to the quick start, initialize a workspace and create a first project | Landing, docs, install and browser walkthrough |
| B | A reviewer can create and edit queued tasks, inspect priorities and add or remove a dependency | Console, task_edit and dependency API tests |
| C | A worker can see only ready items when filtering through MCP and claim one | Live stdio demo and browser integration |
| D | Two processes cannot both win a claim | Independent API processes and MCP competitor |
| E | A worker can link evidence and submit, then read rejection and revise | Demo and console timeline |
| F | A reviewer can comment, reject and accept. Only approval unlocks a dependent | Console, review activity and refreshed ready state |
| G | Restart preserves project state. Expired claims can be taken safely | Demo restart and controlled clock tests |
| H | Missing credentials fail and a worker cannot approve or edit the backlog | Authentication tests and sign-in error state |
| I | Cold backup restores projects and activity in another home | Isolated restore with comparison |
| J | Guides are searchable and links and command examples work | Static checker, schema export, HTTP and client examples |
| K | Desktop and phone visitors can navigate with keyboard, see errors and use the console | Playwright, screen captures and layout review |
| L | An isolated source package installs and passes the supported checks | Source export, type checks, CI, release and risk review |

Earlier acceptance criteria remain in PLAN.md. VERIFICATION.md records actual results. A passed automated check does not constitute publication permission.
