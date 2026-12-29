import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

type Role = "reviewer" | "worker";
type Actor = { name: string; role: Role };
type Project = {
  id: string; title: string; description: string; priority: number; owner: string;
  reference: string | null; repository?: string | null; status: "open" | "completed"; updatedAt: number;
  counts?: Record<string, number>; total?: number;
  access?: { will: string[]; willNot: string[] };
};
type Task = {
  id: string; projectId: string; title: string; description: string; priority: number;
  owner: string | null; status: string; version: number; claimId: string | null;
  expiresAt: number | null; result: string | null; requires: string[]; updatedAt: number;
  acceptance?: string | null;
};
type ReviewPacket = {
  whatChanged: string | null; patch: string | null; acceptance: string | null; approving: string;
  uncertainty: string[];
  evidence: {
    reported: { label: string; summary: string | null; branch: string | null; commit: string | null; checks: { name: string; outcome: string; detail?: string }[]; criteria: { text: string; addressed: boolean; note?: string }[]; risks: string | null };
    verified: { label: string; snapshot: { head: string | null; branch: string | null; dirty: boolean | null; status: string[] } | null };
    current: { head: string | null; dirty: boolean | null } | null;
    changedSinceSubmit: boolean;
  };
};
type HandoffPacket = {
  kind: string; generatedSummary: null; next: string[]; truncated: boolean; notice: string | null;
  project: { objective: string; repository: string | null };
  task: { acceptance: string | null };
  readiness: { reason: string; blockers: { title: string; status: string; result: string | null }[] };
  owner: { name: string | null; expiresAt: number | null };
  review: { latestRejection: { reason: string } | null; previousResult: string | null };
  progress: { text: string }[]; decisions: { text: string }[];
  artifacts: { text: string; reference: string | null }[];
};
type EventItem = { seq: number; actor: string; action: string; at: number; taskId: string | null; details: Record<string, unknown> };
type Page<T> = { items: T[]; next: number | null };
type Fault = { status: number; code: string; message: string };
type SortMode = "priority" | "updated";
type QueuedTask = Task & { projectTitle: string };

const writeActions = new Set([
  "project_create", "project_bind", "project_import", "task_create", "task_edit", "comment", "dependency", "claim",
  "renew", "release", "note", "submit", "reject", "approve"
]);
const HOME_BOUND = 500;
const ACTIVITY_BOUND = 1000;
const PAGE_LIMIT = 100;

function key() { return crypto.randomUUID(); }
function stamp(ms: number | null) {
  return ms ? new Date(ms).toLocaleString() : "—";
}
function remaining(expiresAt: number | null, now: number) {
  if (!expiresAt) return "—";
  const ms = expiresAt - now;
  if (ms <= 0) return "Expired. Reload the task, then reclaim if it is ready.";
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return hours + "h " + minutes + "m remaining";
  if (minutes) return minutes + "m " + seconds + "s remaining";
  if (total === 0) return "Less than 1s remaining";
  return seconds + "s remaining";
}
function recovery(fault: Fault) {
  if (fault.code === "stale_version") return "This task changed. Reload the task, then try again with the latest version.";
  if (fault.code === "stale_claim") return "This claim expired or was replaced. Reload the task, wait if needed, then reclaim ready work.";
  if (fault.code === "forbidden") return "This action is not allowed for your role or claim. Reload the task and use an available action, or sign in again with the right key.";
  if (fault.code === "unauthorized") return "Sign in again with a workspace key from .local/workspace.";
  if (fault.code === "transition" || fault.code === "conflict") return "The task is not in the expected state. Reload the task and choose an available action.";
  if (fault.code === "disconnected") return "The local service cannot be reached. Start it if needed, then wait and retry.";
  return fault.message;
}
function lastReject(items: EventItem[]) {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.action === "reject" && typeof item.details?.reason === "string") return item.details.reason;
  }
  return null;
}
function unfinishedPrereqs(task: Task, lookup: Record<string, Task>) {
  return (task.requires ?? []).flatMap(id => {
    const other = lookup[id];
    if (other && other.status === "done") return [];
    return [other?.title ?? id];
  });
}
function nextAction(actor: Actor, task: Task, rejection: string | null, expired = false) {
  if (task.status === "done") return "This task is complete. No further action is available.";
  if (task.status === "blocked") return "Wait until every unfinished prerequisite is approved. Then a worker can claim this task.";
  if (task.status === "review") {
    if (actor.role === "reviewer") return "Read what changed, which evidence was reported or verified, and what remains uncertain, then reject or approve.";
    return "Wait for a reviewer to reject or approve this result.";
  }
  if (task.status === "active" && expired) return "This claim expired. Reload the task, then reclaim if it is ready.";
  if (task.status === "active") {
    const holder = actor.role === "worker" && task.owner === actor.name && task.claimId;
    if (holder) return "Record progress if needed, renew before the claim expires, then submit a result for review.";
    return "Another worker holds this claim. Wait for submit, release, or expiry, then reload the task and reclaim if it is ready.";
  }
  if (actor.role === "worker") {
    if (rejection) return "This task is ready after a rejection. Claim it, revise the work, and submit again.";
    return "Claim this ready task to start work.";
  }
  if (rejection) return "This task is ready after a rejection. A worker can reclaim it. You can edit it or change prerequisites while it is queued.";
  return "A worker can claim this ready task. You can edit it or add prerequisites while it is queued.";
}
function sortTasks(items: Task[], mode: SortMode) {
  const copy = items.slice();
  if (mode === "updated") copy.sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));
  else copy.sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
  return copy;
}

async function request(token: string, action: string, args: Record<string, unknown> = {}) {
  const payload = writeActions.has(action) ? { key: key(), ...args } : args;
  let response: Response;
  try {
    response = await fetch("/v1", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ action, args: payload })
    });
  } catch {
    throw { status: 0, code: "disconnected", message: "Cannot reach the local RenderRepo service." } satisfies Fault;
  }
  const body = await response.json() as { status: number; data?: unknown; error?: { code: string; message: string } };
  if (body.error) throw { status: body.status, code: body.error.code, message: body.error.message } satisfies Fault;
  return body.data;
}

async function collect<T>(read: (after?: number) => Promise<Page<T>>, bound = HOME_BOUND, tail = false) {
  const items: T[] = [];
  let after: number | undefined;
  let next: number | null = null;
  while (tail || items.length < bound) {
    const page = await read(after);
    items.push(...page.items);
    next = page.next;
    if (tail && items.length > bound) items.splice(0, items.length - bound);
    if (next == null || page.items.length === 0) break;
    after = next;
    if (!tail && items.length >= bound) break;
  }
  return { items: tail ? items : items.slice(0, bound), next: items.length >= bound ? next : null };
}

function route() {
  const path = location.pathname.replace(/\/+$/, "") || "/console";
  const parts = path.split("/").filter(Boolean);
  return { projectId: parts[1] === "projects" ? parts[2] : undefined, taskId: parts[1] === "tasks" ? parts[2] : undefined };
}

function Pill({ status }: { status: string }) {
  return <span className={"pill " + status}>{status}</span>;
}

function describe(item: EventItem, names: Record<string, string> = {}) {
  const details = item.details ?? {};
  const parts: string[] = [];
  if (typeof details.title === "string") parts.push(details.title);
  if (typeof details.kind === "string") parts.push(details.kind);
  if (typeof details.text === "string") parts.push(details.text);
  if (typeof details.reason === "string") parts.push("Reason: " + details.reason);
  if (typeof details.result === "string") parts.push("Result: " + details.result);
  if (typeof details.from === "string" && typeof details.to === "string")
    parts.push(details.from + " → " + details.to);
  if (typeof details.reference === "string" && details.reference) parts.push(details.reference);
  if (details.remove === true) parts.push("Removed a prerequisite");
  else if (typeof details.requires === "string")
    parts.push("Prerequisite " + (names[details.requires] ?? details.requires));
  return parts.join(" · ") || "Recorded change";
}

function Banner({ fault, onRetry }: { fault: Fault; onRetry?: () => void }) {
  const text = recovery(fault);
  return (
    <div className={"banner " + (fault.code === "unauthorized" ? "warn" : "bad")} role="alert">
      <strong>{fault.code === "disconnected" ? "Disconnected" : fault.code === "unauthorized" ? "Unauthorized" : "Request failed"}</strong>
      <p>{text}</p>
      {text !== fault.message && <p className="muted">{fault.message}</p>}
      {onRetry && <button className="btn" type="button" onClick={onRetry}>Try again</button>}
    </div>
  );
}

function App() {
  const [token, setToken] = useState("");
  const [draft, setDraft] = useState("");
  const [actor, setActor] = useState<Actor | null>(null);
  const [fault, setFault] = useState<Fault | null>(null);
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<"checking" | "ok" | "down">("checking");
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [catalog, setCatalog] = useState<Record<string, Task>>({});
  const [task, setTask] = useState<Task | null>(null);
  const [activity, setActivity] = useState<EventItem[]>([]);
  const [taskHistory, setTaskHistory] = useState<EventItem[]>([]);
  const [readyQueue, setReadyQueue] = useState<QueuedTask[]>([]);
  const [claimQueue, setClaimQueue] = useState<QueuedTask[]>([]);
  const [activeQueue, setActiveQueue] = useState<QueuedTask[]>([]);
  const [reviewQueue, setReviewQueue] = useState<QueuedTask[]>([]);
  const [blockedQueue, setBlockedQueue] = useState<QueuedTask[]>([]);
  const [homeCatalog, setHomeCatalog] = useState<Record<string, Task>>({});
  const [projectNext, setProjectNext] = useState<number | null>(null);
  const [taskNext, setTaskNext] = useState<number | null>(null);
  const [activityNext, setActivityNext] = useState<number | null>(null);
  const [reviewPacket, setReviewPacket] = useState<ReviewPacket | null>(null);
  const [handoff, setHandoff] = useState<HandoffPacket | null>(null);
  const [filter, setFilter] = useState({ status: "", priority: "", owner: "" });
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("priority");
  const [tick, setTick] = useState(0);
  const loc = route();
  const busyRef = useRef(false);
  const refreshRef = useRef(false);
  const depthRef = useRef({ projects: 30, tasks: 30, activity: 30 });

  const call = useCallback(async (action: string, args: Record<string, unknown> = {}) => {
    if (!token) throw { status: 401, code: "unauthorized", message: "Sign in with a workspace key." } satisfies Fault;
    return request(token, action, args);
  }, [token]);

  const refreshHealth = useCallback(async () => {
    try {
      const ready = await fetch("/ready");
      setHealth(ready.ok ? "ok" : "down");
    } catch { setHealth("down"); }
  }, []);

  useEffect(() => { void refreshHealth(); const id = setInterval(() => void refreshHealth(), 8000); return () => clearInterval(id); }, [refreshHealth]);
  useEffect(() => {
    const onPop = () => setTick(n => n + 1);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  function go(path: string) {
    history.pushState({}, "", path);
    setTick(n => n + 1);
  }

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true); busyRef.current = true; setFault(null);
    try {
      const identity = await request(draft.trim(), "identity") as Actor;
      setToken(draft.trim());
      setDraft("");
      setActor(identity);
    } catch (error) { setFault(error as Fault); }
    finally { setBusy(false); busyRef.current = false; }
  }

  const loadProjects = useCallback(async (keep: number) => {
    const first = await call("projects", { limit: 30 }) as Page<Project>;
    let items = first.items;
    let next = first.next;
    while (next != null && items.length < keep) {
      const page = await call("projects", { limit: 30, after: next }) as Page<Project>;
      items = [...items, ...page.items];
      next = page.next;
    }
    setProjects(items);
    setProjectNext(next);
    depthRef.current.projects = items.length;
    return { items, next };
  }, [call]);

  const loadHome = useCallback(async (identity: Actor, listed: Project[], listedNext: number | null) => {
    const portfolio = listed.slice();
    let next = listedNext;
    while (next != null && portfolio.length < HOME_BOUND) {
      const page = await call("projects", { limit: 30, after: next }) as Page<Project>;
      portfolio.push(...page.items);
      next = page.next;
    }
    const titles = Object.fromEntries(portfolio.map(item => [item.id, item.title]));
    const scan = portfolio.filter(item => item.status === "open");
    const ready: QueuedTask[] = [];
    const claims: QueuedTask[] = [];
    const active: QueuedTask[] = [];
    const waiting: QueuedTask[] = [];
    const blocked: QueuedTask[] = [];
    const catalog: Record<string, Task> = {};
    for (const item of scan) {
      const page = await collect(after => call("tasks", { projectId: item.id, limit: PAGE_LIMIT, ...(after != null ? { after } : {}) }) as Promise<Page<Task>>);
      for (const row of page.items) {
        catalog[row.id] = row;
        const queued = { ...row, projectTitle: titles[row.projectId] ?? item.title };
        if (row.status === "ready") ready.push(queued);
        if (row.status === "active") {
          active.push(queued);
          if (identity.role === "worker" && row.owner === identity.name) claims.push(queued);
        }
        if (row.status === "review") waiting.push(queued);
        if (row.status === "blocked") blocked.push(queued);
      }
    }
    setHomeCatalog(catalog);
    setReadyQueue(sortTasks(ready, "priority") as QueuedTask[]);
    setActiveQueue(sortTasks(active, "updated") as QueuedTask[]);
    setReviewQueue(sortTasks(waiting, "priority") as QueuedTask[]);
    setBlockedQueue(sortTasks(blocked, "priority") as QueuedTask[]);
    setClaimQueue(identity.role === "worker" ? sortTasks(claims, "updated") as QueuedTask[] : []);
  }, [call]);

  const fillCatalog = useCallback(async (projectId: string, seed: Task[]) => {
    const map: Record<string, Task> = {};
    for (const item of seed) map[item.id] = item;
    const all = await collect(after => call("tasks", { projectId, limit: PAGE_LIMIT, ...(after != null ? { after } : {}) }) as Promise<Page<Task>>);
    for (const item of all.items) map[item.id] = item;
    const missing = new Set<string>();
    for (const item of Object.values(map)) for (const id of item.requires ?? []) if (!map[id]) missing.add(id);
    for (const id of missing) {
      try { map[id] = await call("task", { taskId: id }) as Task; } catch { /* keep the id visible */ }
    }
    setCatalog(map);
    return map;
  }, [call]);

  const loadTaskHistory = useCallback(async (projectId: string, taskId: string) => {
    const page = await collect(after => call("activity", { projectId, taskId, limit: PAGE_LIMIT, ...(after != null ? { after } : {}) }) as Promise<Page<EventItem>>, ACTIVITY_BOUND, true);
    setTaskHistory(page.items);
  }, [call]);

  const load = useCallback(async (quiet = false) => {
    if (!token || !actor) return;
    if (quiet && (busyRef.current || refreshRef.current)) return;
    if (quiet) refreshRef.current = true;
    if (!quiet) { setBusy(true); busyRef.current = true; setFault(null); }
    try {
      const keepProjects = quiet ? Math.max(30, depthRef.current.projects) : 30;
      const keepTasks = quiet ? Math.max(30, depthRef.current.tasks) : 30;
      const keepActivity = quiet ? Math.max(30, depthRef.current.activity) : 30;
      if (!quiet) depthRef.current = { projects: 30, tasks: 30, activity: 30 };
      const listed = await loadProjects(keepProjects);
      if (loc.taskId) {
        const current = await call("task", { taskId: loc.taskId }) as Task;
        setTask(current);
        const parent = await call("project", { projectId: current.projectId }) as Project;
        setProject(parent);
        const first = await call("tasks", { projectId: current.projectId, limit: 30 }) as Page<Task>;
        let siblings = first.items;
        let next = first.next;
        while (next != null && siblings.length < keepTasks) {
          const page = await call("tasks", { projectId: current.projectId, limit: 30, after: next }) as Page<Task>;
          siblings = [...siblings, ...page.items];
          next = page.next;
        }
        setTasks(siblings);
        setTaskNext(next);
        depthRef.current.tasks = siblings.length;
        await fillCatalog(current.projectId, siblings.concat(current));
        const events = await call("activity", { projectId: current.projectId, taskId: current.id, limit: 30 }) as Page<EventItem>;
        let shown = events.items;
        let activityCursor = events.next;
        while (activityCursor != null && shown.length < keepActivity) {
          const page = await call("activity", { projectId: current.projectId, taskId: current.id, limit: 30, after: activityCursor }) as Page<EventItem>;
          shown = [...shown, ...page.items];
          activityCursor = page.next;
        }
        setActivity(shown);
        setActivityNext(activityCursor);
        depthRef.current.activity = shown.length;
        await loadTaskHistory(current.projectId, current.id);
        setReviewPacket(await call("review", { taskId: current.id }) as ReviewPacket);
        setHandoff(await call("handoff", { taskId: current.id }) as HandoffPacket);
        setReadyQueue([]); setClaimQueue([]); setActiveQueue([]); setReviewQueue([]); setBlockedQueue([]); setHomeCatalog({});
      } else if (loc.projectId) {
        const parent = await call("project", { projectId: loc.projectId }) as Project;
        setProject(parent);
        const args: Record<string, unknown> = { projectId: parent.id, limit: 30 };
        if (filter.status) args.status = filter.status;
        if (filter.priority) args.priority = Number(filter.priority);
        if (filter.owner) args.owner = filter.owner;
        const first = await call("tasks", args) as Page<Task>;
        let pageItems = first.items;
        let next = first.next;
        while (next != null && pageItems.length < keepTasks) {
          const page = await call("tasks", { ...args, after: next }) as Page<Task>;
          pageItems = [...pageItems, ...page.items];
          next = page.next;
        }
        setTasks(pageItems);
        setTaskNext(next);
        depthRef.current.tasks = pageItems.length;
        await fillCatalog(parent.id, pageItems);
        const events = await call("activity", { projectId: parent.id, limit: 30 }) as Page<EventItem>;
        let shown = events.items;
        let activityCursor = events.next;
        while (activityCursor != null && shown.length < keepActivity) {
          const page = await call("activity", { projectId: parent.id, limit: 30, after: activityCursor }) as Page<EventItem>;
          shown = [...shown, ...page.items];
          activityCursor = page.next;
        }
        setActivity(shown);
        setActivityNext(activityCursor);
        depthRef.current.activity = shown.length;
        setTask(null);
        setTaskHistory([]);
        setReviewPacket(null);
        setHandoff(null);
        setReadyQueue([]); setClaimQueue([]); setActiveQueue([]); setReviewQueue([]); setBlockedQueue([]); setHomeCatalog({});
      } else {
        setProject(null); setTask(null); setTasks([]); setActivity([]); setTaskHistory([]); setCatalog({});
        setReviewPacket(null); setHandoff(null);
        setTaskNext(null); setActivityNext(null);
        await loadHome(actor, listed.items, listed.next);
      }
      if (quiet) setFault(null);
    } catch (error) { setFault(error as Fault); }
    finally { if (quiet) refreshRef.current = false; else { setBusy(false); busyRef.current = false; } }
  }, [actor, call, fillCatalog, filter, loadHome, loadProjects, loadTaskHistory, loc.projectId, loc.taskId, token]);

  useEffect(() => { void load(); }, [load, tick]);
  useEffect(() => {
    if (!token || !actor) return;
    const refresh = () => { if (document.visibilityState === "visible") void load(true); };
    const id = setInterval(() => void load(true), 8000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", refresh); };
  }, [actor, load, token]);

  async function mutate(action: string, args: Record<string, unknown>) {
    setBusy(true); busyRef.current = true; setFault(null);
    try { await call(action, args); await load(); }
    catch (error) { setFault(error as Fault); }
    finally { setBusy(false); busyRef.current = false; }
  }

  async function more(kind: "projects" | "tasks" | "activity") {
    setBusy(true); busyRef.current = true; setFault(null);
    try {
      if (kind === "projects" && projectNext != null) {
        const page = await call("projects", { limit: 30, after: projectNext }) as Page<Project>;
        setProjects(items => [...items, ...page.items]);
        setProjectNext(page.next);
        depthRef.current.projects += page.items.length;
      } else if (kind === "tasks" && taskNext != null && project) {
        const args: Record<string, unknown> = { projectId: project.id, limit: 30, after: taskNext };
        if (!loc.taskId && filter.status) args.status = filter.status;
        if (!loc.taskId && filter.priority) args.priority = Number(filter.priority);
        if (!loc.taskId && filter.owner) args.owner = filter.owner;
        const page = await call("tasks", args) as Page<Task>;
        setTasks(items => [...items, ...page.items]);
        setTaskNext(page.next);
        depthRef.current.tasks += page.items.length;
        await fillCatalog(project.id, page.items);
      } else if (kind === "activity" && activityNext != null && project) {
        const args: Record<string, unknown> = { projectId: project.id, limit: 30, after: activityNext };
        if (task) args.taskId = task.id;
        const page = await call("activity", args) as Page<EventItem>;
        setActivity(items => [...items, ...page.items]);
        setActivityNext(page.next);
        depthRef.current.activity += page.items.length;
      }
    } catch (error) { setFault(error as Fault); }
    finally { setBusy(false); busyRef.current = false; }
  }

  const review = useMemo(() => tasks.filter(item => item.status === "review"), [tasks]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matched = needle ? tasks.filter(item => item.title.toLowerCase().includes(needle)) : tasks;
    return sortTasks(matched, sort);
  }, [query, sort, tasks]);
  const names = useMemo(() => Object.fromEntries(Object.values(catalog).map(item => [item.id, item.title])), [catalog]);
  const rejection = task?.status === "ready" ? lastReject(taskHistory) : null;

  if (health === "down" && !actor) {
    return (
      <main id="main" className="console wrap">
        <Banner fault={{ status: 0, code: "disconnected", message: "Start the local service with npm run http, then reload." }} onRetry={() => void refreshHealth()} />
      </main>
    );
  }

  if (!actor) {
    return (
      <main id="main" className="console wrap narrow">
        <p className="eyebrow">First run</p>
        <h1>Sign in to this workspace</h1>
        <p>After <code>npm run setup</code>, keys live in <code>.local/workspace</code>. Humans who create and review work paste <code>reviewer.key</code>. Agents use <code>worker.key</code> or <code>peer.key</code>. Copy a key without printing it. The console keeps the key in memory and never writes it to browser storage. A full page reload signs you out.</p>
        <p>Headless project management for humans and AI agents. Seed Station atlas with <code>npm run seed</code>, or bring an existing repository with <code>npm run bring</code>. Independent tasks can be ready together. Different workers can claim different ready tasks. A reviewer inspects submitted work before dependent tasks proceed.</p>
        {health === "checking" && <p>Checking the local service…</p>}
        {fault && <Banner fault={fault} />}
        <form className="stack" onSubmit={signIn}>
          <label>Workspace key<input type="password" autoComplete="off" value={draft} onChange={e => setDraft(e.target.value)} required /></label>
          <button className="btn solid" disabled={busy || !draft.trim()}>{busy ? "Checking…" : "Continue"}</button>
        </form>
        <p className="caption">Need a workspace? Follow the <a href="/docs/">quick start</a>, then run <code>npm run setup</code> and <code>npm run seed</code>. After sign-in, open Station atlas: Verify station names and Draft legend are ready, and Publish the map stays blocked until both are approved.</p>
      </main>
    );
  }

  return (
    <main id="main" className="console wrap">
      <div className="console-bar">
        <div>
          <p className="eyebrow">Signed in</p>
          <strong>{actor.name}</strong> · {actor.role}
        </div>
        <div className="actions">
          <a className="btn" href="/docs/tutorial.html">Tutorial</a>
          <button className="btn" type="button" onClick={() => { setActor(null); setToken(""); setProjects([]); setProject(null); setTask(null); setTasks([]); setActivity([]); setTaskHistory([]); setReadyQueue([]); setClaimQueue([]); setActiveQueue([]); setReviewQueue([]); setBlockedQueue([]); setHomeCatalog({}); setReviewPacket(null); setHandoff(null); setFault(null); go("/console/"); }}>Sign out</button>
        </div>
      </div>
      {health === "down" && <Banner fault={{ status: 0, code: "disconnected", message: "The local service stopped responding." }} onRetry={() => void refreshHealth()} />}
      {fault && <Banner fault={fault} onRetry={() => void load()} />}
      {busy && <p className="muted" aria-live="polite">Loading workspace data…</p>}

      {!loc.projectId && !loc.taskId && (
        <>
          {actor.role === "worker" ? (
            <section>
              <h1>Ready work</h1>
              <p className="muted">Claim a ready task from an open project. Other ready tasks stay available to other workers. The claim uses the version shown here.</p>
              <h2>Ready work queue</h2>
              {readyQueue.length === 0 ? <p className="empty">No ready tasks in open projects. Check back after a reviewer creates work or a claim is released.</p> :
                <ul className="cards">{readyQueue.map(item => (
                  <li key={item.id} className="panel">
                    <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                      <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                      <span className="muted">{item.projectTitle} · Priority {item.priority} · version {item.version}</span>
                    </button>
                    <button className="btn solid" type="button" onClick={() => void mutate("claim", { taskId: item.id, version: item.version })}>Claim task</button>
                  </li>
                ))}</ul>}
              <h2>My claims</h2>
              {claimQueue.length === 0 ? <p className="empty">You have no active claims. Claim ready work to start a lease.</p> :
                <ul className="cards">{claimQueue.map(item => (
                  <li key={item.id}>
                    <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                      <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                      <span className="muted">{item.projectTitle} · {remaining(item.expiresAt, Date.now())} · expires {stamp(item.expiresAt)}</span>
                    </button>
                  </li>
                ))}</ul>}
            </section>
          ) : (
            <section>
              <h1>Waiting for review</h1>
              <p className="muted">Submitted tasks from open projects appear here. Open a task to reject or approve it. Approval can make zero, one, or several dependent tasks ready.</p>
              {reviewQueue.length === 0 ? <p className="empty">No tasks are waiting for review.</p> :
                <ul className="cards">{reviewQueue.map(item => (
                  <li key={item.id}>
                    <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                      <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                      <span className="muted">{item.projectTitle} · Priority {item.priority} · {item.owner ?? "Unclaimed"}</span>
                    </button>
                  </li>
                ))}</ul>}
            </section>
          )}
          <section className="queue">
            <h2>Active work</h2>
            <p className="muted">Each active task has one owner. Independent tasks can be active together.</p>
            {activeQueue.length === 0 ? <p className="empty">No active claims.</p> :
              <ul className="cards">{activeQueue.map(item => (
                <li key={item.id}>
                  <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                    <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                    <span className="muted">{item.projectTitle} · Owner {item.owner ?? "Unclaimed"} · {remaining(item.expiresAt, Date.now())}</span>
                  </button>
                </li>
              ))}</ul>}
          </section>
          {actor.role === "worker" && (
            <section className="queue">
              <h2>Waiting for review</h2>
              <p className="muted">Submitted tasks wait here until a reviewer rejects or approves them.</p>
              {reviewQueue.length === 0 ? <p className="empty">No tasks are waiting for review.</p> :
                <ul className="cards">{reviewQueue.map(item => (
                  <li key={item.id}>
                    <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                      <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                      <span className="muted">{item.projectTitle} · {item.owner ?? "Unclaimed"}</span>
                    </button>
                  </li>
                ))}</ul>}
            </section>
          )}
          {actor.role === "reviewer" && (
            <section className="queue">
              <h2>Ready work</h2>
              <p className="muted">Ready tasks can be claimed by workers. A project can have more than one ready task.</p>
              {readyQueue.length === 0 ? <p className="empty">No ready tasks in open projects.</p> :
                <ul className="cards">{readyQueue.map(item => (
                  <li key={item.id}>
                    <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                      <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                      <span className="muted">{item.projectTitle} · Priority {item.priority} · Unclaimed</span>
                    </button>
                  </li>
                ))}</ul>}
            </section>
          )}
          <section className="queue">
            <h2>Blocked work</h2>
            <p className="muted">Only tasks with unmet prerequisites stay blocked. The unfinished names are listed on each task.</p>
            {blockedQueue.length === 0 ? <p className="empty">No blocked tasks in open projects.</p> :
              <ul className="cards">{blockedQueue.map(item => {
                const blockers = unfinishedPrereqs(item, homeCatalog);
                return (
                  <li key={item.id}>
                    <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                      <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                      <span className="muted">{item.projectTitle} · Priority {item.priority}</span>
                      {blockers.length > 0 && <span className="muted">Unfinished prerequisites: {blockers.join(", ")}</span>}
                    </button>
                  </li>
                );
              })}</ul>}
          </section>
          <section>
            <div className="row">
              <h2>Projects</h2>
            </div>
            {projects.length === 0 ? <p className="empty">No projects yet. {actor.role === "reviewer" ? "Create the first project to begin." : "Ask a reviewer to create a project."}</p> :
              <ul className="cards">{projects.map(item => (
                <li key={item.id}>
                  <button className="card-link" type="button" onClick={() => go("/console/projects/" + item.id)}>
                    <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                    <span className="muted">{item.description}</span>
                  </button>
                </li>
              ))}</ul>}
            {projectNext != null && <button className="btn" type="button" onClick={() => void more("projects")}>Load more projects</button>}
            {actor.role === "reviewer" && <ProjectForm onCreate={values => mutate("project_create", values)} />}
          </section>
        </>
      )}

      {project && !task && (
        <section>
          <p><button className="text-link" type="button" onClick={() => go("/console/")}>All projects</button></p>
          <div className="row"><h1>{project.title}</h1><Pill status={project.status} /></div>
          <p>{project.description}</p>
          {project.repository && <p className="muted">Registered repository: <code>{project.repository}</code>. RenderRepo inspects Git there with fixed read-only commands. It does not write files or fetch URLs.</p>}
          {project.counts && <p className="counts">{Object.entries(project.counts).map(([name, n]) => <span key={name}><Pill status={name} /> {n}</span>)}</p>}
          <form className="filters" onSubmit={e => { e.preventDefault(); void load(); }}>
            <label>Status
              <select value={filter.status} onChange={e => setFilter({ ...filter, status: e.target.value })}>
                <option value="">All</option>
                {["ready", "blocked", "active", "review", "done"].map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>Priority
              <select value={filter.priority} onChange={e => setFilter({ ...filter, priority: e.target.value })}>
                <option value="">All</option>
                {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>Owner<input value={filter.owner} onChange={e => setFilter({ ...filter, owner: e.target.value })} placeholder="worker" /></label>
            <button className="btn" type="submit">Apply filters</button>
          </form>
          <form className="filters" onSubmit={e => e.preventDefault()}>
            <label>Search tasks<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Task name" /></label>
            <label>Sort
              <select value={sort} onChange={e => setSort(e.target.value as SortMode)}>
                <option value="priority">Priority then name</option>
                <option value="updated">Recently updated</option>
              </select>
            </label>
          </form>
          {review.length > 0 && actor.role === "reviewer" && <p className="banner">{review.length} task{review.length === 1 ? "" : "s"} waiting for review.</p>}
          {visible.length === 0 ? <p className="empty">No tasks match this view.</p> :
            <ul className="cards">{visible.map(item => {
              const blockers = item.status === "blocked" ? unfinishedPrereqs(item, catalog) : [];
              return (
                <li key={item.id}>
                  <button className="card-link" type="button" onClick={() => go("/console/tasks/" + item.id)}>
                    <span className="row"><strong>{item.title}</strong><Pill status={item.status} /></span>
                    <span className="muted">Priority {item.priority} · {item.owner ?? "Unclaimed"} · version {item.version}{item.status === "active" && item.expiresAt ? " · claim " + remaining(item.expiresAt, Date.now()) : ""}</span>
                    {blockers.length > 0 && <span className="muted">Unfinished prerequisites: {blockers.join(", ")}</span>}
                  </button>
                </li>
              );
            })}</ul>}
          {taskNext != null && <button className="btn" type="button" onClick={() => void more("tasks")}>Load more tasks</button>}
          {actor.role === "reviewer" && <TaskForm onCreate={values => mutate("task_create", { ...values, projectId: project.id })} />}
          <Activity items={activity} names={names} next={activityNext} onMore={() => void more("activity")} onOpen={id => go("/console/tasks/" + id)} />
        </section>
      )}

      {task && project && (
        <TaskDetail
          actor={actor} project={project} task={task} tasks={tasks} activity={activity}
          activityNext={activityNext} rejection={rejection} lookup={catalog}
          reviewPacket={reviewPacket} handoff={handoff}
          onBack={() => go("/console/projects/" + project.id)}
          onOpen={id => go("/console/tasks/" + id)}
          onMutate={mutate}
          onReload={() => void load()}
          onMore={() => void more("activity")}
        />
      )}
    </main>
  );
}

function ProjectForm({ onCreate }: { onCreate: (values: Record<string, unknown>) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState(2);
  const [repository, setRepository] = useState("");
  return (
    <form className="stack panel" onSubmit={e => { e.preventDefault(); onCreate({ title, description, priority, ...(repository ? { repository } : {}) }); setTitle(""); setDescription(""); setRepository(""); }}>
      <h2>Create project</h2>
      <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required maxLength={160} /></label>
      <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} required maxLength={4000} /></label>
      <label>Priority<input type="number" min={1} max={5} value={priority} onChange={e => setPriority(Number(e.target.value))} /></label>
      <label>Repository path<input value={repository} onChange={e => setRepository(e.target.value)} placeholder="/absolute/path/to/repository" /></label>
      <p className="muted">Optional. Use an absolute path you selected. RenderRepo will store that path and later inspect Git with fixed read-only commands. It will not scan your home directory, write the repository, run task text as a command, or fetch URLs.</p>
      <button className="btn solid">Create project</button>
    </form>
  );
}

function TaskForm({ onCreate }: { onCreate: (values: Record<string, unknown>) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState(2);
  const [acceptance, setAcceptance] = useState("");
  return (
    <form className="stack panel" onSubmit={e => { e.preventDefault(); onCreate({ title, description, priority, ...(acceptance ? { acceptance } : {}) }); setTitle(""); setDescription(""); setAcceptance(""); }}>
      <h2>Create task</h2>
      <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required maxLength={160} /></label>
      <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} required maxLength={4000} /></label>
      <label>Acceptance criteria<textarea value={acceptance} onChange={e => setAcceptance(e.target.value)} maxLength={4000} /></label>
      <label>Priority<input type="number" min={1} max={5} value={priority} onChange={e => setPriority(Number(e.target.value))} /></label>
      <button className="btn solid">Create task</button>
    </form>
  );
}

function TaskDetail({ actor, project, task, tasks, activity, activityNext, rejection, lookup, reviewPacket, handoff, onBack, onOpen, onMutate, onReload, onMore }: {
  actor: Actor; project: Project; task: Task; tasks: Task[]; activity: EventItem[];
  activityNext: number | null; rejection: string | null; lookup: Record<string, Task>;
  reviewPacket: ReviewPacket | null; handoff: HandoffPacket | null;
  onBack: () => void; onOpen: (id: string) => void;
  onMutate: (action: string, args: Record<string, unknown>) => Promise<void>;
  onReload: () => void;
  onMore: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [priority, setPriority] = useState(task.priority);
  const [acceptance, setAcceptance] = useState(task.acceptance ?? "");
  const [summary, setSummary] = useState("");
  const [checks, setChecks] = useState("");
  const [risks, setRisks] = useState("");
  const [commit, setCommit] = useState("");
  const [branch, setBranch] = useState("");
  const [addressed, setAddressed] = useState(false);
  const [comment, setComment] = useState("");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState("progress");
  const [reference, setReference] = useState("");
  const [result, setResult] = useState(task.result ?? "");
  const [reason, setReason] = useState("");
  const [requires, setRequires] = useState("");
  const [now, setNow] = useState(Date.now());
  const [expiredNotice, setExpiredNotice] = useState(false);
  const seen = useRef({ id: task.id, version: task.version });
  useEffect(() => {
    if (seen.current.id === task.id && seen.current.version === task.version) return;
    seen.current = { id: task.id, version: task.version };
    setTitle(task.title); setDescription(task.description); setPriority(task.priority); setAcceptance(task.acceptance ?? ""); setResult(task.result ?? ""); setSummary(""); setChecks(""); setRisks(""); setCommit(""); setBranch(""); setAddressed(false);
    setComment(""); setNote(""); setReference(""); setReason(""); setRequires("");
  }, [task]);
  useEffect(() => {
    if (task.status !== "active") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [task.status, task.id]);
  const queued = task.status === "ready" || task.status === "blocked";
  const expired = task.status === "active" && task.expiresAt != null && task.expiresAt <= now;
  const asked = useRef(false);
  useEffect(() => { setExpiredNotice(false); asked.current = false; }, [task.id]);
  useEffect(() => { if (expired) setExpiredNotice(true); }, [expired]);
  useEffect(() => {
    if (!expired) { asked.current = false; return; }
    if (asked.current) return;
    asked.current = true;
    onReload();
  }, [expired, onReload]);
  const holder = actor.role === "worker" && task.status === "active" && !expired && task.owner === actor.name && task.claimId;
  const lease = { taskId: task.id, version: task.version, claimId: task.claimId };
  const target = { taskId: task.id, version: task.version };
  const names = Object.fromEntries([...tasks, ...Object.values(lookup)].map(item => [item.id, item.title]));
  const blockers = unfinishedPrereqs(task, { ...lookup, ...Object.fromEntries(tasks.map(item => [item.id, item])) });

  return (
    <section>
      <p><button className="text-link" type="button" onClick={onBack}>{project.title}</button></p>
      <div className="row"><h1>{task.title}</h1><Pill status={task.status} /></div>
      <p>{task.description}</p>
      {task.acceptance && <p className="panel"><strong>Acceptance criteria.</strong> {task.acceptance}</p>}
      {handoff && (
        <div className="stack panel">
          <h2>Handoff</h2>
          <p className="muted">Recorded facts only. No generated summary. {handoff.notice ?? ""}</p>
          <p><strong>Objective.</strong> {handoff.project.objective}</p>
          {handoff.task.acceptance && <p><strong>Acceptance.</strong> {handoff.task.acceptance}</p>}
          <p><strong>Readiness.</strong> {handoff.readiness.reason}</p>
          {handoff.readiness.blockers.length > 0 && <ul>{handoff.readiness.blockers.map(item => <li key={item.title}>{item.title} is {item.status}{item.result ? " · " + item.result : ""}</li>)}</ul>}
          <p><strong>Owner.</strong> {handoff.owner.name ?? "Unclaimed"}{handoff.owner.expiresAt ? " until " + stamp(handoff.owner.expiresAt) : ""}</p>
          {handoff.decisions.length > 0 && <p><strong>Latest decision.</strong> {handoff.decisions.at(-1)?.text}</p>}
          {handoff.progress.length > 0 && <p><strong>Latest progress.</strong> {handoff.progress.at(-1)?.text}</p>}
          {handoff.review.latestRejection && <p className="banner warn"><strong>Previous review.</strong> {handoff.review.latestRejection.reason}</p>}
          {handoff.artifacts.length > 0 && <p><strong>Artifact.</strong> {handoff.artifacts.at(-1)?.text}{handoff.artifacts.at(-1)?.reference ? " · " + handoff.artifacts.at(-1)?.reference : ""}</p>}
          <p><strong>Next permitted actions.</strong> {handoff.next.join(", ")}</p>
        </div>
      )}
      <p className="banner">{nextAction(actor, task, rejection, expired)}</p>
      {rejection && <p className="banner warn">Latest rejection: {rejection}</p>}
      {(expired || (expiredNotice && task.status === "ready")) && (
        <p className="banner warn">{expired
          ? "This claim expired. Reload the task, then reclaim if it is ready."
          : "This claim expired. The task is ready again. Claim it if you still intend to do the work."}
          {expired && <> {" "}<button className="text-link" type="button" onClick={onReload}>Reload task</button></>}
        </p>
      )}
      {task.status === "active" && <p className="muted" aria-live="polite">Claim time: {remaining(task.expiresAt, now)}</p>}
      <dl className="meta">
        <div><dt>Priority</dt><dd>{task.priority}</dd></div>
        <div><dt>Owner</dt><dd>{task.owner ?? "Unclaimed"}</dd></div>
        <div><dt>Version</dt><dd>{task.version}</dd></div>
        <div><dt>Claim expires</dt><dd>{stamp(task.expiresAt)}</dd></div>
        {task.status === "active" && <div><dt>Remaining claim time</dt><dd>{remaining(task.expiresAt, now)}</dd></div>}
      </dl>
      <h2>Prerequisites</h2>
      {task.requires.length === 0 ? <p className="empty">No prerequisites. This task is not blocked by other work.</p> :
        <ul>{task.requires.map(id => <li key={id}><button className="text-link" type="button" onClick={() => onOpen(id)}>{names[id] ?? id}</button>
          {actor.role === "reviewer" && queued && <> · <button className="text-link" type="button" onClick={() => void onMutate("dependency", { ...target, requires: id, remove: true })}>Remove</button></>}</li>)}</ul>}
      {task.status === "blocked" && blockers.length > 0 && <p className="muted">Unfinished prerequisites: {blockers.join(", ")}</p>}
      {task.status === "ready" && <p className="muted">Ready because every prerequisite is approved and no live claim is held.</p>}
      {actor.role === "reviewer" && queued && (
        <form className="inline" onSubmit={e => { e.preventDefault(); if (requires) void onMutate("dependency", { ...target, requires }); }}>
          <label>Add prerequisite
            <select value={requires} onChange={e => setRequires(e.target.value)}>
              <option value="">Select a task</option>
              {tasks.filter(item => item.id !== task.id && !task.requires.includes(item.id)).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          <button className="btn">Add dependency</button>
        </form>
      )}
      {actor.role === "reviewer" && queued && (
        <form className="stack panel" onSubmit={e => { e.preventDefault(); void onMutate("task_edit", { ...target, title, description, priority, ...(acceptance ? { acceptance } : {}) }); }}>
          <h2>Edit queued task</h2>
          <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required /></label>
          <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} required /></label>
          <label>Acceptance criteria<textarea value={acceptance} onChange={e => setAcceptance(e.target.value)} /></label>
          <label>Priority<input type="number" min={1} max={5} value={priority} onChange={e => setPriority(Number(e.target.value))} /></label>
          <button className="btn">Save changes</button>
        </form>
      )}
      {actor.role === "worker" && task.status === "ready" && <button className="btn solid" type="button" onClick={() => void onMutate("claim", target)}>Claim task</button>}
      {task.status === "blocked" && <p className="banner">This task stays blocked until every prerequisite is approved.</p>}
      {holder && (
        <div className="stack panel">
          <h2>Current claim</h2>
          <p className="muted">Claim time: {remaining(task.expiresAt, now)}</p>
          <div className="actions">
            <button className="btn" type="button" onClick={() => void onMutate("renew", lease)}>Renew claim</button>
            <button className="btn" type="button" onClick={() => void onMutate("release", lease)}>Release claim</button>
          </div>
          <form className="stack" onSubmit={e => { e.preventDefault(); void onMutate("note", { ...lease, kind, text: note, ...(reference ? { reference } : {}) }); setNote(""); }}>
            <label>Kind
              <select value={kind} onChange={e => setKind(e.target.value)}>
                <option value="progress">Progress</option>
                <option value="decision">Decision</option>
                <option value="evidence">Evidence</option>
              </select>
            </label>
            <label>Note<textarea value={note} onChange={e => setNote(e.target.value)} required /></label>
            <label>Reference<input value={reference} onChange={e => setReference(e.target.value)} placeholder="memory:evidence:example or https://…" /></label>
            <button className="btn">Record note</button>
          </form>
          <form className="stack" onSubmit={e => {
            e.preventDefault();
            const submission = {
              summary: summary || result,
              ...(branch ? { branch } : {}),
              ...(commit ? { commit } : {}),
              ...(checks ? { checks: [{ name: "reported check", outcome: "unknown" as const, detail: checks }] } : {}),
              ...(risks ? { risks } : {}),
              ...(task.acceptance ? { criteria: [{ text: task.acceptance, addressed }] } : {})
            };
            void onMutate("submit", { ...lease, result, submission });
          }}>
            <label>Result<textarea value={result} onChange={e => setResult(e.target.value)} required /></label>
            <label>Change summary<textarea value={summary} onChange={e => setSummary(e.target.value)} /></label>
            <label>Branch<input value={branch} onChange={e => setBranch(e.target.value)} /></label>
            <label>Commit<input value={commit} onChange={e => setCommit(e.target.value)} placeholder="Optional hex commit id" /></label>
            <label>Checks you ran<textarea value={checks} onChange={e => setChecks(e.target.value)} /></label>
            <label>Remaining risks<textarea value={risks} onChange={e => setRisks(e.target.value)} /></label>
            {task.acceptance && <label className="row"><input type="checkbox" checked={addressed} onChange={e => setAddressed(e.target.checked)} /> I addressed the acceptance criteria</label>}
            <p className="muted">Checks you type here are agent-reported. RenderRepo does not re-run them. If a repository is registered, RenderRepo inspects Git itself.</p>
            <button className="btn solid">Submit for review</button>
          </form>
        </div>
      )}
      {task.result && <p className="panel"><strong>Latest result.</strong> {task.result}</p>}
      {reviewPacket && (task.status === "review" || task.status === "done" || reviewPacket.whatChanged) && (
        <div className="stack panel">
          <h2>What changed</h2>
          <p>{reviewPacket.whatChanged ?? "No submission summary is stored."}</p>
          {reviewPacket.patch && <pre className="patch">{reviewPacket.patch}</pre>}
          <h2>What evidence supports it</h2>
          <p><strong>Agent-reported.</strong> {reviewPacket.evidence.reported.label}. These checks were not re-run by RenderRepo.</p>
          {reviewPacket.evidence.reported.checks.length === 0 ? <p className="empty">No checks were reported.</p> :
            <ul>{reviewPacket.evidence.reported.checks.map((item, index) => <li key={index}>{item.name}: {item.outcome}{item.detail ? " · " + item.detail : ""}</li>)}</ul>}
          <p><strong>Verified by RenderRepo.</strong> {reviewPacket.evidence.verified.label}.</p>
          {reviewPacket.evidence.verified.snapshot ? <p className="muted">HEAD {reviewPacket.evidence.verified.snapshot.head ?? "none"} · branch {reviewPacket.evidence.verified.snapshot.branch ?? "none"} · dirty {String(reviewPacket.evidence.verified.snapshot.dirty)}</p> : <p className="empty">No registered repository was inspected at submit time.</p>}
          <h2>What remains uncertain</h2>
          {reviewPacket.evidence.changedSinceSubmit && <p className="banner warn">The registered working tree or HEAD changed after submission.</p>}
          {reviewPacket.uncertainty.length === 0 ? <p className="empty">No extra uncertainty was recorded.</p> : <ul>{reviewPacket.uncertainty.map(item => <li key={item}>{item}</li>)}</ul>}
          <h2>What am I approving?</h2>
          <p>{reviewPacket.approving}</p>
        </div>
      )}
      <h2>Notes and evidence</h2>
      {activity.filter(item => item.action === "note").length === 0
        ? <p className="empty">No notes yet. The holder can record progress, a decision or evidence while the claim is live. Evidence references are stored and never fetched.</p>
        : <ul>{activity.filter(item => item.action === "note").map(item => (
          <li key={item.seq}><strong>{item.actor}</strong> · {describe(item, names)}</li>
        ))}</ul>}
      {actor.role === "reviewer" && task.status !== "done" && (
        <form className="stack panel" onSubmit={e => { e.preventDefault(); void onMutate("comment", { ...target, text: comment }); setComment(""); }}>
          <h2>Comment</h2>
          <label>Comment<textarea value={comment} onChange={e => setComment(e.target.value)} required /></label>
          <button className="btn">Add comment</button>
        </form>
      )}
      {actor.role === "reviewer" && task.status === "review" && (
        <div className="stack panel">
          <h2>Review submitted work</h2>
          <form className="stack" onSubmit={e => { e.preventDefault(); void onMutate("reject", { ...target, reason }); }}>
            <label>Rejection reason<textarea value={reason} onChange={e => setReason(e.target.value)} required /></label>
            <button className="btn">Reject and request revision</button>
          </form>
          <button className="btn solid" type="button" onClick={() => void onMutate("approve", target)}>Accept result</button>
        </div>
      )}
      <Activity items={activity} names={names} next={activityNext} onMore={onMore} onOpen={onOpen} />
    </section>
  );
}

function Activity({ items, names, next, onMore, onOpen }: { items: EventItem[]; names: Record<string, string>; next: number | null; onMore: () => void; onOpen: (id: string) => void }) {
  return (
    <section>
      <h2>Activity</h2>
      {items.length === 0 ? <p className="empty">No activity yet.</p> :
        <ol className="timeline">{items.map(item => (
          <li key={item.seq}>
            {item.taskId ? (
              <button className="text-link" type="button" aria-label={"Open related task from activity " + item.seq} onClick={() => onOpen(item.taskId!)}>
                <strong>{item.action}</strong> · {item.actor} · {stamp(item.at)}
                <span>{describe(item, names)}</span>
              </button>
            ) : (
              <><strong>{item.action}</strong> · {item.actor} · {stamp(item.at)}
                <p>{describe(item, names)}</p></>
            )}
          </li>
        ))}</ol>}
      {next != null && <button className="btn" type="button" onClick={onMore}>Load more activity</button>}
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
