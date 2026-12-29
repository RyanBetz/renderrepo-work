import "./runtime.mjs";
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
const { actors, initialize, open } = await import("../dist/storage.js");
const { Service } = await import("../dist/service.js");

const root = fileURLToPath(new URL("..", import.meta.url));
const home = resolve(process.env.RR_HOME ?? resolve(root, ".local/live-workspace"));
const fixture = resolve(process.env.RR_LIVE_FIXTURE ?? resolve(root, ".local/live-fixture"));
if (!existsSync(resolve(root, "dist/main.js"))) {
  console.error("Build first: npm run build");
  process.exit(1);
}
if (!existsSync(resolve(home, "reviewer.key"))) {
  console.error("Live workspace missing. From repo-map/work run: RR_HOME=" + home + " npm run setup");
  process.exit(1);
}

function copyFixture() {
  mkdirSync(fixture, { recursive: true });
  for (const name of ["README.md", "stations.csv", "check.mjs"])
    cpSync(resolve(root, "examples/station-atlas", name), resolve(fixture, name));
}

initialize(home);
const db = open(home, true);
const service = new Service(db, actors(home), Number(process.env.RR_LEASE_SECONDS ?? 1800) * 1000, Date.now, home);
const token = readFileSync(resolve(home, "reviewer.key"), "utf8").trim();
const write = args => ({ key: randomUUID(), ...args });
const listed = service.request(token, "projects", { status: "open", limit: 30 });
if (listed.status !== 200) throw Error(listed.error.message);
const existing = listed.data.items.find(item => item.title === "Station atlas live");
if (existing) {
  const tasks = service.request(token, "tasks", { projectId: existing.id, limit: 30 });
  if (tasks.status !== 200) throw Error(tasks.error.message);
  const states = Object.fromEntries(tasks.data.items.map(item => [item.title, item.status]));
  db.close();
  if (states["Verify station names"] !== "ready") {
    console.error("Station atlas live is not at the start of the handoff.");
    console.error("Stop live clients, remove " + home + " and " + fixture + ", then run setup and live:prepare again.");
    process.exit(1);
  }
  console.log(JSON.stringify({ projectId: existing.id, home, fixture, reused: true, tasks: states }));
  process.exit(0);
}

copyFixture();
const created = service.request(token, "project_create", write({
  title: "Station atlas live",
  description: "Correct the copied station fixture, then publish the map.",
  priority: 1
}));
if (created.status !== 200) throw Error(created.error.message);
const projectId = created.data.id;
const briefs = [
  ["Verify station names", "Edit " + fixture + "/stations.csv so names match " + fixture + "/README.md. Run node check.mjs in that directory. Record evidence, then submit. This task has no prerequisites.", 1],
  ["Publish the map", "Publish " + fixture + " only after Verify station names is approved.", 1],
  ["Draft legend", "Write a short legend into " + fixture + "/LEGEND.md. This task has no prerequisites.", 2]
];
const tasks = briefs.map(([title, description, priority]) => {
  const task = service.request(token, "task_create", write({ projectId, title, description, priority }));
  if (task.status !== 200) throw Error(task.error.message);
  return task.data;
});
const publish = tasks.find(task => task.title === "Publish the map");
const verify = tasks.find(task => task.title === "Verify station names");
const dep = service.request(token, "dependency", write({ taskId: publish.id, version: publish.version, requires: verify.id }));
if (dep.status !== 200) throw Error(dep.error.message);
db.close();
console.log(JSON.stringify({
  projectId,
  home,
  fixture,
  reused: false,
  tasks: { "Verify station names": "ready", "Publish the map": "blocked", "Draft legend": "ready" }
}));
