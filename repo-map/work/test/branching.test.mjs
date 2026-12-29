import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { actors, initialize, open } from "../dist/storage.js";
import { Service } from "../dist/service.js";

const root = new URL("..", import.meta.url);

function run(args, home) {
  const result = spawnSync(process.execPath, args, {
    cwd: new URL(".", root),
    env: { ...process.env, RR_HOME: home },
    encoding: "utf8"
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout;
}

function serviceFor(home) {
  const db = open(home, true);
  const service = new Service(db, actors(home), 1800_000, Date.now, home);
  const token = name => readFileSync(join(home, name + ".key"), "utf8").trim();
  const ok = (actor, action, args) => {
    const reply = service.request(token(actor), action, args);
    assert.equal(reply.status, 200, JSON.stringify(reply));
    return reply.data;
  };
  return { db, ok, token };
}

test("seeded Station atlas starts with two ready tasks and a join dependency", () => {
  const home = mkdtempSync(join(tmpdir(), "rr-seed-branch-"));
  try {
    run(["scripts/run.mjs", "init"], home);
    run(["scripts/run.mjs", "migrate"], home);
    const seeded = JSON.parse(run(["scripts/workspace.mjs", "seed"], home).trim().split("\n").at(-1));
    assert.equal(seeded.reused, undefined);
    const { db, ok } = serviceFor(home);
    try {
      const tasks = ok("reviewer", "tasks", { projectId: seeded.projectId, limit: 30 }).items;
      const byTitle = Object.fromEntries(tasks.map(item => [item.title, item]));
      const verify = ok("reviewer", "task", { taskId: byTitle["Verify station names"].id });
      const legend = ok("reviewer", "task", { taskId: byTitle["Draft legend"].id });
      const publish = ok("reviewer", "task", { taskId: byTitle["Publish the map"].id });
      assert.equal(verify.status, "ready");
      assert.equal(legend.status, "ready");
      assert.equal(publish.status, "blocked");
      assert.deepEqual(publish.requires.slice().sort(), [verify.id, legend.id].sort());
      const ready = ok("reviewer", "tasks", { projectId: seeded.projectId, status: "ready" }).items.map(item => item.title).sort();
      assert.deepEqual(ready, ["Draft legend", "Verify station names"]);
    } finally { db.close(); }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("seed upgrades a queued Station atlas so publish depends on both ready tasks", () => {
  const home = mkdtempSync(join(tmpdir(), "rr-seed-upgrade-"));
  try {
    initialize(home);
    const db = open(home, true);
    const service = new Service(db, actors(home), 1800_000, Date.now, home);
    const reviewer = readFileSync(join(home, "reviewer.key"), "utf8").trim();
    const write = args => ({ key: randomUUID(), ...args });
    const created = service.request(reviewer, "project_create", write({
      title: "Station atlas", description: "old sequential seed", priority: 1
    }));
    assert.equal(created.status, 200);
    const titles = ["Verify station names", "Publish the map", "Draft legend"];
    const tasks = titles.map(title => {
      const task = service.request(reviewer, "task_create", write({
        projectId: created.data.id, title, description: title, priority: 2
      }));
      assert.equal(task.status, 200);
      return task.data;
    });
    const dep = service.request(reviewer, "dependency", write({
      taskId: tasks[1].id, version: tasks[1].version, requires: tasks[0].id
    }));
    assert.equal(dep.status, 200);
    db.close();

    const seeded = JSON.parse(run(["scripts/workspace.mjs", "seed"], home).trim().split("\n").at(-1));
    assert.equal(seeded.reused, true);
    assert.equal(seeded.upgraded, true);
    const opened = serviceFor(home);
    try {
      const publish = opened.ok("reviewer", "task", { taskId: tasks[1].id });
      assert.equal(publish.status, "blocked");
      assert.deepEqual(publish.requires.slice().sort(), [tasks[0].id, tasks[2].id].sort());
    } finally { opened.db.close(); }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("independent tasks can be owned together and a join stays blocked after one approval", () => {
  const home = mkdtempSync(join(tmpdir(), "rr-branch-flow-"));
  try {
    run(["scripts/run.mjs", "init"], home);
    run(["scripts/run.mjs", "migrate"], home);
    const seeded = JSON.parse(run(["scripts/workspace.mjs", "seed"], home).trim().split("\n").at(-1));
    const { db, ok, token } = serviceFor(home);
    try {
      const listed = ok("reviewer", "tasks", { projectId: seeded.projectId, limit: 30 }).items;
      const byTitle = Object.fromEntries(listed.map(item => [item.title, item]));
      let verify = ok("reviewer", "task", { taskId: byTitle["Verify station names"].id });
      let legend = ok("reviewer", "task", { taskId: byTitle["Draft legend"].id });
      let publish = ok("reviewer", "task", { taskId: byTitle["Publish the map"].id });
      const verifyObserved = { taskId: verify.id, version: verify.version };
      verify = ok("worker", "claim", { key: randomUUID(), ...verifyObserved });
      legend = ok("peer", "claim", { key: randomUUID(), taskId: legend.id, version: legend.version });
      assert.equal(verify.owner, "worker");
      assert.equal(legend.owner, "peer");
      assert.equal(verify.status, "active");
      assert.equal(legend.status, "active");
      const competing = open(home, true);
      try {
        const again = new Service(competing, actors(home), 1800_000, Date.now, home);
        const rejected = again.request(token("peer"), "claim", { key: randomUUID(), ...verifyObserved });
        assert.equal(rejected.status, 409);
      } finally { competing.close(); }
      verify = ok("worker", "submit", {
        key: randomUUID(), taskId: verify.id, version: verify.version, claimId: verify.claimId, result: "names checked"
      });
      verify = ok("reviewer", "approve", { key: randomUUID(), taskId: verify.id, version: verify.version });
      publish = ok("reviewer", "task", { taskId: publish.id });
      legend = ok("reviewer", "task", { taskId: legend.id });
      assert.equal(verify.status, "done");
      assert.equal(legend.status, "active");
      assert.equal(publish.status, "blocked");
      legend = ok("peer", "submit", {
        key: randomUUID(), taskId: legend.id, version: legend.version, claimId: legend.claimId, result: "legend drafted"
      });
      legend = ok("reviewer", "approve", { key: randomUUID(), taskId: legend.id, version: legend.version });
      publish = ok("reviewer", "task", { taskId: publish.id });
      assert.equal(legend.status, "done");
      assert.equal(publish.status, "ready");
    } finally { db.close(); }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("default demo uses isolated data and does not reset the user workspace", () => {
  const userHome = join(new URL(".", root).pathname, ".local/workspace");
  const markerDir = mkdtempSync(join(tmpdir(), "rr-user-marker-"));
  const existed = existsSync(userHome);
  const before = existed ? readFileSync(join(userHome, "reviewer.key"), "utf8") : null;
  try {
    mkdirSync(markerDir, { recursive: true });
    writeFileSync(join(markerDir, "keep.txt"), "user-data");
    const demo = spawnSync(process.execPath, ["test/demo.mjs"], {
      cwd: new URL(".", root),
      env: { ...process.env, RR_HOME: "" },
      encoding: "utf8"
    });
    assert.equal(demo.status, 0, demo.stderr || demo.stdout);
    assert.match(demo.stdout, /Two independent tasks are ready/);
    assert.match(demo.stdout, /Two worker identities claim different tasks/);
    assert.match(demo.stdout, /competing claim on an already-owned task fails/);
    assert.match(demo.stdout, /depends on both initial tasks/);
    assert.match(demo.stdout, /Approving only one prerequisite leaves the dependent task blocked/);
    assert.match(demo.stdout, /Approving both makes the dependent task ready/);
    assert.match(demo.stdout, /left \.local\/workspace unchanged/);
    assert.equal(readFileSync(join(markerDir, "keep.txt"), "utf8"), "user-data");
    if (existed) assert.equal(readFileSync(join(userHome, "reviewer.key"), "utf8"), before);
    else assert.equal(existsSync(userHome), false);
    const demoHome = join(new URL(".", root).pathname, ".local/demo-workspace");
    assert.equal(existsSync(join(demoHome, "reviewer.key")), true);
  } finally {
    rmSync(markerDir, { recursive: true, force: true });
  }
});
