import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { GITHUB_REPO, GITHUB_REPO_URL } from "./src/project.ts";

export type DeployInfoPayload = {
  ok: true;
  status: "live";
  environment: string | null;
  service: string | null;
  commitSha: string | null;
  deployedAt: string | null;
  github: { repo: string; commitUrl: string | null };
};

function pick(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed || null;
}

export async function readDeployInfo(
  distDir: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DeployInfoPayload> {
  let buildMeta: { builtAt?: string } | null = null;
  try {
    const raw = await readFile(join(distDir, "build-meta.json"), "utf8");
    buildMeta = JSON.parse(raw) as { builtAt?: string };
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
      repo: GITHUB_REPO,
      commitUrl: commitSha ? `${GITHUB_REPO_URL}/commit/${commitSha}` : null,
    },
  };
}
