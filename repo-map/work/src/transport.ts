import { webAssets } from "./web.js";
import { once } from "node:events";
import { createServer } from "node:http";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { schemas, descriptions, type Action } from "./contracts.js";
import type { Service } from "./service.js";

const MAX = 65536;
const failure = (status: number, code: string, message: string) => ({ status, error: { code, message } });
const malformed = failure(400, "invalid_input", "Expected a JSON request object");
const large = failure(413, "too_large", "Request exceeds 64 KiB");
function report(status: number) {
  console.error(JSON.stringify({ at: Date.now(), event: "request", status }));
}

export function rpc(service: Service, raw: string, bearer?: string) {
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some(k => !["action", "args", ...(bearer === undefined ? ["token"] : [])].includes(k)))
      return malformed;
    return service.request(bearer ?? body.token, body.action, body.args);
  } catch { return malformed; }
}

export async function lines(service: Service) {
  let buffer = "";
  let overflow = false;
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    const parts = String(chunk).split("\n");
    for (const [i, part] of parts.entries()) {
      if (!overflow) buffer += part;
      if (Buffer.byteLength(buffer) > MAX) overflow = true;
      if (i === parts.length - 1) break;
      const result = overflow ? large : rpc(service, buffer);
      report(result.status);
      if (!process.stdout.write(JSON.stringify(result) + "\n")) await once(process.stdout, "drain");
      buffer = "";
      overflow = false;
    }
  }
  if (overflow || buffer.trim()) {
    const result = overflow ? large : rpc(service, buffer);
    report(result.status);
    process.stdout.write(JSON.stringify(result) + "\n");
  }
}

export function http(service: Service, ready: () => boolean) {
  const serve = webAssets();
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    const send = (body: { status: number }) => {
      report(body.status);
      res.writeHead(body.status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    };
    try {
      const host = req.headers.host ?? "";
      if (!/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(host) ||
          (req.headers.origin && req.headers.origin !== "http://" + host))
        return send(failure(403, "forbidden", "Use the local RenderRepo origin"));
      if (req.method === "GET" && ["/health", "/ready"].includes(req.url ?? "")) {
        if (req.url === "/ready" && !ready()) return send(failure(503, "unready", "Store unavailable"));
        return send({ status: 200 });
      }
      if ((req.method === "GET" || req.method === "HEAD") && req.url !== "/v1")
        return serve(req.url ?? "/", res, req.method === "HEAD");
      if (req.method !== "POST" || req.url !== "/v1")
        return send(failure(404, "not_found", "POST /v1 required"));
      if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json")
        return send(failure(415, "content_type", "Expected application/json"));
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX) { res.setHeader("Connection", "close"); return send(large); }
        chunks.push(chunk);
      }
      send(rpc(service, Buffer.concat(chunks).toString("utf8"), token));
    } catch { if (!res.headersSent) send(failure(503, "unready", "Request failed")); }
  });
  return server;
}

export async function mcp(service: Service, token: string) {
  const server = new McpServer({ name: "renderrepo-work", version: "0.3.0" });
  for (const name of Object.keys(schemas) as Action[]) {
    const write = "key" in schemas[name].shape;
    server.registerTool(name, {
      description: descriptions[name] + (write ? " Supply a unique key (8–100 ASCII letters, digits or _ . : -). Retry unchanged with same key." : ""),
      inputSchema: schemas[name],
      annotations: { readOnlyHint: !write, openWorldHint: false, idempotentHint: !write }
    }, async (args: unknown) => {
      const response = service.request(token, name, args);
      report(response.status);
      return { isError: response.status !== 200, content: [{ type: "text" as const, text: JSON.stringify(response) }] };
    });
  }
  await server.connect(new StdioServerTransport());
  return server;
}
