import test from "node:test";
import assert from "node:assert/strict";
import { fixture, write, target, lease, record, ok } from "./fixture.mjs";

test("actor-scoped retry survives restart, stale updates do not change the timeline", t => {
  const f = fixture(t);
  const projectId = f.project.id;
  const create = write({ projectId, ...record("Label") });
  const original = ok(f.call("reviewer", "task_create", create));
  const claim = f.worker("claim", target(original));
  const note = write({ ...lease(claim), kind: "evidence", reference: "memory:evidence:demo", text: "sign checked" });
  const updated = ok(f.call("worker", "note", note));
  f.reopen();
  assert.deepEqual(ok(f.call("reviewer", "task_create", create)), original);
  assert.deepEqual(ok(f.call("worker", "note", note)), updated);
  assert.equal(f.call("worker", "note", { ...note, text: "different" }).error.code, "key_reused");
  assert.equal(f.call("peer", "note", note).error.code, "stale_version");
  assert.equal(f.call("worker", "note", write({ ...lease(claim), kind:"progress",text:"late" })).error.code, "stale_version");
  assert.equal(f.read("tasks", { projectId }).items.length, 1);
  const history = f.read("activity", { projectId, taskId: original.id });
  assert.deepEqual(history.items.map(e => [e.action, e.actor]), [["task_create","reviewer"],["claim","worker"],["note","worker"]]);
  assert.equal(history.items[2].details.reference, note.reference);
});

test("stable cursors, priorities, state, actor and project filters", t => {
  const f = fixture(t);
  const projectId = f.project.id;
  const a = f.task("A");
  const b = f.task("B");
  const page = f.read("tasks", { projectId, limit:1 });
  f.worker("claim", target(a));
  const c = f.reviewer("task_create", { ...record("High"), priority:1, projectId });
  assert.deepEqual(page.items.map(x=>x.id), [a.id]);
  const rest = f.read("tasks", { projectId, after:page.next });
  assert.deepEqual(rest.items.map(x=>x.id), [b.id,c.id]);
  assert.equal(rest.next,null);
  assert.deepEqual(f.read("tasks", { projectId, status:"ready",priority:1 }).items.map(x=>x.id),[c.id]);
  assert.deepEqual(f.read("tasks", { projectId, owner:"worker" }).items.map(x=>x.id), [a.id]);
  assert.equal(f.read("projects",{status:"completed"}).items.length,0);
  const first = f.read("activity", { projectId,limit:2 });
  const second = f.read("activity", { projectId,after:first.next });
  assert.equal(second.items.length,3);
  assert.equal(second.items[0].action,"task_create");
});
