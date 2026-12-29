import "./runtime.mjs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bindRepository } from "../dist/git.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const home = resolve(process.env.RR_HOME ?? resolve(root, ".local/workspace"));
const actor = process.argv[2] ?? "worker";
const repository = process.argv[3];
if (!["worker", "peer"].includes(actor) || !repository) {
  console.error("Usage: npm run client-setup -- worker|peer /absolute/repository");
  process.exit(1);
}
if (!existsSync(resolve(root, "dist/main.js"))) {
  console.error("Build first: npm run build");
  process.exit(1);
}
if (!existsSync(resolve(home, actor + ".key"))) {
  console.error("Missing " + actor + ".key. Run npm run setup first.");
  process.exit(1);
}
const bound = bindRepository(resolve(repository), home);
const server = {
  command: process.execPath,
  args: [resolve(root, "dist/main.js"), "mcp"],
  env: {
    RR_HOME: home,
    RR_TOKEN_FILE: resolve(home, actor + ".key")
  }
};
const dir = resolve(bound, ".cursor");
mkdirSync(dir, { recursive: true });
const target = resolve(dir, "mcp.json");
const existed = existsSync(target);
let config = { mcpServers: {} };
if (existed) {
  try {
    const parsed = JSON.parse(readFileSync(target, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
        (parsed.mcpServers != null && (typeof parsed.mcpServers !== "object" || Array.isArray(parsed.mcpServers)))) {
      throw Error("invalid");
    }
    config = { ...parsed, mcpServers: { ...(parsed.mcpServers ?? {}) } };
  } catch {
    console.error("Existing .cursor/mcp.json could not be merged. Fix or move that file, then retry.");
    process.exit(1);
  }
}
config.mcpServers["renderrepo-work"] = server;
writeFileSync(target, JSON.stringify(config, null, 2) + "\n");
const instructions = readFileSync(resolve(root, "examples/agent-instructions.md"), "utf8");
console.log(JSON.stringify({
  repository: bound,
  actor,
  config: target,
  tokenFile: actor + ".key",
  reviewerKeyIncluded: false,
  mergedExistingConfig: existed,
  instructions
}, null, 2));
