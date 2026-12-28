import test from "node:test";
import assert from "node:assert/strict";
import { fixture, record, ok } from "./fixture.mjs";

function collect(read, action, args) {
  const items = [];
  let after;
  for (;;) {
    const page = read(action, { ...args, ...(after === undefined ? {} : { after }) });
    items.push(...page.items);
    if (page.next == null) return items;
    after = page.next;
  }
}

function assertAscending(items) {
  for (let i = 1; i < items.length; i++)
    assert.ok(items[i].seq > items[i - 1].seq, "sequence " + items[i].seq + " follows " + items[i - 1].seq);
}

test("projects, tasks and activity honor limit 1, limit 100 and a cursor past the last seq", t => {
  const f = fixture(t);
  const extras = Array.from({ length: 100 }, (_, i) => f.reviewer("project_create", record("P" + i)));
  const projectId = f.project.id;
  const tasks = Array.from({ length: 101 }, (_, i) => f.task("T" + i, projectId));

  const projectLimit1 = f.read("projects", { limit: 1 });
  assert.equal(projectLimit1.items.length, 1);
  assert.equal(projectLimit1.items[0].id, f.project.id);
  assert.equal(typeof projectLimit1.next, "number");
  const projectLimit100 = f.read("projects", { limit: 100 });
  assert.equal(projectLimit100.items.length, 100);
  assert.equal(projectLimit100.next, projectLimit100.items[99].seq);
  const projectRest = f.read("projects", { after: projectLimit100.next, limit: 100 });
  assert.equal(projectRest.items.length, 1);
  assert.equal(projectRest.items[0].id, extras[99].id);
  assert.equal(projectRest.next, null);
  const allProjects = collect(f.read, "projects", { limit: 100 });
  assert.equal(allProjects.length, 101);
  assert.deepEqual(allProjects.map(p => p.id), [f.project.id, ...extras.map(p => p.id)]);
  assertAscending(allProjects);
  const pastProjects = f.read("projects", { after: allProjects.at(-1).seq });
  assert.deepEqual(pastProjects, { items: [], next: null });
  assert.deepEqual(f.read("projects", { after: allProjects.at(-1).seq + 50, limit: 1 }), { items: [], next: null });

  const taskLimit1 = f.read("tasks", { projectId, limit: 1 });
  assert.equal(taskLimit1.items.length, 1);
  assert.equal(taskLimit1.items[0].id, tasks[0].id);
  assert.equal(taskLimit1.next, tasks[0].seq);
  const taskLimit100 = f.read("tasks", { projectId, limit: 100 });
  assert.equal(taskLimit100.items.length, 100);
  assert.equal(taskLimit100.next, tasks[99].seq);
  const taskRest = f.read("tasks", { projectId, after: taskLimit100.next, limit: 100 });
  assert.equal(taskRest.items.length, 1);
  assert.equal(taskRest.items[0].id, tasks[100].id);
  assert.equal(taskRest.next, null);
  const allTasks = collect(f.read, "tasks", { projectId, limit: 1 });
  assert.equal(allTasks.length, 101);
  assert.deepEqual(allTasks.map(task => task.id), tasks.map(task => task.id));
  assertAscending(allTasks);
  assert.deepEqual(f.read("tasks", { projectId, after: allTasks.at(-1).seq }), { items: [], next: null });
  assert.deepEqual(f.read("tasks", { projectId, after: allTasks.at(-1).seq + 25, limit: 100 }), { items: [], next: null });
  const exact = f.read("tasks", { projectId: extras[0].id, limit: 100 });
  assert.equal(exact.items.length, 0);
  f.reviewer("task_create", { ...record("Only"), projectId: extras[0].id });
  for (let i = 0; i < 99; i++) f.reviewer("task_create", { ...record("E" + i), projectId: extras[0].id });
  const hundred = f.read("tasks", { projectId: extras[0].id, limit: 100 });
  assert.equal(hundred.items.length, 100);
  assert.equal(hundred.next, null);

  const activityLimit1 = f.read("activity", { projectId, limit: 1 });
  assert.equal(activityLimit1.items.length, 1);
  assert.equal(activityLimit1.items[0].action, "project_create");
  assert.equal(typeof activityLimit1.next, "number");
  const activityAll = collect(f.read, "activity", { projectId, limit: 100 });
  assert.equal(activityAll.length, 102);
  assert.equal(activityAll[0].action, "project_create");
  assert.deepEqual(activityAll.slice(1).map(e => e.taskId), tasks.map(task => task.id));
  assertAscending(activityAll);
  const activityLimit100 = f.read("activity", { projectId, limit: 100 });
  assert.equal(activityLimit100.items.length, 100);
  assert.equal(activityLimit100.next, activityAll[99].seq);
  const activityRest = f.read("activity", { projectId, after: activityLimit100.next, limit: 100 });
  assert.deepEqual(activityRest.items.map(e => e.seq), activityAll.slice(100).map(e => e.seq));
  assert.equal(activityRest.next, null);
  assert.deepEqual(f.read("activity", { projectId, after: activityAll.at(-1).seq, limit: 1 }), { items: [], next: null });
  assert.deepEqual(f.read("activity", { projectId, after: activityAll.at(-1).seq + 9 }), { items: [], next: null });
});

test("activity stays in ascending seq and the same order across every page size", t => {
  const f = fixture(t);
  const projectId = f.project.id;
  const created = [f.task("One"), f.task("Two"), f.task("Three")];
  f.reviewer("comment", { taskId: created[0].id, version: created[0].version, text: "note the route" });
  const claimed = f.worker("claim", { taskId: created[1].id, version: created[1].version });
  f.worker("note", { taskId: claimed.id, version: claimed.version, claimId: claimed.claimId, kind: "progress", text: "started" });
  f.worker("submit", {
    taskId: claimed.id,
    version: f.read("task", { taskId: claimed.id }).version,
    claimId: claimed.claimId,
    result: "ready"
  });

  const full = f.read("activity", { projectId, limit: 100 });
  assert.equal(full.next, null);
  assert.ok(full.items.length >= 7);
  assertAscending(full.items);
  assert.deepEqual(full.items.map(e => e.action), [
    "project_create", "task_create", "task_create", "task_create", "comment", "claim", "note", "submit"
  ]);

  for (const limit of [1, 2, 3, 100]) {
    const paged = collect(f.read, "activity", { projectId, limit });
    assert.deepEqual(paged.map(e => e.seq), full.items.map(e => e.seq));
    assert.deepEqual(paged, full.items);
    assertAscending(paged);
  }

  const taskOnly = collect(f.read, "activity", { projectId, taskId: created[1].id, limit: 1 });
  assert.deepEqual(taskOnly.map(e => e.action), ["task_create", "claim", "note", "submit"]);
  assertAscending(taskOnly);
  assert.deepEqual(f.read("activity", { projectId, taskId: created[1].id, after: taskOnly.at(-1).seq }), { items: [], next: null });
});
