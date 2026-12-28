# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Include the steps to reproduce it and what an attacker could do with it.

You should get a reply within a week. Fixes go out through a normal pull request once a patch is ready.

## Scope

In scope: the API (`apps/api`), the Rust dictionary service (`apps/api-rs`), the web server and its `/api` proxy (`apps/web/server.mjs`, `apps/web/api-proxy.mjs`), and the CI workflows in `.github/workflows/`.

Prompt injection that makes the tutor go off task is worth reporting when it gets past the API's own checks (`apps/api/src/prompt-guard.ts`) or reveals the system prompt.

## Secrets

Never commit API keys or tokens. Local keys belong in `apps/api/.env`, which is gitignored. Claude Code agents are refused access to `.env` files (`.claude/settings.json`), which stops accidents but not every indirect route. Production secrets live in the hosting provider's service variables.
