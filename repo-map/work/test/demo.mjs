import "../scripts/runtime.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { client } from "../examples/client.mjs";

process.env.RR_QUIET = "1";
const isolatedDefault = process.env.RR_HOME == null || process.env.RR_HOME === "";
if (isolatedDefault) process.env.RR_HOME = resolve(".local/demo-workspace");
const home = resolve(process.env.RR_HOME);
if (!existsSync(resolve("dist/main.js"))) {
  console.error("Build first: npm run build");
  process.exit(1);
}

function run(args) {
  const result = spawnSync(process.execPath, args, { env: process.env, encoding: "utf8" });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || "Command failed: " + args.join(" "));
    process.exit(1);
  }
}

if (isolatedDefault) {
  if (existsSync(home)) run(["scripts/workspace.mjs", "reset"]);
  run(["scripts/run.mjs", "init"]);
  run(["scripts/run.mjs", "migrate"]);
  run(["scripts/workspace.mjs", "seed"]);
}

if (!existsSync(resolve(home, "reviewer.key"))) {
  console.error("Workspace missing. From repo-map/work run: npm run setup && npm run seed");
  process.exit(1);
}

const briefs = [
  ["Verify station names", "Compare examples/station-atlas/stations.csv with the expected names in examples/station-atlas/README.md. Record evidence, then submit the corrected names. This task has no prerequisites."],
  ["Publish the map", "Publish the atlas only after both Verify station names and Draft legend are approved."],
  ["Draft legend", "Draft a short legend for the atlas. This task has no prerequisites and can proceed beside Verify station names."]
];

const ok = reply => { assert.equal(reply.status, 200, reply.error?.code); return reply.data; };
const write = args => ({ key: randomUUID(), ...args });
const target = t => ({ taskId: t.id, version: t.version });
const lease = t => ({ ...target(t), claimId: t.claimId });
const step = (n, text) => console.log("STEP " + n + " " + text);

const api = client();
const peerApi = client("api", "peer");
const agent = client("mcp");
const human = async (action, args) => ok(await api.call("reviewer", action, args));
const peerCall = async (action, args) => ok(await peerApi.call("peer", action, args));
const tool = async (action, args) => ok(await agent.tool(action, args));

async function byTitle(projectId, title) {
  const listed = await human("tasks", { projectId, limit: 30 });
  const task = listed.items.find(item => item.title === title);
  assert.ok(task, "Missing task " + title);
  return human("task", { taskId: task.id });
}

try {
  console.log("RenderRepo deterministic parallel demo");
  console.log("Workspace: " + home);
  console.log("This script uses the real API and MCP server. It does not call a model or edit examples/station-atlas.");
  if (isolatedDefault) console.log("Default demo data is isolated. .local/workspace is not reset.");

  const tools = await agent.connect();
  assert.ok(tools.some(t => t.name === "tasks"));

  const listed = await human("projects", { status: "open", limit: 30 });
  let project = listed.items.find(item => item.title === "Station atlas");
  if (!project) {
    project = await human("project_create", write({
      title: "Station atlas",
      description: "Verify station names and draft the legend independently, then publish the map after both are approved.",
      priority: 1,
      reference: "memory:project:atlas"
    }));
    const created = [];
    for (const [index, [title, description]] of briefs.entries()) {
      created.push(await human("task_create", write({
        projectId: project.id, title, description, priority: index === 0 ? 1 : 2
      })));
    }
    const first = await human("dependency", write({ ...target(created[1]), requires: created[0].id }));
    await human("dependency", write({ ...target(first), requires: created[2].id }));
  }

  let survey = await byTitle(project.id, "Verify station names");
  let publish = await byTitle(project.id, "Publish the map");
  let legend = await byTitle(project.id, "Draft legend");
  if (survey.status !== "ready" || legend.status !== "ready" || publish.status !== "blocked") {
    console.error("Station atlas is not at the start of the parallel demo.");
    console.error("Set RR_HOME to a fresh workspace, or run the default isolated demo without RR_HOME.");
    process.exit(1);
  }

  const ready = async () => (await tool("tasks", { projectId: project.id, status: "ready" })).items.map(t => t.id);

  step(1, "Two independent tasks are ready");
  assert.equal(survey.requires.length, 0);
  assert.equal(legend.requires.length, 0);
  const initialReady = await ready();
  assert.equal(initialReady.length, 2);
  assert.ok(initialReady.includes(survey.id) && initialReady.includes(legend.id));
  console.log("  Verify station names and Draft legend are ready together.");
  console.log("  Exclusive ownership applies per task, not per project.");

  step(2, "Two worker identities claim different tasks");
  const surveyObserved = target(survey);
  survey = await tool("claim", write(surveyObserved));
  assert.equal(survey.status, "active");
  assert.equal(survey.owner, "worker");
  legend = await peerCall("claim", write(target(legend)));
  assert.equal(legend.status, "active");
  assert.equal(legend.owner, "peer");
  console.log("  worker claimed Verify station names. peer claimed Draft legend.");
  console.log("  Both tasks are active at the same time.");

  step(3, "A competing claim on an already-owned task fails");
  const competing = await peerApi.call("peer", "claim", write(surveyObserved));
  assert.equal(competing.status, 409);
  survey = await human("task", { taskId: survey.id });
  assert.equal(survey.owner, "worker");
  console.log("  peer claimed the same observed Verify version and received " + competing.error.code + ".");
  console.log("  Verify station names stays owned by worker. Draft legend stays owned by peer.");

  step(4, "A third task depends on both initial tasks");
  publish = await human("task", { taskId: publish.id });
  assert.equal(publish.status, "blocked");
  assert.equal(publish.requires.length, 2);
  assert.ok(publish.requires.includes(survey.id) && publish.requires.includes(legend.id));
  const blockedClaim = await agent.tool("claim", write(target(publish)));
  assert.equal(blockedClaim.status, 409);
  console.log("  Publish the map is blocked on both Verify station names and Draft legend.");
  console.log("  Claiming the blocked task is rejected (" + blockedClaim.error.code + ").");

  step(5, "Approving only one prerequisite leaves the dependent task blocked");
  survey = await tool("submit", write({ ...lease(survey), result: "North Terminal and South Terminal verified against the fixture README" }));
  assert.equal(survey.status, "review");
  survey = await human("approve", write(target(survey)));
  assert.equal(survey.status, "done");
  publish = await human("task", { taskId: publish.id });
  legend = await human("task", { taskId: legend.id });
  assert.equal(publish.status, "blocked");
  assert.equal(legend.status, "active");
  assert.ok(!(await ready()).includes(publish.id));
  console.log("  Approval marked Verify station names done.");
  console.log("  Publish the map stays blocked because Draft legend is not approved.");

  step(6, "Approving both makes the dependent task ready");
  legend = await peerCall("submit", write({ ...lease(legend), result: "Legend drafted for North Terminal and South Terminal" }));
  legend = await human("approve", write(target(legend)));
  publish = await human("task", { taskId: publish.id });
  assert.equal(legend.status, "done");
  assert.equal(publish.status, "ready");
  assert.ok((await ready()).includes(publish.id));
  const summary = await human("project", { projectId: project.id });
  assert.equal(summary.counts.done, 2);
  assert.equal(summary.counts.ready, 1);
  const history = await human("activity", { projectId: project.id });
  console.log("  Approval marked Draft legend done. Publish the map is now ready.");
  console.log("  Project counts: 2 done, 1 ready. Events: " + history.items.length + ".");
  console.log("  RenderRepo coordinated the claims and review. It did not launch the workers.");

  await agent.close();
  await api.close();
  await peerApi.close();
  const resumed = client();
  const again = async (action, args) => ok(await resumed.call("reviewer", action, args));
  assert.deepEqual(await again("project", { projectId: project.id }), summary);
  assert.deepEqual(await again("activity", { projectId: project.id }), history);
  await resumed.close();
  console.log("PASS two independent tasks ready, two owners, competing claim rejected");
  console.log("PASS Publish the map stayed blocked after one approval and became ready after both");
  console.log("PASS process restart, project", project.id);
  if (isolatedDefault) {
    console.log("This demo used " + home + " and left .local/workspace unchanged.");
    console.log("To inspect the result, start HTTP with RR_HOME=" + home + " and sign in with that workspace's reviewer.key.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await Promise.all([api, peerApi, agent].filter(c => c && c.child && c.child.exitCode === null).map(c => c.close()));
}
