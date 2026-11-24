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
  import { onDestroy, onMount } from "svelte";
  import basilica from "./assets/st-peters-basilica.jpg";
  import { ApiError, fetchDailyNoun, searchWords, suggestWords, type WordMatch } from "./api";
  import { navigateIfSingleSearchMatch } from "./search-route";
  import { SUGGEST_PAUSE_MS, createKeystrokePause } from "./suggest-pause";
  import { formatDeclensionLabel } from "./speech-type";
  import { DECLENSIONS, nextChicagoMidnight, type DailyNoun } from "./word-of-the-day";

  let query = $state("");
  let noun = $state<DailyNoun | null>(null);
  let problem = $state("");
  let matches = $state<WordMatch[]>([]);
  let settledQuery = $state("");
  let suggesting = $state(false);
  let suggestError = $state("");
  let requestId = 0;
  const pause = createKeystrokePause(SUGGEST_PAUSE_MS);

  async function onSearch(event: SubmitEvent) {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      location.hash = `search/${encodeURIComponent(trimmed)}`;
      return;
    }
    try {
      const result = await searchWords(trimmed);
      if (navigateIfSingleSearchMatch(result.matches)) return;
    } catch {
      /* fall through to results page */
    }
    location.hash = `search/${encodeURIComponent(trimmed)}`;
  }

  function onQueryInput(event: Event) {
    const current = event.currentTarget instanceof HTMLInputElement ? event.currentTarget.value : query;
    requestId += 1;
    const generation = requestId;
    matches = [];
    settledQuery = "";
    suggesting = false;
    suggestError = "";
    if (!current.trim()) {
      pause.cancel();
      return;
    }
    pause.keystroke(() => {
      void loadSuggestions(current, generation);
    });
  }

  async function loadSuggestions(current: string, generation: number) {
    suggesting = true;
    suggestError = "";
    try {
      const result = await suggestWords(current);
      if (generation !== requestId) return;
      matches = result.matches;
      settledQuery = current;
    } catch (err) {
      if (generation !== requestId) return;
      matches = [];
      settledQuery = current;
      suggestError = err instanceof Error ? err.message : "Could not load matches.";
    } finally {
      if (generation === requestId) suggesting = false;
    }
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

  onDestroy(() => pause.cancel());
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
          <span lang="la"
            >{noun.nominative},
            {#if noun.genitiveStem && noun.genitiveEnding}
              <strong class="daily-stem">{noun.genitiveStem}</strong>{noun.genitiveEnding}
            {:else}
              {noun.genitive}
            {/if}</span
          ><span class="declension numeral" aria-label={DECLENSIONS[noun.declension]}> · {formatDeclensionLabel(noun.declension)}</span>
        </p>
        <p class="gloss">{noun.definition}</p>
      {:else if problem}
        <p class="gloss">{problem}</p>
      {/if}
    </section>

    <form onsubmit={onSearch}>
      <label for="lookup-home">Look up a word</label>
      <div class="search">
        <input
          id="lookup-home"
          type="search"
          bind:value={query}
          oninput={onQueryInput}
          autocomplete="off"
          spellcheck="false"
          placeholder="Latin or English"
        />
        <button type="submit">Search</button>
      </div>
    </form>

    <div class="matches" aria-live="polite">
      {#if suggestError}
        <p class="empty">{suggestError}</p>
      {:else if settledQuery === query && query.trim() && matches.length === 0 && !suggesting}
        <p class="empty">No matching Latin words. Submit the search to look through English meanings too.</p>
      {:else if matches.length > 0}
        <ul>
          {#each matches as match (match.key)}
            <li>
              <a href={`#word/${encodeURIComponent(match.key)}`}>
                <span class="lemma" lang="la">{match.headword}</span>
                {#if match.gloss}<span class="match-gloss">{match.gloss}</span>{/if}
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <blockquote class="augustine" lang="la" cite="https://www.thelatinlibrary.com/augustine/confessiones1.shtml">
      <p>Fecisti nos ad te, et inquietum est cor nostrum, donec requiescat in te.</p>
      <footer>— S. Augustinus, <cite>Confessiones</cite> I.1</footer>
    </blockquote>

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
    border-bottom: 1px solid var(--line);
    background: var(--card);
  }

  .sheet {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.35rem 1.25rem 0;
  }

  .daily-stem {
    font-weight: 650;
  }

  .where,
  .credit,
  .augustine footer,
  h1 span,
  h2,
  .gloss,
  .declension,
  .empty,
  label {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.9rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.18em;
  }

  h1 {
    margin: 0;
    font-size: 1.7rem;
    letter-spacing: 0.05em;
    text-align: center;
  }

  h1 span {
    margin-left: 0.2rem;
    font-family: var(--text);
    font-size: 1rem;
    letter-spacing: 0;
  }

  .daily {
    margin: 0 0 1.5rem;
    padding-top: 1rem;
    text-align: center;
  }

  .daily::before {
    content: "";
    display: block;
    width: 4rem;
    margin: 0 auto 1rem;
    border-top: 1px solid var(--rule);
  }

  h2 {
    margin: 0;
    font-size: 0.72rem;
    letter-spacing: 0.18em;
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
    padding: 0 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
  }

  input:focus-visible {
    border-color: var(--accent);
  }

  button {
    padding: 0 1.2rem;
    border: 0;
    border-radius: var(--radius);
    background: var(--accent);
    color: #fffdf8;
    font-family: var(--display);
    font-size: 0.8rem;
    letter-spacing: 0.12em;
    cursor: pointer;
  }

  button:hover {
    background: var(--accent-dark);
  }

  .matches {
    margin-top: 1rem;
  }

  .matches ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .matches li {
    border-top: 1px solid var(--line);
  }

  .matches a {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.55rem 0;
    color: inherit;
    text-decoration: none;
  }

  .matches a:hover .lemma {
    color: var(--accent);
  }

  .lemma {
    font-size: 1.05rem;
  }

  .match-gloss {
    color: var(--muted);
  }

  .empty {
    margin: 0;
    line-height: 1.45;
  }

  .augustine {
    margin: 2rem 0 0;
    padding: 0;
    border: 0;
    text-align: center;
  }

  .augustine p {
    margin: 0;
    font-family: var(--display);
    font-size: 1.05rem;
    line-height: 1.55;
    letter-spacing: 0.03em;
    font-style: italic;
    color: var(--ink);
  }

  .augustine footer {
    margin: 0.65rem 0 0;
    font-family: var(--text);
    font-size: 0.85rem;
    font-style: normal;
    letter-spacing: 0.04em;
  }

  .augustine cite {
    font-style: italic;
  }

  input:focus-visible,
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .credit {
    margin: 2.25rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }
</style>
