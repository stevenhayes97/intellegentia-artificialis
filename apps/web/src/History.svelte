<script lang="ts" module>
  import { ERAS, TOPICS, type EraId, type TopicId } from "./roman-history.ts";

  // Kept while the site is open, so coming back from a god's dictionary page reopens the same tab.
  let lastTopic: TopicId = TOPICS[0].id;
  let lastEra: EraId = ERAS[0].id;
</script>

<script lang="ts">
  import { tick } from "svelte";
  import augustus from "./assets/bust-augustus.jpg";
  import { EMPERORS, PANTHEON, PANTHEON_SUMMARY, RANK_CATEGORIES, erasFor } from "./roman-history.ts";

  let categoryId = $state<TopicId>(lastTopic);
  let eraId = $state<EraId>(lastEra);
  let categoryTabs: HTMLButtonElement[] = [];
  let eraTabs: HTMLButtonElement[] = [];

  const category = $derived(TOPICS.find((item) => item.id === categoryId) ?? TOPICS[0]);
  // Emperors cover only the imperial eras. A chosen era the topic lacks falls back to its first one, and comes back
  // when the reader returns to a topic that has it. The pantheon has no eras, so its era tabs are hidden.
  const eras = $derived(erasFor(category.id));
  const era = $derived(eras.find((item) => item.id === eraId) ?? eras[0] ?? ERAS[0]);
  const hasEras = $derived(eras.length > 0);
  const ranks = $derived(RANK_CATEGORIES.find((item) => item.id === category.id)?.ranks[era.id] ?? []);
  const emperors = $derived(
    category.id === "emperors" && era.id in EMPERORS ? EMPERORS[era.id as keyof typeof EMPERORS] : [],
  );

  // On wider screens the card fits the window and only the list of ranks scrolls; fades at its top and bottom
  // edges show when there is more to see. On phones the page scrolls as usual and the scroller never overflows.
  let scroller = $state<HTMLElement>();
  let controls = $state<HTMLElement>();
  let moreAbove = $state(false);
  let moreBelow = $state(false);

  function measure() {
    if (!scroller) return;
    moreAbove = scroller.scrollTop > 2;
    moreBelow = scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 2;
  }

  // A new topic or era starts at the top of its list.
  $effect(() => {
    void category;
    void ranks;
    void emperors;
    if (!scroller) return;
    scroller.scrollTop = 0;
    measure();
  });

  $effect(() => {
    if (!scroller) return;
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  });

  /**
   * On phones the page itself scrolls, under the pinned tabs. After a tab change, bring the start of the new list
   * back into view if the reader had scrolled past it.
   */
  async function showListStart() {
    await tick();
    if (!scroller || !controls || scroller.scrollHeight > scroller.clientHeight) return;
    const gap = scroller.getBoundingClientRect().top - controls.getBoundingClientRect().bottom;
    if (gap < 0) window.scrollBy(0, gap);
  }

  function chooseCategory(id: TopicId) {
    categoryId = id;
    lastTopic = id;
    void showListStart();
  }

  function chooseEra(id: EraId) {
    eraId = id;
    lastEra = id;
    void showListStart();
  }

  /** Arrow keys, Home, and End move between tabs, as in the WAI-ARIA tabs pattern. */
  function nextIndex(event: KeyboardEvent, index: number, count: number): number | undefined {
    if (event.key === "ArrowRight") return (index + 1) % count;
    if (event.key === "ArrowLeft") return (index - 1 + count) % count;
    if (event.key === "Home") return 0;
    if (event.key === "End") return count - 1;
    return undefined;
  }

  function onCategoryKeydown(event: KeyboardEvent) {
    const index = TOPICS.findIndex((item) => item.id === category.id);
    const next = nextIndex(event, index, TOPICS.length);
    if (next === undefined) return;
    event.preventDefault();
    chooseCategory(TOPICS[next].id);
    categoryTabs[next]?.focus();
  }

  function onEraKeydown(event: KeyboardEvent) {
    const index = eras.findIndex((item) => item.id === era.id);
    const next = nextIndex(event, index, eras.length);
    if (next === undefined) return;
    event.preventDefault();
    chooseEra(eras[next].id);
    eraTabs[next]?.focus();
  }
</script>

<main class="page">
  <img
    class="ground"
    src={augustus}
    width="1200"
    height="1800"
    alt="Marble bust of the emperor Augustus in the Altes Museum, Berlin."
  />

  <article class="card">
    <p class="where">Augustus, Altes Museum, Berlin</p>
    <h1>Roman history</h1>
    <p class="lede">
      The ranks and offices of Rome, era by era, with their Latin titles, the emperors who ruled it, and the gods it
      worshiped.
    </p>

    <div class="controls" bind:this={controls}>
      <div class="tablist topics" role="tablist" aria-label="Topics" tabindex="-1" onkeydown={onCategoryKeydown}>
        {#each TOPICS as item, index (item.id)}
          <button
            type="button"
            role="tab"
            id="history-tab-{item.id}"
            bind:this={categoryTabs[index]}
            aria-selected={item.id === category.id}
            aria-controls="history-panel"
            tabindex={item.id === category.id ? 0 : -1}
            onclick={() => chooseCategory(item.id)}
          >
            {item.title}
          </button>
        {/each}
      </div>

      {#if hasEras}
        <div class="tablist eras" role="tablist" aria-label="Eras" tabindex="-1" onkeydown={onEraKeydown}>
          {#each eras as item, index (item.id)}
            <button
              type="button"
              role="tab"
              id="history-era-{item.id}"
              bind:this={eraTabs[index]}
              aria-selected={item.id === era.id}
              aria-controls="history-era-panel"
              tabindex={item.id === era.id ? 0 : -1}
              onclick={() => chooseEra(item.id)}
            >
              {item.title}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="panel" role="tabpanel" id="history-panel" aria-labelledby="history-tab-{category.id}">
      <div
        class="era"
        role={hasEras ? "tabpanel" : undefined}
        id="history-era-panel"
        aria-labelledby={hasEras ? `history-era-${era.id}` : undefined}
      >
        <div class="frame" class:more-above={moreAbove} class:more-below={moreBelow}>
          <!-- A scrolling region must be focusable so it can be scrolled from the keyboard. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div
            class="scroller"
            role="region"
            aria-label={hasEras ? `${category.title}, ${era.title}` : category.title}
            tabindex="0"
            bind:this={scroller}
            onscroll={measure}
          >
            {#if hasEras}
              <h2>{category.title}: {era.title}</h2>
              <p class="dates">{era.dates}</p>
              <p class="summary">{era.summary}</p>
            {:else}
              <h2>{category.title}</h2>
              <p class="summary">{PANTHEON_SUMMARY}</p>
            {/if}

            {#if category.id === "pantheon"}
              <table class="gods">
                <thead>
                  <tr>
                    <th scope="col">Latin</th>
                    <th scope="col">English</th>
                    <th scope="col">Greek name</th>
                    <th scope="col">Patron of</th>
                  </tr>
                </thead>
                <tbody>
                  {#each PANTHEON as god (god.latin)}
                    <tr>
                      <th scope="row" class="la" lang="la">
                        <a href={`#word/${encodeURIComponent(god.key)}`}>{god.latin}</a>
                      </th>
                      <td class="en">{god.english}</td>
                      <td class="greek" class:no-greek={!god.greek}>{god.greek ?? ""}</td>
                      <td class="about">{god.patron}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            {:else if category.id === "emperors"}
              <table>
                <thead>
                  <tr>
                    <th scope="col">Emperor</th>
                    <th scope="col">Reign</th>
                    <th scope="col">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {#each emperors as emperor (emperor.name)}
                    <tr>
                      <th scope="row" class="name">{emperor.name}</th>
                      <td class="en">{emperor.reign}</td>
                      <td class="about">{emperor.about}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            {:else}
              <table>
                <thead>
                  <tr>
                    <th scope="col">Latin</th>
                    <th scope="col">English</th>
                    <th scope="col">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {#each ranks as rank (rank.latin)}
                    <tr>
                      <th scope="row" class="la" lang="la">{rank.latin}</th>
                      <td class="en">{rank.english}</td>
                      <td class="about">{rank.about}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            {/if}

            <p class="credit">
              Photograph: Bust of Augustus, Altes Museum, Berlin,
              <a
                href="https://commons.wikimedia.org/wiki/File:Marble_Bust_of_Emperor_Augustus,_27_BC-14_AD_(28657882661).jpg"
              >
                Gary Todd
              </a>
              (CC0 1.0).
            </p>
          </div>
        </div>
      </div>
    </div>
  </article>
</main>

<style>
  .page {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: clamp(8rem, 32vh, 18rem) 1.25rem 3rem;
  }

  .ground {
    position: fixed;
    z-index: 0;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 25%;
    pointer-events: none;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 50rem;
    margin: 0 auto;
    padding: 1.7rem 1.75rem 1.3rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    outline: 1px solid var(--line);
    outline-offset: -5px;
    background: var(--sheet);
    box-shadow: var(--shadow);
  }

  .where,
  .lede,
  .dates,
  .summary,
  .about,
  .credit {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.5rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.18em;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.9rem, 6.5vw, 2.4rem);
    text-align: center;
    letter-spacing: 0.05em;
  }

  .lede {
    margin: 0.4rem 0 0;
    text-align: center;
  }

  .lede::after {
    content: "";
    display: block;
    width: 4rem;
    margin: 1rem auto 0;
    border-top: 1px solid var(--rule);
  }

  .tablist {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.1rem;
  }

  .topics {
    margin-top: 1.15rem;
    padding-top: 0.9rem;
    border-top: 1px solid var(--line);
  }

  /* The pantheon has no era tabs, so the topics close the block with their own rule. */
  .controls .topics:last-child {
    padding-bottom: 0.55rem;
    border-bottom: 1px solid var(--line);
  }

  .eras {
    margin-top: 0.85rem;
    padding: 0.55rem 0;
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }

  button {
    margin: 0;
    padding: 0.15rem 0 0.1rem;
    border: 0;
    border-bottom: 1px solid transparent;
    background: none;
    color: var(--accent);
    cursor: pointer;
    text-align: left;
  }

  button:hover {
    color: var(--ink);
  }

  .topics [role="tab"] {
    font-family: var(--display);
    font-size: 0.9rem;
    letter-spacing: 0.1em;
  }

  .eras [role="tab"] {
    font-size: 0.95rem;
  }

  [role="tab"][aria-selected="true"] {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }

  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .era {
    margin-top: 0.25rem;
  }

  .frame {
    position: relative;
  }

  /* Fades at the list's edges while there is more to scroll to (wider screens only). */
  .frame::before,
  .frame::after {
    content: "";
    position: absolute;
    z-index: 2;
    right: 0;
    left: 0;
    height: 2.5rem;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s ease;
  }

  .frame::before {
    /* Below the pinned column headings. */
    top: 1.6rem;
    background: linear-gradient(var(--paper), transparent);
  }

  .frame::after {
    bottom: 0;
    background: linear-gradient(transparent, var(--paper));
  }

  .frame.more-above::before,
  .frame.more-below::after {
    opacity: 1;
  }

  .scroller:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  h2 {
    margin: 1rem 0 0;
    font-size: 1.15rem;
    letter-spacing: 0.05em;
  }

  .dates {
    margin: 0.2rem 0 0;
    font-family: var(--display);
    font-size: 0.78rem;
    letter-spacing: 0.1em;
  }

  .summary {
    margin: 0.5rem 0 0;
    line-height: 1.45;
  }

  /* Separate borders: with collapsed borders, Chromium lets rows show through the pinned column headings. */
  table {
    width: 100%;
    margin-top: 1rem;
    border-collapse: separate;
    border-spacing: 0;
  }

  thead th {
    position: sticky;
    z-index: 1;
    top: 0;
    height: 1.6rem;
    padding: 0 0.75rem 0.35rem 0;
    background: var(--paper);
    vertical-align: bottom;
    border-bottom: 1px solid var(--rule);
    font-family: var(--display);
    font-size: 0.78rem;
    font-weight: inherit;
    letter-spacing: 0.1em;
    text-align: left;
  }

  tbody th,
  tbody td {
    padding: 0.55rem 0.75rem 0.55rem 0;
    border-bottom: 1px solid var(--line);
    line-height: 1.4;
    text-align: left;
    vertical-align: top;
  }

  tbody tr:last-child th,
  tbody tr:last-child td {
    border-bottom: 0;
  }

  .la {
    width: 30%;
    font-style: italic;
    font-weight: inherit;
  }

  .name {
    width: 30%;
    font-weight: inherit;
  }

  .en {
    width: 22%;
  }

  .gods .la,
  .gods .en,
  .gods .greek {
    width: 20%;
  }

  .about {
    padding-right: 0;
    font-size: 0.95rem;
  }

  a {
    color: var(--accent);
  }

  .credit {
    margin: 1.4rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }

  /* Wider screens: the card fits the window, its heading and tabs stay put, and only the list of ranks scrolls. */
  @media (min-width: 34.01rem) and (min-height: 34rem) {
    .page {
      display: flex;
      justify-content: center;
      height: calc(100dvh - var(--bar-height, 3.25rem));
      min-height: 0;
      padding: clamp(1rem, 6vh, 4rem) 1.25rem 1.25rem;
    }

    .card {
      display: flex;
      flex-direction: column;
      width: 100%;
      max-height: 100%;
      margin: 0;
    }

    .panel,
    .era,
    .frame {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
    }

    /* A little room on each side so italic Latin is not clipped at the scroll box's edge. */
    .scroller {
      flex: 1 1 auto;
      min-height: 7rem;
      margin: 0 -0.4rem;
      padding: 0 0.4rem;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }

  /* Short windows (most laptops): a smaller heading leaves more room for the list. */
  @media (min-width: 34.01rem) and (min-height: 34rem) and (max-height: 50rem) {
    .where,
    .lede {
      display: none;
    }

    h1 {
      font-size: 1.75rem;
    }

    .topics {
      margin-top: 0.75rem;
      padding-top: 0.65rem;
    }
  }

  /* On a phone, each rank becomes a small block: Latin and English on one line, the description under them. */
  @media (max-width: 34rem) {
    .card {
      padding: 1.4rem 1.1rem 1.1rem;
    }

    /* The page scrolls; both rows of tabs stay pinned under the top bar. */
    .controls {
      position: sticky;
      z-index: 3;
      top: var(--bar-height, 3.25rem);
      margin: 0 -1.1rem;
      padding: 0 1.1rem 0.1rem;
      background: var(--paper);
    }

    .topics {
      padding-bottom: 0.1rem;
    }

    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    tbody tr {
      display: block;
      padding: 0.55rem 0;
      border-bottom: 1px solid var(--line);
    }

    tbody tr:last-child {
      border-bottom: 0;
    }

    tbody th,
    tbody td {
      display: inline;
      width: auto;
      padding: 0;
      border-bottom: 0;
    }

    .en::before {
      content: " (";
    }

    .en::after {
      content: ")";
    }

    .gods .la,
    .gods .en,
    .gods .greek {
      width: auto;
    }

    .greek {
      display: block;
      margin-top: 0.2rem;
    }

    .greek.no-greek {
      display: none;
    }

    .greek::before {
      content: "Greek name: ";
      color: var(--muted);
    }

    .about {
      display: block;
      margin-top: 0.2rem;
    }
  }
</style>
