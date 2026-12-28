<script lang="ts">
  import {
    comparesRelatives,
    expandAbbreviations,
    originLang,
    originLead,
    rootHref,
    type WordOrigin,
  } from "./word-origin";
  import WordSection from "./WordSection.svelte";

  let { origin }: { origin: WordOrigin } = $props();

  const lead = $derived(originLead(origin));
</script>

<WordSection title="Origin">
  {#if lead}
    <p class="origin-line">
      {lead}{#if origin.form}{" "}<span class="origin-form" lang={originLang(origin.language)}>
          {origin.form}
        </span>{/if}{#if origin.meaning}{" "}({origin.meaning}){/if}{#if origin.via}, by way of {origin.via}{#if origin.viaForm}{" "}<span
            class="origin-form"
            lang={originLang(origin.via)}
          >
            {origin.viaForm}
          </span>{/if}{/if}{#each origin.roots as root, index (index)}{index > 0 ? " + " : " "}<a
          lang="la"
          href={rootHref(root)}
        >
          {root.form}
        </a>{#if root.gloss}{" "}<span class="origin-gloss">({root.gloss})</span>{/if}{/each}
    </p>
  {/if}
  {#if origin.note}
    <p class="origin-note">{origin.note}</p>
  {/if}
  {#if origin.lewisShort}
    <p class="origin-source">
      <span class="origin-source-label">Lewis &amp; Short (1879):</span>
      {expandAbbreviations(origin.lewisShort)}
    </p>
  {/if}
  <p class="origin-credit">
    {#if origin.sources}
      Checked against {origin.sources}.
    {:else}
      {#if lead}From Lewis &amp; Short (1879).{/if}
      Some of its etymologies have since been revised.
      {#if comparesRelatives(origin)}
        Words it compares from other languages are usually relatives, not the source.
      {/if}
    {/if}
    {#if origin.form?.startsWith("*")}
      An asterisk marks a form that scholars have reconstructed, not one found in a text.
    {/if}
  </p>
</WordSection>

<style>
  p {
    margin: 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  p + p {
    margin-top: 0.5rem;
  }

  .origin-form {
    font-size: 1.08rem;
    font-weight: 600;
  }

  .origin-line a {
    color: var(--accent);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-decoration-color: var(--rule);
    text-underline-offset: 0.2em;
  }

  .origin-line a:hover {
    color: var(--ink);
    text-decoration-color: var(--ink);
  }

  .origin-gloss,
  .origin-source {
    color: var(--muted);
  }

  .origin-source,
  .origin-note {
    font-size: 0.95rem;
  }

  .origin-source-label {
    font-style: italic;
  }

  .origin-credit {
    font-size: 0.82rem;
    color: var(--muted);
  }
</style>
