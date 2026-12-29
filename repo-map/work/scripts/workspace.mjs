import "./runtime.mjs";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
const { actors, initialize, open } = await import("../dist/storage.js");
const { Service } = await import("../dist/service.js");

process.umask(0o077);
const home = resolve(process.env.RR_HOME ?? ".local/workspace");
const [command, first, second] = process.argv.slice(2);
const atlasTasks = ["Verify station names", "Publish the map", "Draft legend"];

function protectDb() {
  const db = resolve(home, "work.sqlite");
  if (existsSync(db)) chmodSync(db, 0o600);
}

function copyTree(from, to) {
  if (!existsSync(from) || !statSync(from).isDirectory()) throw Error("Source workspace is missing");
  if (existsSync(to)) throw Error("Destination already exists");
  mkdirSync(resolve(to, ".."), { recursive: true });
  cpSync(from, to, { recursive: true });
}

if (command === "backup") {
  const dest = resolve(first ?? "");
  if (!first) throw Error("Usage: npm run backup -- /absolute/empty/destination");
  copyTree(home, dest);
  console.log(JSON.stringify({ backup: dest, source: home }));
} else if (command === "restore") {
  if (!first || !second) throw Error("Usage: npm run restore -- /absolute/backup /absolute/new-home");
  copyTree(resolve(first), resolve(second));
  const db = open(resolve(second), true);
  db.close();
  console.log(JSON.stringify({ restored: resolve(second), from: resolve(first) }));
} else if (command === "seed") {
  initialize(home);
  const db = open(home, true);
  try {
    const service = new Service(db, actors(home), Number(process.env.RR_LEASE_SECONDS ?? 1800) * 1000, Date.now, home);
    const token = readFileSync(resolve(home, "reviewer.key"), "utf8").trim();
    const write = args => ({ key: randomUUID(), ...args });
    const listed = service.request(token, "projects", { status: "open", limit: 30 });
    if (listed.status !== 200) throw Error(listed.error.message);
    const existing = listed.data.items.find(item => item.title === "Station atlas");
    if (existing) {
      const tasks = service.request(token, "tasks", { projectId: existing.id, limit: 30 });
      if (tasks.status !== 200) throw Error(tasks.error.message);
      const byTitle = Object.fromEntries(tasks.data.items.map(item => [item.title, item]));
      if (!atlasTasks.every(title => byTitle[title]))
        throw Error("Station atlas exists but is incomplete. Reset with: npm run demo:reset && npm run setup && npm run seed");
      let publish = service.request(token, "task", { taskId: byTitle["Publish the map"].id });
      if (publish.status !== 200) throw Error(publish.error.message);
      const legend = byTitle["Draft legend"];
      const verify = byTitle["Verify station names"];
      let upgraded = false;
      const queued = status => status === "ready" || status === "blocked";
      for (const required of [verify, legend]) {
        if (queued(publish.data.status) && !publish.data.requires.includes(required.id)) {
          publish = service.request(token, "dependency", write({
            taskId: publish.data.id, version: publish.data.version, requires: required.id
          }));
          if (publish.status !== 200) throw Error(publish.error.message);
          upgraded = true;
        }
      }
      console.log(JSON.stringify({ projectId: existing.id, reused: true, upgraded }));
    } else {
      const created = service.request(token, "project_create", write({
        title: "Station atlas",
        description: "Verify station names and draft the legend independently, then publish the map after both are approved.",
        priority: 1,
        reference: "memory:project:atlas"
      }));
      if (created.status !== 200) throw Error(created.error.message);
      const projectId = created.data.id;
      const briefs = [
        ["Verify station names", "Compare examples/station-atlas/stations.csv with the expected names in examples/station-atlas/README.md. Record evidence, then submit the corrected names. This task has no prerequisites."],
        ["Publish the map", "Publish the atlas only after both Verify station names and Draft legend are approved."],
        ["Draft legend", "Draft a short legend for the atlas. This task has no prerequisites and can proceed beside Verify station names."]
      ];
      const tasks = briefs.map(([title, description], index) => {
        const task = service.request(token, "task_create", write({
          projectId, title, description, priority: index === 0 ? 1 : 2
        }));
        if (task.status !== 200) throw Error(task.error.message);
        return task.data;
      });
      const first = service.request(token, "dependency", write({
        taskId: tasks[1].id, version: tasks[1].version, requires: tasks[0].id
      }));
      if (first.status !== 200) throw Error(first.error.message);
      const second = service.request(token, "dependency", write({
        taskId: tasks[1].id, version: first.data.version, requires: tasks[2].id
      }));
      if (second.status !== 200) throw Error(second.error.message);
      console.log(JSON.stringify({ projectId, tasks: tasks.map(task => task.id) }));
    }
    protectDb();
  } finally { db.close(); }
} else if (command === "reset") {
  if (!home.includes("/.local/") && process.env.RR_ALLOW_RESET !== "1")
    throw Error("Refusing to reset a workspace outside .local unless RR_ALLOW_RESET=1");
  rmSync(home, { recursive: true, force: true });
  initialize(home);
  const db = open(home, true);
  db.close();
  protectDb();
  console.log(JSON.stringify({ reset: home }));
} else {
  throw Error("Usage: node scripts/workspace.mjs backup|restore|seed|reset");
}
