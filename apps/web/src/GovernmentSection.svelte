<!-- The cases a verb takes, with example sentences that mark the words it governs. -->
<script lang="ts">
  import type { GovernedCase, GovernmentExampleSegment, GovernmentUsage, VerbGovernment } from "./api";
  import MarkedExamples from "./MarkedExamples.svelte";
  import SectionNote from "./SectionNote.svelte";
  import WordSection from "./WordSection.svelte";

  let { headword, government }: { headword: string; government: VerbGovernment } = $props();

  const USAGE_LABELS: Record<GovernmentUsage, string> = {
    common: "usual",
    rare: "rare",
    poetic: "poetic",
    "ante-classical": "early Latin",
    "post-classical": "late Latin",
  };

  const CASE_ABBREVIATIONS: Record<GovernedCase, string> = {
    nominative: "nom.",
    genitive: "gen.",
    dative: "dat.",
    accusative: "acc.",
    ablative: "abl.",
  };
</script>

{#snippet segment(run: GovernmentExampleSegment)}{#if run.case}<span class="governed" title={run.case}>
      <span class="governed-word">{run.text}</span><span class="governed-label" aria-label={run.case}>
        {CASE_ABBREVIATIONS[run.case]}
      </span>
    </span>{:else}{run.text}{/if}{/snippet}

<WordSection title={government.source === "curated" ? "Case usage" : "Constructions in Lewis & Short"}>
  <div class="construction">
    {#if government.patterns.length === 0}
      <p class="construction-row">
        <span class="construction-verb" lang="la">{headword}</span>
        <span class="construction-role construction-none">takes no direct object</span>
      </p>
    {/if}
    {#each government.patterns as pattern, index (index)}
      <p class="construction-row">
        <span class="construction-verb" lang="la" aria-hidden={index > 0}>
          {index === 0 ? headword : ""}
        </span>
        <span class="construction-case">
          <span class="construction-plus" aria-hidden="true">+</span>
          {#each pattern.cases as governed, caseIndex (governed)}
            {#if caseIndex > 0}<span class="case-or">or</span>{/if}
            <span class="case-tag case-{governed}">{governed}</span>
          {/each}
        </span>
        {#if pattern.role || pattern.usage}
          <span class="construction-role">
            {pattern.role}{#if pattern.usage}{#if pattern.role}{" "}{/if}<span class="case-usage">
                ({USAGE_LABELS[pattern.usage]})
              </span>{/if}
          </span>
        {/if}
      </p>
    {/each}
  </div>
  <MarkedExamples examples={government.examples} {segment} />
  {#if government.note}
    <SectionNote text={government.note} />
  {/if}
</WordSection>

<style>
  .construction {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 0.3rem 0.6rem;
    align-items: baseline;
    padding: 0.6rem 0.8rem;
    border-left: 3px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 5%, transparent);
  }

  .construction-row {
    display: contents;
  }

  .construction-verb {
    font-size: 1.1rem;
    font-weight: 600;
  }

  .construction-case {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.3rem;
    white-space: nowrap;
  }

  .construction-plus {
    color: var(--muted);
  }

  .case-tag {
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .case-or {
    font-size: 0.8rem;
    color: var(--muted);
  }

  .construction-role {
    font-size: 0.95rem;
  }

  .construction-none {
    grid-column: 2 / -1;
  }

  .case-usage {
    color: var(--muted);
  }

  .governed {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.15;
    vertical-align: top;
    padding-top: 0.2rem;
  }

  .governed-word {
    font-weight: 600;
    color: var(--accent);
    border-bottom: 1px solid currentColor;
  }

  .governed-label {
    font-family: var(--display);
    font-size: 0.62rem;
    font-style: normal;
    letter-spacing: 0.08em;
    color: var(--muted);
  }

  @media (max-width: 30rem) {
    .construction {
      grid-template-columns: auto 1fr;
    }

    .construction-role {
      grid-column: 2;
    }
  }
</style>
