# Security policy

This is a local developer preview. No supported production deployment or response-time guarantee is offered.

## Reporting a vulnerability

Do not disclose sensitive details in public issues, pull requests, logs or screenshots. Use the repository's Security tab and **Report a vulnerability** if private reporting is enabled. If it is unavailable, ask the maintainer for a private reporting channel without sharing vulnerability details. No monitored email address is asserted here.

Include the affected version or commit, impact, minimal reproduction with synthetic data, and relevant platform details. Remove credentials, company records and identifiable user information. Rotate any exposed credentials at their source.

## Deployment boundary

Operate the work service on one trusted machine. Protect the registry, actor keys, database and backups. A user with unrestricted filesystem access can act as any local identity. All authenticated actors can read the workspace. Keep HTTP on loopback. Avoid putting secrets in notes or evidence links. Treat text and linked content as untrusted when using AI clients.

For key rotation and backup see [Operations](repo-map/work/docs/OPERATIONS.md).
