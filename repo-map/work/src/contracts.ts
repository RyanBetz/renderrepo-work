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
export const schemas = {
  identity: z.strictObject({}),
  task_edit: z.strictObject({ ...target, ...record }),
  comment: z.strictObject({ ...target, text, reference: link.optional() }),
  project_create: z.strictObject({ ...write, ...record, reference: link.optional() }),
  projects: z.strictObject({ ...page, status: z.enum(["open", "completed"]).optional() }),
  project: z.strictObject({ projectId: id }),
  task_create: z.strictObject({ ...write, ...record, projectId: id }),
  task: z.strictObject({ taskId: id }),
  tasks: z.strictObject({ ...page, projectId: id, status: state.optional(), priority: priority.optional(),
    owner: z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/).optional() }),
  dependency: z.strictObject({ ...target, requires: id, remove: z.boolean().optional() }),
  claim: z.strictObject(target),
  renew: z.strictObject(lease),
  release: z.strictObject(lease),
  note: z.strictObject({ ...lease, ...annotation }),
  submit: z.strictObject({ ...lease, result: text }),
  reject: z.strictObject({ ...target, reason: text }),
  approve: z.strictObject(target),
  activity: z.strictObject({ ...page, projectId: id, taskId: id.optional() })
};
export type Action = keyof typeof schemas;
export type Command = { [K in Action]: { action: K, args: z.infer<typeof schemas[K]> } }[Action];
export const descriptions: Record<Action, string> = {
  identity: "Return your actor name and role in the current workspace.",
  task_edit: "Reviewer replaces title, description and priority of a queued task.",
  comment: "Reviewer adds a comment to an unfinished task with an optional reference.",
  project_create: "Reviewer creates an open project. Optional memory: or https:// context reference.",
  projects: "List projects. Cursor after is the previous next value.",
  project: "Read a project with counts by state and completion progress.",
  task_create: "Reviewer defines a task. Priority 1 is most important.",
  task: "Read latest version, dependencies, result, claim ID and expiry.",
  tasks: "Find work by project. Use status ready to discover claimable tasks.",
  dependency: "Reviewer adds or removes a prerequisite on queued work.",
  claim: "Worker atomically takes ready work at the observed version. Save claimId and version.",
  renew: "Current worker extends a live lease from now. Use the returned version and expiry.",
  release: "Current worker returns work to the queue.",
  note: "Current worker records progress, a decision or evidence. Use returned version next.",
  submit: "Current worker submits a result for independent review, ending the lease.",
  reject: "Reviewer sends work back to ready with a reason. Read activity before reclaiming.",
  approve: "Reviewer accepts submitted work permanently, unlocking eligible dependents.",
  activity: "Read chronological changes, decisions, evidence, rejection reasons and results."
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
