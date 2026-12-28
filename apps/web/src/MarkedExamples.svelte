<!-- Example sentences whose key words are marked, with their translations. `segment` draws each run of the Latin. -->
<script lang="ts" generics="Segment">
  import type { Snippet } from "svelte";

  let {
    examples,
    segment,
  }: {
    examples: readonly { segments: readonly Segment[]; english: string }[];
    segment: Snippet<[Segment]>;
  } = $props();
</script>

{#if examples.length > 0}
  <h3>{examples.length === 1 ? "Example" : "Examples"}</h3>
  <ol>
    {#each examples as example, index (index)}
      <li>
        <p class="latin" lang="la">
          {#each example.segments as run, runIndex (runIndex)}{@render segment(run)}{/each}
        </p>
        <p class="english">{example.english}</p>
      </li>
    {/each}
  </ol>
{/if}

<style>
  h3 {
    margin: 1rem 0 0.4rem;
    font-family: var(--display);
    font-size: 0.7rem;
    font-weight: normal;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--muted);
  }

  ol {
    margin: 0;
    padding-left: 1.6rem;
    display: grid;
    gap: 0.7rem;
  }

  li::marker {
    color: var(--muted);
    font-size: 0.9rem;
  }

  .latin {
    margin: 0;
    font-size: 1.08rem;
    font-style: italic;
    line-height: 2;
  }

  .english {
    margin: 0.1rem 0 0;
    font-size: 0.9rem;
    color: var(--muted);
  }
</style>
