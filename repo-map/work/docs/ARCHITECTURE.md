# Architecture

The work package is a local Node.js process around one SQLite database. The default home is `.local/workspace`, which also holds `reviewer.key`, `worker.key`, `peer.key` and `actors.json`.

- `src/contracts.ts` validates every command.
- `src/policy.json` is the lifecycle table for claim, renew, release, submit, approve and reject.
- `src/service.ts` applies authorization, readiness, leases and history.
- `src/storage.ts` owns actors, migrations and transactions.
- `src/transport.ts` exposes JSON lines, HTTP and MCP over the same `Service.request`.
- `src/web.ts` serves the built landing page, console and documentation from `dist/public`.

HTTP listens on `127.0.0.1` only, port 4317 by default. Browser calls use `POST /v1` with a Bearer token. The console never stores the key in `localStorage`. Static assets are served from a generated allowlist. The same process serves `/`, `/docs/` and `/console/`.

MCP uses the official TypeScript SDK over stdio. A process is bound to one actor key from `RR_TOKEN_FILE`. MCP does not require the HTTP listener.

SQLite `BEGIN IMMEDIATE` serializes writers. Reads use a transaction snapshot. Idempotent responses are stored in the same transaction as the mutation. Claim expiry is computed on read or write.

This repository does not include the earlier company-memory application. Work references to another system are opaque strings. See [operations](OPERATIONS.md#existing-company-memory-data) and [limitations](LIMITATIONS.md).
