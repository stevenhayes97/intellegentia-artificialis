<script lang="ts">
  import { onMount } from "svelte";
  import LandingA from "./LandingA.svelte";
  import LandingB from "./LandingB.svelte";
  import Tutor from "./Tutor.svelte";

  type Option = "a" | "b";
  type Screen = "landing" | "tutor";

  function readLocation(): { screen: Screen; option: Option } {
    const hash = location.hash.replace(/^#/, "");
    const option: Option = hash === "b" || hash === "tutor-b" ? "b" : "a";
    const screen: Screen = hash === "tutor" || hash === "tutor-a" || hash === "tutor-b" ? "tutor" : "landing";
    return { screen, option };
  }

  const initial = readLocation();
  let option = $state<Option>(initial.option);
  let screen = $state<Screen>(initial.screen);

  function writeHash(next: string) {
    if (location.hash.replace(/^#/, "") !== next) location.hash = next;
  }

  function showLanding(next: Option) {
    option = next;
    screen = "landing";
    writeHash(next);
    window.scrollTo(0, 0);
  }

  function openTutor() {
    screen = "tutor";
    writeHash(option === "b" ? "tutor-b" : "tutor-a");
    window.scrollTo(0, 0);
  }

  function onHashChange() {
    const next = readLocation();
    option = next.option;
    screen = next.screen;
    window.scrollTo(0, 0);
  }

  onMount(() => {
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  });
</script>

<div class="shell">
  <header class="bar">
    {#if screen === "tutor"}
      <button class="back" type="button" onclick={() => showLanding(option)}>
        Back to option {option.toUpperCase()}
      </button>
    {:else}
      <span class="mark">Magister</span>
    {/if}

    <div class="compare" role="group" aria-label="Landing page options">
      <span class="compare-label">Option</span>
      <button
        type="button"
        aria-pressed={screen === "landing" && option === "a"}
        onclick={() => showLanding("a")}
      >
        A
      </button>
      <button
        type="button"
        aria-pressed={screen === "landing" && option === "b"}
        onclick={() => showLanding("b")}
      >
        B
      </button>
    </div>
  </header>

  {#if screen === "tutor"}
    <Tutor />
  {:else if option === "b"}
    <LandingB open={openTutor} />
  {:else}
    <LandingA open={openTutor} />
  {/if}
</div>

<style>
  .bar {
    position: sticky;
    top: 0;
    z-index: 4;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-height: 3.25rem;
    padding: 0.55rem 1.15rem;
    border-bottom: 1px solid var(--line);
    background: var(--paper);
  }

  .mark {
    letter-spacing: 0.14em;
    text-transform: uppercase;
    font-size: 0.92rem;
  }

  .back {
    padding: 0.15rem 0;
    border: 0;
    background: transparent;
    color: var(--accent);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 0.18em;
  }

  .back:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .compare {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.2rem 0.25rem 0.2rem 0.65rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--card);
  }

  .compare-label {
    color: var(--muted);
    font-size: 0.82rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .compare button {
    min-width: 1.85rem;
    padding: 0.18rem 0.55rem;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--ink);
    cursor: pointer;
  }

  .compare button:hover {
    background: #efe6d8;
  }

  .compare button[aria-pressed="true"] {
    background: var(--accent);
    color: #fffdf8;
  }

  .compare button[aria-pressed="true"]:hover {
    background: #582f22;
  }

  .compare button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
