<!-- Set phrases with their meaning, word-for-word English, and an example, for word pages and the Grammar page. -->
<script lang="ts">
  import { markedRuns } from "./marked-runs";
  import { phraseRuns } from "./phrase-words";
  import type { SetPhrase } from "./set-phrases";
  import { wordHref } from "./page-links";

  /** `currentKey` is the entry the reader is already on: its own word is not linked. */
  let { phrases, currentKey }: { phrases: readonly SetPhrase[]; currentKey?: string } = $props();
</script>

{#snippet sentence(text: string)}{#each markedRuns(text) as run, index (index)}{#if run.marked}<strong>
        {run.text}
      </strong>{:else}{run.text}{/if}{/each}{/snippet}

{#snippet linkedPhrase(
  phrase: SetPhrase,
)}{#each phraseRuns(phrase) as run, index (index)}{#if run.entryKey && run.entryKey !== currentKey}<a
        href={wordHref(run.entryKey)}
      >
        {run.text}
      </a>{:else}{run.text}{/if}{/each}{/snippet}

{#each phrases as phrase (phrase.latin)}
  <div class="phrase">
    <h3><span lang="la">{@render linkedPhrase(phrase)}</span>: {phrase.english}</h3>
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

  a {
    color: var(--accent);
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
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
