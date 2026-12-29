import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { initialize, open, actors } from "../dist/storage.js";
import { Service } from "../dist/service.js";

console.log("SIMULATED EXECUTION through real product interfaces. No model is called.");

const home = mkdtempSync(join(tmpdir(), "rr-payoff-home-"));
const repo = mkdtempSync(join(tmpdir(), "rr-payoff-repo-"));
initialize(home);
const db = open(home, true);
const service = new Service(db, actors(home), 1800_000, Date.now, home);
const token = name => readFileSync(join(home, name + ".key"), "utf8").trim();
const call = (actor, action, args) => {
  const response = service.request(token(actor), action, args);
  if (response.error) throw Error(action + " " + response.error.code + " " + response.error.message);
  return response.data;
};
const write = args => ({ key: randomUUID(), ...args });
const target = task => ({ taskId: task.id, version: task.version });
const lease = task => ({ ...target(task), claimId: task.claimId });

spawnSync("git", ["init", "-q"], { cwd: repo });
spawnSync("git", ["config", "user.email", "payoff@example.test"], { cwd: repo });
spawnSync("git", ["config", "user.name", "Payoff"], { cwd: repo });
writeFileSync(join(repo, "labels.json"), JSON.stringify({ "sku-200": "Red mug" }, null, 2) + "\n");
writeFileSync(join(repo, "check.mjs"), `import { readFileSync } from "node:fs";
const labels = JSON.parse(readFileSync("labels.json","utf8"));
if (labels["sku-200"] !== "Crimson mug") { console.error("FAIL sku-200"); process.exit(1); }
console.log("PASS");
`);
spawnSync("git", ["add", "."], { cwd: repo });
spawnSync("git", ["commit", "-qm", "initial"], { cwd: repo });

const imported = call("reviewer", "project_import", write({
  title: "Shop labels",
  description: "Correct sku-200, then publish the catalog.",
  priority: 1,
  repository: repo,
  tasks: [
    { id: "fix-label", title: "Fix sku-200 label", description: "Change labels.json so sku-200 is Crimson mug, then run node check.mjs.", acceptance: "node check.mjs prints PASS", priority: 1 },
    { id: "publish", title: "Publish catalog", description: "Publish only after the label fix is approved.", acceptance: "Publish after approval", priority: 2, dependsOn: ["fix-label"] }
  ]
}));
const fix = imported.tasks.find(task => task.title === "Fix sku-200 label");
const publish = imported.tasks.find(task => task.title === "Publish catalog");
console.log("1. Human imported the repository and two dependent tasks.");

let claimed = call("worker", "claim", write(target(fix)));
writeFileSync(join(repo, "labels.json"), JSON.stringify({ "sku-200": "Crimson" }, null, 2) + "\n");
claimed = call("worker", "note", write({ ...lease(claimed), kind: "progress", text: "Changed sku-200 to Crimson. check.mjs still fails because the value is not Crimson mug." }));
claimed = call("worker", "note", write({ ...lease(claimed), kind: "decision", text: "Leave the file dirty and release so another session can finish the exact acceptance string." }));
call("worker", "release", write(lease(claimed)));
console.log("2. Session A claimed, made partial progress, recorded a checkpoint and released.");

const handoff = call("peer", "handoff", { taskId: fix.id });
if (!handoff.decisions.some(item => /exact acceptance/.test(item.text))) throw Error("handoff missing decision");
if (handoff.generatedSummary !== null) throw Error("handoff invented a summary");
console.log("3. Session B retrieved the handoff without a new human briefing.");

const resumed = call("peer", "claim", write(target(call("peer", "task", { taskId: fix.id }))));
const rival = service.request(token("worker"), "claim", write(target(resumed)));
if (rival.error?.code !== "stale_version" && rival.error?.code !== "transition")
  throw Error("competing claim was not rejected");
console.log("4. Competing claim failed safely. Owner remains " + resumed.owner + ".");

writeFileSync(join(repo, "labels.json"), JSON.stringify({ "sku-200": "Crimson mug" }, null, 2) + "\n");
const check = spawnSync(process.execPath, ["check.mjs"], { cwd: repo, encoding: "utf8" });
if (check.status !== 0) throw Error("check failed");
const submitted = call("peer", "submit", write({
  ...lease(resumed),
  result: "sku-200 is Crimson mug and node check.mjs printed PASS",
  submission: {
    summary: "Set labels.json sku-200 to Crimson mug",
    checks: [{ name: "node check.mjs", outcome: check.status === 0 ? "passed" : "failed", detail: check.stdout.trim() }],
    criteria: [{ text: "node check.mjs prints PASS", addressed: true }],
    risks: "Working tree is dirty until a later commit"
  }
}));
const review = call("reviewer", "review", { taskId: submitted.id });
if (review.evidence.reported.label !== "agent-reported") throw Error("reported label missing");
if (review.evidence.verified.label !== "verified-by-renderrepo") throw Error("verified label missing");
console.log("5. Session B submitted actual file changes and check evidence.");

call("reviewer", "reject", write({ ...target(submitted), reason: "Commit the label change before approval." }));
console.log("6. Human requested a revision.");

const revision = call("peer", "handoff", { taskId: fix.id });
if (revision.review.latestRejection.reason !== "Commit the label change before approval.")
  throw Error("revision handoff missing rejection");
let again = call("peer", "claim", write(target(call("peer", "task", { taskId: fix.id }))));
spawnSync("git", ["add", "labels.json"], { cwd: repo });
spawnSync("git", ["commit", "-qm", "fix sku-200"], { cwd: repo });
const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).stdout.trim();
again = call("peer", "submit", write({
  ...lease(again),
  result: "Committed sku-200 Crimson mug",
  submission: {
    summary: "Committed the Crimson mug label",
    commit: head,
    checks: [{ name: "node check.mjs", outcome: "passed", detail: "PASS" }],
    criteria: [{ text: "node check.mjs prints PASS", addressed: true }]
  }
}));
call("reviewer", "approve", write(target(again)));
const unlocked = call("reviewer", "task", { taskId: publish.id });
if (unlocked.status !== "ready") throw Error("dependent stayed blocked");
console.log("7. Revision, resubmit and approval unlocked dependent work.");
console.log("PASS simulated payoff through import, handoff, claim fencing, review and unlock");
db.close();
rmSync(home, { recursive: true, force: true });
rmSync(repo, { recursive: true, force: true });
