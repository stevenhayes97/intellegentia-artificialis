<!-- A word's grammar on one line: "noun · declension II · neuter". -->
<script lang="ts">
  import type { WordMetaPart } from "./speech-type";

  let { parts }: { parts: readonly WordMetaPart[] } = $props();
</script>

{#each parts as part, index (part.label)}{#if index > 0}{" · "}{/if}{part.label}{#if part.numeral}{" "}<span
      class="numeral"
    >
      {part.numeral}
    </span>{/if}{/each}
