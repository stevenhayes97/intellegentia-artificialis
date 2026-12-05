<script lang="ts">
  import { onDestroy } from "svelte";
  import { cadenceSteps, type PronunciationGuide } from "./pronunciation";

  let { guide }: { guide: PronunciationGuide } = $props();

  let steps = $derived(cadenceSteps(guide));
  let activeIndex = $state<number | null>(null);
  let playing = $state(false);
  let timer = 0;

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  }

  function reset() {
    clearTimer();
    playing = false;
    activeIndex = null;
  }

  function scheduleNext(index: number) {
    clearTimer();
    if (index >= steps.length) {
      playing = false;
      activeIndex = null;
      return;
    }
    activeIndex = index;
    timer = window.setTimeout(() => scheduleNext(index + 1), steps[index].durationMs);
  }

  function onActivate() {
    if (playing) {
      reset();
      return;
    }
    playing = true;
    scheduleNext(0);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onActivate();
  }

  $effect(() => {
    guide;
    reset();
  });

  onDestroy(() => clearTimer());
</script>

<button
  type="button"
  class="cadence"
  class:playing
  class:lit={activeIndex != null}
  onclick={onActivate}
  onkeydown={onKeydown}
  aria-pressed={playing}
  aria-label={playing ? "Stop cadence" : "Play syllable cadence"}
>
  <span class="hint">{playing ? "Tap to stop" : "Tap for cadence"}</span>
  <span class="syllable-row" lang="la" aria-live="polite">
    {#each steps as step, index (index)}
      {#if index > 0}<span class="dot" aria-hidden="true">·</span>{/if}
      <span
        class="syllable"
        class:active={activeIndex === index}
        class:stress={step.stressed}
        class:long={step.longVowel}
      >
        {step.text}
      </span>
    {/each}
  </span>
  <span class="meter" aria-hidden="true">
    {#each steps as step, index (index)}
      <span
        class="beat"
        class:stress={step.stressed}
        class:long={step.longVowel}
        class:active={activeIndex === index}
        class:done={activeIndex != null && index < activeIndex}
        style:flex-grow={step.durationMs}
      ></span>
    {/each}
  </span>
</button>

<style>
  .cadence {
    display: block;
    width: 100%;
    margin: 0;
    padding: 0.65rem 0.75rem;
    border: 1px dashed var(--rule);
    border-radius: var(--radius);
    background: rgba(255, 253, 248, 0.55);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .cadence:hover,
  .cadence:focus-visible {
    border-color: var(--accent);
    background: var(--card);
  }

  .cadence:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .hint {
    display: block;
    margin-bottom: 0.35rem;
    font-family: var(--display);
    font-size: 0.62rem;
    letter-spacing: 0.14em;
    color: var(--muted);
  }

  .syllable-row {
    display: block;
    font-size: 1.15rem;
    letter-spacing: 0.03em;
    line-height: 1.35;
  }

  .dot {
    opacity: 0.45;
    padding: 0 0.05em;
  }

  .syllable {
    display: inline-block;
    padding: 0.05em 0.12em;
    border-radius: 2px;
    transition:
      background 0.12s ease,
      transform 0.12s ease,
      box-shadow 0.12s ease;
  }

  .syllable.stress {
    font-weight: 600;
  }

  .syllable.long:not(.active) {
    text-decoration: underline;
    text-decoration-style: wavy;
    text-decoration-color: color-mix(in srgb, var(--accent) 35%, transparent);
    text-underline-offset: 0.12em;
  }

  .syllable.active {
    background: color-mix(in srgb, var(--accent) 14%, var(--card));
    transform: scale(1.04);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 25%, transparent);
  }

  .syllable.stress.active {
    text-decoration: underline;
    text-decoration-color: var(--accent);
    text-underline-offset: 0.15em;
  }

  .meter {
    display: flex;
    align-items: flex-end;
    gap: 0.28rem;
    margin-top: 0.55rem;
    min-height: 1.35rem;
  }

  /* Bar width follows how long the syllable is held; height and color mark the stress. */
  .beat {
    flex: 1 1 0;
    min-width: 0.45rem;
    height: 0.45rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--rule) 55%, transparent);
    transform-origin: bottom center;
    transition:
      height 0.15s ease,
      background 0.15s ease,
      opacity 0.15s ease;
  }

  .beat.stress {
    height: 0.8rem;
    background: color-mix(in srgb, var(--accent) 70%, var(--rule));
  }

  .beat.done {
    opacity: 0.55;
  }

  .beat.active {
    height: 1.05rem;
    background: var(--accent);
  }

  .beat.stress.active {
    height: 1.35rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .syllable,
    .beat {
      transition: none;
    }

    .cadence.lit .syllable.active {
      transform: none;
    }
  }
</style>
