import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5173;
const apiUrl = process.env.API_URL || "http://localhost:3000";

const server = createServer(async (req, res) => {
  if (req.url === "/config.js") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    res.end(`window.API_URL = ${JSON.stringify(apiUrl)};\n`);
    return;
  }

  try {
    const html = await readFile(join(dir, "public", "index.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
});

server.listen(port, () => {
  console.log(`web listening on http://localhost:${port}`);
  console.log(`API_URL=${apiUrl}`);
});
