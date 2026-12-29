import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { micromark } from "micromark";
import { gfmTable, gfmTableHtml } from "micromark-extension-gfm-table";
import * as esbuild from "esbuild-wasm";
import { descriptions, schemas } from "../dist/contracts.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = join(root, "web");
const docs = join(root, "docs");
const out = join(root, "dist/public");
const source = "/docs/packaging.html";

const pages = [
  ["index", "Quick start", "QUICKSTART.md"],
  ["project", "Bring a repository", "PROJECT.md"],
  ["demo", "Demo", "DEMO.md"],
  ["payoff", "Payoff demo", "PAYOFF.md"],
  ["live", "Live agent", "LIVE.md"],
  ["why", "Why", "WHY.md"],
  ["concepts", "Concepts", "CONCEPTS.md"],
  ["tutorial", "Tutorial", "TUTORIAL.md"],
  ["api", "API", "API.md"],
  ["agents", "MCP", "AGENTS.md"],
  ["operations", "Operations", "OPERATIONS.md"],
  ["architecture", "Architecture", "ARCHITECTURE.md"],
  ["troubleshooting", "Troubleshooting", "TROUBLESHOOTING.md"],
  ["development", "Development", "DEVELOPMENT.md"],
  ["limitations", "Limitations", "LIMITATIONS.md"],
  ["release", "Release", "RELEASE.md"],
  ["scan", "Scanner", "SCAN.md"],
  ["packaging", "Packaging", "PACKAGING.md"],
  ["audit", "0.3 audit", "AUDIT.md"],
  ["backlog", "0.4 backlog", "BACKLOG.md"]
];

function write(name, content) {
  const path = join(out, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function html(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function shell({ title, body, current, extraHead = "", scripts = "" }) {
  const nav = [
    ["/", "Product"],
    ["/docs/", "Docs"],
    ["/console/", "Console"],
    [source, "Source"]
  ].map(([href, label]) => `<a href="${href}"${current === href ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${html(title)} · RenderRepo</title>
  <meta name="description" content="Headless project management for humans and AI agents. Coordinate projects, carry context across sessions, and review work before dependent tasks proceed.">
  <link rel="icon" href="/mark.svg">
  <link rel="stylesheet" href="/site.css">
  ${extraHead}
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="top wrap">
    <a class="brand" href="/"><img src="/mark.svg" alt=""> RenderRepo</a>
    <nav aria-label="Primary">${nav}</nav>
    <a class="btn solid" href="/console/">Open console</a>
  </header>
  ${body}
  <footer class="foot wrap">
    <nav aria-label="Footer">
      <a href="/docs/">Quick start</a>
      <a href="/docs/tutorial.html">Tutorial</a>
      <a href="/docs/limitations.html">Limitations</a>
      <a href="${source}">Source layout</a>
    </nav>
    <p>Local workspace software. Keys stay on this machine.</p>
  </footer>
  ${scripts}
</body>
</html>
`;
}

function slug(value) {
  return String(value).replace(/<[^>]+>/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function renderMarkdown(source) {
  const html = micromark(source, { extensions: [gfmTable()], htmlExtensions: [gfmTableHtml()] })
    .replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_, level, inner) => `<h${level} id="${slug(inner)}">${inner}</h${level}>`);
  return html.replace(/href="(?!https?:|\/|#|mailto:)([^"]+)"/g, (_, href) => {
      const [rawPath, hash] = href.split("#");
      const clean = rawPath.replace(/^\.\//, "");
      const map = {
        "API.md": "/docs/api.html",
        "AGENTS.md": "/docs/agents.html",
        "OPERATIONS.md": "/docs/operations.html",
        "QUICKSTART.md": "/docs/",
        "DEMO.md": "/docs/demo.html",
        "PROJECT.md": "/docs/project.html",
        "PAYOFF.md": "/docs/payoff.html",
        "AUDIT.md": "/docs/audit.html",
        "BACKLOG.md": "/docs/backlog.html",
        "WHY.md": "/docs/why.html",
        "CONCEPTS.md": "/docs/concepts.html",
        "TUTORIAL.md": "/docs/tutorial.html",
        "ARCHITECTURE.md": "/docs/architecture.html",
        "TROUBLESHOOTING.md": "/docs/troubleshooting.html",
        "DEVELOPMENT.md": "/docs/development.html",
        "LIMITATIONS.md": "/docs/limitations.html",
        "RELEASE.md": "/docs/release.html",
        "SCAN.md": "/docs/scan.html",
        "PACKAGING.md": "/docs/packaging.html",
        "LIVE.md": "/docs/live.html",
        "../examples/client.mjs": "/examples/client.mjs",
        "../examples/call.mjs": "/examples/call.mjs",
        "../examples/mcp.json": "/examples/mcp.json",
        "../test/demo.mjs": "/test/demo.mjs",
        "../.env.example": "/env.example",
        "../../../README.md": "/source/README.md",
        "../../../CONTRIBUTING.md": "/source/CONTRIBUTING.md"
      };
      return `href="${map[clean] ?? "/docs/"}${hash ? "#" + hash : ""}"`;
    });
}

function walk(dir, prefix = "") {
  const names = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) names.push(...walk(join(dir, entry.name), relative + "/"));
    else names.push(relative);
  }
  return names;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await esbuild.build({
  absWorkingDir: root,
  entryPoints: ["web/console.tsx"],
  bundle: true,
  outfile: join(out, "console/console.js"),
  format: "esm",
  jsx: "automatic",
  target: ["es2022"],
  minify: true,
  legalComments: "none"
});

copyFileSync(join(web, "site.css"), join(out, "site.css"));
copyFileSync(join(web, "site.js"), join(out, "site.js"));
copyFileSync(join(web, "mark.svg"), join(out, "mark.svg"));
mkdirSync(join(out, "examples"), { recursive: true });
mkdirSync(join(out, "test"), { recursive: true });
mkdirSync(join(out, "source"), { recursive: true });
for (const name of ["client.mjs", "call.mjs", "mcp.json", "import.example.json", "agent-instructions.md"])
  copyFileSync(join(root, "examples", name), join(out, "examples", name));
copyFileSync(join(root, "test/demo.mjs"), join(out, "test/demo.mjs"));
copyFileSync(join(root, "test/payoff.mjs"), join(out, "test/payoff.mjs"));
copyFileSync(join(root, ".env.example"), join(out, "env.example"));
const parentReadme = join(root, "../../README.md");
const parentContributing = join(root, "../../CONTRIBUTING.md");
if (existsSync(parentReadme)) copyFileSync(parentReadme, join(out, "source/README.md"));
else copyFileSync(join(root, "README.md"), join(out, "source/README.md"));
if (existsSync(parentContributing)) copyFileSync(parentContributing, join(out, "source/CONTRIBUTING.md"));
else write("source/CONTRIBUTING.md", "See the package README and docs/DEVELOPMENT.md.\n");
if (existsSync(join(web, "screenshots"))) {
  mkdirSync(join(out, "screenshots"), { recursive: true });
  for (const name of readdirSync(join(web, "screenshots")))
    copyFileSync(join(web, "screenshots", name), join(out, "screenshots", name));
}

const landing = readFileSync(join(web, "landing.html"), "utf8");
write("index.html", shell({
  title: "Headless project management for humans and AI agents",
  current: "/",
  body: landing,
  scripts: `<script src="/site.js"></script>`
}));

write("console/index.html", shell({
  title: "Console",
  current: "/console/",
  body: `<div id="root"><main id="main" class="console wrap"><p>Loading console…</p></main></div>`,
  scripts: `<script type="module" src="/console/console.js"></script>`
}));

const schema = Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [name, {
  description: descriptions[name],
  input: schema.toJSONSchema()
}]));
write("schemas.json", JSON.stringify(schema, null, 2));

const nav = pages.map(([slug, title]) => `<a href="${slug === "index" ? "/docs/" : "/docs/" + slug + ".html"}">${title}</a>`).join("");
const index = [];
for (const [slug, title, file] of pages) {
  const markdown = readFileSync(join(docs, file), "utf8");
  const url = slug === "index" ? "/docs/" : "/docs/" + slug + ".html";
  index.push({ url, title, text: (title + " " + markdown).toLowerCase() });
  for (const match of markdown.matchAll(/^## (.+)$/gm))
    index.push({ url, title: title + " · " + match[1], text: match[1].toLowerCase() });
}
index.push({ url: "/docs/reference.html", title: "Schema reference", text: "schema json validators commands" });
for (const [slug, title, file] of pages) {
  const markdown = readFileSync(join(docs, file), "utf8");
  const article = renderMarkdown(markdown);
  const body = `<main id="main" class="docs wrap">
    <aside>
      <label class="search">Search docs<input id="search" type="search" placeholder="claim, backup, MCP"></label>
      <nav id="docnav" aria-label="Documentation">${nav}<a href="/docs/reference.html">Schema reference</a></nav>
      <div id="results"></div>
    </aside>
    <article>${article}</article>
    <script type="application/json" id="index">${JSON.stringify(index).replace(/</g, "\\u003c")}</script>
  </main>`;
  const page = shell({ title, current: "/docs/", body, scripts: `<script src="/site.js"></script>` });
  write(slug === "index" ? "docs/index.html" : `docs/${slug}.html`, page);
  if (slug === "index") write("docs/quickstart.html", page);
}

const reference = `<main id="main" class="docs wrap">
  <aside>
    <label class="search">Search docs<input id="search" type="search" placeholder="claim, backup, MCP"></label>
    <nav id="docnav" aria-label="Documentation">${nav}<a href="/docs/reference.html" aria-current="page">Schema reference</a></nav>
    <div id="results"></div>
  </aside>
  <article>
    <h1>Generated command schemas</h1>
    <p>This page is generated from the validators used by HTTP, JSON lines and MCP. The machine-readable copy is <a href="/schemas.json">/schemas.json</a>.</p>
    ${Object.entries(schema).map(([name, value]) => `<section><h2>${html(name)}</h2><p>${html(value.description)}</p><pre>${html(JSON.stringify(value.input, null, 2))}</pre></section>`).join("")}
  </article>
  <script type="application/json" id="index">${JSON.stringify(index).replace(/</g, "\\u003c")}</script>
</main>`;
write("docs/reference.html", shell({ title: "Schema reference", current: "/docs/", body: reference, scripts: `<script src="/site.js"></script>` }));

write("404.html", shell({
  title: "Page not found",
  body: `<main id="main" class="console wrap narrow"><h1>Page not found</h1><p>The requested path is not part of this local site.</p><p><a href="/">Return to the landing page</a> or <a href="/docs/">open the docs</a>.</p></main>`
}));

write("routes.json", JSON.stringify(walk(out).filter(name => name !== "routes.json").sort(), null, 2));
await esbuild.stop?.();
console.error("Built " + walk(out).length + " public files");
