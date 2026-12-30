<!-- Phrases a word belongs to that cannot be translated word by word (et ... et, both ... and). -->
<script lang="ts">
  import type { SetPhrase } from "./set-phrases";
  import SetPhraseList from "./SetPhraseList.svelte";
  import WordSection from "./WordSection.svelte";

  let { phrases, currentKey }: { phrases: readonly SetPhrase[]; currentKey: string } = $props();
</script>

<WordSection title="Set phrases">
  <SetPhraseList {phrases} {currentKey} />
</WordSection>
