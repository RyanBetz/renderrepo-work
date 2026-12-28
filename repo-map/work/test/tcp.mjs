import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { fixture } from "./fixture.mjs";
import { http } from "../dist/transport.js";

test("real loopback listener authenticates, reports readiness and closes", {timeout:8000}, async t => {
  const f = fixture(t);
  const server = http(f.service,()=>true);
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  try {
    const base = "http://127.0.0.1:"+server.address().port;
    assert.equal((await fetch(base+"/ready")).status,200);
    const headers = { "Content-Type":"application/json" };
    const request = { method:"POST", headers, body:JSON.stringify({ action:"projects",args:{} }) };
    assert.equal((await fetch(base+"/v1",request)).status,401);
    headers.Authorization = "Bearer "+f.token("worker");
    const data = await (await fetch(base+"/v1",request)).json();
    assert.equal(data.data.items[0].id,f.project.id);
  } finally { await new Promise(done=>server.close(done)); }
});
