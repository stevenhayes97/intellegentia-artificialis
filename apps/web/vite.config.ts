import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { brotliCompressSync, constants as zlib, gzipSync } from "node:zlib";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { readDeployInfo } from "./deploy-info.ts";

function buildMetaPlugin(): Plugin {
  return {
    name: "build-meta",
    closeBundle() {
      const payload = { builtAt: new Date().toISOString() };
      writeFileSync(join(process.cwd(), "dist", "build-meta.json"), `${JSON.stringify(payload)}\n`);
    },
    configureServer(server) {
      server.middlewares.use("/deploy-info", async (_req, res, next) => {
        if (_req.method !== "GET" && _req.method !== "HEAD") {
          next();
          return;
        }
        try {
          const info = await readDeployInfo(join(process.cwd(), "dist"));
          const body = JSON.stringify(info);
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          if (_req.method === "HEAD") {
            res.end();
            return;
          }
          res.end(body);
        } catch {
          next();
        }
      });
    },
  };
}

/** Text files worth compressing; fonts and photos are compressed formats already. */
const COMPRESSIBLE = new Set([".js", ".css", ".html", ".svg", ".json", ".txt"]);

/**
 * Writes a .br and a .gz copy beside each text file in dist, once at build time, so server.mjs can
 * send the smaller copy without compressing on every request. A copy is kept only when it is smaller.
 */
function precompressPlugin(): Plugin {
  return {
    name: "precompress",
    apply: "build",
    closeBundle() {
      const dist = join(process.cwd(), "dist");
      for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !COMPRESSIBLE.has(extname(entry.name))) continue;
        const file = join(entry.parentPath, entry.name);
        const raw = readFileSync(file);
        if (raw.length < 1024) continue;
        const br = brotliCompressSync(raw, {
          params: { [zlib.BROTLI_PARAM_QUALITY]: 11, [zlib.BROTLI_PARAM_SIZE_HINT]: raw.length },
        });
        const gz = gzipSync(raw, { level: 9 });
        if (br.length < raw.length) writeFileSync(`${file}.br`, br);
        if (gz.length < raw.length) writeFileSync(`${file}.gz`, gz);
      }
    },
  };
}

export default defineConfig({
  plugins: [svelte(), buildMetaPlugin(), precompressPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
});
