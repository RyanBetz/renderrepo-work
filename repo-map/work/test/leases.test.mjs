import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initialize, open, actors } from "../dist/storage.js";
import { Service } from "../dist/service.js";

const LEASE_MS = 60_000;

function key() {
  return randomUUID();
}

function ok(result) {
  assert.equal(result.status, 200);
  return result.data;
}

function fail(result, status, code) {
  assert.equal(result.status, status);
  assert.equal(result.error.code, code);
}

test("replay after lease turnover and restart does not restore ownership", () => {
  const home = mkdtempSync(join(tmpdir(), "leases-replay-"));
  let db;
  try {
    initialize(home);
    const reviewer = readFileSync(join(home, "reviewer.key"), "utf8").trim();
    const worker = readFileSync(join(home, "worker.key"), "utf8").trim();
    const peer = readFileSync(join(home, "peer.key"), "utf8").trim();
    let now = 1_700_000_000_000;
    const clock = () => now;
    db = open(home, true);
    let svc = new Service(db, actors(home), LEASE_MS, clock, home);

    const project = ok(svc.request(reviewer, "project_create", {
      key: key(), title: "Queue", description: "Lease turnover", priority: 2,
    }));
    const created = ok(svc.request(reviewer, "task_create", {
      key: key(), projectId: project.id, title: "Hand off", description: "Claim once", priority: 1,
    }));

    const claimArgs = { key: key(), taskId: created.id, version: created.version };
    const claimed = ok(svc.request(worker, "claim", claimArgs));
    assert.equal(claimed.owner, "worker");
    assert.equal(claimed.status, "active");

    const noteArgs = {
      key: key(),
      taskId: created.id,
      version: claimed.version,
      claimId: claimed.claimId,
      kind: "progress",
      text: "started work",
    };
    const noted = ok(svc.request(worker, "note", noteArgs));
    assert.equal(noted.version, claimed.version + 1);

    now = Number(claimed.expiresAt);
    const expired = ok(svc.request(worker, "task", { taskId: created.id }));
    assert.equal(expired.status, "ready");
    assert.equal(expired.owner, null);
    assert.equal(expired.claimId, null);
    assert.equal(expired.version, noted.version);

    const reclaimed = ok(svc.request(peer, "claim", {
      key: key(), taskId: created.id, version: expired.version,
    }));
    assert.equal(reclaimed.owner, "peer");
    assert.equal(reclaimed.status, "active");
    assert.notEqual(reclaimed.claimId, claimed.claimId);

    const beforeReplay = ok(svc.request(reviewer, "activity", {
      projectId: project.id, taskId: created.id, limit: 100,
    }));
    assert.equal(beforeReplay.items.length, 4);
    assert.deepEqual(beforeReplay.items.map((event) => event.action), [
      "task_create", "claim", "note", "claim",
    ]);
    assert.deepEqual(beforeReplay.items.map((event) => event.actor), [
      "reviewer", "worker", "worker", "peer",
    ]);
    assert.equal(beforeReplay.items[2].details.kind, "progress");
    assert.equal(beforeReplay.items[2].details.text, "started work");
    assert.equal(beforeReplay.items[1].details.expiresAt, claimed.expiresAt);
    assert.equal(beforeReplay.items[3].details.expiresAt, reclaimed.expiresAt);

    db.close();
    db = undefined;
    db = open(home, true);
    svc = new Service(db, actors(home), LEASE_MS, clock, home);

    const replayedClaim = ok(svc.request(worker, "claim", claimArgs));
    assert.deepEqual(replayedClaim, claimed);
    const replayedNote = ok(svc.request(worker, "note", noteArgs));
    assert.deepEqual(replayedNote, noted);

    const current = ok(svc.request(peer, "task", { taskId: created.id }));
    assert.equal(current.status, "active");
    assert.equal(current.owner, "peer");
    assert.equal(current.claimId, reclaimed.claimId);
    assert.equal(current.version, reclaimed.version);
    assert.notEqual(current.claimId, replayedClaim.claimId);
    assert.notEqual(current.claimId, replayedNote.claimId);

    const afterReplay = ok(svc.request(reviewer, "activity", {
      projectId: project.id, taskId: created.id, limit: 100,
    }));
    assert.equal(afterReplay.items.length, 4);
    assert.deepEqual(afterReplay.items, beforeReplay.items);

    fail(svc.request(worker, "renew", {
      key: key(),
      taskId: created.id,
      version: current.version,
      claimId: claimed.claimId,
    }), 409, "stale_claim");
    fail(svc.request(worker, "submit", {
      key: key(),
      taskId: created.id,
      version: current.version,
      claimId: claimed.claimId,
      result: "worker steal",
    }), 409, "stale_claim");

    const stillHeld = ok(svc.request(peer, "task", { taskId: created.id }));
    assert.equal(stillHeld.owner, "peer");
    assert.equal(stillHeld.claimId, reclaimed.claimId);
    assert.equal(stillHeld.version, current.version);
    assert.equal(stillHeld.status, "active");

    const afterDenied = ok(svc.request(reviewer, "activity", {
      projectId: project.id, taskId: created.id, limit: 100,
    }));
    assert.deepEqual(afterDenied.items, beforeReplay.items);

    const submitted = ok(svc.request(peer, "submit", {
      key: key(),
      taskId: created.id,
      version: stillHeld.version,
      claimId: reclaimed.claimId,
      result: "peer finished",
    }));
    assert.equal(submitted.status, "review");
    assert.equal(submitted.owner, "peer");
    assert.equal(submitted.result, "peer finished");
    assert.equal(submitted.claimId, null);
  } finally {
    if (db) db.close();
    rmSync(home, { recursive: true, force: true });
  }
});
