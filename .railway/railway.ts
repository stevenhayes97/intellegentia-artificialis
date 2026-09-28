import { defineRailway, github, preserve, project, service } from "railway/iac";

const repo = "stevenhayes97/intellegentia-artificialis";

export default defineRailway(() => {
  const api = service("api", {
    source: github(repo, { rootDirectory: "apps/api" }),
    start: "npm start",
    healthcheck: "/health",
    healthcheckTimeout: 30,
    env: {
      CURSOR_API_KEY: preserve(),
      WEB_ORIGIN: preserve(),
    },
  });

  const web = service("web", {
    source: github(repo, { rootDirectory: "apps/web" }),
    start: "npm start",
    healthcheck: "/health",
    env: {
      API_URL: preserve(),
    },
  });

  return project("intellegentia-artificialis", {
    resources: [api, web],
  });
});
