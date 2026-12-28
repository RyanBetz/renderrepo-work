import { Duplex } from "node:stream";
import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { client } from "../examples/client.mjs";
import { http } from "../dist/transport.js";
import { fixture, write, record, ok } from "./fixture.mjs";

// Exercise Node's actual HTTP parser and response writer even on hosts without bind permissions.
async function wire(server, path, body, bearer, type="application/json") {
  const output = [];
  const socket = new Duplex({
    read() {},
    write(chunk, _, done) { output.push(Buffer.from(chunk)); done(); }
  });
  const finished = once(socket, "finish");
  server.emit("connection",socket);
  const data = body ?? "";
  const headers = [
    (body === undefined ? "GET " : "POST ") + path + " HTTP/1.1",
    "Host: 127.0.0.1", "Connection: close", "Content-Type: " + type,
    "Content-Length: " + Buffer.byteLength(data)
  ];
  if (bearer) headers.push("Authorization: Bearer " + bearer);
  socket.push(headers.join("\r\n")+"\r\n\r\n"+data);
  await finished;
  socket.destroy();
  const response = Buffer.concat(output).toString();
  const status = Number(response.split(" ")[1]);
  const result = JSON.parse(response.slice(response.indexOf("{"), response.lastIndexOf("}")+1));
  assert.equal(status,result.status);
  return result;
}

test("HTTP health, readiness, bearer auth, size limits and input errors", {timeout:5000}, async t => {
  const f = fixture(t);
  let ready = false;
  const server = http(f.service,()=>ready);
  t.after(()=>server.close());
  assert.equal((await wire(server,"/health")).status,200);
  assert.equal((await wire(server,"/ready")).status,503);
  ready = true;
  assert.equal((await wire(server,"/ready")).status,200);
  const request = JSON.stringify({action:"projects",args:{}});
  assert.equal((await wire(server,"/v1",request)).status,401);
  assert.equal((await wire(server,"/v1",request,"bad")).status,401);
  assert.equal((await wire(server,"/v1",request,"bad","text/plain")).status,415);
  assert.equal((await wire(server,"/v1","{")).status,400);
  assert.equal((await wire(server,"/v1","x".repeat(65537))).status,413);
  const list = ok(await wire(server,"/v1",request,f.token("worker")));
  assert.equal(list.items[0].id,f.project.id);
  const create = JSON.stringify({action:"project_create",args:write(record("HTTP"))});
  assert.equal((await wire(server,"/v1",create,f.token("peer"))).status,403);
  assert.equal(ok(await wire(server,"/v1",create,f.token("reviewer"))).owner,"reviewer");
});

test("MCP and JSON lines use the same role enforcement and data", { timeout:15000 }, async t => {
  const f = fixture(t);
  const c = client("api","reviewer",f.home);
  const agent = client("mcp","worker",f.home);
  try {
    assert.equal((await c.exchange({action:"projects",args:{}})).status,401);
    assert.equal((await c.exchange({padding:"x".repeat(65537)})).status,413);
    const tools = await agent.connect();
    assert.ok(tools.some(x=>x.name==="claim"));
    const claim = tools.find(x=>x.name==="claim");
    const listed = tools.find(x=>x.name==="tasks");
    assert.equal(listed.annotations?.readOnlyHint, true);
    assert.equal(listed.annotations?.idempotentHint, true);
    assert.equal(claim.annotations?.readOnlyHint, false);
    assert.equal(claim.annotations?.idempotentHint, false);
    const args = write(record("Via API"));
    assert.equal((await agent.tool("project_create",args)).status,403);
    const project = ok(await c.call("reviewer","project_create",args));
    assert.equal(ok(await agent.tool("project",{projectId:project.id})).title,project.title);
  } finally { await Promise.all([c.close(),agent.close()]); }
});

test("invalid configuration and MCP credentials fail before serving", t => {
  const f = fixture(t);
  for (const [mode,extra] of [["api",{RR_LEASE_SECONDS:"0"}],["http",{RR_PORT:"99999"}],["mcp",{RR_TOKEN_FILE:""}]]) {
    const result = spawnSync(process.execPath,["dist/main.js",mode],{
      env:{...process.env,RR_HOME:f.home,...extra},timeout:5000, encoding:"utf8"
    });
    assert.equal(result.status,1);
    assert.equal(result.stdout,"");
    assert.ok(!result.stderr.includes(f.token("worker")));
  }
});

test("API drains a completed write and exits cleanly on SIGTERM", {timeout:7000}, async t => {
  const f = fixture(t);
  const c = client("api","worker",f.home);
  const project = ok(await c.call("reviewer","project_create",write(record("Checkpoint"))));
  const end = once(c.child,"exit");
  c.child.kill("SIGTERM");
  assert.deepEqual(await end,[0,null]);
  assert.equal(f.read("project",{projectId:project.id}).title,project.title);
});

test("JSON lines accepts the final request at EOF without a newline", t => {
  const f = fixture(t);
  const input = JSON.stringify({token:f.token("worker"),action:"projects",args:{}});
  const result = spawnSync(process.execPath,["dist/main.js","api"],{
    env:{ ...process.env, RR_HOME:f.home },input,encoding:"utf8",timeout:5000
  });
  assert.equal(result.status,0);
  assert.equal(ok(JSON.parse(result.stdout)).items[0].id,f.project.id);
  assert.ok(!result.stderr.includes(f.token("worker")));
});
