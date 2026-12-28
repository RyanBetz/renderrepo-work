import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { actors, open, initialize } from "../dist/storage.js";
import { fixture, write, target, lease, record } from "./fixture.mjs";

test("identity is required, cannot be spoofed or promoted by an input field", t => {
  const f = fixture(t);
  for (const token of [undefined, "", "invalid", {}, null])
    assert.equal(f.service.request(token, "projects", {}).status, 401);
  assert.equal(f.call("worker","project_create",write(record("Denied"))).status,403);
  const a = f.task("Review");
  for (const args of [{limit:101},{limit:-1},{after:1.5},{actor:"reviewer"},{unknown:0}])
    assert.equal(f.call("worker","projects",args).error.code,"invalid_input");
  assert.equal(f.call("worker","toString",{}).status,404);
  assert.equal(f.call("reviewer","claim",write(target(a))).status,403);
  assert.equal(f.call("reviewer","approve",write(target(a))).error.code,"transition");
  const active = f.worker("claim",target(a));
  assert.equal(f.call("worker","note",write({ ...lease(active), kind:"evidence", text:"no link" })).status,400);
  const review = f.worker("submit",{ ...lease(active),result:"finished" });
  assert.equal(f.call("worker","approve",write(target(review))).status,403);
  assert.equal(f.call("peer","reject",write({ ...target(review),reason:"no" })).status,403);
  assert.equal(f.call("worker","claim",write(target(review))).error.code,"transition");
});

test("initialization is repeatable and rejects ambiguous identities", t => {
  const f = fixture(t);
  const before = f.token("peer");
  initialize(f.home);
  assert.equal(f.token("peer"),before);
  const path = join(f.home,"actors.json");
  const all = JSON.parse(readFileSync(path,"utf8"));
  writeFileSync(path, JSON.stringify([...all,all[0]]));
  assert.throws(()=>actors(f.home));
});

test("migration refuses foreign and newer databases and preserves the existing schema", t => {
  const home = mkdtempSync(join(tmpdir(),"rr-migrate-"));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  assert.throws(()=>open(home),/migrate/);
  const path = join(home,"work.sqlite");
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE existing(id INTEGER); INSERT INTO existing VALUES(3)");
  db.close();
  assert.throws(()=>open(home,true),/Foreign/);
  const check = new DatabaseSync(path);
  assert.equal(check.prepare("SELECT id FROM existing").get().id,3);
  check.close();
  const f = fixture(t);
  const task = f.task("Check");
  f.reopen();
  assert.equal(f.read("task",{taskId:task.id}).title,"Check");
  const newer = new DatabaseSync(join(f.home,"work.sqlite"));
  newer.exec("PRAGMA user_version=9000");
  newer.close();
  assert.throws(()=>open(f.home,true),/Incompatible/);
  assert.throws(()=>open(f.home),/Incompatible/);
});

test("reject truncated text, credential-bearing links and malformed references", t => {
  const f = fixture(t);
  for (const fields of [{title:"a\u0000b"},{description:"a\u0000b"},{reference:"https://?"}, {reference:"file:///tmp/example"},
    {reference:"https://person@localhost/record"},{reference:"https://example.invalid:invalid/record"}]) {
    assert.equal(f.call("reviewer","project_create",write({...record("Reference"),...fields})).status,400);
  }
  assert.equal(f.reviewer("project_create", {...record("Reference"),reference:"https://example.invalid/demo"}).reference,
    "https://example.invalid/demo");
});

test("reviewer edits queued tasks, comments with evidence and cannot rewrite claimed or completed work", t => {
  const f = fixture(t);
  assert.deepEqual(f.read("identity",{}),{name:"worker",role:"worker"});
  const a = f.task("Draft");
  const edit = write({...target(a),...record("Plan"), priority:1});
  assert.equal(f.call("worker","task_edit",edit).status,403);
  const b = f.call("reviewer","task_edit",edit).data;
  assert.equal(b.priority,1);
  assert.equal(b.title,"Plan");
  assert.equal(f.call("reviewer","task_edit",write({...target(a),...record("Lost")})).error.code,"stale_version");
  const c = f.worker("claim",target(b));
  assert.equal(f.call("reviewer","task_edit",write({...target(c),...record("Lost")})).status,409);
  const d = f.reviewer("comment",{...target(c),text:"Include QA",reference:"memory:qa"});
  assert.equal(d.claimId,c.claimId);
  const e = f.worker("submit",{...lease(d),result:"Tested"});
  const done = f.reviewer("approve",target(e));
  assert.equal(f.call("reviewer","comment",write({...target(done),text:"late"})).status,409);
  const events=f.read("activity",{projectId:a.projectId,taskId:a.id}).items;
  assert.equal(events.find(e=>e.action==="task_edit").details.previous.title,"Draft");
  assert.equal(events.find(e=>e.action==="comment").details.reference,"memory:qa");
});
