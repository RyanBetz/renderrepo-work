import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initialize, open, actors } from "../dist/storage.js";
import { Service } from "../dist/service.js";

const LEASE_MS = 60_000;

test("diamond dependencies stay blocked until both branches are approved", () => {
  const home = mkdtempSync(join(tmpdir(), "diamond-deps-"));
  let now = 1_700_000_000_000;
  let db;
  let service;
  const boot = () => {
    db = open(home, true);
    service = new Service(db, actors(home), LEASE_MS, () => now, home);
  };
  try {
    initialize(home);
    boot();
    const reviewer = readFileSync(join(home, "reviewer.key"), "utf8").trim();
    const worker = readFileSync(join(home, "worker.key"), "utf8").trim();
    const key = () => randomUUID();
    const ok = (token, action, args) => {
      const res = service.request(token, action, args);
      assert.equal(res.status, 200, JSON.stringify(res));
      return res.data;
    };
    const counts = (projectId) => ok(reviewer, "project", { projectId }).counts;
    const ids = (projectId, status) =>
      ok(reviewer, "tasks", { projectId, status }).items.map((t) => t.id).sort();
    const task = (taskId) => ok(reviewer, "task", { taskId });
    const addDep = (taskId, requires) => {
      const current = task(taskId);
      return ok(reviewer, "dependency", { key: key(), taskId, version: current.version, requires });
    };
    const claim = (taskId) => {
      const current = task(taskId);
      return ok(worker, "claim", { key: key(), taskId, version: current.version });
    };
    const submit = (claimed, result) =>
      ok(worker, "submit", {
        key: key(),
        taskId: claimed.id,
        version: claimed.version,
        claimId: claimed.claimId,
        result
      });
    const approve = (taskId) => {
      const current = task(taskId);
      return ok(reviewer, "approve", { key: key(), taskId, version: current.version });
    };
    const finish = (taskId, result) => approve(submit(claim(taskId), result).id);

    const project = ok(reviewer, "project_create", {
      key: key(),
      title: "diamond",
      description: "independent diamond",
      priority: 2
    });
    const projectId = project.id;
    const make = (title) =>
      ok(reviewer, "task_create", {
        key: key(),
        projectId,
        title,
        description: title + " work",
        priority: 3
      });
    const root = make("root");
    const left = make("left");
    const right = make("right");
    const final = make("final");
    addDep(left.id, root.id);
    addDep(right.id, root.id);
    addDep(final.id, left.id);
    addDep(final.id, right.id);

    assert.equal(task(root.id).status, "ready");
    assert.equal(task(left.id).status, "blocked");
    assert.equal(task(right.id).status, "blocked");
    assert.equal(task(final.id).status, "blocked");
    assert.deepEqual(task(final.id).requires.slice().sort(), [left.id, right.id].sort());
    assert.deepEqual(ids(projectId, "ready"), [root.id]);
    assert.deepEqual(counts(projectId), { ready: 1, blocked: 3, active: 0, review: 0, done: 0 });

    const blockedClaim = service.request(worker, "claim", {
      key: key(),
      taskId: final.id,
      version: task(final.id).version
    });
    assert.equal(blockedClaim.status, 409);
    assert.equal(blockedClaim.error.code, "transition");

    finish(root.id, "root done");
    assert.equal(task(left.id).status, "ready");
    assert.equal(task(right.id).status, "ready");
    assert.equal(task(final.id).status, "blocked");
    assert.deepEqual(ids(projectId, "ready").sort(), [left.id, right.id].sort());
    assert.deepEqual(counts(projectId), { ready: 2, blocked: 1, active: 0, review: 0, done: 1 });

    finish(left.id, "left done");
    assert.equal(task(right.id).status, "ready");
    assert.equal(task(final.id).status, "blocked");
    assert.deepEqual(ids(projectId, "ready"), [right.id]);
    assert.deepEqual(counts(projectId), { ready: 1, blocked: 1, active: 0, review: 0, done: 2 });

    const firstRight = submit(claim(right.id), "right first");
    assert.equal(firstRight.status, "review");
    const rejected = ok(reviewer, "reject", {
      key: key(),
      taskId: right.id,
      version: firstRight.version,
      reason: "needs another pass"
    });
    assert.equal(rejected.status, "ready");
    assert.equal(task(final.id).status, "blocked");
    assert.deepEqual(ids(projectId, "ready"), [right.id]);
    assert.deepEqual(counts(projectId), { ready: 1, blocked: 1, active: 0, review: 0, done: 2 });

    const resubmitted = submit(claim(right.id), "right second");
    assert.equal(resubmitted.status, "review");
    assert.equal(task(final.id).status, "blocked");
    assert.deepEqual(ids(projectId, "ready"), []);
    assert.deepEqual(counts(projectId), { ready: 0, blocked: 1, active: 0, review: 1, done: 2 });

    db.close();
    db = undefined;
    now += 5_000;
    boot();
    assert.equal(task(final.id).status, "blocked");
    assert.equal(task(right.id).status, "review");
    assert.deepEqual(ids(projectId, "ready"), []);
    assert.deepEqual(counts(projectId), { ready: 0, blocked: 1, active: 0, review: 1, done: 2 });
    const stillBlocked = service.request(worker, "claim", {
      key: key(),
      taskId: final.id,
      version: task(final.id).version
    });
    assert.equal(stillBlocked.status, 409);
    assert.equal(stillBlocked.error.code, "transition");

    approve(right.id);
    assert.equal(task(final.id).status, "ready");
    assert.deepEqual(ids(projectId, "ready"), [final.id]);
    assert.deepEqual(counts(projectId), { ready: 1, blocked: 0, active: 0, review: 0, done: 3 });

    db.close();
    db = undefined;
    boot();
    assert.equal(task(final.id).status, "ready");
    assert.equal(task(right.id).status, "done");
    assert.deepEqual(ids(projectId, "ready"), [final.id]);
    assert.deepEqual(counts(projectId), { ready: 1, blocked: 0, active: 0, review: 0, done: 3 });
  } finally {
    if (db) db.close();
    rmSync(home, { recursive: true, force: true });
  }
});
