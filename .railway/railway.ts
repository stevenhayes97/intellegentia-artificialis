import { defineRailway, github, postgres, preserve, project, service } from "railway/iac";

const repo = "stevenhayes97/intellegentia-artificialis";

// api and web build from the repository root so the root package-lock.json is used: with a
// service root of apps/api or apps/web there is no lockfile, and Railpack resolved fresh
// versions on every deploy. Railpack defaults to `npm install` even with a lockfile, so
// RAILPACK_NODE_NPM_INSTALL makes each service run `npm ci` for its own workspace only: exact
// locked versions, and the api image holds none of web's packages. "/" is set explicitly:
// leaving rootDirectory out would not clear the old value on apply.
//
// checkSuites makes Railway wait for the GitHub checks on a commit before deploying it. Leaving it
// out turns that off on apply.
const lockedRoot = { rootDirectory: "/", checkSuites: true };
const rootFiles = ["package.json", "package-lock.json"];

export default defineRailway(() => {
  // The production database. Every resource in the project must be listed here: one that is
  // missing is DELETED, with its data, on the next `railway config apply`.
  const db = postgres("Postgres");

  const api = service("api", {
    source: github(repo, lockedRoot),
    build: { watchPatterns: ["apps/api/**", ...rootFiles] },
    start: "npm start -w api",
    healthcheck: "/health",
    healthcheckTimeout: 30,
    env: {
      RAILPACK_NODE_VERSION: "22",
      RAILPACK_NODE_NPM_INSTALL: "npm ci -w api",
      ANTHROPIC_API_KEY: preserve(),
      // Optional Claude model ids per workflow. Unset falls back to MAGISTER_MODEL, then
      // claude-sonnet-5-6. Set the values in the Railway dashboard; preserve() keeps them.
      MAGISTER_MODEL: preserve(),
      MAGISTER_GENERATE_MODEL: preserve(),
      MAGISTER_GRADE_MODEL: preserve(),
      // Optional effort for both workflows (low | medium | high | xhigh | max). Unset means medium.
      MAGISTER_EFFORT: preserve(),
      // Kept so rolling back to the Cursor build needs no new secrets. Removing a variable
      // here deletes it from Railway on the next `railway config apply`.
      CURSOR_API_KEY: preserve(),
      WEB_ORIGIN: preserve(),
      // Postgres connection string (the private ${{Postgres.DATABASE_URL}} reference). Set in the
      // Railway dashboard; preserve() keeps it, since a variable missing here is deleted on apply.
      DATABASE_URL: preserve(),
      DATABASE_PRIVATE_URL: preserve(),
      GRADE_REPORT_GITHUB_TOKEN: preserve(),
      GRADE_REPORT_GITHUB_REPO: preserve(),
      // Optional hourly ceiling on paid tutor calls for all users (default 600).
      TUTOR_GLOBAL_HOURLY_LIMIT: preserve(),
      // Optional 24-hour ceiling on the same calls for all users (default 3000).
      TUTOR_GLOBAL_DAILY_LIMIT: preserve(),
      // Optional 24-hour ceiling on disputes filed from the app for all users (default 20).
      GRADE_REPORT_GLOBAL_DAILY_LIMIT: preserve(),
      // Optional secret that signs ALTCHA proof-of-work challenges. Unset, each process makes
      // its own at startup, which is fine for one replica; set it before running more.
      ALTCHA_HMAC_SECRET: preserve(),
      // Optional "off" to drop the same-origin and proof-of-work checks on the tutor routes.
      HUMAN_CHECK: preserve(),
      // Private URL of the api-rs service (http://${{api-rs.RAILWAY_PRIVATE_DOMAIN}}:8080). Set in
      // the Railway dashboard once api-rs is healthy. Unset, Express answers the dictionary routes.
      DICTIONARY_API_URL: preserve(),
    },
  });

  // Rust dictionary service (apps/api-rs). Private only: no public domain, api reaches it over
  // the private network. The build context is the repository root because the image bundles
  // apps/api/lewis_short.db.part*. Every database change also updates
  // apps/api-rs/lewis_short.db.sha256, so watching apps/api-rs covers it.
  // The JSON files in apps/api/src/dictionary are compiled into the binary, so they are watched too.
  const apiRs = service("api-rs", {
    source: github(repo, { rootDirectory: "/" }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "/apps/api-rs/Dockerfile",
      watchPatterns: ["apps/api-rs/**", "apps/api/src/dictionary/*.json"],
    },
    healthcheck: "/health",
    deploy: { sleepApplication: true },
    env: {
      PORT: "8080",
      // Express already rate limits every request, so count each one once.
      RATE_LIMIT: "off",
    },
  });

  const web = service("web", {
    source: github(repo, lockedRoot),
    build: { buildCommand: "npm run build -w web", watchPatterns: ["apps/web/**", ...rootFiles] },
    start: "npm start -w web",
    healthcheck: "/health",
    deploy: { sleepApplication: true },
    env: {
      RAILPACK_NODE_VERSION: "22",
      RAILPACK_NODE_NPM_INSTALL: "npm ci -w web",
      API_URL: preserve(),
      // Optional proxies appending to X-Forwarded-For in front of web (default 1).
      WEB_TRUSTED_PROXY_HOPS: preserve(),
    },
  });

  return project("intellegentia-artificialis", {
    resources: [db, api, apiRs, web],
  });
});
