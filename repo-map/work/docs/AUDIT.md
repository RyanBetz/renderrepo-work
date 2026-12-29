# 0.3 value-gap audit

This audit was measured against RenderRepo 0.3.0 at `84b797d` in a detached worktree of the clean product checkout, then against the 0.4.0 candidate tree. It is an agent walkthrough of the actual software, not human user research. No time-savings claim is made.

## Measured 0.3 baseline

A disposable repository `shop-labels` was created with `package.json`, `labels.json`, `check.mjs` and `README.md`. The 0.3 CLI was then exercised with an isolated workspace. Keys stayed on disk and were not printed.

Observed 0.3 software results:

- Project fields: `createdAt`, `description`, `id`, `owner`, `priority`, `reference`, `seq`, `status`, `title`, `updatedAt`. No `repository` field.
- Task fields: `claimId`, `createdAt`, `createdBy`, `description`, `expiresAt`, `id`, `owner`, `priority`, `projectId`, `requires`, `result`, `seq`, `status`, `title`, `updatedAt`, `version`. No `acceptance` field.
- `handoff` returned `unknown_action`.
- `review` returned `unknown_action`.
- The 0.3 schema listed 18 actions. `mcp-config` wrote a `worker.key` path and did not print key contents.

Human actions required to reach a first review and a later resume on that 0.3 path:

1. Create the repository outside RenderRepo.
2. `npm run setup`.
3. Handle the reviewer key.
4. `project_create`.
5. `task_create` for the first task.
6. `task_create` for the dependent task.
7. `dependency` add.
8. Tell the agent the repository path. The path was not stored.
9. `npm run --silent mcp-config -- worker`.
10. Write the client MCP file.
11. Enable the MCP server in the client.
12. Prompt the agent with task context.
13. Review a free-text `result`.
14. On resume, reconstruct context from `task` plus paginated `activity`.

## Gaps against the north star

| Step | 0.3 behavior | Gap |
| --- | --- | --- |
| Bring a repository | Project `reference` is an opaque `memory:` or HTTPS link | No explicit local repository, no access explanation, no Git inspection |
| Create useful work | One project, then one task, then one dependency | No atomic batch, no acceptance criteria, no dry validation of the whole graph |
| Connect a client | `mcp-config` is safe | No one-command setup into an explicitly selected repository |
| First review | Free-text result | No structured changes, checks, or distinction between agent-reported and verified evidence |
| Resume | `task` + `activity` pages | No bounded handoff of objective, blockers, prerequisite results, decisions, rejection, artifacts and next actions |

The seeded Station atlas path is approachable. The existing-repository path was not.

## After 0.4

The same kind of disposable repository was imported with `npm run bring` and connected with `npm run client-setup`. `bring` stored `/private/tmp/rr-evolve-live/shop-labels`, printed the access statement, and created **Fix sku-200 label** ready and **Publish catalog** blocked. A second import of that repository returned `repository_in_use`.

Human configuration became: create the repository, setup, bring, client-setup, enable MCP. Session B and session C were told to call `handoff` and not to ask for the acceptance value or the rejection reason. Both continued from recorded context. The console review page showed what changed, agent-reported checks, Git facts RenderRepo verified, and remaining uncertainty.

## What this audit does not claim

- No measured comparison of human minutes.
- No user interviews.
- Grok Build desktop was not separately driven. The verified client is the installed `agent` CLI.
