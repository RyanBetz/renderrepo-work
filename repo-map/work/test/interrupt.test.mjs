import { createServer } from "node:net";
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connect } from "node:net";
import test from "node:test";
import assert from "node:assert/strict";
import { fixture, write, record, ok } from "./fixture.mjs";

async function unusedPort(start = 4351) {
  for (let port = start; port < start + 30; port++) {
    const free = await new Promise(resolve => {
      const probe = createServer();
      probe.once("error", () => resolve(false));
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
    });
    if (free) return port;
  }
  throw Error("No unused loopback port at 4351 or above");
}

async function startHttp(home) {
  const port = await unusedPort();
  assert.notEqual(port, 4317);
  const child = spawn(process.execPath, ["dist/main.js", "http"], {
    env: { ...process.env, RR_HOME: home, RR_PORT: String(port) },
    stdio: ["ignore", "ignore", "pipe"]
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  await new Promise((resolve, reject) => {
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

function writePartial(port, payload) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: "127.0.0.1", port }, () => {
      socket.write(payload);
      socket.destroy();
      resolve();
    });
    socket.on("error", reject);
  });
}

test("an interrupted HTTP body does not commit, and a later retry with the same key succeeds", { timeout: 15000 }, async t => {
  const f = fixture(t);
  const server = await startHttp(f.home);
  t.after(async () => {
    server.child.kill("SIGTERM");
    await once(server.child, "exit");
  });
  const args = write(record("Interrupted"));
  const body = JSON.stringify({ action: "project_create", args });
  const headers = [
    "POST /v1 HTTP/1.1",
    "Host: 127.0.0.1",
    "Authorization: Bearer " + f.token("reviewer"),
    "Content-Type: application/json",
    "Content-Length: " + Buffer.byteLength(body),
    "Connection: close",
    "",
    body.slice(0, 12)
  ].join("\r\n");
  await writePartial(server.port, headers);
  const afterPartial = ok(await httpCall(server.base, f.token("reviewer"), "projects", { limit: 100 }));
  assert.equal(afterPartial.items.some(item => item.title === "Interrupted"), false);

  const created = ok(await httpCall(server.base, f.token("reviewer"), "project_create", args));
  assert.equal(created.title, "Interrupted");
  const replay = ok(await httpCall(server.base, f.token("reviewer"), "project_create", args));
  assert.equal(replay.id, created.id);
  const listed = ok(await httpCall(server.base, f.token("worker"), "projects", { limit: 100 }));
  assert.equal(listed.items.filter(item => item.title === "Interrupted").length, 1);
});

test("backup and restore refuse occupied or missing directories without changing the source", { timeout: 15000 }, t => {
  const f = fixture(t);
  const root = mkdtempSync(join(tmpdir(), "rr-ops-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const backup = join(root, "backup");
  const restored = join(root, "restored");
  const occupied = join(root, "occupied");
  mkdirSync(occupied);

  const missing = spawnSync(process.execPath, ["scripts/workspace.mjs", "backup", join(root, "missing-src")], {
    env: { ...process.env, RR_HOME: join(root, "no-such-home") },
    encoding: "utf8"
  });
  assert.notEqual(missing.status, 0);

  const occupiedBackup = spawnSync(process.execPath, ["scripts/workspace.mjs", "backup", occupied], {
    env: { ...process.env, RR_HOME: f.home },
    encoding: "utf8"
  });
  assert.notEqual(occupiedBackup.status, 0);
  assert.match(occupiedBackup.stderr + occupiedBackup.stdout, /Destination already exists/);

  const okBackup = spawnSync(process.execPath, ["scripts/workspace.mjs", "backup", backup], {
    env: { ...process.env, RR_HOME: f.home },
    encoding: "utf8"
  });
  assert.equal(okBackup.status, 0, okBackup.stderr);

  const occupiedRestore = spawnSync(process.execPath, ["scripts/workspace.mjs", "restore", backup, occupied], {
    encoding: "utf8"
  });
  assert.notEqual(occupiedRestore.status, 0);

  const missingRestore = spawnSync(process.execPath, ["scripts/workspace.mjs", "restore", join(root, "absent"), restored], {
    encoding: "utf8"
  });
  assert.notEqual(missingRestore.status, 0);

  const okRestore = spawnSync(process.execPath, ["scripts/workspace.mjs", "restore", backup, restored], {
    encoding: "utf8"
  });
  assert.equal(okRestore.status, 0, okRestore.stderr);
  const listed = spawnSync(process.execPath, ["examples/call.mjs", "reviewer", "projects", "{}"], {
    env: { ...process.env, RR_HOME: restored },
    encoding: "utf8"
  });
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, new RegExp(f.project.id));
});
