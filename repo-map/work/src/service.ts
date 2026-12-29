import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { Fault, parse, type Command } from "./contracts.js";
import { ACCESS, bindRepository, inspectRepository, sameTree, type GitSnapshot } from "./git.js";
import { type Actor, authenticate, digest, transaction } from "./storage.js";
import policy from "./policy.json" with { type: "json" };

type Row = Record<string, SQLInputValue>;
type Task = { [key: string]: SQLInputValue | SQLInputValue[] | object | null; requires: SQLInputValue[] };
type Page = { limit?: number; after?: number };
const conflict = (code: string, message: string) => new Fault(409, code, message);
const forbidden = () => new Fault(403, "forbidden", "Role or task ownership required");
const missing = () => new Fault(404, "not_found", "Project or task not found");
const HANDOFF_VERSION = 1;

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

function clip(value: unknown, max = 400) {
  const text = value == null ? "" : String(value);
  return text.length > max ? text.slice(0, max) : text;
}

function parseJson(value: SQLInputValue) {
  if (value == null) return null;
  try { return JSON.parse(String(value)); }
  catch { return null; }
}

function taskView(row: Row) {
  const { phase, submission, ...task } = row;
  if (phase === "active" && task.status !== "active")
    Object.assign(task, { claimId: null, owner: null, expiresAt: null });
  return { ...task, submission: parseJson(submission ?? null) };
}

function asSnapshot(value: unknown): GitSnapshot | null {
  if (!value || typeof value !== "object" || !("repository" in value)) return null;
  return value as GitSnapshot;
}

export class Service {
  constructor(private db: DatabaseSync, private actors: Actor[], private leaseMs: number,
              private clock = Date.now, private home = "") {}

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
    const occupy = (path: string, except?: string) => {
      const row = db.prepare("SELECT id FROM projects WHERE repository=?").get(path);
      if (row && row.id !== except)
        throw conflict("repository_in_use", "Repository already bound to project " + String(row.id));
    };
    const bind = (input: string | undefined) => input ? bindRepository(input, this.home) : null;
    const eventsFor = (taskId: string) => db.prepare(
      "SELECT seq,actor,action,at,details FROM events WHERE taskId=? ORDER BY seq"
    ).all(taskId).map(row => ({
      seq: Number(row.seq), actor: String(row.actor), action: String(row.action), at: Number(row.at),
      details: parseJson(row.details) as Record<string, unknown>
    }));
    const nextActions = (current: Task) => {
      const actions: string[] = [];
      if (current.status === "ready" && actor.role === "worker") actions.push("claim");
      if (current.status === "active" && actor.role === "worker" && current.owner === actor.name) {
        actions.push("note", "renew", "submit", "release");
      }
      if ((current.status === "ready" || current.status === "blocked") && actor.role === "reviewer") {
        actions.push("task_edit", "dependency", "comment");
      }
      if (current.status === "review" && actor.role === "reviewer" && actor.name !== current.owner) {
        actions.push("reject", "approve");
      }
      if (current.status === "review" || current.status === "done") actions.push("review");
      actions.push("handoff", "task", "activity");
      if (project(String(current.projectId)).repository) actions.push("repository");
      return actions;
    };

    switch (cmd.action) {
      case "identity": return { name: actor.name, role: actor.role };
      case "project_create": {
        reviewer();
        const { title, description, priority, reference } = cmd.args;
        const repository = bind(cmd.args.repository);
        if (repository) occupy(repository);
        const id = randomUUID();
        db.prepare("INSERT INTO projects(id,title,description,priority,owner,reference,createdAt,updatedAt,repository) VALUES(?,?,?,?,?,?,?,?,?)")
          .run(id, title, description, priority, actor.name, reference ?? null, now, now, repository);
        record(id, null, { title, priority, reference, repository });
        return { ...project(id), access: ACCESS };
      }
      case "project_bind": {
        reviewer();
        const current = project(cmd.args.projectId);
        const repository = bindRepository(cmd.args.repository, this.home);
        if (current.repository === repository) return { ...project(cmd.args.projectId), access: ACCESS, reused: true };
        if (current.repository)
          throw conflict("repository_bound", "Project already bound to " + String(current.repository));
        occupy(repository, cmd.args.projectId);
        db.prepare("UPDATE projects SET repository=?,updatedAt=? WHERE id=?").run(repository, now, cmd.args.projectId);
        record(cmd.args.projectId, null, { repository });
        return { ...project(cmd.args.projectId), access: ACCESS };
      }
      case "project_import": {
        reviewer();
        const { title, description, priority, reference, tasks } = cmd.args;
        const repository = bind(cmd.args.repository);
        if (repository) occupy(repository);
        const ids = new Set<string>();
        for (const item of tasks) {
          if (ids.has(item.id)) throw new Fault(400, "invalid_input", "Duplicate task id " + item.id);
          ids.add(item.id);
        }
        for (const item of tasks) {
          for (const dep of item.dependsOn ?? []) {
            if (dep === item.id) throw new Fault(400, "invalid_input", "Task " + item.id + " cannot depend on itself");
            if (!ids.has(dep)) throw new Fault(400, "invalid_input", "Unknown dependsOn " + dep + " on task " + item.id);
          }
        }
        const visiting = new Set<string>();
        const visited = new Set<string>();
        const byId = new Map(tasks.map(item => [item.id, item]));
        const walk = (id: string) => {
          if (visited.has(id)) return;
          if (visiting.has(id)) throw new Fault(400, "invalid_input", "Dependency cycle includes " + id);
          visiting.add(id);
          for (const dep of byId.get(id)?.dependsOn ?? []) walk(dep);
          visiting.delete(id);
          visited.add(id);
        };
        for (const item of tasks) walk(item.id);
        const projectId = randomUUID();
        db.prepare("INSERT INTO projects(id,title,description,priority,owner,reference,createdAt,updatedAt,repository) VALUES(?,?,?,?,?,?,?,?,?)")
          .run(projectId, title, description, priority, actor.name, reference ?? null, now, now, repository);
        record(projectId, null, { title, priority, reference, repository, imported: tasks.length });
        const created = new Map<string, string>();
        for (const item of tasks) {
          const id = randomUUID();
          created.set(item.id, id);
          db.prepare("INSERT INTO tasks(id,projectId,title,description,priority,createdBy,createdAt,updatedAt,acceptance) VALUES(?,?,?,?,?,?,?,?,?)")
            .run(id, projectId, item.title, item.description, item.priority, actor.name, now, now, item.acceptance ?? null);
          record(projectId, id, { title: item.title, priority: item.priority, version: 1, localId: item.id });
        }
        for (const item of tasks) {
          const taskId = created.get(item.id)!;
          for (const dep of item.dependsOn ?? []) {
            db.prepare("INSERT INTO dependencies VALUES(?,?)").run(taskId, created.get(dep)!);
            db.prepare("UPDATE tasks SET version=version+1,updatedAt=? WHERE id=?").run(now, taskId);
            record(projectId, taskId, { requires: created.get(dep), remove: false, localRequires: dep });
          }
        }
        return {
          project: { ...project(projectId), access: ACCESS },
          tasks: tasks.map(item => task(created.get(item.id)!)),
          map: Object.fromEntries(created)
        };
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
        return { ...p, counts, total: Object.values(counts).reduce((a, b) => a + b, 0), access: ACCESS };
      }
      case "task_create": {
        reviewer();
        const { projectId, title, description, priority, acceptance } = cmd.args;
        project(projectId);
        const id = randomUUID();
        db.prepare("INSERT INTO tasks(id,projectId,title,description,priority,createdBy,createdAt,updatedAt,acceptance) VALUES(?,?,?,?,?,?,?,?,?)")
          .run(id, projectId, title, description, priority, actor.name, now, now, acceptance ?? null);
        record(projectId, id, { title, priority, version: 1, acceptance: acceptance ?? null });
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
      case "repository": {
        const current = project(cmd.args.projectId);
        return {
          projectId: current.id,
          access: ACCESS,
          snapshot: inspectRepository(current.repository ? String(current.repository) : null, cmd.args.commit)
        };
      }
      case "handoff": {
        const current = task(cmd.args.taskId);
        const parent = project(String(current.projectId));
        const limit = cmd.args.limit ?? 8;
        const history = eventsFor(String(current.id));
        const notes = history.filter(item => item.action === "note");
        const decisions = notes.filter(item => item.details?.kind === "decision");
        const progress = notes.filter(item => item.details?.kind === "progress");
        const artifacts = notes.filter(item => item.details?.kind === "evidence");
        const rejections = history.filter(item => item.action === "reject");
        const blockers = (current.requires as string[]).flatMap(id => {
          const other = task(id);
          if (other.status === "done") return [];
          return [{ id, title: other.title, status: other.status, result: other.result ?? null }];
        });
        const prerequisites = (current.requires as string[]).map(id => {
          const other = task(id);
          const result = other.result == null ? null : String(other.result);
          return {
            id, title: other.title, status: other.status,
            result: result ? clip(result, 400) : null,
            resultClipped: !!(result && result.length > 400)
          };
        });
        const omitted = {
          progress: Math.max(0, progress.length - limit),
          decisions: Math.max(0, decisions.length - limit),
          artifacts: Math.max(0, artifacts.length - limit),
          rejections: Math.max(0, rejections.length - 1),
          prerequisiteResults: prerequisites.filter(item => item.resultClipped).length
        };
        const truncated = Object.values(omitted).some(n => n > 0);
        const latestReject = rejections.at(-1) ?? null;
        return {
          version: HANDOFF_VERSION,
          kind: "recorded_facts",
          generatedSummary: null,
          taskId: current.id,
          taskVersion: current.version,
          latestSeq: history.at(-1)?.seq ?? null,
          project: {
            id: parent.id, title: parent.title, objective: parent.description,
            repository: parent.repository ?? null
          },
          task: {
            title: current.title, description: current.description, acceptance: current.acceptance ?? null,
            status: current.status, version: current.version, priority: current.priority
          },
          readiness: {
            status: current.status,
            reason: current.status === "blocked"
              ? "Unfinished prerequisites remain"
              : current.status === "ready"
                ? "Every prerequisite is approved and no live claim is held"
                : current.status === "active"
                  ? "A live claim is held"
                  : current.status === "review"
                    ? "A result is waiting for independent review"
                    : "The task is complete",
            blockers
          },
          prerequisites,
          owner: { name: current.owner, claimId: current.claimId, expiresAt: current.expiresAt },
          progress: progress.slice(-limit).map(item => ({ seq: item.seq, actor: item.actor, at: item.at, text: item.details?.text })),
          decisions: decisions.slice(-limit).map(item => ({ seq: item.seq, actor: item.actor, at: item.at, text: item.details?.text })),
          review: {
            latestRejection: latestReject ? { seq: latestReject.seq, actor: latestReject.actor, at: latestReject.at, reason: latestReject.details?.reason } : null,
            previousResult: current.result,
            previousSubmission: current.submission
          },
          artifacts: artifacts.slice(-limit).map(item => ({
            seq: item.seq, actor: item.actor, at: item.at, text: item.details?.text, reference: item.details?.reference ?? null
          })),
          next: nextActions(current),
          truncated,
          omitted,
          notice: truncated
            ? "Older notes or clipped prerequisite results were omitted. Blocking prerequisites are listed in full. Read activity or the prerequisite task for the remainder."
            : null
        };
      }
      case "review": {
        const current = task(cmd.args.taskId);
        const parent = project(String(current.projectId));
        const stored = current.submission as { reported?: Record<string, unknown>; verified?: GitSnapshot | null } | null;
        const reported = stored?.reported ?? (current.result ? { summary: current.result } : null);
        const verified = asSnapshot(stored?.verified ?? null);
        const currentSnap = parent.repository
          ? inspectRepository(String(parent.repository), typeof reported?.commit === "string" ? reported.commit : undefined)
          : null;
        const currentGit = currentSnap && "repository" in currentSnap ? currentSnap : null;
        const changedSinceSubmit = !!(verified && currentGit && !sameTree(verified, currentGit));
        const uncertainty: string[] = [];
        if (!stored) uncertainty.push("No structured submission was stored. The result text is an agent assertion.");
        if (reported && Array.isArray(reported.checks) && reported.checks.length)
          uncertainty.push("Checks listed under reported evidence were supplied by the agent and were not re-run by RenderRepo.");
        if (!verified) uncertainty.push("RenderRepo did not inspect a registered repository at submit time.");
        if (verified && !verified.git) uncertainty.push("The registered path was not a Git work tree when the result was submitted.");
        if (changedSinceSubmit) uncertainty.push("The registered working tree or HEAD changed after submission.");
        if (verified?.commit && !verified.commit.present)
          uncertainty.push("The reported commit was not found in the registered repository at submit time.");
        if (currentGit?.commit && verified?.commit && currentGit.commit.present !== verified.commit.present)
          uncertainty.push("Commit presence changed after submission.");
        return {
          taskId: current.id,
          taskVersion: current.version,
          status: current.status,
          whatChanged: reported?.summary ?? current.result ?? null,
          patch: typeof reported?.patch === "string" ? reported.patch : null,
          evidence: {
            reported: {
              label: "agent-reported",
              summary: reported?.summary ?? null,
              branch: reported?.branch ?? null,
              commit: reported?.commit ?? null,
              checks: reported?.checks ?? [],
              criteria: reported?.criteria ?? [],
              risks: reported?.risks ?? null
            },
            verified: {
              label: verified ? "verified-by-renderrepo" : "not-verified",
              snapshot: verified
            },
            current: currentGit,
            changedSinceSubmit
          },
          acceptance: current.acceptance ?? null,
          uncertainty,
          approving: current.status === "review"
            ? "Approving unlocks eligible dependents. It does not prove the working tree still matches the submission, and it does not treat agent-reported checks as verified."
            : "This packet describes the latest stored submission. Approval is available only while the task is in review."
        };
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
      const acceptance = cmd.args.acceptance ?? current.acceptance ?? null;
      db.prepare("UPDATE tasks SET title=?,description=?,priority=?,acceptance=? WHERE id=?")
        .run(title, description, priority, acceptance as SQLInputValue, taskId);
      Object.assign(details, { title, description, priority, acceptance,
        previous: { title: current.title, description: current.description, priority: current.priority, acceptance: current.acceptance } });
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
        let submission = current.submission ? JSON.stringify(current.submission) : null;
        if (cmd.action === "submit") {
          const parent = project(projectId);
          const reported = cmd.args.submission ?? { summary: cmd.args.result };
          const verified = parent.repository
            ? inspectRepository(String(parent.repository), reported.commit)
            : null;
          const packet = { reported, verified: verified && "repository" in verified ? verified : null, submittedAt: now };
          submission = JSON.stringify(packet);
          details.submission = { reported: { summary: reported.summary, commit: reported.commit ?? null }, verified: packet.verified ? { head: packet.verified.head, dirty: packet.verified.dirty } : null };
        }
        db.prepare("UPDATE tasks SET phase=?,owner=?,claimId=?,expiresAt=?,result=?,submission=? WHERE id=?")
          .run(to, owner, claim ? randomUUID() : null, claim ? now + this.leaseMs : null, result, submission, taskId);
      }
    }
    db.prepare("UPDATE tasks SET version=version+1,updatedAt=? WHERE id=?").run(now, taskId);
    const updated = task(taskId);
    record(projectId, taskId, { ...details, to: updated.status });
    return updated;
  }
}
