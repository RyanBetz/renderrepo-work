import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actors, initialize, open } from "../dist/storage.js";
import { Service } from "../dist/service.js";

export const write = args => ({ key: randomUUID(), ...args });
export const target = task => ({ taskId: task.id, version: task.version });
export const lease = task => ({ ...target(task), claimId: task.claimId });
export const record = title => ({ title, description: "Demo for " + title, priority: 2 });
export function ok(response) {
  assert.equal(response.status, 200, response.error?.code);
  return response.data;
}

export function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "rr-test-"));
  initialize(home);
  let now = 1700000000000;
  let db, service;
  const reopen = () => {
    db?.close();
    db = open(home, true);
    service = new Service(db, actors(home), 1000, () => now, home);
  };
  t.after(() => { db?.close(); rmSync(home, { recursive: true, force: true }); });
  reopen();
  const token = actor => readFileSync(join(home, actor + ".key"), "utf8").trim();
  const call = (actor, action, args) => service.request(token(actor), action, args);
  const read = (action, args) => ok(call("worker", action, args));
  const reviewer = (action, args) => ok(call("reviewer", action, write(args)));
  const worker = (action, args) => ok(call("worker", action, write(args)));
  const project = reviewer("project_create", record("Survey"));
  const task = (title, projectId = project.id) => reviewer("task_create", { ...record(title), projectId });
  return { home, token, call, read, worker, reviewer, task, project, reopen,
    advance: ms => { now += ms; }, get service() { return service; } };
}
