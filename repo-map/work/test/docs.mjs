import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));
const pub = join(root, "dist/public");
const routes = JSON.parse(readFileSync(join(pub, "routes.json"), "utf8"));

test("generated site files exist and internal links resolve", () => {
  for (const name of ["index.html", "docs/index.html", "docs/quickstart.html", "docs/why.html", "docs/demo.html", "docs/live.html", "docs/scan.html", "docs/packaging.html", "console/index.html", "404.html", "schemas.json", "console/console.js", "screenshots/landing.png", "screenshots/docs.png", "screenshots/console-signin.png", "screenshots/console-ready.png", "screenshots/console-review.png", "examples/client.mjs", "examples/mcp.json", "test/demo.mjs", "source/README.md"])
    assert.ok(routes.includes(name), name);
  const agents = readFileSync(join(pub, "docs/agents.html"), "utf8");
  assert.match(agents, /href="\/examples\/client\.mjs"/);
  assert.match(agents, /href="\/examples\/mcp\.json"/);
  assert.doesNotMatch(agents, /github\.com\/RyanBetz\/RenderRepo\/blob/);
  const htmlFiles = routes.filter(name => name.endsWith(".html"));
  for (const name of htmlFiles) {
    const html = readFileSync(join(pub, name), "utf8");
    assert.match(html, /<html lang="en">/);
    assert.match(html, /Skip to content/);
    for (const match of html.matchAll(/href="(\/[^"]*)"/g)) {
      const [href, hash] = match[1].split("#");
      if (!href || href.startsWith("//")) continue;
      const path = href === "/" ? "index.html" : href.endsWith("/") ? href.slice(1) + "index.html" : href.slice(1);
      if (path.startsWith("v1")) continue;
      assert.ok(routes.includes(path) || existsSync(join(pub, path)), name + " -> " + href);
      if (hash) {
        const target = readFileSync(join(pub, path), "utf8");
        assert.match(target, new RegExp('id="' + hash.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '"'), name + " -> " + match[1]);
      }
    }
  }
});

test("generated docs keep adoption-path anchors", () => {
  const api = readFileSync(join(pub, "docs/api.html"), "utf8");
  const agents = readFileSync(join(pub, "docs/agents.html"), "utf8");
  const operations = readFileSync(join(pub, "docs/operations.html"), "utf8");
  const quick = readFileSync(join(pub, "docs/index.html"), "utf8");
  assert.match(api, /href="\/docs\/agents\.html#practical-mcp-loop"/);
  assert.match(agents, /id="practical-mcp-loop"/);
  assert.match(agents, /href="\/docs\/api\.html#agent-loop-over-http"/);
  assert.match(api, /id="agent-loop-over-http"/);
  assert.match(api, /id="conflicts-and-retries"/);
  assert.match(quick, /href="\/docs\/operations\.html#migration-backup-and-restore"/);
  assert.match(operations, /id="migration-backup-and-restore"/);
  assert.doesNotMatch(quick, /Reload the console/);
  assert.match(quick, /full page reload signs you out/i);
  assert.match(quick, /pbcopy/);
  assert.match(quick, /href="\/console\/"/);
  assert.doesNotMatch(quick, /href="http:\/\/127\.0\.0\.1:4317\/console\/"/);
  const readme = readFileSync(join(pub, "source/README.md"), "utf8");
  assert.doesNotMatch(readme, /\[http:\/\/127\.0\.0\.1:4317\/console\/\]/);
  const landing = readFileSync(join(pub, "index.html"), "utf8");
  assert.match(landing, /node -v/);
  assert.match(landing, /RR_PORT/);
  assert.match(landing, /pbcopy/);
  assert.doesNotMatch(landing, /npm run seed\n npm run demo\n npm run http/);
  const live = readFileSync(join(pub, "docs/live.html"), "utf8");
  assert.match(live, /live-workspace/);
  assert.match(live, /live-fixture/);
  assert.doesNotMatch(live, /RR_HOME=\$PWD\/\.local\/workspace/);
});

test("quick start commands match package scripts", () => {
  const quick = readFileSync(join(root, "docs/QUICKSTART.md"), "utf8");
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  for (const script of ["build", "setup", "http", "seed", "demo", "mcp-config", "demo:reset"]) {
    assert.ok(pkg.scripts[script], script);
    assert.match(quick, new RegExp("npm run (?:--silent )?" + script.replace(":", "\\:")));
  }
});
