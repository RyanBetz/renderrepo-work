# Payoff demo

This scenario uses actual files in an isolated example repository and the real product interfaces.

## Deterministic path

`npm run payoff` is **simulated execution through real product interfaces**. It does not call a model. It is the path for visitors without a model account.

```sh
npm run build
npm run payoff
```

The script:

1. Creates a disposable Git repository with a wrong `sku-200` label.
2. Imports a two-task batch bound to that repository.
3. Lets session A claim the first task, record partial progress and a decision, then release.
4. Lets session B retrieve the handoff and continue without a new human briefing.
5. Rejects a competing claim while B still owns the task.
6. Submits a real file change and reported check evidence.
7. Records a reviewer revision request.
8. Lets B read the rejection from the handoff, commit, and submit again.
9. Approves the revision and unlocks the dependent publish task.

The script prints `SIMULATED EXECUTION` and a PASS line. It is not live agent work.

## Live path

Use a logged-in `agent` CLI. See [the live workflow](LIVE.md). A live run must claim, edit files, submit and survive a fresh session. Do not treat the deterministic script as a live agent demonstration.

## Measurements

The 0.3 baseline in [AUDIT.md](AUDIT.md) counted 14 human actions on a disposable repository and found no stored repository, no batch import, no handoff and no structured review.

After 0.4, a fresh disposable-repository path was exercised as: create the repository, `npm run setup`, `npm run bring`, `npm run client-setup -- worker`, `agent mcp enable`, then live sessions. Session B and session C were told to call `handoff` and not to ask the human to repeat the acceptance value or the rejection reason. Both continued from recorded context. Review then required opening the task and reading the packet: what changed, reported versus verified evidence, remaining uncertainty, and what approval unlocks.

These are observed software steps, not a timed user study and not human user research. No time-savings claim is made.
