import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { Fault, parse, type Command } from "./contracts.js";
import { type Actor, authenticate, digest, transaction } from "./storage.js";
import policy from "./policy.json" with { type: "json" };

type Row = Record<string, SQLInputValue>;
type Task = { [key: string]: SQLInputValue | SQLInputValue[]; requires: SQLInputValue[] };
type Page = { limit?: number; after?: number };
const conflict = (code: string, message: string) => new Fault(409, code, message);
const forbidden = () => new Fault(403, "forbidden", "Role or task ownership required");
const missing = () => new Fault(404, "not_found", "Project or task not found");

// Expiry is evaluated at transaction time. No sweeper or queue service is needed.
const effective = `WITH work AS (
  SELECT t.*, CASE
    WHEN phase='active' AND expiresAt > ? THEN 'active'
    WHEN phase IN ('review','done') THEN phase
    WHEN EXISTS (SELECT 1 FROM dependencies d JOIN tasks p ON p.id=d.requires
                 WHERE d.taskId=t.id AND p.phase<>'done') THEN 'blocked'
    ELSE 'ready' END AS status
  FROM tasks t)`;
const projectView = `WITH portfolio AS (
  SELECT p.*, CASE WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.projectId=p.id)
    AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.projectId=p.id AND phase<>'done')
    THEN 'completed' ELSE 'open' END AS status FROM projects p)`;

function taskView(row: Row) {
  const { phase, ...task } = row;
  if (phase === "active" && task.status !== "active")
    Object.assign(task, { claimId: null, owner: null, expiresAt: null });
  return task;
}

export class Service {
  constructor(private db: DatabaseSync, private actors: Actor[], private leaseMs: number,
              private clock = Date.now) {}

  request(token: unknown, action: unknown, args: unknown) {
    try {
      const actor = authenticate(this.actors, token);
      const cmd = parse(action, args);
      const key = "key" in cmd.args ? cmd.args.key : null;
      const data = transaction(this.db, !!key, () => {
        const now = this.clock();
        if (!key) return this.execute(cmd, actor, now);
        const fingerprint = digest(JSON.stringify(cmd));
        const old = this.db.prepare("SELECT * FROM requests WHERE actor=? AND key=?").get(actor.name, key);
        if (old) {
          if (old.fingerprint !== fingerprint) throw conflict("key_reused", "Key already used for another request");
          return JSON.parse(String(old.response));
        }
        const response = this.execute(cmd, actor, now);
        this.db.prepare("INSERT INTO requests VALUES(?,?,?,?)").run(actor.name, key, fingerprint, JSON.stringify(response));
        return response;
      });
      return { status: 200, data };
    } catch (err) {
      const fault = err instanceof Fault ? err :
        (err as {errcode?: number}).errcode === 5 ? new Fault(503, "busy", "Retry the same request") :
        new Fault(500, "internal", "Unexpected service failure");
      return { status: fault.status, error: { code: fault.code, message: fault.message } };
    }
  }

  private execute(cmd: Command, actor: Actor, now: number): Row | object {
    const db = this.db;
    const reviewer = () => { if (actor.role !== "reviewer") throw forbidden(); };
    const project = (id: string) => {
      const row = db.prepare(projectView + " SELECT * FROM portfolio WHERE id=?").get(id);
      if (!row) throw missing();
      return row;
    };
    const task = (id: string): Task => {
      const row = db.prepare(effective + " SELECT * FROM work WHERE id=?").get(now, id);
      if (!row) throw missing();
      const requires = db.prepare("SELECT requires FROM dependencies WHERE taskId=? ORDER BY requires")
        .all(id).map(r => r.requires);
      return { ...taskView(row), requires };
    };
    const page = (sql: string, params: SQLInputValue[], input: Page, map = (r: Row): object => r) => {
      const limit = input.limit ?? 30;
      const rows = db.prepare(sql + " AND seq>? ORDER BY seq LIMIT ?").all(...params, input.after ?? 0, limit + 1);
      return { items: rows.slice(0, limit).map(map), next: rows.length > limit ? rows[limit - 1].seq : null };
    };
    const record = (projectId: string, taskId: string | null, details: object) => {
      db.prepare("UPDATE projects SET updatedAt=? WHERE id=?").run(now, projectId);
      db.prepare("INSERT INTO events(projectId,taskId,actor,action,at,details) VALUES(?,?,?,?,?,?)")
        .run(projectId, taskId, actor.name, cmd.action, now, JSON.stringify(details));
    };
    switch (cmd.action) {
      case "identity": return { name: actor.name, role: actor.role };
      case "project_create": {
        reviewer();
        const { title, description, priority, reference } = cmd.args;
        const id = randomUUID();
        db.prepare("INSERT INTO projects(id,title,description,priority,owner,reference,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?)")
          .run(id, title, description, priority, actor.name, reference ?? null, now, now);
        record(id, null, { title, priority, reference });
        return project(id);
      }
      case "projects": {
        const status = cmd.args.status ?? null;
        return page(projectView + " SELECT * FROM portfolio WHERE (? IS NULL OR status=?)", [status, status], cmd.args);
      }
      case "project": {
        const p = project(cmd.args.projectId);
        const counts: Record<string, number> = { ready: 0, blocked: 0, active: 0, review: 0, done: 0 };
        for (const row of db.prepare(effective + " SELECT status,count(*) AS n FROM work WHERE projectId=? GROUP BY status")
          .all(now, p.id)) counts[String(row.status)] = Number(row.n);
        return { ...p, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
      }
      case "task_create": {
        reviewer();
        const { projectId, title, description, priority } = cmd.args;
        project(projectId);
        const id = randomUUID();
        db.prepare("INSERT INTO tasks(id,projectId,title,description,priority,createdBy,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?)")
          .run(id, projectId, title, description, priority, actor.name, now, now);
        record(projectId, id, { title, priority, version: 1 });
        return task(id);
      }
      case "task": return task(cmd.args.taskId);
      case "tasks": {
        const { projectId, status, priority, owner } = cmd.args;
        project(projectId);
        let sql = effective + " SELECT * FROM work WHERE projectId=?";
        const params: SQLInputValue[] = [now, projectId];
        if (status) { sql += " AND status=?"; params.push(status); }
        if (priority) { sql += " AND priority=?"; params.push(priority); }
        if (owner) { sql += " AND owner=? AND status IN ('active','review','done')"; params.push(owner); }
        return page(sql, params, cmd.args, row => ({
          ...taskView(row),
          requires: db.prepare("SELECT requires FROM dependencies WHERE taskId=? ORDER BY requires")
            .all(row.id).map(edge => edge.requires)
        }));
      }
      case "activity": {
        const { projectId, taskId } = cmd.args;
        project(projectId);
        if (taskId && task(taskId).projectId !== projectId) throw missing();
        return page("SELECT * FROM events WHERE projectId=? AND (? IS NULL OR taskId=?)",
          [projectId, taskId ?? null, taskId ?? null], cmd.args, row => ({ ...row, details: JSON.parse(String(row.details)) }));
      }
    }

    const { taskId, version } = cmd.args;
    const current = task(taskId);
    const projectId = String(current.projectId);
    if (version !== current.version) throw conflict("stale_version", "Read the latest task before trying again");
    const details: Record<string, unknown> = { from: current.status, version: version + 1 };
    if (cmd.action === "task_edit") {
      reviewer();
      if (current.status !== "ready" && current.status !== "blocked")
        throw conflict("transition", "Only queued tasks can be edited");
      const { title, description, priority } = cmd.args;
      db.prepare("UPDATE tasks SET title=?,description=?,priority=? WHERE id=?")
        .run(title, description, priority, taskId);
      Object.assign(details, { title, description, priority,
        previous: { title: current.title, description: current.description, priority: current.priority } });
    } else if (cmd.action === "comment") {
      reviewer();
      if (current.status === "done") throw conflict("transition", "Completed tasks are final");
      Object.assign(details, { text: cmd.args.text, reference: cmd.args.reference });
    } else if (cmd.action === "dependency") {
      reviewer();
      const { requires, remove } = cmd.args;
      if (!["ready", "blocked"].includes(String(current.status))) throw conflict("transition", "Only queued tasks accept dependencies");
      if (task(requires).projectId !== projectId) throw missing();
      if (remove) {
        if (!db.prepare("DELETE FROM dependencies WHERE taskId=? AND requires=?").run(taskId, requires).changes)
          throw missing();
      } else {
        const cycle = db.prepare(`WITH RECURSIVE upstream(id) AS (SELECT ? UNION
          SELECT d.requires FROM dependencies d JOIN upstream u ON d.taskId=u.id)
          SELECT 1 FROM upstream WHERE id=?`).get(requires, taskId);
        if (cycle) throw conflict("cycle", "Dependency would create a cycle");
        if (current.requires.includes(requires)) throw conflict("duplicate", "Dependency exists");
        db.prepare("INSERT INTO dependencies VALUES(?,?)").run(taskId, requires);
      }
      Object.assign(details, { requires, remove: !!remove });
      // Clear an expired lease before changing graph edges, even if the clock later rolls back.
      db.prepare("UPDATE tasks SET phase='ready',claimId=NULL,expiresAt=NULL,owner=NULL WHERE id=?").run(taskId);
    } else {
      const [from, to, role] = cmd.action === "note" ? ["active", "active", "holder"] : policy[cmd.action];
      if (role === "reviewer") reviewer();
      if (role === "worker" && actor.role !== "worker") throw forbidden();
      if (role === "holder") {
        if (current.status !== "active" || !("claimId" in cmd.args) || current.claimId !== cmd.args.claimId)
          throw conflict("stale_claim", "Expired or replaced claim");
        if (actor.name !== current.owner || actor.role !== "worker") throw forbidden();
      }
      if (from !== current.status) throw conflict("transition", "Expected task state " + from);
      if (cmd.action === "renew") {
        const expiresAt = Math.max(Number(current.expiresAt), now + this.leaseMs);
        db.prepare("UPDATE tasks SET expiresAt=? WHERE id=?").run(expiresAt, taskId);
        details.expiresAt = expiresAt;
      } else if (cmd.action === "note") {
        const { kind, text, reference } = cmd.args;
        if (kind === "evidence" && !reference) throw new Fault(400, "invalid_input", "Evidence requires reference");
        Object.assign(details, { kind, text, reference });
      } else {
        if (role === "reviewer" && actor.name === current.owner) throw forbidden();
        const claim = cmd.action === "claim";
        const owner = claim ? actor.name : to === "ready" ? null : String(current.owner);
        const result = cmd.action === "submit" ? cmd.args.result : to === "done" ? String(current.result) : null;
        if (cmd.action === "reject") details.reason = cmd.args.reason;
        if (claim) details.expiresAt = now + this.leaseMs;
        if (result) details.result = result;
        db.prepare("UPDATE tasks SET phase=?,owner=?,claimId=?,expiresAt=?,result=? WHERE id=?")
          .run(to, owner, claim ? randomUUID() : null, claim ? now + this.leaseMs : null, result, taskId);
      }
    }
    db.prepare("UPDATE tasks SET version=version+1,updatedAt=? WHERE id=?").run(now, taskId);
    const updated = task(taskId);
    record(projectId, taskId, { ...details, to: updated.status });
    return updated;
  }
}
