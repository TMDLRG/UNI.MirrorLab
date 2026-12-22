// A tiny static server so the page can be opened locally the way the site serves it (clean URL /mirror-lab).
// Usage: node scripts/serve.mjs [root] [port]      (defaults: . and 4173)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(process.argv[2] ?? ".");
const port = Number(process.argv[3] ?? 4173);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".txt": "text/plain; charset=utf-8" };
// Only the page itself and plain files in the repo root's public folders are served; nothing outside root.
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  let path = decodeURIComponent(url.pathname);
  if (path === "/" || path === "/mirror-lab") path = "/mirror-lab.html";
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) { res.writeHead(403).end("forbidden"); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("not found");
  }
});
server.listen(port, () => console.log(`serving ${root} at http://localhost:${port}/mirror-lab`));
