<script lang="ts">
  import type { NounPrincipalHighlight } from "./api";
  import { principalWithoutConjugation } from "./speech-type";

  let {
    principal,
    highlight = null,
    conjugationRoman = null,
  }: {
    principal: string;
    highlight?: NounPrincipalHighlight | null;
    conjugationRoman?: string | null;
  } = $props();

  const line = $derived(principalWithoutConjugation(principal, conjugationRoman ?? null));
  const nominative = $derived.by(() => {
    const comma = line.indexOf(", ");
    return comma >= 0 ? line.slice(0, comma) : line;
  });
</script>

<p class="principal" lang="la">
  {#if highlight}
    {nominative}, <strong class="stem">{highlight.genitiveStem}</strong>{highlight.genitiveEnding}
  {:else}
    {line}
  {/if}
</p>

<style>
  .principal {
    margin: 0.15rem 0 0;
    text-align: center;
  }

  .stem {
    font-weight: 650;
  }
</style>
