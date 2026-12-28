import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

const main = new URL("../dist/main.js", import.meta.url);
export function client(mode = "api", actor = "worker", home = process.env.RR_HOME ?? ".local/workspace") {
  const file = name => join(resolve(home), name + ".key");
  const child = spawn(process.execPath, [fileURLToPath(main), mode], {
    env: { ...process.env, RR_HOME: home, RR_TOKEN_FILE: file(actor) },
    stdio: ["pipe", "pipe", process.env.RR_QUIET === "1" ? "ignore" : "inherit"]
  });
  const exit = once(child, "exit");
  const responses = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function exchange(message) {
    child.stdin.write(JSON.stringify(message) + "\n");
    const { value, done } = await responses.next();
    if (done) throw Error("Service exited before response");
    return JSON.parse(value);
  }
  return {
    child,
    exchange,
    call(name, action, args = {}) {
      const token = readFileSync(file(name), "utf8").trim();
      return exchange({ action, args, token });
    },
    async connect() {
      const reply = await exchange({ jsonrpc: "2.0", id: ++id, method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "demo", version: "1" } } });
      if (!reply.result?.capabilities?.tools) throw Error("MCP initialization failed");
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
      return (await exchange({ jsonrpc: "2.0", id: ++id, method: "tools/list" })).result.tools;
    },
    async tool(name, args) {
      const reply = await exchange({ jsonrpc: "2.0", id: ++id, method: "tools/call",
        params: { name, arguments: args } });
      if (!reply.result) throw Error("MCP call failed");
      return JSON.parse(reply.result.content[0].text);
    },
    async close() {
      child.stdin.end();
      const [code] = await exit;
      if (code !== 0) throw Error("Service failed to stop cleanly");
    }
  };
}
