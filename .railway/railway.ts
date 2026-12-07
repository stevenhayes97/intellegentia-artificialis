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
      // Postgres connection string (the private ${{Postgres.DATABASE_URL}} reference). Set in the
      // Railway dashboard; preserve() keeps it, since a variable missing here is deleted on apply.
      DATABASE_URL: preserve(),
      GRADE_REPORT_GITHUB_TOKEN: preserve(),
      GRADE_REPORT_GITHUB_REPO: preserve(),
      // Optional hourly ceiling on paid tutor calls for all users (default 600).
      TUTOR_GLOBAL_HOURLY_LIMIT: preserve(),
      // Optional 24-hour ceiling on the same calls for all users (default 3000).
      TUTOR_GLOBAL_DAILY_LIMIT: preserve(),
      // Optional 24-hour ceiling on disputes filed from the app for all users (default 20).
      GRADE_REPORT_GLOBAL_DAILY_LIMIT: preserve(),
      // Private URL of the api-rs service (http://${{api-rs.RAILWAY_PRIVATE_DOMAIN}}:8080). Set in
      // the Railway dashboard once api-rs is healthy. Unset, Express answers the dictionary routes.
      DICTIONARY_API_URL: preserve(),
    },
  });

  // Rust dictionary service (apps/api-rs). Private only: no public domain, api reaches it over
  // the private network. The build context is the repository root because the image bundles
  // apps/api/lewis_short.db.
  const apiRs = service("api-rs", {
    source: github(repo),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "apps/api-rs/Dockerfile",
      watchPatterns: ["apps/api-rs/**", "apps/api/lewis_short.db"],
    },
    healthcheck: "/health",
    env: {
      PORT: "8080",
      // Express already rate limits every request, so count each one once.
      RATE_LIMIT: "off",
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
    resources: [api, apiRs, web],
  });
});
