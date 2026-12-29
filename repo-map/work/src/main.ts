import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function integer(value: string, max: number) {
  if (!/^[1-9]\d*$/.test(value) || Number(value) > max) throw Error("Invalid number");
  return Number(value);
}

function requireRuntime() {
  const version = process.versions.node;
  const [major, minor, patch] = version.split(".").map(Number);
  if (major !== 22 || minor !== 23 || patch < 4) {
    console.error("RenderRepo needs Node 22.23.4. This process is Node " + version + ".");
    console.error("Install Node 22.23.4, put it first on PATH, confirm with node -v, then retry.");
    process.exit(1);
  }
}

async function main() {
  requireRuntime();
  const { actors, authenticate, initialize, open } = await import("./storage.js");
  const { Service } = await import("./service.js");
  const { http, lines, mcp } = await import("./transport.js");
  process.umask(0o077);
  const mode = process.argv[2];
  const home = resolve(process.env.RR_HOME ?? ".local/workspace");
  if (process.env.RR_HOME?.trim() === "") throw Error("Empty path");
  if (mode === "init") return initialize(home);
  const identities = actors(home);
  const lease = integer(process.env.RR_LEASE_SECONDS ?? "1800", 86400) * 1000;
  const port = integer(process.env.RR_PORT ?? "4317", 65535);
  const db = open(home, mode === "migrate");
  if (mode === "migrate") { db.close(); return; }
  const service = new Service(db, identities, lease, Date.now, home);
  let closeTransport = async () => {};
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    const force = setTimeout(() => process.exit(1), 8000).unref();
    await closeTransport();
    db.close();
    clearTimeout(force);
    console.error("RenderRepo stopped");
    process.stdin.pause();
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  if (mode === "http") {
    const server = http(service, () => {
      if (closing) return false;
      db.prepare("SELECT 1 FROM tasks LIMIT 0").all();
      return true;
    });
    server.once("error", error => {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      if (code === "EADDRINUSE")
        console.error("HTTP listener failed. Port " + port + " is already in use. Stop that process or set RR_PORT to a free port.");
      else
        console.error("HTTP listener failed. Check socket permission and RR_PORT.");
      process.exitCode = 1;
      void close();
    });
    server.listen(port, "127.0.0.1", () => console.error("RenderRepo listening on 127.0.0.1:" + port));
    closeTransport = () => new Promise<void>(done => server.close(() => done()));
  } else if (mode === "mcp") {
    const token = process.env.RR_TOKEN_FILE ? readFileSync(process.env.RR_TOKEN_FILE, "utf8").trim() : "";
    authenticate(identities, token);
    const server = await mcp(service, token);
    closeTransport = () => server.close();
    process.stdin.once("end", close);
  } else if (mode === "api") {
    console.error("RenderRepo JSON lines ready");
    closeTransport = async () => { process.stdin.destroy(); };
    try { await lines(service); } catch (e) { if (!closing) throw e; }
    await close();
  } else throw Error("Unknown command");
}

main().catch(() => {
  console.error("RenderRepo startup failed. Check Node version, init, migrate, RR_HOME, actor keys, port and lease settings.");
  process.exitCode = 1;
});
