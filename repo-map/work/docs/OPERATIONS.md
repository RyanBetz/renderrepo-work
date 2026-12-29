# Running RenderRepo locally

## Adoption path

Install and start the site with the [quick start](QUICKSTART.md): Node 22.23.4, `npm run build`, `npm run setup`, `npm run seed`, then `npm run http` on `127.0.0.1:4317`. Inspect Station atlas in the console, then run `npm run demo` in another terminal. The default demo uses `.local/demo-workspace` and leaves `.local/workspace` unchanged. If port 4317 is taken, set `RR_PORT`. Keys are `reviewer.key`, `worker.key` and `peer.key` in `.local/workspace`. After the [tutorial](TUTORIAL.md) review loop, stop every client and use the backup and restore steps below.

## Support boundary

Use Node 22.23.4 with npm on a trusted single host, one workspace per database. The package has its own lockfile. Clone or copy the repository, then run the [installation steps](../../../README.md) from `repo-map/work`. Node's built-in SQLite is experimental in this release and prints a startup warning. No Docker, MongoDB, Valkey, integration account or paid API is required for the work package.

The local OS account can read every key and the database. Give access to the filesystem only to trusted operators. Anyone able to run arbitrary code as that account can bypass the application roles. Use a worker-only MCP client with filesystem and shell access restricted by its host. Keep HTTP on loopback. No shared network filesystem, public ingress, proxy, TLS termination or hostile multitenant deployment has been validated.

## Configuration

Settings come from the process environment. The package never loads a parent application's .env. The [.env.example](../.env.example) is illustrative. Export values in the shell or use Node's `--env-file` before the entry point. Use the same absolute RR_HOME and lease settings across processes.

| Name | Default | Behavior |
| --- | --- | --- |
| RR_HOME | .local/workspace | Private workspace directory relative to the process working directory |
| RR_PORT | 4317 | HTTP port 1–65535 on 127.0.0.1 |
| RR_LEASE_SECONDS | 1800 | Integer 1–86400, applied on claim or renewal |
| RR_TOKEN_FILE | None | Required for MCP, path to a single actor key |

Run `npm run init` once for a new home. It generates random 256-bit tokens in reviewer.key, worker.key and peer.key and a registry of SHA-256 hashes in actors.json. Init validates a pre-existing registry and never rotates existing keys. Initial key and registry files are created with mode 0600 and new homes with 0700. Keep stored data out of version control. Use a private local disk and restrict backups just as carefully.

The registry is an array of name, role and hash objects. Names are unique stable actor IDs of up to 48 letters, digits, hyphens or underscores. Keep at least one reviewer and one worker. To provision or rotate a credential, stop **all** processes first. Generate a new random 32-byte hex string locally into a protected key file. Set the registry hash to the lowercase hex SHA-256 of the string without a trailing newline. Do not reuse names for different people. Delete a departing actor's registry row and restart all processes to revoke their key. An abandoned claim expires automatically. A restored backup can resurrect revoked keys, so verify the registry before restarting.

## Architecture and lifecycle

The adapters in src/transport.ts feed the same Service.request in src/service.ts. src/contracts.ts defines strict schemas, and src/storage.ts validates configuration and owns migrations. MCP exposes the schemas through the official TypeScript SDK. Local processes open the same SQLite file. Reads use a transaction for a consistent snapshot. A write holds a BEGIN IMMEDIATE transaction while it looks up the actor's request key, checks the task and lease, and commits the mutation, event and replay response. SQLite serializes writers and waits up to four seconds for a busy store. Use short requests on a single host.

| Table | Purpose |
| --- | --- |
| projects | Project UUID, reviewer owner, title, description, priority, context reference, timestamps |
| tasks | Task UUID, project, creator, owner, phase, version, result, optional lease, timestamps |
| dependencies | Unique edges between tasks and prerequisites. Recursive traversal rejects cycles |
| events | Chronological project and optional task activity, actor, timestamp and change details |
| requests | Actor and key, normalized command fingerprint and successful response |

Queued work is **blocked** until all its prerequisites are done. Otherwise it is **ready**. Only reviewers can change a queued task's edges. A worker claim makes it active. A note or renewal preserves ownership. Release returns it to ready. At the deadline a claim becomes invalid on read, without a background job. Expiry itself and derived readiness are computed, with no synthetic event or version increment. The claim event records its deadline. A new claim changes the version and lease ID. Keep the system clock synchronized.

Submitting ends the lease and puts the result in review. A different actor with the reviewer role can reject with a reason or accept permanently. Rejected work returns to ready with the old result preserved in activity. Done tasks cannot reopen. A project is completed when it has at least one task and all tasks are done. Adding a new task reopens it. Each explicit mutation updates the project timestamp. Creation sequence, version and timestamps serve different purposes. Use version for optimistic concurrency.

## Migration, backup and restore

Run `npm run migrate` after init and before serving a changed build. The versioned schema uses SQLite application_id and user_version. The migrator creates schema 2 on a fresh database, upgrades schema 1 by adding repository, acceptance and submission columns, checks the schema on repeat invocation and rejects unrelated or newer databases. It never migrates the MongoDB store. Back up first. There is no automatic downgrade.

For a cold backup, shut down every HTTP, JSON lines and MCP process, stop console sessions and wait for writes to finish. From `repo-map/work` use a new, protected local backup destination. The destination must not already exist.

```sh
umask 077
backup_root="$(mktemp -d "$HOME/renderrepo-backup.XXXXXXXX")"
npm run backup -- "$backup_root/workspace"
printf 'Backup directory %s\n' "$backup_root"
```

Restore into a separate directory. Keep the previous workspace intact. In the same shell run

```sh
restore_root="$(mktemp -d "$HOME/renderrepo-restore.XXXXXXXX")"
npm run restore -- "$backup_root/workspace" "$restore_root/workspace"
export RR_HOME="$restore_root/workspace"
node examples/call.mjs reviewer projects
```

Compare project IDs and activity with the backup. Inspect outstanding claims, token rotations and any work completed after the backup. Use the restored absolute path for all clients only once reconciled. To roll back a release, restore the matching pre-upgrade database and program version together.

## Operations and troubleshooting

Use `npm start --silent` for JSON lines or `npm run http` for HTTP. The HTTP process also serves `/`, `/docs/` and `/console/` from the last `npm run build` on `127.0.0.1` and `RR_PORT` (default 4317). Stop with EOF on stdio or SIGINT/SIGTERM. HTTP stops accepting requests and gives outstanding work up to eight seconds to finish. Request logs show the time and status on stderr. They omit payloads and tokens. Use activity to inspect domain changes. The service does not prune activity or idempotency data. Monitor database size. Seed the sample Station atlas project with `npm run seed`.

- Missing node:sqlite or URL.parse usually indicates a different Node executable. Check `node -v` and your MCP command.
- For startup errors confirm the working directory, RR_HOME and registry. Run init only for a new workspace and migrate before first use. Restore the original keys if they were lost. Never replace a nonempty database to get past a version error.
- For a 401 check the key path and registry. A 403 usually means a worker attempted review or a peer attempted to change another worker's task.
- For 409 inspect the latest task and activity. Retry an ambiguous response with the original key. Release or wait for expiry if the worker is gone.
- If HTTP cannot bind, check port availability and local permissions. Use stdio in restricted environments. GET /ready checks storage. Repeated 503 responses warrant checking free disk space, filesystem permissions and other local writers.

## Existing company memory data

This repository does not include the earlier company-memory application. If you still run that separate system, leave its services and backups unchanged. For each project you want to coordinate, create a work project with an approved summary and a reference like `memory:project:EXTERNAL_ID`. Link specific decisions or evidence in task notes using an opaque identifier. Resolve references through the original service with its own permissions. No automatic copying, syncing, identity matching, deletion or entitlement transfer occurs. Access changes in the original system do not erase text you independently put in the work database. Never include restricted or sensitive content in shared notes.
