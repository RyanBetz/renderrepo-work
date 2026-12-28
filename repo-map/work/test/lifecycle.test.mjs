import test from "node:test";
import assert from "node:assert/strict";
import { fixture, write, target, lease, record } from "./fixture.mjs";

test("lease expires exactly at deadline and old holder is fenced even after same-actor reclaim", t => {
  const f = fixture(t);
  const task = f.task("Map");
  const first = f.worker("claim", target(task));
  const read = () => f.read("task", { taskId: task.id });
  f.advance(999);
  assert.equal(read().status, "active");
  f.advance(1);
  assert.equal(read().status, "ready");
  assert.equal(read().owner, null);
  assert.equal(read().claimId, null);
  assert.equal(f.read("tasks", { projectId: f.project.id, owner: "worker" }).items.length, 0);
  assert.equal(f.call("worker", "release", write(lease(first))).error.code, "stale_claim");
  const second = f.worker("claim", target(read()));
  assert.notEqual(second.claimId, first.claimId);
  for (const [action, fields] of [["submit", { result: "old" }], ["note", { kind: "progress", text: "old" }], ["release", {}]]) {
    const response = f.call("worker", action, write({ ...lease(first), version: second.version, ...fields }));
    assert.equal(response.error.code, "stale_claim");
    assert.equal(f.call("peer", action, write({ ...lease(second), ...fields })).status, 403);
  }
  const released = f.worker("release", lease(second));
  assert.equal(released.status, "ready");
  assert.equal(released.owner, null);
  assert.equal(f.call("worker", "submit", write({ ...lease(second), result: "late" })).error.code, "stale_version");
});

test("transitive cycles and foreign edges fail, all prerequisites must reach done", t => {
  const f = fixture(t);
  const dep = (task, other, remove = false) => f.reviewer("dependency", { ...target(task), requires: other.id, remove });
  const fail = (task, other) => f.call("reviewer", "dependency", write({ ...target(task), requires: other.id })).error.code;
  const a = f.task("A");
  const b = dep(f.task("B"), a);
  const c = dep(dep(f.task("C"), b), a);
  assert.equal(fail(a, c), "cycle");
  assert.equal(fail(a, a), "cycle");
  assert.equal(fail(c, b), "duplicate");
  const other = f.reviewer("project_create", record("Elsewhere"));
  assert.equal(fail(a, f.task("Foreign", other.id)), "not_found");
  assert.equal(f.call("worker", "claim", write(target(c))).error.code, "transition");
  const pending = task => f.worker("submit", { ...lease(f.worker("claim",target(task))), result: "verified" });
  const approve = task => f.reviewer("approve", target(task));
  const state = task => f.read("task", { taskId: task.id }).status;
  const submitted = pending(a);
  assert.equal(state(b), "blocked");
  const done = approve(submitted);
  assert.equal(state(b), "ready");
  assert.equal(state(c), "blocked");
  assert.equal(f.call("reviewer", "reject", write({ ...target(done), reason: "late" })).error.code, "transition");
  approve(pending(b));
  assert.equal(state(c), "ready");
  approve(pending(c));
  assert.equal(f.read("project", { projectId: f.project.id }).status, "completed");
  const d = f.task("D");
  const e = dep(f.task("E"), d);
  assert.equal(dep(e, d, true).status, "ready");
  assert.equal(f.read("project", { projectId: f.project.id }).status, "open");
});

test("only the holder can renew, retries do not extend twice, expiry stays final", t => {
  const f = fixture(t);
  const task = f.worker("claim", target(f.task("Survey")));
  f.advance(700);
  const request = write(lease(task));
  assert.equal(f.call("peer","renew",request).status,403);
  const extended = f.call("worker","renew",request).data;
  assert.equal(extended.expiresAt,task.expiresAt+700);
  assert.equal(extended.claimId,task.claimId);
  assert.equal(extended.version,task.version+1);
  f.advance(500);
  assert.deepEqual(f.call("worker","renew",request).data,extended);
  assert.equal(f.read("task",{taskId:task.id}).status,"active");
  f.advance(500);
  assert.equal(f.call("worker","renew",write(lease(extended))).error.code,"stale_claim");
});
