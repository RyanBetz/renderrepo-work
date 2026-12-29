# 0.4 acceptance backlog

Finite backlog for evolving 0.3 into a headless project-management product. Checks below were run on 2026-12-29 against the 0.4.0 candidate tree.

| ID | Promise | Check | Result |
| --- | --- | --- | --- |
| P1 | A reviewer can associate a project with one explicitly selected local repository and see what RenderRepo will and will not access | Import/bind tests and bring CLI | Done. `npm run bring` printed the access statement and bound `/private/tmp/rr-evolve-live/shop-labels`. |
| P2 | A documented JSON batch creates a project, tasks and dependencies after validating the whole graph; the apply is atomic; a retry with the same key is safe | Import tests, including a cycle and a missing prerequisite | Done. Product tests and live import. A second import of the live repository returned `repository_in_use`. |
| P3 | Import and bind refuse relative paths, missing directories, the workspace directory, the home directory, and a second project on the same repository | Access tests | Done. |
| P4 | A worker can fetch a versioned handoff with objective, acceptance, readiness, prerequisite results, owner, progress, decisions, rejection, artifacts and next actions | Handoff tests via API and MCP stdio | Done. Live session B resumed from the handoff. |
| P5 | Handoff truncation never drops blockers; facts stay separate from any generated summary; clipped prerequisite results are marked | Truncation test | Done. `generatedSummary` is null. |
| P6 | Submit can carry structured change, check, criteria and risk fields; review distinguishes agent-reported checks from Git facts RenderRepo inspected | Review tests | Done. Live review packet labeled both sources. |
| P7 | Review reports when the registered working tree or HEAD changed after submit; patches render as text | Review and browser tests | Done. Console showed the four review questions. |
| P8 | Git inspection is read-only, limited to the registered repository, and never runs task text or evidence as a command | Malicious path/reference tests | Done. |
| P9 | One everyday client is connected with a setup command, worker-only config, instruction template, and recovery after expiry or rejection | `client-setup`, MCP list-tools, and a live run | Done for the `agent` CLI. It listed 23 tools after enable and completed the live handoff. Grok Build desktop was not separately driven. |
| P10 | A deterministic payoff demo uses real product interfaces, actual files, release/resume, competing claim, revision and unlock | `npm run payoff` | Done. Labeled simulated execution. |
| P11 | Console, landing, README and docs lead with “Headless project management for humans and AI agents.” Clean-start, existing-project and resume paths are obvious | Browser, docs tests | Done. |
| P12 | Existing lease, version, auth, backup and transport guarantees still hold | Full supported suite | Done after the 0.4 changes. |

Out of scope: billing, enterprise tenancy, arbitrary remote execution, a model runner, and a client marketplace.
