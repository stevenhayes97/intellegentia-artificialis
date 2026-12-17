<script lang="ts">
  import augustus from "./assets/bust-augustus.jpg";
  import { ERAS, RANK_CATEGORIES, type EraId } from "./roman-history.ts";

  let categoryId = $state(RANK_CATEGORIES[0].id);
  let eraId = $state<EraId>(ERAS[0].id);
  let categoryTabs: HTMLButtonElement[] = [];
  let eraTabs: HTMLButtonElement[] = [];

  const category = $derived(RANK_CATEGORIES.find((item) => item.id === categoryId) ?? RANK_CATEGORIES[0]);
  const era = $derived(ERAS.find((item) => item.id === eraId) ?? ERAS[0]);
  const ranks = $derived(category.ranks[era.id]);

  /** Arrow keys, Home, and End move between tabs, as in the WAI-ARIA tabs pattern. */
  function nextIndex(event: KeyboardEvent, index: number, count: number): number | undefined {
    if (event.key === "ArrowRight") return (index + 1) % count;
    if (event.key === "ArrowLeft") return (index - 1 + count) % count;
    if (event.key === "Home") return 0;
    if (event.key === "End") return count - 1;
    return undefined;
  }

  function onCategoryKeydown(event: KeyboardEvent) {
    const index = RANK_CATEGORIES.findIndex((item) => item.id === category.id);
    const next = nextIndex(event, index, RANK_CATEGORIES.length);
    if (next === undefined) return;
    event.preventDefault();
    categoryId = RANK_CATEGORIES[next].id;
    categoryTabs[next]?.focus();
  }

  function onEraKeydown(event: KeyboardEvent) {
    const index = ERAS.findIndex((item) => item.id === era.id);
    const next = nextIndex(event, index, ERAS.length);
    if (next === undefined) return;
    event.preventDefault();
    eraId = ERAS[next].id;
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
    <p class="lede">The ranks and offices of Rome, era by era, with their Latin titles.</p>

    <div class="tablist topics" role="tablist" aria-label="Topics" tabindex="-1" onkeydown={onCategoryKeydown}>
      {#each RANK_CATEGORIES as item, index (item.id)}
        <button
          type="button"
          role="tab"
          id="history-tab-{item.id}"
          bind:this={categoryTabs[index]}
          aria-selected={item.id === category.id}
          aria-controls="history-panel"
          tabindex={item.id === category.id ? 0 : -1}
          onclick={() => (categoryId = item.id)}
        >
          {item.title}
        </button>
      {/each}
    </div>

    <div class="panel" role="tabpanel" id="history-panel" aria-labelledby="history-tab-{category.id}">
      <div class="tablist eras" role="tablist" aria-label="Eras" tabindex="-1" onkeydown={onEraKeydown}>
        {#each ERAS as item, index (item.id)}
          <button
            type="button"
            role="tab"
            id="history-era-{item.id}"
            bind:this={eraTabs[index]}
            aria-selected={item.id === era.id}
            aria-controls="history-era-panel"
            tabindex={item.id === era.id ? 0 : -1}
            onclick={() => (eraId = item.id)}
          >
            {item.title}
          </button>
        {/each}
      </div>

      <div class="era" role="tabpanel" id="history-era-panel" aria-labelledby="history-era-{era.id}">
        <h2>{category.title}: {era.title}</h2>
        <p class="dates">{era.dates}</p>
        <p class="summary">{era.summary}</p>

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
      </div>
    </div>

    <p class="credit">
      Photograph: Bust of Augustus, Altes Museum, Berlin,
      <a href="https://commons.wikimedia.org/wiki/File:Marble_Bust_of_Emperor_Augustus,_27_BC-14_AD_(28657882661).jpg"
        >Gary Todd</a
      >
      (CC0 1.0).
    </p>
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

  .panel {
    margin-top: 0.25rem;
  }

  .era {
    margin-top: 1.25rem;
  }

  h2 {
    margin: 0;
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

  table {
    width: 100%;
    margin-top: 1rem;
    border-collapse: collapse;
  }

  thead th {
    padding: 0 0.75rem 0.35rem 0;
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

  .en {
    width: 22%;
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

  /* On a phone, each rank becomes a small block: Latin and English on one line, the description under them. */
  @media (max-width: 34rem) {
    .card {
      padding: 1.4rem 1.1rem 1.1rem;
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

    .about {
      display: block;
      margin-top: 0.2rem;
    }
  }
</style>
