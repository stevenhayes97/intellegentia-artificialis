import { defineRailway, github, preserve, project, service } from "railway/iac";

const repo = "stevenhayes97/intellegentia-artificialis";

export default defineRailway(() => {
  const api = service("api", {
    source: github(repo, { rootDirectory: "apps/api" }),
    start: "npm start",
    healthcheck: "/health",
    healthcheckTimeout: 30,
    domains: ["intellegentiaartificialis.dev"],
    env: {
      RAILPACK_NODE_VERSION: "22",
      CURSOR_API_KEY: preserve(),
      WEB_ORIGIN: preserve(),
    },
  });

  const web = service("web", {
    source: github(repo, { rootDirectory: "apps/web" }),
    build: "npm run build",
    start: "npm start",
    healthcheck: "/health",
    domains: ["intellegentiaartificialis.ai"],
    env: {
      RAILPACK_NODE_VERSION: "22",
      API_URL: preserve(),
    },
  });

  return project("intellegentia-artificialis", {
    resources: [api, web],
  });
});
