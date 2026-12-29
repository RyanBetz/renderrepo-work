# Supported versions and limitations

## Supported

- Node.js 22.23.4 with npm, on a trusted local macOS or Linux host
- One workspace directory per database, default `.local/workspace`
- Loopback HTTP on `127.0.0.1`, default port 4317 or `RR_PORT`, JSON lines and stdio MCP
- SQLite via Node’s built-in module, which currently prints an experimental warning
- Local console sign-in with `reviewer.key`, `worker.key` or `peer.key`

## Limitations

- HTTP is bound to loopback. Shared network filesystems, reverse proxies, TLS termination and public hosting are unvalidated.
- Anyone who can read the workspace files can use the keys. Application roles do not protect against the local OS account.
- Every authenticated actor can read all projects in the workspace. There is no per-project privacy.
- Evidence links are stored, never fetched.
- Activity and idempotency records are not pruned.
- Company-memory MongoDB data is not migrated automatically.
- There is no hosted account, notification service or multi-host consensus.
- The console keeps the sign-in key in memory, so a full page reload requires sign-in again.
- RenderRepo coordinates task state. It does not execute an agent, launch parallel workers, edit files, or prevent an external process from changing a repository.
- Approval metadata does not sandbox the holder of a workspace key.
- Git inspection is limited to the explicitly registered repository and a fixed read-only command set. It does not re-run agent checks.
- A handoff is a bounded view of recorded facts. It is not a generated briefing and it is not a substitute for reading activity when truncated.
- `npm run payoff` is simulated execution through real interfaces. It is not a live model run.

See [operations](OPERATIONS.md) for backup, restore and opaque references. Scanner classification is in [SCAN.md](SCAN.md). The distributable boundary is in [PACKAGING.md](PACKAGING.md).
