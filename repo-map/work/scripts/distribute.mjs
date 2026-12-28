import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const repo = resolve(root, "../..");
const destination = resolve(process.argv[2] ?? "");
if (!process.argv[2]) {
  console.error("Usage: node scripts/distribute.mjs /absolute/empty/destination");
  process.exit(1);
}
if (existsSync(destination)) {
  console.error("Destination already exists");
  process.exit(1);
}

const skip = new Set(["node_modules", "dist", ".local", ".env", "tools", "distribution", "PROGRESS.md", "PLAN.md", "LAUNCH.md", "NEXT_RELEASE.md"]);
const workFiles = [
  "src", "web", "docs", "scripts", "examples", "test",
  "package.json", "package-lock.json", "tsconfig.json", "tsconfig.web.json",
  ".env.example", ".gitignore", "THIRD_PARTY_NOTICES.txt", "README.md"
];
const rootFiles = [
  "README.md", "LICENSE", "CONTRIBUTING.md", "SECURITY.md",
  "CODE_OF_CONDUCT.md", "CHANGELOG.md", "AGENTS.md", "CLAUDE.md"
];
const community = [
  ".github/ISSUE_TEMPLATE/bug.md",
  ".github/ISSUE_TEMPLATE/feature.md",
  ".github/pull_request_template.md",
  ".github/workflows/work.yml"
];

function copyPath(from, to) {
  const stat = statSync(from);
  mkdirSync(dirname(to), { recursive: true });
  if (stat.isDirectory()) {
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from)) {
      if (skip.has(name) || name.endsWith(".key") || name.endsWith(".sqlite")) continue;
      copyPath(join(from, name), join(to, name));
    }
    return;
  }
  cpSync(from, to);
}

mkdirSync(destination, { recursive: true, mode: 0o700 });
for (const name of workFiles) {
  const from = join(root, name);
  if (!existsSync(from)) throw Error("Missing work file: " + name);
  copyPath(from, join(destination, "repo-map/work", name));
}
for (const name of rootFiles) {
  const from = join(repo, name);
  if (!existsSync(from)) throw Error("Missing root file: " + name);
  copyPath(from, join(destination, name));
}
for (const name of community) {
  const from = join(repo, name);
  if (!existsSync(from)) throw Error("Missing community file: " + name);
  copyPath(from, join(destination, name));
}
const overlay = join(root, "distribution");
if (existsSync(overlay)) {
  for (const name of readdirSync(overlay)) copyPath(join(overlay, name), join(destination, name));
}
console.log(destination);
