<!-- A noun whose plural has its own meaning: castrum, a fort; castra, a camp. -->
<script lang="ts">
  import type { PluralExampleSegment, PluralSenses } from "./api";
  import MarkedExamples from "./MarkedExamples.svelte";
  import SectionNote from "./SectionNote.svelte";
  import WordSection from "./WordSection.svelte";

  let { headword, plural }: { headword: string; plural: PluralSenses } = $props();

  const examples = $derived(plural.forms.flatMap((form) => form.example ?? []));
</script>

{#snippet segment(run: PluralExampleSegment)}{#if run.marked}<span class="plural-word">
      {run.text}
    </span>{:else}{run.text}{/if}{/snippet}

<WordSection title="In the plural">
  <div class="number-contrast">
    {#if plural.singular}
      <p class="number-row">
        <span class="number-label">Singular</span>
        <span class="number-form" lang="la">{headword}</span>
        <span class="number-meaning">{plural.singular}</span>
      </p>
    {/if}
    {#each plural.forms as form (form.plural)}
      <p class="number-row">
        <span class="number-label">Plural</span>
        <span class="number-form" lang="la">{form.plural}</span>
        <span class="number-meaning">{form.meaning}</span>
      </p>
    {/each}
  </div>
  <MarkedExamples {examples} {segment} />
  {#if plural.note}
    <SectionNote text={plural.note} />
  {/if}
</WordSection>

<style>
  .number-contrast {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 0.35rem 0.75rem;
    align-items: baseline;
    padding: 0.6rem 0.8rem;
    border-left: 3px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 5%, transparent);
  }

  .number-row {
    display: contents;
  }

  .number-label {
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .number-form {
    font-size: 1.1rem;
    font-weight: 600;
  }

  .number-meaning {
    font-size: 0.95rem;
  }

  .plural-word {
    font-weight: 600;
    color: var(--accent);
    border-bottom: 1px solid currentColor;
  }

  @media (max-width: 30rem) {
    .number-contrast {
      grid-template-columns: auto 1fr;
    }

    .number-meaning {
      grid-column: 2;
    }
  }
</style>
