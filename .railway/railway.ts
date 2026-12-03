import { defineRailway, github, preserve, project, service } from "railway/iac";

const repo = "stevenhayes97/intellegentia-artificialis";

export default defineRailway(() => {
  const api = service("api", {
    source: github(repo, { rootDirectory: "apps/api" }),
    start: "npm start",
    healthcheck: "/health",
    healthcheckTimeout: 30,
    env: {
      RAILPACK_NODE_VERSION: "22",
      ANTHROPIC_API_KEY: preserve(),
      // Optional Claude model ids per workflow. Unset falls back to MAGISTER_MODEL, then
      // claude-sonnet-5-5. Set the values in the Railway dashboard; preserve() keeps them.
      MAGISTER_MODEL: preserve(),
      MAGISTER_GENERATE_MODEL: preserve(),
      MAGISTER_GRADE_MODEL: preserve(),
      // Optional effort for both workflows (low | medium | high | xhigh | max). Unset means low.
      MAGISTER_EFFORT: preserve(),
      // Kept so rolling back to the Cursor build needs no new secrets. Removing a variable
      // here deletes it from Railway on the next `railway config apply`.
      CURSOR_API_KEY: preserve(),
      WEB_ORIGIN: preserve(),
      GRADE_REPORT_GITHUB_TOKEN: preserve(),
      GRADE_REPORT_GITHUB_REPO: preserve(),
      // Optional hourly ceiling on paid tutor calls for all users (default 600).
      TUTOR_GLOBAL_HOURLY_LIMIT: preserve(),
    },
  });

  const web = service("web", {
    source: github(repo, { rootDirectory: "apps/web" }),
    build: "npm run build",
    start: "npm start",
    healthcheck: "/health",
    env: {
      RAILPACK_NODE_VERSION: "22",
      API_URL: preserve(),
      // Optional proxies appending to X-Forwarded-For in front of web (default 1).
      WEB_TRUSTED_PROXY_HOPS: preserve(),
    },
  });

  return project("intellegentia-artificialis", {
    resources: [api, web],
  });
});
