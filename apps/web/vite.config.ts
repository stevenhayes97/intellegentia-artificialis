import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { readDeployInfo } from "./deploy-info.mjs";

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

export default defineConfig({
  plugins: [svelte(), buildMetaPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
});
