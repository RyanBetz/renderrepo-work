import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { Fault } from "./contracts.js";

export const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const identity = z.strictObject({
  name: z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/),
  role: z.enum(["worker", "reviewer"]), hash: z.string().regex(/^[a-f0-9]{64}$/)
});
export type Actor = z.infer<typeof identity>;
export function actors(home: string) {
  const all = z.array(identity).nonempty().parse(JSON.parse(readFileSync(join(home, "actors.json"), "utf8")));
  if (new Set(all.map(a => a.name)).size !== all.length || new Set(all.map(a => a.hash)).size !== all.length ||
      !all.some(a => a.role === "worker") || !all.some(a => a.role === "reviewer"))
    throw Error("Expected distinct actors and both roles");
  return all;
}
export function initialize(home: string) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const file = join(home, "actors.json");
  if (existsSync(file)) { actors(home); return; }
  if (existsSync(join(home, "work.sqlite"))) throw Error("Restore original actors.json");
  const all = ["reviewer", "worker", "peer"].map(name => {
    const key = randomBytes(32).toString("hex");
    writeFileSync(join(home, name + ".key"), key + "\n", { flag: "wx", mode: 0o600 });
    return { name, role: name === "reviewer" ? "reviewer" : "worker", hash: digest(key) };
  });
  writeFileSync(file, JSON.stringify(all, null, 2), { flag: "wx", mode: 0o600 });
}

const appId = 1381128011;
const migrations = [`
CREATE TABLE projects (
  seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL,
  priority INTEGER NOT NULL, owner TEXT NOT NULL, reference TEXT, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
) STRICT;
CREATE TABLE tasks (
  seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, projectId TEXT NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL, description TEXT NOT NULL, priority INTEGER NOT NULL, createdBy TEXT NOT NULL,
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  phase TEXT NOT NULL DEFAULT 'ready' CHECK(phase IN ('ready','active','review','done')),
  owner TEXT, claimId TEXT, expiresAt INTEGER, result TEXT,
  CHECK ((phase='active') = (claimId IS NOT NULL AND expiresAt IS NOT NULL))
) STRICT;
CREATE INDEX project_tasks ON tasks(projectId,seq);
CREATE TABLE dependencies (
  taskId TEXT REFERENCES tasks(id), requires TEXT REFERENCES tasks(id),
  PRIMARY KEY(taskId,requires), CHECK(taskId<>requires)
) STRICT;
CREATE TABLE events (
  seq INTEGER PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), taskId TEXT REFERENCES tasks(id),
  actor TEXT NOT NULL, action TEXT NOT NULL, at INTEGER NOT NULL, details TEXT NOT NULL
) STRICT;
CREATE INDEX timeline ON events(projectId,seq);
CREATE TABLE requests (
  actor TEXT, key TEXT, fingerprint TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(actor,key)
) STRICT;
`, `
ALTER TABLE projects ADD COLUMN repository TEXT;
ALTER TABLE tasks ADD COLUMN acceptance TEXT;
ALTER TABLE tasks ADD COLUMN submission TEXT;
CREATE UNIQUE INDEX project_repository ON projects(repository) WHERE repository IS NOT NULL;
`];

export function transaction<T>(db: DatabaseSync, write: boolean, fn: () => T): T {
  db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function open(home: string, migrate = false) {
  const path = join(home, "work.sqlite");
  if (!migrate && !existsSync(path)) throw Error("Run migrate");
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout=4000; PRAGMA foreign_keys=ON");
    transaction(db, migrate, () => {
      const tag = db.prepare("PRAGMA application_id").get()!.application_id;
      const version = Number(db.prepare("PRAGMA user_version").get()!.user_version);
      const empty = !db.prepare("SELECT 1 FROM sqlite_master LIMIT 1").get();
      if (tag !== appId && !(migrate && tag === 0 && version === 0 && empty))
        throw Error("Foreign database");
      if (version < 0 || version > migrations.length || (!migrate && version !== migrations.length))
        throw Error("Incompatible database version");
      for (let i = version; i < migrations.length; i++) {
        db.exec(migrations[i]);
        db.exec(`PRAGMA application_id=${appId}; PRAGMA user_version=${i + 1}`);
      }
      db.prepare("SELECT 1 FROM tasks,projects,events,dependencies,requests LIMIT 0").all();
    });
    return db;
  } catch (e) { db.close(); throw e; }
}

export function authenticate(all: Actor[], key: unknown) {
  const hash = typeof key === "string" ? digest(key) : "";
  const actor = all.find(a => a.hash === hash);
  if (!actor) throw new Fault(401, "unauthorized", "Valid bearer token required");
  return actor;
}
