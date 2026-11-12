import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * @param {string} distDir
 * @param {NodeJS.ProcessEnv} [env]
 */
export async function readDeployInfo(distDir, env = process.env) {
  /** @type {{ builtAt?: string } | null} */
  let buildMeta = null;
  try {
    const raw = await readFile(join(distDir, "build-meta.json"), "utf8");
    buildMeta = JSON.parse(raw);
  } catch {
  // Missing in some local runs before a production build.
  }

  const environment = pick(env.RAILWAY_ENVIRONMENT_NAME);
  const commitSha = pick(env.RAILWAY_GIT_COMMIT_SHA) ?? pick(env.GITHUB_SHA);
  const deployedAt = typeof buildMeta?.builtAt === "string" ? buildMeta.builtAt : null;

  return {
    ok: true,
    status: "live",
    environment,
    service: pick(env.RAILWAY_SERVICE_NAME),
    commitSha,
    deployedAt,
    github: {
      repo: "stevenhayes97/intellegentia-artificialis",
      commitUrl: commitSha ? `https://github.com/stevenhayes97/intellegentia-artificialis/commit/${commitSha}` : null,
    },
  };
}

/** @param {string | undefined} value */
function pick(value) {
  const trimmed = (value ?? "").trim();
  return trimmed || null;
}
