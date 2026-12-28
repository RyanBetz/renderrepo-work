import { createServer } from "node:net";
import { once } from "node:events";
import { spawn } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { client } from "../examples/client.mjs";
import { fixture, write, target, lease, record, ok } from "./fixture.mjs";

function fail(response, status, code) {
  assert.equal(response.status, status, response.error?.code);
  assert.equal(response.error.code, code);
}

async function unusedPort(start = 4331) {
  for (let port = start; port < start + 30; port++) {
    const free = await new Promise(resolve => {
      const probe = createServer();
      probe.once("error", () => resolve(false));
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
    });
    if (free) return port;
  }
  throw Error("No unused loopback port at 4331 or above");
}

async function startHttp(home) {
  const port = await unusedPort(4331);
  assert.notEqual(port, 4317);
  const child = spawn(process.execPath, ["dist/main.js", "http"], {
    env: { ...process.env, RR_HOME: home, RR_PORT: String(port) },
    stdio: ["ignore", "ignore", "pipe"]
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  const listening = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("HTTP listener did not start")), 5000);
    child.stderr.on("data", chunk => {
      stderr += chunk;
      if (stderr.includes("RenderRepo listening on 127.0.0.1:" + port)) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.once("exit", code => {
      clearTimeout(timer);
      reject(Error("HTTP process exited " + code));
    });
  });
  await listening;
  assert.ok(port >= 4331);
  return { child, port, base: "http://127.0.0.1:" + port };
}

async function httpCall(base, token, action, args = {}) {
  const response = await fetch(base + "/v1", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ action, args })
  });
  const body = await response.json();
  assert.equal(response.status, body.status);
  return body;
}

function reviewView(task, events) {
  const reject = [...events].reverse().find(event => event.action === "reject");
  return {
    status: task.status,
    result: task.result,
    reason: reject?.details?.reason ?? null
  };
}

test("lost replies replay the original body, reused keys reject a new payload, failed writes leave the key unused", t => {
  const f = fixture(t);
  const projectId = f.project.id;
  const create = write({ projectId, ...record("Retry") });
  const created = ok(f.call("reviewer", "task_create", create));
  assert.deepEqual(ok(f.call("reviewer", "task_create", create)), created);

  const claim = write(target(created));
  const claimed = ok(f.call("worker", "claim", claim));
  const submitted = f.worker("submit", { ...lease(claimed), result: "first pass" });
  assert.deepEqual(ok(f.call("worker", "claim", claim)), claimed);
  assert.equal(f.read("task", { taskId: created.id }).status, "review");
  assert.equal(f.read("task", { taskId: created.id }).version, submitted.version);

  fail(f.call("reviewer", "task_create", { ...create, title: "Changed" }), 409, "key_reused");
  fail(f.call("worker", "claim", { ...claim, version: created.version + 9 }), 409, "key_reused");
  assert.equal(f.read("tasks", { projectId }).items.length, 1);

  const other = f.task("Unused key");
  const failedKey = write(target(other));
  fail(f.call("worker", "claim", { ...failedKey, version: other.version + 4 }), 409, "stale_version");
  const recovered = ok(f.call("worker", "claim", failedKey));
  assert.equal(recovered.id, other.id);
  assert.equal(recovered.owner, "worker");
  fail(f.call("worker", "release", write({ ...lease(recovered), key: failedKey.key })), 409, "key_reused");

  const denied = write(target(f.task("Forbidden claim")));
  fail(f.call("reviewer", "claim", denied), 403, "forbidden");
  const commented = ok(f.call("reviewer", "comment", { ...denied, text: "reviewer kept the key" }));
  assert.equal(commented.id, denied.taskId);
});

test("stale versions fail after another actor writes, and a reclaimed lease fences the old claimId", t => {
  const f = fixture(t);
  const queued = f.task("Shared");
  const edited = f.reviewer("task_edit", { ...target(queued), ...record("Renamed"), priority: 1 });
  fail(f.call("worker", "claim", write(target(queued))), 409, "stale_version");
  const claimed = f.worker("claim", target(edited));
  fail(f.call("reviewer", "comment", write({ ...target(edited), text: "late" })), 409, "stale_version");
  const noted = f.worker("note", { ...lease(claimed), kind: "progress", text: "working" });
  fail(f.call("worker", "submit", write({ ...lease(claimed), result: "old" })), 409, "stale_version");
  assert.equal(f.read("task", { taskId: queued.id }).version, noted.version);

  const leaseTask = f.task("Lease");
  const first = f.worker("claim", target(leaseTask));
  f.advance(1000);
  const expired = f.read("task", { taskId: leaseTask.id });
  assert.equal(expired.status, "ready");
  assert.equal(expired.claimId, null);
  const second = f.worker("claim", target(expired));
  assert.notEqual(second.claimId, first.claimId);
  assert.equal(second.owner, "worker");
  for (const [action, fields] of [
    ["renew", {}],
    ["note", { kind: "progress", text: "old claim" }],
    ["submit", { result: "old claim" }],
    ["release", {}]
  ]) {
    fail(f.call("worker", action, write({ ...lease(first), version: second.version, ...fields })), 409, "stale_claim");
  }
  const held = f.read("task", { taskId: leaseTask.id });
  assert.equal(held.claimId, second.claimId);
  assert.equal(held.owner, "worker");
  assert.equal(held.version, second.version);
  assert.equal(held.status, "active");
});

test("JSON lines, HTTP and MCP agree after reject and approve", { timeout: 20000 }, async t => {
  const f = fixture(t);
  const api = client("api", "reviewer", f.home);
  const agent = client("mcp", "worker", f.home);
  let httpServer;
  try {
    await agent.connect();
    const project = ok(await api.call("reviewer", "project_create", write(record("Review loop"))));
    let task = ok(await api.call("reviewer", "task_create", write({ ...record("Signs"), projectId: project.id })));
    task = ok(await api.call("worker", "claim", write(target(task))));
    task = ok(await api.call("worker", "submit", write({ ...lease(task), result: "checked both terminals" })));
    task = ok(await api.call("reviewer", "reject", write({ ...target(task), reason: "add the north sign" })));
    assert.equal(task.status, "ready");
    assert.equal(task.result, null);

    httpServer = await startHttp(f.home);

    const jsonTask = ok(await api.call("worker", "task", { taskId: task.id }));
    const jsonActivity = ok(await api.call("reviewer", "activity", { projectId: project.id, taskId: task.id, limit: 100 }));
    const mcpTask = ok(await agent.tool("task", { taskId: task.id }));
    const mcpActivity = ok(await agent.tool("activity", { projectId: project.id, taskId: task.id, limit: 100 }));
    assert.deepEqual(mcpTask, jsonTask);
    assert.deepEqual(mcpActivity, jsonActivity);
    assert.deepEqual(reviewView(mcpTask, mcpActivity.items), {
      status: "ready", result: null, reason: "add the north sign"
    });
    const httpTask = ok(await httpCall(httpServer.base, f.token("worker"), "task", { taskId: task.id }));
    const httpActivity = ok(await httpCall(httpServer.base, f.token("reviewer"), "activity", {
      projectId: project.id, taskId: task.id, limit: 100
    }));
    assert.deepEqual(httpTask, jsonTask);
    assert.deepEqual(httpActivity, jsonActivity);
    assert.deepEqual(reviewView(httpTask, httpActivity.items), reviewView(jsonTask, jsonActivity.items));

    task = ok(await api.call("worker", "claim", write(target(jsonTask))));
    task = ok(await api.call("worker", "submit", write({ ...lease(task), result: "north sign added" })));
    task = ok(await api.call("reviewer", "approve", write(target(task))));
    assert.equal(task.status, "done");
    assert.equal(task.result, "north sign added");

    const approvedJson = ok(await api.call("worker", "task", { taskId: task.id }));
    const approvedActivity = ok(await api.call("reviewer", "activity", { projectId: project.id, taskId: task.id, limit: 100 }));
    const approvedMcp = ok(await agent.tool("task", { taskId: task.id }));
    const approvedMcpActivity = ok(await agent.tool("activity", { projectId: project.id, taskId: task.id, limit: 100 }));
    assert.deepEqual(approvedMcp, approvedJson);
    assert.deepEqual(approvedMcpActivity, approvedActivity);
    assert.deepEqual(reviewView(approvedMcp, approvedMcpActivity.items), {
      status: "done", result: "north sign added", reason: "add the north sign"
    });
    assert.deepEqual(approvedActivity.items.map(event => event.action), [
      "task_create", "claim", "submit", "reject", "claim", "submit", "approve"
    ]);
    const approvedHttp = ok(await httpCall(httpServer.base, f.token("worker"), "task", { taskId: task.id }));
    const approvedHttpActivity = ok(await httpCall(httpServer.base, f.token("reviewer"), "activity", {
      projectId: project.id, taskId: task.id, limit: 100
    }));
    assert.deepEqual(approvedHttp, approvedJson);
    assert.deepEqual(approvedHttpActivity, approvedActivity);
    assert.deepEqual(reviewView(approvedHttp, approvedHttpActivity.items), reviewView(approvedJson, approvedActivity.items));
  } finally {
    await Promise.all([api.close(), agent.close()]);
    if (httpServer) {
      httpServer.child.kill("SIGTERM");
      await once(httpServer.child, "exit");
    }
  }
});

test("an idle process can stop and a later process still reads the same workspace", { timeout: 15000 }, async t => {
  const f = fixture(t);
  const first = client("api", "worker", f.home);
  let project, task, claimed;
  try {
    project = ok(await first.call("reviewer", "project_create", write(record("Survive"))));
    task = ok(await first.call("reviewer", "task_create", write({ ...record("Hold"), projectId: project.id })));
    claimed = ok(await first.call("worker", "claim", write(target(task))));
    const snapshot = {
      task: ok(await first.call("worker", "task", { taskId: task.id })),
      activity: ok(await first.call("reviewer", "activity", { projectId: project.id, limit: 100 }))
    };
    first.child.kill("SIGKILL");
    const [code, signal] = await once(first.child, "exit");
    assert.equal(code, null);
    assert.equal(signal, "SIGKILL");

    const later = client("api", "peer", f.home);
    try {
      const again = ok(await later.call("peer", "task", { taskId: task.id }));
      const activity = ok(await later.call("reviewer", "activity", { projectId: project.id, limit: 100 }));
      assert.deepEqual(again, snapshot.task);
      assert.deepEqual(activity, snapshot.activity);
      assert.equal(again.claimId, claimed.claimId);
      assert.equal(again.status, "active");
    } finally {
      await later.close();
    }
  } finally {
    if (first.child.exitCode === null && first.child.signalCode === null) {
      first.child.kill("SIGKILL");
      await once(first.child, "exit").catch(() => {});
    }
  }

  let httpServer;
  try {
    httpServer = await startHttp(f.home);
    const before = ok(await httpCall(httpServer.base, f.token("worker"), "task", { taskId: task.id }));
    httpServer.child.kill("SIGKILL");
    await once(httpServer.child, "exit");
    httpServer = await startHttp(f.home);
    const after = ok(await httpCall(httpServer.base, f.token("worker"), "task", { taskId: task.id }));
    const activity = ok(await httpCall(httpServer.base, f.token("reviewer"), "activity", { projectId: project.id, limit: 100 }));
    assert.deepEqual(after, before);
    assert.equal(after.claimId, claimed.claimId);
    assert.deepEqual(activity.items.map(event => event.action), ["project_create", "task_create", "claim"]);
  } finally {
    if (httpServer?.child && httpServer.child.exitCode === null && httpServer.child.signalCode === null) {
      httpServer.child.kill("SIGTERM");
      await once(httpServer.child, "exit");
    }
  }
});
