# Scanner classification

This note classifies Gitleaks findings. It does not print secret values, token prefixes with payloads, or key material. Counts below were reproduced on 2026-12-28 with Gitleaks 8.30.1. Values were inspected only as shapes: file, line, rule, length and placeholder markers.

A clean product snapshot is not clearance for leftover history in another checkout, and it does not revoke credentials that were previously exposed.

## This distribution

The public product tree is the work package plus public root and community files. A scan of that tree is the relevant check for this repository. Keep `.local`, key files, databases and `.env` untracked.

Tracked files under `repo-map/work` produced no Gitleaks findings in the 2026-12-28 review.

## Earlier full-checkout review

A separate local checkout still contains unrelated application history. That history is not part of this distribution.

| Scope | Command shape | Result |
| --- | --- | --- |
| Tracked work package files | Materialize `git ls-files repo-map/work` and scan that tree | **0** findings |
| Tracked full checkout | Materialize the current index with `git checkout-index` and scan that tree | **15** findings |
| Local leftover Git history | `gitleaks git --log-opts=--all` in that checkout | **96** findings |

Untracked files, `node_modules`, `dist` and gitignored `.local` data were outside the tracked-file counts. History scanning used local refs available in that clone, including local tags that are not ancestors of `HEAD`.

### Tracked checkout: 15 findings

All 15 current tracked findings in that other checkout are false positives: CI fixtures, example placeholders, or test stubs. No live credential was identified in these tracked files. Rotation is not required for these 15 findings.

| Category | Count | Files |
| --- | --- | --- |
| CI fixture env | 1 | `.github/workflows/ci.yml` |
| Example placeholder | 1 | `repo-map/.env.example` |
| Test fixture or redaction stub | 13 | legacy client and server tests listed below |

Inspected locations:

- `.github/workflows/ci.yml`: test-job environment values marked as fake or test fixtures.
- `repo-map/.env.example`: documented local placeholder for `APP_SECRET_ENCRYPTION_KEY`.
- `repo-map/client/src/InviteAccept.test.js` and `repo-map/client/src/Auth.resetPassword.test.js`: repeated hex invite or reset tokens used only in tests.
- `repo-map/server/src/tests/setup.cjs`: test encryption key fixture.
- `repo-map/server/src/tests/unit/envValidation.test.ts`: synthetic provider-shaped test values.
- `repo-map/server/src/tests/unit/acceptanceReviewPatchEvidence.test.ts`: synthetic AWS-like string used to test redaction.
- `repo-map/server/src/tests/unit/memory/p3LiveSmokeCheck.test.ts` and `repo-map/server/src/tests/unit/githubApp.test.ts`: stub PEM bodies and test encryption fixtures.

## Local leftover history: 96 findings

History findings are alerts across `--all` local history in the other checkout, including files later removed from the tip.

| Category | Count |
| --- | --- |
| Fixture or placeholder | 46 |
| Documentation placeholder | 12 |
| Exposed historical credential | 38 |
| **Total** | **96** |

### Fixture or placeholder: 46

These repeat the tracked test, CI and example patterns, plus removed workflow and demo files:

- `.github/workflows/ci.yml`
- `.github/workflows/intent-contract-extraction.yml`
- `repo-map/.github/workflows/ci.yml`
- `repo-map/.env.example`
- `repo-map/.env.demo`
- `repo-map/client/src/Auth.resetPassword.test.js`
- `repo-map/client/src/InviteAccept.test.js`
- `repo-map/server/src/tests/setup.cjs`
- `repo-map/server/src/tests/unit/acceptanceReviewPatchEvidence.test.ts`
- `repo-map/server/src/tests/unit/envValidation.test.ts`
- `repo-map/server/src/tests/unit/githubApp.test.ts`
- `repo-map/server/src/tests/unit/memory/p3LiveSmokeCheck.test.ts`

`.env.demo` used the same sequential example encryption key as the current `.env.example`. These history fixture findings do not themselves require rotation.

### Documentation placeholder: 12

Curl examples in removed or historical docs used placeholder tokens such as `YOUR_TOKEN` or short example API-key strings:

- `PROCESSOR_DEVELOPMENT_GUIDE.md`
- `processor-server/DEPLOYMENT.md`
- `repo-map/server/TEST_CONTEXT.md`
- `repo-map/server/src/ml/guides/processor_guide.md`

### Exposed historical credential: 38

These history findings match live provider formats and lack placeholder markers. Treat them as exposed credentials. **Rotation is required** at each provider unless the owner has already rotated every credential that appeared in these files. This review did not call those providers and does not claim the values still authenticate. A 2026-11-28 checklist sentence that rotation was confirmed is not provider evidence.

Files that contained the exposed values:

- `repo-map/service-config.json`
- `repo-map/debug.sh`
- `repo-map/docker-compose.yml` in historical revisions. The current tracked compose file loads `./.env` and does not embed those values.
- `repo-map/server/docker-compose.yml`
- `repo-map/server/src/ml/quick-test.js`

Credential kinds seen in those files, without values: OpenAI project keys, GitHub personal or fine-grained tokens, a Hugging Face token, Stripe test-mode secret keys, and Stripe webhook secrets.

`repo-map/service-config.json` and `repo-map/debug.sh` are currently untracked and gitignored in that checkout, and copies may still exist on the operator disk. Do not commit them.

The exposed commits are not ancestors of current `HEAD` in that checkout. They remain reachable from leftover local refs, including `refs/original/*`, `refs/stash`, and local tags whose SHAs differ from the corresponding remote tags. Do not push `--mirror`, `--all` or `--tags` from that clone. History was not rewritten.

## Remote review on 2026-12-28

A fresh clone of the private canonical GitHub repository, including advertised pull-request heads and tags, produced **27** Gitleaks findings. None of those findings were in the five historical credential files above. The remaining findings match the fixture and documentation-placeholder classes.

A fresh clone of the private tainted archive, including advertised pull-request heads, still reached `repo-map/service-config.json` and `repo-map/debug.sh`. Gitleaks reported **6** findings in those two files. That archive remains private. Making it public would republish those historical values.

## Owner decisions

- Rotate or confirm rotation of every credential that appeared in the five historical files above. Do not treat a clean product snapshot as rotation.
- Keep leftover local refs and ignored secret dumps out of any public push.
- Keep the tainted archive private until it is deleted.
- Publish only this clean-history product tree. Do not make the unrelated private checkout public merely to ship this product.
