// serve.ts — a tiny static server for the game in game/.
// One command, no installs:  node serve.ts [--port 8080]
// It refuses paths outside game/, serves the module MIME type the
// browser demands for ES modules, and never lists directories.

import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "game");

let port = 8080;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--port" && args[i + 1]) port = Number(args[i + 1]);
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("serve.ts: bad port");
  process.exit(1);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
};

createServer((req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, "");
    if (path === "" || path === ".") path = "index.html";
    const file = join(root, path);
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
      return;
    }
    const ext = file.slice(file.lastIndexOf("."));
    res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(500, { "content-type": "text/plain" });
    res.end("server error");
  }
}).listen(port, () => {
  console.log(`Nightlamp Courier at http://localhost:${port}/`);
});
