# Scanner classification

This note records the Gitleaks scan of this product tree. It does not print secret values.

On 2026-12-28, Gitleaks 8.30.1 scanned the distributable files: the work package plus the root README, license, community files and CI workflow. The scan reported **0** findings.

Keep `.local`, key files, databases, `.env` and logs untracked. Do not commit workspace keys or local databases.

A clean scan of this tree is not a substitute for rotating credentials that may have appeared in some other system or checkout.
