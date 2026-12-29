<!-- Phrases a word belongs to that cannot be translated word by word (et ... et, both ... and). -->
<script lang="ts">
  import { markedRuns } from "./marked-runs";
  import type { SetPhrase } from "./set-phrases";
  import WordSection from "./WordSection.svelte";

  let { phrases }: { phrases: SetPhrase[] } = $props();
</script>

{#snippet sentence(text: string)}{#each markedRuns(text) as run, index (index)}{#if run.marked}<strong>
        {run.text}
      </strong>{:else}{run.text}{/if}{/each}{/snippet}

<WordSection title="Set phrases">
  {#each phrases as phrase (phrase.latin)}
    <div class="phrase">
      <h3><span lang="la">{phrase.latin}</span>: {phrase.english}</h3>
      <p class="aside">Word for word: {phrase.literal}</p>
      <div class="example">
        <p class="latin" lang="la">{@render sentence(phrase.example.latin)}</p>
        <p class="aside">{@render sentence(phrase.example.english)}</p>
      </div>
      {#if phrase.note}
        <p class="aside">{phrase.note}</p>
      {/if}
    </div>
  {/each}
</WordSection>

<style>
  .phrase + .phrase {
    margin-top: 1.1rem;
  }

  h3 {
    margin: 0 0 0.15rem;
    /* The headings' display font has no lowercase letters, which makes phrases hard to read. */
    font-family: inherit;
    font-size: 1rem;
    font-weight: normal;
    letter-spacing: normal;
    text-transform: none;
    overflow-wrap: anywhere;
  }

  h3 span {
    font-weight: 600;
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .aside {
    font-size: 0.9rem;
    color: var(--muted);
  }

  .example {
    margin: 0.4rem 0;
    padding-left: 0.9rem;
    border-left: 2px solid var(--line);
  }

  .latin {
    font-size: 1.02rem;
    font-style: italic;
  }
</style>
