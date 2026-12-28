import "../scripts/runtime.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { client } from "../examples/client.mjs";

process.env.RR_QUIET = "1";
const home = resolve(process.env.RR_HOME ?? ".local/workspace");
if (!existsSync(resolve("dist/main.js"))) {
  console.error("Build first: npm run build");
  process.exit(1);
}
if (!existsSync(resolve(home, "reviewer.key"))) {
  console.error("Workspace missing. From repo-map/work run: npm run setup && npm run seed");
  process.exit(1);
}

const briefs = [
  ["Verify station names", "Compare examples/station-atlas/stations.csv with the expected names in examples/station-atlas/README.md. Record evidence, then submit the corrected names. This task has no prerequisites."],
  ["Publish the map", "Publish the atlas only after station names are approved. This task requires Verify station names."],
  ["Draft legend", "Draft a short legend for the atlas. This task has no prerequisites."]
];

const ok = reply => { assert.equal(reply.status, 200, reply.error?.code); return reply.data; };
const write = args => ({ key: randomUUID(), ...args });
const target = t => ({ taskId: t.id, version: t.version });
const lease = t => ({ ...target(t), claimId: t.claimId });
const step = (n, text) => console.log("STEP " + n + " " + text);

let api = client();
const agent = client("mcp");
const human = async (action, args) => ok(await api.call("reviewer", action, args));
const tool = async (action, args) => ok(await agent.tool(action, args));

async function byTitle(projectId, title) {
  const listed = await human("tasks", { projectId, limit: 30 });
  const task = listed.items.find(item => item.title === title);
  assert.ok(task, "Missing task " + title);
  return human("task", { taskId: task.id });
}

try {
  console.log("RenderRepo deterministic demo");
  console.log("This script uses the real API and MCP server. It does not call a model or edit examples/station-atlas.");
  const tools = await agent.connect();
  assert.ok(tools.some(t => t.name === "tasks"));

  const listed = await human("projects", { status: "open", limit: 30 });
  let project = listed.items.find(item => item.title === "Station atlas");
  if (!project) {
    project = await human("project_create", write({
      title: "Station atlas",
      description: "Correct the sample station names in examples/station-atlas, then publish the map.",
      priority: 1,
      reference: "memory:project:atlas"
    }));
    const created = [];
    for (const [index, [title, description]] of briefs.entries()) {
      created.push(await human("task_create", write({
        projectId: project.id, title, description, priority: index === 0 ? 1 : 2
      })));
    }
    await human("dependency", write({ ...target(created[1]), requires: created[0].id }));
  }

  let survey = await byTitle(project.id, "Verify station names");
  let publish = await byTitle(project.id, "Publish the map");
  let legend = await byTitle(project.id, "Draft legend");
  if (survey.status !== "ready") {
    console.error("Station atlas is not at the start of the handoff. Reset with:");
    console.error("  npm run demo:reset && npm run setup && npm run seed");
    process.exit(1);
  }

  step(1, "Why the task is ready");
  assert.equal(survey.status, "ready");
  assert.equal(survey.requires.length, 0);
  assert.equal(publish.status, "blocked");
  console.log("  Verify station names is ready: no prerequisites, unclaimed.");
  console.log("  Publish the map is blocked until Verify station names is approved.");
  console.log("  Draft legend is ready and stays available after this demo.");
  const blockedClaim = await agent.tool("claim", write(target(publish)));
  assert.equal(blockedClaim.status, 409);
  console.log("  Claiming the blocked task is rejected (" + blockedClaim.error.code + ").");
  const ready = async () => (await tool("tasks", { projectId: project.id, status: "ready" })).items.map(t => t.id);
  const initialReady = await ready();
  assert.equal(initialReady.length, 2);
  assert.ok(initialReady.includes(survey.id) && initialReady.includes(legend.id));

  step(2, "Which actor owns it");
  const observed = target(survey);
  survey = await tool("claim", write(observed));
  assert.equal(survey.status, "active");
  assert.equal(survey.owner, "worker");
  console.log("  worker claimed Verify station names. Owner is worker.");

  step(3, "Why a competing claim is rejected");
  const competing = await api.call("peer", "claim", write(observed));
  assert.equal(competing.status, 409);
  survey = await human("task", { taskId: survey.id });
  assert.equal(survey.owner, "worker");
  console.log("  peer claimed the same observed version and received " + competing.error.code + ".");
  console.log("  The task stays owned by worker.");

  step(4, "What context and evidence accompany the work");
  const fixture = readFileSync(new URL("../examples/station-atlas/stations.csv", import.meta.url), "utf8");
  assert.match(fixture, /South Terminus/);
  const progress = write({ ...lease(survey), kind: "progress", text: "Compared stations.csv with examples/station-atlas/README.md" });
  survey = await tool("note", progress);
  assert.deepEqual(await tool("note", progress), survey);
  survey = await tool("note", write({
    ...lease(survey), kind: "evidence",
    text: "south is listed as South Terminus; the fixture README expects South Terminal",
    reference: "memory:evidence:station-atlas-csv"
  }));
  survey = await tool("submit", write({ ...lease(survey), result: "Checked north only" }));
  assert.equal(survey.status, "review");
  assert.ok(!(await ready()).includes(publish.id));
  console.log("  Worker recorded a progress note and an evidence reference, then submitted an incomplete result.");
  console.log("  RenderRepo stored the notes. It did not open or modify the CSV.");

  step(5, "How human rejection leads to revision");
  survey = await human("reject", write({ ...target(survey), reason: "South is still South Terminus. Correct both terminals." }));
  assert.equal(survey.status, "ready");
  const notes = await tool("activity", { projectId: project.id, taskId: survey.id });
  assert.equal(notes.items.at(-1).details.reason, "South is still South Terminus. Correct both terminals.");
  console.log("  Reviewer rejected the result. The task is ready again. The reason stays in activity.");
  survey = await tool("claim", write(target(survey)));
  survey = await tool("note", write({
    ...lease(survey), kind: "decision",
    text: "Use South Terminal from the fixture README",
    reference: "memory:evidence:station-atlas-readme"
  }));
  survey = await tool("submit", write({ ...lease(survey), result: "North Terminal and South Terminal verified against the fixture README" }));
  console.log("  Worker reclaimed, recorded the revision, and submitted again.");

  step(6, "How approval unlocks dependent work");
  survey = await human("approve", write(target(survey)));
  publish = await human("task", { taskId: publish.id });
  assert.equal(survey.status, "done");
  assert.equal(publish.status, "ready");
  assert.ok((await ready()).includes(publish.id));
  const summary = await human("project", { projectId: project.id });
  assert.equal(summary.counts.done, 1);
  assert.equal(summary.counts.ready, 2);
  const history = await human("activity", { projectId: project.id });
  console.log("  Approval marked Verify station names done. Publish the map is now ready.");
  console.log("  Project counts: 1 done, 2 ready. Events: " + history.items.length + ".");

  step(7, "How another session resumes without losing project state");
  await agent.close();
  await api.close();
  api = client();
  assert.deepEqual(await human("project", { projectId: project.id }), summary);
  assert.deepEqual(await human("activity", { projectId: project.id }), history);
  assert.deepEqual(await human("task", { taskId: survey.id }), survey);
  const resumedLegend = await human("task", { taskId: legend.id });
  assert.equal(resumedLegend.status, "ready");
  console.log("  Restarted API process. Project, approved task, activity and remaining ready work are unchanged.");
  console.log("PASS authenticated API + MCP discovery, 3 tasks, dependency blocked");
  console.log("PASS exclusive claim, competing claim rejected, evidence recorded, rejection preserved");
  console.log("PASS approval unlocks dependent, 1 done / 3 total,", history.items.length, "events");
  console.log("PASS process restart, project", project.id);
  console.log("Return to the open console tab. It refreshes while the tab stays open. After a reload, sign in again with reviewer.key.");
  console.log("A later included MCP client or the documented Cursor agent CLI path can claim Draft legend or Publish the map. This demo did not run a model.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error("If the workspace is half-finished, reset with: npm run demo:reset && npm run setup && npm run seed");
  process.exitCode = 1;
} finally {
  await Promise.all([api, agent].filter(c => c.child.exitCode === null).map(c => c.close()));
}
