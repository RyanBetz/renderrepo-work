import "./runtime.mjs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { ACCESS, bindRepository } from "../dist/git.js";
const { actors, initialize, open } = await import("../dist/storage.js");
const { Service } = await import("../dist/service.js");

const root = fileURLToPath(new URL("..", import.meta.url));
const home = resolve(process.env.RR_HOME ?? resolve(root, ".local/workspace"));
const repository = process.argv[2];
const file = process.argv[3];
if (!repository || !file) {
  console.error("Usage: npm run bring -- /absolute/repository /absolute/or/relative/import.json");
  process.exit(1);
}

initialize(home);
const db = open(home, true);
try {
  const bound = bindRepository(resolve(repository), home);
  const batch = JSON.parse(readFileSync(resolve(file), "utf8"));
  if (batch.repository && bindRepository(resolve(String(batch.repository)), home) !== bound)
    throw Error("Import file repository does not match the selected path");
  const service = new Service(db, actors(home), Number(process.env.RR_LEASE_SECONDS ?? 1800) * 1000, Date.now, home);
  const token = readFileSync(resolve(home, "reviewer.key"), "utf8").trim();
  const key = process.env.RR_IMPORT_KEY ?? randomUUID();
  const response = service.request(token, "project_import", {
    key,
    title: batch.title,
    description: batch.description,
    priority: batch.priority ?? 2,
    ...(batch.reference ? { reference: batch.reference } : {}),
    repository: bound,
    tasks: batch.tasks
  });
  if (response.status !== 200) {
    console.error(JSON.stringify(response));
    process.exit(1);
  }
  console.log(JSON.stringify({
    projectId: response.data.project.id,
    repository: bound,
    access: ACCESS,
    tasks: response.data.tasks.map(task => ({ id: task.id, title: task.title, status: task.status })),
    map: response.data.map,
    next: "Run npm run client-setup -- worker " + bound
  }, null, 2));
} finally {
  db.close();
}
