<!-- How to say a word: syllables, stress, IPA, and a plain English respelling. -->
<script lang="ts">
  import type { PronunciationGuide } from "./api";
  import { pronunciationSourceLabel, stressSyllableLabel } from "./pronunciation";
  import PronunciationCadence from "./PronunciationCadence.svelte";
  import WordSection from "./WordSection.svelte";

  let { guide }: { guide: PronunciationGuide } = $props();

  const stressLabel = $derived(stressSyllableLabel(guide.stressSyllable, guide.syllableCount));
</script>

<WordSection title="Pronunciation">
  <p class="scheme">Classical restored Latin (Allen, <cite>Vox Latina</cite>)</p>
  <dl class="pron-guide">
    <div class="syllables-row">
      <dt>Syllables</dt>
      <dd>
        <PronunciationCadence {guide} />
        <p class="cadence-note">
          Bold and a tall bar mark the stressed syllable. A wavy underline and a wide bar mark a long vowel, held about
          twice as long as a short one. Tap to step through the rhythm.
        </p>
      </dd>
    </div>
    {#if stressLabel}
      <div>
        <dt>Stress</dt>
        <dd><span class="numeral">{stressLabel}</span> syllable</dd>
      </div>
    {/if}
    <div>
      <dt>IPA</dt>
      <dd class="ipa">{guide.ipa}</dd>
    </div>
    <div>
      <dt>Simplified</dt>
      <dd class="simplified">{guide.simplified}</dd>
    </div>
    <div>
      <dt>Based on</dt>
      <dd>{pronunciationSourceLabel(guide.source)}</dd>
    </div>
  </dl>
  {#if !guide.stressCertain}
    <p class="stress-note">
      The penult’s vowel length is not marked in Lewis &amp; Short; the accent shown assumes a short penult.
    </p>
  {/if}
  {#if guide.source === "entry_key"}
    <p class="stress-note">
      Vowel quantities were not available for this entry; pronunciation follows the dictionary key only.
    </p>
  {/if}
</WordSection>

<style>
  .scheme {
    margin: 0 0 0.75rem;
    font-size: 0.88rem;
    color: var(--muted);
    line-height: 1.4;
  }

  .scheme cite {
    font-style: normal;
  }

  .pron-guide {
    margin: 0;
    display: grid;
    gap: 0.55rem;
    font-size: 0.95rem;
  }

  .pron-guide div {
    display: grid;
    grid-template-columns: 5.5rem 1fr;
    gap: 0.35rem 0.75rem;
    align-items: baseline;
  }

  .pron-guide dt {
    margin: 0;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    color: var(--muted);
  }

  .pron-guide dd {
    margin: 0;
  }

  .syllables-row dd {
    min-width: 0;
  }

  .cadence-note {
    margin: 0.45rem 0 0;
    font-size: 0.82rem;
    line-height: 1.4;
    color: var(--muted);
  }

  .ipa {
    font-family: var(--latin, "Charis SIL", "Gentium Plus", "Times New Roman", serif);
    font-size: 1.05rem;
  }

  .simplified {
    font-variant: small-caps;
    letter-spacing: 0.04em;
  }

  .stress-note {
    margin: 0.65rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--muted);
  }
</style>
