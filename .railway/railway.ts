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
      WEB_ORIGIN: preserve(),
      GRADE_REPORT_GITHUB_TOKEN: preserve(),
      GRADE_REPORT_GITHUB_REPO: preserve(),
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
    },
  });

  return project("intellegentia-artificialis", {
    resources: [api, web],
  });
});
