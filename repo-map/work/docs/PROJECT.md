# Bring an existing repository

This is the existing-project path. It associates one project with one local repository you select. RenderRepo does not scan your home directory or import secrets.

## What RenderRepo will and will not access

It will store the canonical path you selected and later inspect Git there with fixed read-only commands: HEAD, branch, dirty status, a bounded status list, and `git show --stat` for a submitted commit that already exists.

It will not write the repository, run tests, execute task text or evidence as commands, fetch URLs, scan for repositories, or treat agent-reported check output as verified proof.

Repository content is untrusted. Do not register a workspace directory or a home directory.

## Import a task batch

Use Node **22.23.4**. From `repo-map/work` after `npm run build` and `npm run setup`:

```sh
npm run bring -- /absolute/path/to/repository examples/import.example.json
```

`examples/import.example.json` is a documented batch: a project record plus tasks with local ids, optional acceptance criteria, and `dependsOn` edges. The importer validates the whole batch, including unknown prerequisites and cycles, then creates the project, tasks and dependencies in one transaction. A retry with the same `RR_IMPORT_KEY` returns the original result. A second import of the same repository is rejected with the existing project id.

Copy the example and edit titles, descriptions and acceptance criteria. Keep local ids stable inside the file. Do not put credentials in the batch.

You can also call `project_import` over HTTP, JSON lines or MCP. `project_create` and `project_bind` accept an optional absolute `repository` path.

## Connect a worker client

```sh
npm run client-setup -- worker /absolute/path/to/repository
```

The command writes `.cursor/mcp.json` into the repository you selected. The file contains absolute paths and `RR_TOKEN_FILE` for `worker.key`. It does not print or copy key contents. It refuses `reviewer`. If `.cursor/mcp.json` already exists, the command merges the `renderrepo-work` server and keeps other servers. An unreadable existing file is left unchanged. Keep `reviewer.key` with the human. Do not commit `.cursor/mcp.json` if it contains machine-local paths.

Then enable the server in the client and list tools. A configuration file alone is not a completed connection.

Give the worker the instructions in `examples/agent-instructions.md`. The first useful call on a task is `handoff`.

## Resume and review

A later session should call `handoff` instead of asking you to repeat the briefing. After submit, open the task in the console and read:

- What changed
- What evidence was agent-reported
- What Git facts RenderRepo verified
- What remains uncertain, including a working tree that changed after submission
- What approval actually unlocks
