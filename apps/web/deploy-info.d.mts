export type DeployInfoPayload = {
  ok: true;
  status: "live";
  environment: string | null;
  service: string | null;
  commitSha: string | null;
  deployedAt: string | null;
  github: { repo: string; commitUrl: string | null };
};

export function readDeployInfo(distDir: string, env?: NodeJS.ProcessEnv): Promise<DeployInfoPayload>;
