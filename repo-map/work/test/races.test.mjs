import test from "node:test";
import assert from "node:assert/strict";
import { client } from "../examples/client.mjs";
import { fixture, write, target, lease, ok } from "./fixture.mjs";

test("two running API processes serialize claims, conflicting updates and duplicate retries", { timeout: 15000 }, async t => {
  const f = fixture(t);
  const api = [client("api","worker",f.home),client("api","peer",f.home)];
  try {
    await Promise.all(api.map(async c => ok(await c.call("worker","projects"))));
    const task = f.task("Race");
    const peers = ["worker", "peer"];
    const claims = await Promise.all(api.map((c,i) => c.call(peers[i], "claim", write(target(task)))));
    function winner(responses) {
      const hits = responses.filter(x=>x.status===200);
      assert.equal(hits.length,1);
      assert.equal(responses.find(x=>x.status!==200).error.code, "stale_version");
      return hits[0].data;
    }
    const claim = winner(claims);
    assert.equal(claim.owner, peers[claims.findIndex(r=>r.status===200)]);
    const writes = await Promise.all(api.map((c,i)=>c.call(claim.owner,"note",write({
      ...lease(claim),kind:"progress",text:"writer "+i
    }))));
    const updated = winner(writes);
    const request = write({ ...lease(updated),result:"ready for review" });
    const results = await Promise.all(api.map(c=>c.call(claim.owner,"submit",request)));
    assert.deepEqual(ok(results[0]),ok(results[1]));
    const timeline = ok(await api[0].call("reviewer","activity",{projectId:f.project.id,taskId:task.id}));
    assert.deepEqual(timeline.items.map(e=>e.action),["task_create","claim","note","submit"]);
    assert.equal(timeline.items[2].details.text, "writer "+writes.findIndex(r=>r.status===200));
  } finally {
    await Promise.all(api.map(c=>c.close()));
  }
});
