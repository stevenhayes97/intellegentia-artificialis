// Local multi-word lookup. Run from the repository root: npx tsx multi-lookup/server.ts
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { warmFormIndex } from "../apps/api/src/dictionary/form-index.ts";
import { lookup } from "./lookup.ts";

const port = Number(process.env.PORT) || 4000;
const page = new URL("./index.html", import.meta.url);

console.log("Building the word-form index (about 10 seconds)...");
warmFormIndex();

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const send = (status: number, type: string, body: string) => {
    res.writeHead(status, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store" });
    res.end(body);
  };
  try {
    if (url.pathname === "/") return send(200, "text/html", readFileSync(page, "utf8"));
    if (url.pathname === "/lookup") {
      return send(200, "application/json", JSON.stringify(lookup(url.searchParams.get("q") ?? "")));
    }
    send(404, "text/plain", "Not found");
  } catch (error) {
    console.error(error);
    send(500, "text/plain", "Lookup failed");
  }
});

// This computer only: not reachable from the network.
server.listen(port, "127.0.0.1", () => console.log(`Multi-word lookup: http://localhost:${port}`));
