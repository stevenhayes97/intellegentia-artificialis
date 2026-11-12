<script lang="ts">
  import { onMount } from "svelte";
  import forum from "./assets/forum-romanum-columns.jpg";
  import { GITHUB_REPO, GITHUB_REPO_URL } from "./project.ts";

  type DeployInfo = {
    ok: boolean;
    status: string;
    environment: string | null;
    service: string | null;
    commitSha: string | null;
    deployedAt: string | null;
    github: { repo: string; commitUrl: string | null };
  };

  const ciWorkflowUrl = `${GITHUB_REPO_URL}/actions/workflows/ci.yml`;
  const ciBadgeUrl = `${ciWorkflowUrl}/badge.svg`;

  let deploy = $state<DeployInfo | null>(null);
  let deployLoading = $state(true);

  function formatDeployedAt(iso: string): string {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" });
  }

  function shortSha(sha: string): string {
    return sha.slice(0, 7);
  }

  function environmentLabel(info: DeployInfo): string {
    if (info.environment) return info.environment;
    if (info.service) return info.service;
    return "production";
  }

  onMount(async () => {
    try {
      const res = await fetch("/deploy-info");
      if (res.ok) deploy = (await res.json()) as DeployInfo;
    } finally {
      deployLoading = false;
    }
  });
</script>

<main class="page">
  <img
    class="ground"
    src={forum}
    width="1800"
    height="1200"
    alt="Columns in the Roman Forum, seen through the Arch of Septimius Severus."
  />

  <article class="card">
    <p class="where">Intellegentia Artificialis</p>
    <h1>About</h1>
    <p class="lede">
      This application is built from the Lewis &amp; Short Latin dictionary (<em lang="la">A Latin Dictionary</em>).
    </p>

    <section class="body">
      <p>
        Lookups, glosses, and word entries come from that lexicon. Declension and conjugation tables are derived from
        the dictionary’s headwords and principal parts where possible.
      </p>
      <p>
        For issues, feedback, or corrections, contact the developer,
        <a href="mailto:stevenhayes97@gmail.com">Steven Hayes</a>
        (<a href="mailto:stevenhayes97@gmail.com">stevenhayes97@gmail.com</a>).
      </p>
    </section>

    <section class="project" aria-label="Source and deployment">
      <a class="repo" href={GITHUB_REPO_URL} rel="noopener noreferrer">
        <svg class="repo-icon" viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">
          <path
            fill="currentColor"
            d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
          />
        </svg>
        <span class="repo-text">
          <span class="repo-label">Source on GitHub</span>
          <span class="repo-name">{GITHUB_REPO}</span>
        </span>
      </a>

      <div class="status-row">
        <a class="ci" href={ciWorkflowUrl} rel="noopener noreferrer">
          <img src={ciBadgeUrl} width="100" height="20" alt="GitHub Actions CI status" loading="lazy" />
        </a>
      </div>

      <div class="deploy" aria-live="polite">
        {#if deployLoading}
          <p class="deploy-muted">Checking deployment…</p>
        {:else if deploy}
          <p class="deploy-live">
            <span class="pulse" aria-hidden="true"></span>
            <span>{environmentLabel(deploy)} <strong>{deploy.status}</strong></span>
          </p>
          {#if deploy.deployedAt}
            <p class="deploy-when">
              Last production deploy:
              <time datetime={deploy.deployedAt}>{formatDeployedAt(deploy.deployedAt)}</time>
            </p>
          {/if}
          {#if deploy.commitSha}
            <p class="deploy-commit">
              Commit
              {#if deploy.github.commitUrl}
                <a href={deploy.github.commitUrl} rel="noopener noreferrer">{shortSha(deploy.commitSha)}</a>
              {:else}
                <code>{shortSha(deploy.commitSha)}</code>
              {/if}
            </p>
          {:else if !deploy.deployedAt}
            <p class="deploy-muted">Deploy timestamp appears after the next Railway build.</p>
          {/if}
        {:else}
          <p class="deploy-muted">Production status is shown when this page is served from a deploy.</p>
        {/if}
      </div>
    </section>

    <p class="credit">
      Photograph: Roman Forum, through the Arch of Septimius Severus,
      <a href="https://commons.wikimedia.org/wiki/File:Forum_Romanum_through_Arch_of_Septimius_Severus_Forum_Romanum_Rome.jpg">Jebulon</a>
      (CC0).
    </p>
  </article>
</main>

<style>
  .page {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: clamp(4.5rem, 16vh, 9rem) 1.25rem 3rem;
  }

  .ground {
    position: fixed;
    z-index: 0;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 42%;
    pointer-events: none;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 42rem;
    margin: 0 auto;
    padding: 1.7rem 1.75rem 1.3rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    outline: 1px solid var(--line);
    outline-offset: -5px;
    background: var(--sheet);
    box-shadow: var(--shadow);
  }

  .where,
  .lede,
  .credit,
  .deploy-muted,
  .deploy-when,
  .deploy-commit {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.5rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.18em;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.9rem, 6.5vw, 2.4rem);
    text-align: center;
    letter-spacing: 0.05em;
  }

  .lede {
    margin: 0.4rem 0 0;
    text-align: center;
  }

  .lede::after {
    content: "";
    display: block;
    width: 4rem;
    margin: 1rem auto 0;
    border-top: 1px solid var(--rule);
  }

  .body {
    margin-top: 1.35rem;
  }

  .body p {
    margin: 0 0 1rem;
    line-height: 1.55;
  }

  .body p:last-child {
    margin-bottom: 0;
  }

  .body a {
    color: var(--accent);
  }

  .body a:hover {
    color: var(--ink);
  }

  .project {
    margin-top: 1.35rem;
    padding-top: 1.1rem;
    border-top: 1px solid var(--line);
  }

  .repo {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    color: var(--ink);
    text-decoration: none;
    background: var(--card);
    transition:
      border-color 120ms ease,
      box-shadow 120ms ease;
  }

  .repo:hover {
    border-color: var(--rule);
    box-shadow: 0 0.35rem 0.9rem -0.65rem rgba(36, 28, 20, 0.35);
    color: var(--ink);
  }

  .repo-icon {
    flex: none;
    color: var(--accent);
  }

  .repo-text {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
  }

  .repo-label {
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .repo-name {
    font-size: 0.95rem;
    word-break: break-all;
  }

  .status-row {
    margin-top: 0.9rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .ci {
    display: inline-flex;
    line-height: 0;
    border-radius: 3px;
    overflow: hidden;
    border: 1px solid var(--line);
  }

  .ci img {
    display: block;
    height: 20px;
    width: auto;
  }

  .deploy {
    margin-top: 0.85rem;
    font-size: 0.92rem;
    line-height: 1.5;
  }

  .deploy-live {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    color: var(--ink);
    text-transform: capitalize;
  }

  .deploy-live strong {
    font-weight: normal;
    color: var(--ok);
    text-transform: lowercase;
  }

  .pulse {
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: var(--ok);
    box-shadow: 0 0 0 2px rgba(33, 84, 58, 0.2);
  }

  .deploy-when,
  .deploy-commit,
  .deploy-muted {
    margin: 0.35rem 0 0;
    font-size: 0.88rem;
  }

  .deploy-commit code {
    font-size: 0.85em;
  }

  .project a {
    color: var(--accent);
  }

  .project a:hover {
    color: var(--ink);
  }

  .credit {
    margin: 1.4rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
