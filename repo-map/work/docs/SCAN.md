# Scanner classification

This note records the Gitleaks scan of this product tree. It does not print secret values.

On 2026-12-29, Gitleaks 8.30.1 scanned:

- the full Git history of this clean product repository
- the candidate release files that would be published, including new 0.4.0 files
- ignored local workspace files under `.local/`, counted without printing values

The history scan and the candidate-file scan both reported **0** findings. Actor keys and the SQLite database exist only in ignored local workspaces and are excluded from the release.

Keep `.local`, key files, databases, `.env` and logs untracked. Do not commit workspace keys or local databases.

A clean scan of this tree is not a substitute for rotating credentials that may have appeared in some other system or checkout. Historical credential rotation in a separate legacy checkout remains a separate owner responsibility and is not claimed here.
