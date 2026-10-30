<script lang="ts" module>
  const GREETINGS = [
    { latin: "Salve.", english: "Hello." },
    { latin: "Salvete.", english: "Hello." },
    { latin: "Ave.", english: "Hail." },
    { latin: "Avete.", english: "Hail." },
    { latin: "Heus.", english: "Hey." },
    { latin: "Quid agis?", english: "How are you?" },
    { latin: "Ut vales?", english: "How are you?" },
  ] as const;

  const greeting = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import basilica from "./assets/st-peters-basilica.jpg";
  import { ApiError, fetchDailyNoun } from "./api";
  import { DECLENSIONS, nextChicagoMidnight, type DailyNoun } from "./word-of-the-day";

  let query = $state("");
  let noun = $state<DailyNoun | null>(null);
  let problem = $state("");

  function onSearch(event: SubmitEvent) {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    location.hash = `search/${encodeURIComponent(query.trim())}`;
  }

  onMount(() => {
    let timer = 0;
    let stopped = false;

    const load = async () => {
      try {
        const next = await fetchDailyNoun();
        if (stopped) return;
        noun = next;
        problem = "";
      } catch (error) {
        if (stopped || noun) return;
        problem = error instanceof ApiError ? error.message : "The word of the day is unavailable.";
      }
    };

    const arm = (now: Date) => {
      const wait = nextChicagoMidnight(now).getTime() - now.getTime();
      timer = window.setTimeout(() => {
        const next = new Date();
        void load();
        arm(next);
      }, Math.max(wait, 1_000));
    };

    void load();
    arm(new Date());
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  });
</script>

<main class="home">
  <figure class="banner">
    <img
      src={basilica}
      width="1800"
      height="1282"
      alt="Facade of St. Peter's Basilica at dusk, the dome and the Latin frieze lit against a pale sky."
    />
  </figure>
  <div class="sheet">
  <p class="where">St. Peter's Basilica, Rome</p>

  <h1>{greeting.latin} <span>{greeting.english}</span></h1>

  <section class="daily">
    <h2>Word of the day</h2>
    {#if noun}
      <p class="line">
        <span lang="la">{noun.nominative} / {noun.genitive}</span><span class="declension" aria-label={DECLENSIONS[noun.declension]}> · {noun.declension}</span>
      </p>
      <p class="gloss">{noun.definition}</p>
    {:else if problem}
      <p class="gloss">{problem}</p>
    {/if}
  </section>

  <form onsubmit={onSearch}>
    <label for="lookup">Look up a word</label>
    <div class="search">
      <input
        id="lookup"
        type="search"
        bind:value={query}
        autocomplete="off"
        spellcheck="false"
        placeholder="Latin or English"
      />
      <button type="submit">Search</button>
    </div>
  </form>

  <p class="credit">
    Photograph: St. Peter's Basilica,
    <a href="https://commons.wikimedia.org/wiki/File:Basilica_Sancti_Petri_blue_hour.jpg">Jebulon</a>
    (CC0).
  </p>
  </div>
</main>

<style>
  .home {
    padding: 0 0 3rem;
  }

  .banner {
    margin: 0;
  }

  .banner img {
    display: block;
    width: 100%;
    height: min(32rem, 52vh);
    min-height: 14rem;
    object-fit: cover;
    object-position: center 30%;
    background: var(--card);
  }

  .sheet {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.15rem 1.25rem 0;
  }

  .where,
  .credit,
  h1 span,
  h2,
  .gloss,
  .declension,
  label {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.85rem;
    text-align: center;
    font-size: 0.95rem;
  }

  h1 {
    margin: 0 0 1rem;
    font-size: 1.7rem;
    font-weight: normal;
    letter-spacing: 0.01em;
    text-align: center;
  }

  h1 span {
    font-size: 1rem;
  }

  .daily {
    margin: 0 0 1.35rem;
    text-align: center;
  }

  h2 {
    margin: 0;
    font-size: 0.85rem;
    font-weight: normal;
  }

  .line {
    margin: 0.15rem 0 0;
    font-size: 1.15rem;
  }

  .declension {
    font-size: 0.95rem;
    letter-spacing: 0.08em;
  }

  .gloss {
    margin: 0.1rem 0 0;
  }

  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.95rem;
  }

  .search {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  input,
  button {
    font: inherit;
    height: 2.75rem;
  }

  input {
    flex: 1 1 14rem;
    min-width: 0;
    padding: 0 0.7rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--card);
    color: var(--ink);
  }

  button {
    padding: 0 1rem;
    border: 0;
    border-radius: 6px;
    background: var(--accent);
    color: #fffdf8;
    cursor: pointer;
  }

  button:hover {
    background: #582f22;
  }

  input:focus-visible,
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .credit {
    margin: 2rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }
</style>
