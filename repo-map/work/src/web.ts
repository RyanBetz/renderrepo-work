import { readFileSync } from "node:fs";
import type { ServerResponse } from "node:http";

const publicDir = new URL("./public/", import.meta.url);
const mime: Record<string,string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", svg: "image/svg+xml", json: "application/json",
  txt: "text/plain; charset=utf-8", png: "image/png", jpg: "image/jpeg", webp: "image/webp",
  mjs: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8", csv: "text/plain; charset=utf-8",
  example: "text/plain; charset=utf-8"
};

export function webAssets() {
  const manifest: string[] = JSON.parse(readFileSync(new URL("routes.json",publicDir),"utf8"));
  // Only generated URLs can be served. Request paths never reach the filesystem.
  const files = new Map(manifest.map(name => ["/"+name, {
    type: mime[name.split(".").pop()!], content: readFileSync(new URL(name,publicDir))
  }]));
  return (url: string, res: ServerResponse, head: boolean) => {
    let path = url.split("?")[0];
    if (path === "/") path = "/index.html";
    if (path === "/console" || path === "/docs") path += "/";
    if (path.endsWith("/")) path += "index.html";
    let entry = files.get(path);
    if (!entry && path.startsWith("/console/") && files.has("/console/index.html"))
      entry = files.get("/console/index.html");
    const asset = entry ?? files.get("/404.html")!;
    res.writeHead(entry ? 200 : 404, {
      "Content-Type": asset.type, "Content-Length": asset.content.length,
      "Cache-Control":"no-cache", "X-Content-Type-Options":"nosniff", "X-Frame-Options":"DENY",
      "Referrer-Policy":"no-referrer",
      "Content-Security-Policy":"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"
    });
    res.end(head ? undefined : asset.content);
  };
}
