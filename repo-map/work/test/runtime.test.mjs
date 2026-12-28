import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("package scripts refuse a Node version other than 22.23.4 with a recovery message", () => {
  const older = ["/usr/local/bin/node", "/usr/bin/node"].find(path => existsSync(path));
  if (!older) return;
  const version = spawnSync(older, ["-v"], { encoding: "utf8" }).stdout.trim();
  if (version === "v22.23.4") return;
  const result = spawnSync(older, ["scripts/run.mjs", "init"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /RenderRepo needs Node 22\.23\.4/);
  assert.match(result.stderr, new RegExp("Node " + version.slice(1).replaceAll(".", "\\.")));
  assert.doesNotMatch(result.stderr, /node:sqlite/);
  const direct = spawnSync(older, ["dist/main.js", "init"], { encoding: "utf8" });
  assert.equal(direct.status, 1);
  assert.match(direct.stderr, /RenderRepo needs Node 22\.23\.4/);
  assert.doesNotMatch(direct.stderr, /node:sqlite/);
  for (const args of [["scripts/workspace.mjs", "seed"], ["scripts/live-prepare.mjs"], ["test/demo.mjs"]]) {
    const extra = spawnSync(older, args, { encoding: "utf8" });
    assert.equal(extra.status, 1, args.join(" "));
    assert.match(extra.stderr, /RenderRepo needs Node 22\.23\.4/);
    assert.doesNotMatch(extra.stderr, /node:sqlite/);
  }
});

test("live prepare uses an isolated workspace and restores the fixture bug", () => {
  const root = mkdtempSync(join(tmpdir(), "rr-live-prep-"));
  const home = join(root, "live-workspace");
  const fixture = join(root, "live-fixture");
  const env = { ...process.env, RR_HOME: home, RR_LIVE_FIXTURE: fixture };
  try {
    const setup = spawnSync("npm", ["run", "setup"], { env, encoding: "utf8" });
    assert.equal(setup.status, 0, setup.stderr);
    const first = spawnSync("npm", ["run", "live:prepare"], { env, encoding: "utf8" });
    assert.equal(first.status, 0, first.stderr);
    const created = JSON.parse(first.stdout.trim().split("\n").at(-1));
    assert.equal(created.reused, false);
    assert.equal(created.tasks["Verify station names"], "ready");
    assert.equal(created.tasks["Publish the map"], "blocked");
    assert.match(readFileSync(join(fixture, "stations.csv"), "utf8"), /South Terminus/);
    writeFileSync(join(fixture, "stations.csv"), "already corrected\n");
    const reuse = spawnSync("npm", ["run", "live:prepare"], { env, encoding: "utf8" });
    assert.equal(reuse.status, 0, reuse.stderr);
    const reused = JSON.parse(reuse.stdout.trim().split("\n").at(-1));
    assert.equal(reused.reused, true);
    assert.equal(reused.projectId, created.projectId);
    assert.equal(readFileSync(join(fixture, "stations.csv"), "utf8"), "already corrected\n");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
