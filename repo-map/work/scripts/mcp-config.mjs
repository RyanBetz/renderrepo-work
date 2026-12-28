import "./runtime.mjs";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const home = resolve(process.env.RR_HOME ?? resolve(root, ".local/workspace"));
const actor = process.argv[2] ?? "worker";
if (!["worker", "peer", "reviewer"].includes(actor)) {
  console.error("Usage: npm run mcp-config -- worker|peer|reviewer");
  process.exit(1);
}
if (!existsSync(resolve(root, "dist/main.js"))) {
  console.error("Build first: npm run build");
  process.exit(1);
}
if (!existsSync(resolve(home, actor + ".key"))) {
  console.error("Missing " + actor + ".key. Run npm run setup, then retry npm run mcp-config -- " + actor);
  process.exit(1);
}
const config = {
  mcpServers: {
    "renderrepo-work": {
      command: process.execPath,
      args: [resolve(root, "dist/main.js"), "mcp"],
      env: {
        RR_HOME: home,
        RR_TOKEN_FILE: resolve(home, actor + ".key")
      }
    }
  }
};
console.log(JSON.stringify(config, null, 2));
