<script lang="ts" module>
  const GREETINGS = [
    // Singular forms only: the page addresses one reader.
    { latin: "Salve.", english: "Hello." },
    { latin: "Ave.", english: "Hail." },
    { latin: "Heus.", english: "Hey." },
    { latin: "Quid agis?", english: "How are you?" },
    { latin: "Ut vales?", english: "How are you?" },
  ] as const;

  const greeting = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
</script>

<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import basilica from "./assets/st-peters-basilica.jpg";
  import { ApiError, fetchDailyNoun, searchWords, suggestWords, type WordMatch } from "./api";
  import DictionarySearchBar from "./DictionarySearchBar.svelte";
  import { submitDictionarySearch } from "./search-route";
  import { loadSearchOptions, type PartOfSpeechFilter, type SearchLanguage } from "./search-language";
  import { SUGGEST_PAUSE_MS, createKeystrokePause } from "./suggest-pause";
  import { formatDeclensionLabel } from "./speech-type";
  import { DECLENSIONS, chicagoDayIndex, nextChicagoMidnight, type DailyNoun } from "./word-of-the-day";
  import { KIND_HEADINGS, RANK_LABELS, celebrationOn, feastBannerOn } from "./liturgical-calendar";
  import { romanDayOn } from "./roman-days";
  import { WIDE_SCREEN, feastArtOn } from "./feast-art";

  // Only the URLs are bundled: the browser downloads the one picture it shows.
  const feastPictures = import.meta.glob<string>("./assets/feasts/*.jpg", {
    eager: true,
    query: "?url",
    import: "default",
  });

  let query = $state("");
  const initialOptions = loadSearchOptions();
  let searchLanguage = $state<SearchLanguage>(initialOptions.language);
  let partsOfSpeech = $state<PartOfSpeechFilter[]>(initialOptions.partsOfSpeech);
  let noun = $state<DailyNoun | null>(null);
  let problem = $state("");
  let matches = $state<WordMatch[]>([]);
  let settledQuery = $state("");
  let suggesting = $state(false);
  let suggestError = $state("");
  let requestId = 0;
  let today = $state(chicagoDayIndex(new Date()));
  const celebration = $derived(celebrationOn(today));
  const romanDay = $derived(romanDayOn(today));
  const banner = $derived(romanDay?.banner ?? feastBannerOn(today));
  const wideScreen = new MediaQuery(WIDE_SCREEN);
  const feastArt = $derived(feastArtOn(today));
  const art = $derived((wideScreen.current && feastArt?.wide) || feastArt);
  let bannerPaused = $state(false);
  const pause = createKeystrokePause(SUGGEST_PAUSE_MS);

  function onSearch(event: SubmitEvent) {
    event.preventDefault();
    void submitDictionarySearch(query, (trimmed) => searchWords(trimmed, searchLanguage, partsOfSpeech));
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
      const result = await suggestWords(current, searchLanguage, partsOfSpeech);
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
      timer = window.setTimeout(
        () => {
          const next = new Date();
          today = chicagoDayIndex(next);
          void load();
          arm(next);
        },
        Math.max(wait, 1_000),
      );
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
  {#if banner}
    <aside
      class="feast-banner {banner.color}"
      aria-label={`Latin for ${romanDay?.english ?? celebration.english}`}
      style:--ticker-duration={`${banner.phrases.length * 14}s`}
    >
      <div class="ticker" class:paused={bannerPaused}>
        <ul class="run">
          {#each banner.phrases as phrase (phrase.latin)}
            <li><span lang="la">{phrase.latin}</span> <span class="translation">{phrase.english}</span></li>
          {/each}
        </ul>
        <ul class="run copy" aria-hidden="true">
          {#each banner.phrases as phrase (phrase.latin)}
            <li><span lang="la">{phrase.latin}</span> <span class="translation">{phrase.english}</span></li>
          {/each}
        </ul>
      </div>
      <button type="button" class="ticker-toggle" onclick={() => (bannerPaused = !bannerPaused)}>
        {bannerPaused ? "Play" : "Pause"}
      </button>
    </aside>
  {/if}
  <figure class="banner">
    {#if art}
      <img
        src={feastPictures[`./assets/feasts/${art.file}`]}
        width={art.width}
        height={art.height}
        alt={art.alt}
        style:object-position={art.position}
      />
    {:else}
      <img
        src={basilica}
        width="1800"
        height="1282"
        alt="Facade of St. Peter's Basilica at dusk, the dome and the Latin frieze lit against a pale sky."
      />
    {/if}
  </figure>
  <div class="sheet">
    <p class="where">
      {#if art}{art.title}, {art.artist}{:else}St. Peter's Basilica, Rome{/if}
    </p>

    <h1>{greeting.latin} <span>{greeting.english}</span></h1>

    <section class="daily">
      <h2>Word of the day</h2>
      {#if noun}
        <p class="line">
          <span lang="la">{noun.nominative}, {noun.genitive}</span><span
            class="declension numeral"
            aria-label={DECLENSIONS[noun.declension]}
          >
            {" · "}{formatDeclensionLabel(noun.declension)}
          </span>
        </p>
        <p class="gloss">{noun.definition}</p>
        {#if noun.key}
          <p class="full-entry">
            <a href={`#word/${encodeURIComponent(noun.key)}`}>See the full definition</a>
          </p>
        {/if}
      {:else if problem}
        <p class="gloss">{problem}</p>
      {/if}
    </section>

    <form onsubmit={onSearch}>
      <DictionarySearchBar
        inputId="lookup-home"
        bind:query
        bind:language={searchLanguage}
        bind:partsOfSpeech
        oninput={onQueryInput}
        onlanguagechange={() => {
          const current = query.trim();
          if (!current) return;
          requestId += 1;
          void loadSuggestions(current, requestId);
        }}
      />
    </form>

    <div class="matches" aria-live="polite">
      {#if suggestError}
        <p class="empty">{suggestError}</p>
      {:else if settledQuery === query && query.trim() && matches.length === 0 && !suggesting}
        <p class="empty">
          {#if searchLanguage === "english"}
            No matching English definitions yet. Submit the search for the full list.
          {:else if searchLanguage === "latin"}
            No matching Latin words. Submit the search for the full list.
          {:else}
            No matching Latin words. Submit the search to look through English meanings too.
          {/if}
        </p>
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
      <footer>- S. Augustinus, <cite>Confessiones</cite> I.1</footer>
    </blockquote>

    <section class="saint" aria-labelledby="saint-heading">
      <h2 id="saint-heading">{KIND_HEADINGS[celebration.kind]}</h2>
      <p class="line" lang="la">{celebration.latin}</p>
      <p class="gloss">
        {celebration.english}{#if RANK_LABELS[celebration.rank]}<span class="rank">
            {" · "}{RANK_LABELS[celebration.rank]}
          </span>{/if}
      </p>
    </section>

    <p class="credit">
      {#if art}
        {art.medium}: {art.artist}, {art.title},
        <a href={art.source}>{art.credit}</a>
        (CC0).
      {:else}
        Photograph: St. Peter's Basilica,
        <a href="https://commons.wikimedia.org/wiki/File:Basilica_Sancti_Petri_blue_hour.jpg">Jebulon</a>
        (CC0).
      {/if}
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

  .where,
  .credit,
  .augustine footer,
  h1 span,
  h2,
  .gloss,
  .declension,
  .empty {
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

  .daily::before,
  .saint::before {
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

  .full-entry {
    margin: 0.35rem 0 0;
    font-size: 0.9rem;
  }

  .full-entry a {
    color: var(--accent);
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

  .saint {
    margin: 1.75rem 0 0;
    text-align: center;
  }

  .saint .line {
    font-family: var(--display);
    font-size: 1.05rem;
    letter-spacing: 0.03em;
  }

  .rank {
    font-size: 0.9rem;
    letter-spacing: 0.04em;
  }

  .feast-banner {
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--line);
    background: #efe2bf;
    color: var(--ink);
    font-size: 0.95rem;
  }

  .feast-banner.red {
    background: var(--bad);
    color: var(--card);
  }

  .ticker {
    display: flex;
    flex: 1;
    min-width: 0;
    overflow: hidden;
  }

  .run {
    display: flex;
    flex-shrink: 0;
    margin: 0;
    padding: 0;
    list-style: none;
    animation: ticker var(--ticker-duration, 60s) linear infinite;
  }

  .ticker:hover .run,
  .ticker:focus-within .run,
  .ticker.paused .run {
    animation-play-state: paused;
  }

  .run li {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.5rem 0 0.5rem 1.6rem;
    white-space: nowrap;
  }

  .run li::after {
    content: "";
    width: 0.35rem;
    height: 0.35rem;
    margin-left: 1.15rem;
    background: currentColor;
    opacity: 0.55;
    transform: rotate(45deg);
  }

  .run [lang="la"] {
    font-family: var(--display);
    letter-spacing: 0.03em;
  }

  .translation {
    font-style: italic;
    opacity: 0.8;
  }

  .ticker-toggle {
    flex-shrink: 0;
    align-self: stretch;
    padding: 0 0.9rem;
    border: 0;
    border-left: 1px solid currentColor;
    background: transparent;
    color: inherit;
    font-size: 0.8rem;
    letter-spacing: 0.06em;
    cursor: pointer;
  }

  .ticker-toggle:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -4px;
  }

  @keyframes ticker {
    to {
      transform: translateX(-100%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .run {
      flex-shrink: 1;
      flex-wrap: wrap;
      justify-content: center;
      animation: none;
    }

    .run.copy,
    .ticker-toggle {
      display: none;
    }

    .run {
      flex-direction: column;
      padding: 0.4rem 1.25rem;
      text-align: center;
    }

    .run li {
      display: block;
      padding: 0.15rem 0;
      white-space: normal;
    }

    .run li::after {
      display: none;
    }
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
