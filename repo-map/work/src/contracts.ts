import { z } from "zod";

export class Fault extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
const id = z.uuid();
// SQLite text conversion can truncate embedded NUL. Reject it before saving or hashing.
const title = z.string().trim().min(1).max(160).regex(/^[^\x00-\x1f\x7f]+$/);
const text = z.string().trim().min(1).max(4000).regex(/^[^\x00]+$/);
const priority = z.int().min(1).max(5);
const record = { title, description: text, priority };
const write = { key: z.string().regex(/^[a-zA-Z0-9_.:-]{8,100}$/) };
const page = { after: z.int().nonnegative().optional(), limit: z.int().min(1).max(100).optional() };
const target = { ...write, taskId: id, version: z.int().positive() };
const lease = { ...target, claimId: id };
const link = z.string().trim().min(1).max(500).regex(/^(memory:[a-zA-Z0-9:_.-]+|https:\/\/[^\s@\\\x00-\x1f]+)$/)
  .refine(value => {
    if (value.startsWith("memory:")) return true;
    const url = URL.parse(value);
    return !!url?.hostname && url.protocol === "https:" && !url.username && !url.password;
  });
const annotation = { kind: z.enum(["progress", "decision", "evidence"]), text, reference: link.optional() };
const state = z.enum(["ready", "blocked", "active", "review", "done"]);
const repository = z.string().trim().min(1).max(1000).regex(/^[^\x00]+$/);
const localId = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const commit = z.string().regex(/^[a-fA-F0-9]{7,64}$/);
const check = z.strictObject({
  name: title,
  outcome: z.enum(["passed", "failed", "skipped", "unknown"]),
  detail: text.optional()
});
const criterion = z.strictObject({ text, addressed: z.boolean(), note: text.optional() });
export const submission = z.strictObject({
  summary: text,
  branch: z.string().trim().min(1).max(200).regex(/^[^\x00-\x1f\x7f]+$/).optional(),
  commit: commit.optional(),
  patch: text.optional(),
  checks: z.array(check).max(12).optional(),
  criteria: z.array(criterion).max(12).optional(),
  risks: text.optional()
});
const importTask = z.strictObject({
  id: localId, title, description: text, priority, acceptance: text.optional(),
  dependsOn: z.array(localId).max(12).optional()
});
export const schemas = {
  identity: z.strictObject({}),
  task_edit: z.strictObject({ ...target, ...record, acceptance: text.optional() }),
  comment: z.strictObject({ ...target, text, reference: link.optional() }),
  project_create: z.strictObject({ ...write, ...record, reference: link.optional(), repository: repository.optional() }),
  project_bind: z.strictObject({ ...write, projectId: id, repository }),
  project_import: z.strictObject({
    ...write, ...record, reference: link.optional(), repository: repository.optional(),
    tasks: z.array(importTask).min(1).max(12)
  }),
  projects: z.strictObject({ ...page, status: z.enum(["open", "completed"]).optional() }),
  project: z.strictObject({ projectId: id }),
  task_create: z.strictObject({ ...write, ...record, projectId: id, acceptance: text.optional() }),
  task: z.strictObject({ taskId: id }),
  tasks: z.strictObject({ ...page, projectId: id, status: state.optional(), priority: priority.optional(),
    owner: z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/).optional() }),
  dependency: z.strictObject({ ...target, requires: id, remove: z.boolean().optional() }),
  claim: z.strictObject(target),
  renew: z.strictObject(lease),
  release: z.strictObject(lease),
  note: z.strictObject({ ...lease, ...annotation }),
  submit: z.strictObject({ ...lease, result: text, submission: submission.optional() }),
  reject: z.strictObject({ ...target, reason: text }),
  approve: z.strictObject(target),
  activity: z.strictObject({ ...page, projectId: id, taskId: id.optional() }),
  handoff: z.strictObject({ taskId: id, limit: z.int().min(1).max(12).optional() }),
  review: z.strictObject({ taskId: id }),
  repository: z.strictObject({ projectId: id, commit: commit.optional() })
};
export type Action = keyof typeof schemas;
export type Command = { [K in Action]: { action: K, args: z.infer<typeof schemas[K]> } }[Action];
export const descriptions: Record<Action, string> = {
  identity: "Return your actor name and role in the current workspace.",
  task_edit: "Reviewer replaces title, description and priority of a queued task. Optional acceptance criteria.",
  comment: "Reviewer adds a comment to an unfinished task with an optional reference.",
  project_create: "Reviewer creates an open project. Optional memory: or https:// context reference and absolute repository path.",
  project_bind: "Reviewer associates an existing project with one explicitly selected local repository.",
  project_import: "Reviewer validates a task batch, then creates the project, tasks and dependencies atomically.",
  projects: "List projects. Cursor after is the previous next value.",
  project: "Read a project with counts by state and completion progress.",
  task_create: "Reviewer defines a task. Priority 1 is most important. Optional acceptance criteria.",
  task: "Read latest version, dependencies, result, claim ID and expiry.",
  tasks: "Find work by project. Use status ready to discover claimable tasks.",
  dependency: "Reviewer adds or removes a prerequisite on queued work.",
  claim: "Worker atomically takes ready work at the observed version. Save claimId and version.",
  renew: "Current worker extends a live lease from now. Use the returned version and expiry.",
  release: "Current worker returns work to the queue.",
  note: "Current worker records progress, a decision or evidence. Use returned version next.",
  submit: "Current worker submits a result for independent review, ending the lease. Optional structured submission.",
  reject: "Reviewer sends work back to ready with a reason. Read activity before reclaiming.",
  approve: "Reviewer accepts submitted work permanently, unlocking eligible dependents.",
  activity: "Read chronological changes, decisions, evidence, rejection reasons and results.",
  handoff: "Read a bounded, versioned packet of recorded task context for a fresh session.",
  review: "Read what changed, which evidence was reported or verified, and what remains uncertain.",
  repository: "Inspect the explicitly registered repository with fixed read-only Git commands."
};

export function parse(action: unknown, args: unknown): Command {
  if (typeof action !== "string" || !Object.hasOwn(schemas, action))
    throw new Fault(404, "unknown_action", "Unknown action");
  const check = schemas[action as Action].safeParse(args);
  if (!check.success) {
    const field = check.error.issues[0].path[0];
    throw new Fault(400, "invalid_input", field ? "Invalid or missing " + String(field) : "Unexpected fields or input");
  }
  return { action, args: check.data } as Command;
}
