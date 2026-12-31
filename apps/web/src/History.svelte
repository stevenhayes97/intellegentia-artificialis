<script lang="ts" module>
  import { COUNCIL_ERAS, ERAS, SECTIONS, topicsFor, type Era, type SectionId, type TopicId } from "./roman-history.ts";

  // Kept while the site is open, so coming back from a god's dictionary page reopens the same tab. Each section
  // remembers its own topic and era.
  let lastSection: SectionId = SECTIONS[0].id;
  let lastTopics: Record<SectionId, TopicId> = {
    roman: topicsFor("roman")[0].id,
    christian: topicsFor("christian")[0].id,
  };
  let lastEras: Record<SectionId, Era["id"]> = { roman: ERAS[0].id, christian: COUNCIL_ERAS[0].id };
</script>

<script lang="ts">
  import { tick } from "svelte";
  import augustus from "./assets/bust-augustus.jpg";
  import florence from "./assets/florence-duomo.jpg";
  import {
    COUNCILS,
    EMPERORS,
    PANTHEON,
    PANTHEON_SUMMARY,
    RANK_CATEGORIES,
    erasFor,
    type EraId,
  } from "./roman-history.ts";
  import { POPES } from "./popes.ts";
  import { keepForBack, keptForBack } from "./keep-for-back.ts";
  import TabRow from "./TabRow.svelte";
  import { wordHref } from "./page-links.ts";

  /** Rows of more eras than this scroll sideways on phones, so the pinned tabs do not fill the screen. */
  const MOST_WRAPPED_ERAS = 4;

  type KeptTabs = { sectionId: SectionId; categoryId: TopicId; eraId: Era["id"] };
  const kept = keptForBack<KeptTabs>("tabs");
  let sectionId = $state<SectionId>(kept?.sectionId ?? lastSection);
  let categoryId = $state<TopicId>(kept?.categoryId ?? lastTopics[lastSection]);
  let eraId = $state<Era["id"]>(kept?.eraId ?? lastEras[lastSection]);
  keepForBack<KeptTabs>("tabs", () => ({ sectionId, categoryId, eraId }));
  let eraList = $state<HTMLElement>();

  const section = $derived(SECTIONS.find((item) => item.id === sectionId) ?? SECTIONS[0]);
  const topics = $derived(topicsFor(section.id));
  const category = $derived(topics.find((item) => item.id === categoryId) ?? topics[0]);
  // Emperors cover only the imperial eras. A chosen era the topic lacks falls back to its first one, and comes back
  // when the reader returns to a topic that has it. The pantheon has no eras, so its era tabs are hidden.
  const eras = $derived(erasFor(category.id));
  const era = $derived(eras.find((item) => item.id === eraId) ?? eras[0] ?? ERAS[0]);
  const hasEras = $derived(eras.length > 0);
  const ranks = $derived(RANK_CATEGORIES.find((item) => item.id === category.id)?.ranks[era.id as EraId] ?? []);
  const emperors = $derived(
    category.id === "emperors" && era.id in EMPERORS ? EMPERORS[era.id as keyof typeof EMPERORS] : [],
  );

  const councils = $derived(
    category.id === "councils" && era.id in COUNCILS ? COUNCILS[era.id as keyof typeof COUNCILS] : [],
  );

  const popes = $derived(category.id === "popes" && era.id in POPES ? POPES[era.id as keyof typeof POPES] : []);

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
    void councils;
    void popes;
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

  // On phones a long row of eras scrolls sideways: keep the chosen one in view. Only the row moves, never the page.
  $effect(() => {
    void era;
    const tab = eraList?.querySelector('[aria-selected="true"]');
    if (!eraList || !tab) return;
    const row = eraList.getBoundingClientRect();
    const chosen = tab.getBoundingClientRect();
    eraList.scrollLeft += chosen.left + chosen.width / 2 - (row.left + row.width / 2);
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

  function chooseSection(id: SectionId) {
    sectionId = id;
    lastSection = id;
    categoryId = lastTopics[id];
    eraId = lastEras[id];
    void showListStart();
  }

  function chooseCategory(id: TopicId) {
    categoryId = id;
    lastTopics[section.id] = id;
    void showListStart();
  }

  function chooseEra(id: Era["id"]) {
    eraId = id;
    lastEras[section.id] = id;
    void showListStart();
  }
</script>

<main class="photo-page">
  {#if section.id === "christian"}
    <img
      class="ground facade"
      src={florence}
      width="1800"
      height="1201"
      alt="Marble facade of Florence Cathedral, with its round window and statues in niches."
    />
  {:else}
    <img
      class="ground"
      src={augustus}
      width="1200"
      height="1800"
      alt="Marble bust of the emperor Augustus in the Altes Museum, Berlin."
    />
  {/if}

  <article class="card">
    <p class="where">
      {section.id === "christian" ? "Florence Cathedral, Florence" : "Augustus, Altes Museum, Berlin"}
    </p>
    <h1>History</h1>

    <TabRow
      class="sections"
      label="Sections"
      items={SECTIONS}
      selected={section.id}
      onselect={chooseSection}
      idPrefix="history-section"
      panelId="history-section-panel"
    />

    <div class="section" role="tabpanel" id="history-section-panel" aria-labelledby="history-section-{section.id}">
      <p class="lede ruled">{section.lede}</p>

      <div class="controls" bind:this={controls}>
        <TabRow
          class="topics"
          label="Topics"
          items={topics}
          selected={category.id}
          onselect={chooseCategory}
          idPrefix="history-tab"
          panelId="history-panel"
        />

        {#if hasEras}
          <TabRow
            class={eras.length > MOST_WRAPPED_ERAS ? "eras many" : "eras"}
            label="Eras"
            items={eras}
            selected={era.id}
            onselect={chooseEra}
            idPrefix="history-era"
            panelId="history-era-panel"
            bind:row={eraList}
          />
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
              data-remember-scroll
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
                          <a href={wordHref(god.key)}>{god.latin}</a>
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
              {:else if category.id === "councils"}
                <table class="councils">
                  <thead>
                    <tr>
                      <th scope="col">Latin</th>
                      <th scope="col">Council</th>
                      <th scope="col">Years</th>
                      <th scope="col">Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {#each councils as council (council.latin)}
                      <tr>
                        <th scope="row" class="la" lang="la">{council.latin}</th>
                        <td class="en">{council.english}</td>
                        <td class="years">{council.dates}</td>
                        <td class="about">{council.about}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              {:else if category.id === "popes"}
                <table class="popes">
                  <thead>
                    <tr>
                      <th scope="col">Papal name</th>
                      <th scope="col">Birth name</th>
                      <th scope="col">Years in office</th>
                      <th scope="col">From</th>
                    </tr>
                  </thead>
                  <tbody>
                    <!-- Benedict IX held the office three times, so a name alone is not a key. -->
                    {#each popes as pope (`${pope.name}, ${pope.years}`)}
                      <tr>
                        <th scope="row" class="name">{pope.name}</th>
                        <td class="birth-name" class:none={!pope.birthName}>{pope.birthName ?? ""}</td>
                        <td class="years">{pope.years}</td>
                        <td class="from">{pope.from}</td>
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
                {#if section.id === "christian"}
                  Photograph: Facade of Florence Cathedral,
                  <a
                    href="https://commons.wikimedia.org/wiki/File:Florence_Cathedral_-_Duomo_-_Cathedral_of_Santa_Maria_del_Fiore_(51350518807).jpg"
                  >
                    Nan Palmero
                  </a>
                  (<a href="https://creativecommons.org/licenses/by/2.0">CC BY 2.0</a>).
                {:else}
                  Photograph: Bust of Augustus, Altes Museum, Berlin,
                  <a
                    href="https://commons.wikimedia.org/wiki/File:Marble_Bust_of_Emperor_Augustus,_27_BC-14_AD_(28657882661).jpg"
                  >
                    Gary Todd
                  </a>
                  (CC0 1.0).
                {/if}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </article>
</main>

<style>
  .photo-page {
    padding-top: clamp(8rem, 32vh, 18rem);
  }

  .ground {
    object-position: center 25%;
  }

  .facade {
    object-position: center;
  }

  .card {
    max-width: 50rem;
  }

  .dates,
  .summary,
  .about {
    color: var(--muted);
  }

  .card :global(.sections) {
    justify-content: center;
    gap: 0.5rem 1.75rem;
    margin-top: 0.7rem;
  }

  .card :global(.sections [role="tab"]) {
    font-family: var(--display);
    font-size: 1.05rem;
    letter-spacing: 0.08em;
  }

  .card :global(.topics) {
    margin-top: 1.15rem;
    padding-top: 0.9rem;
    border-top: 1px solid var(--line);
  }

  /* The pantheon has no era tabs, so the topics close the block with their own rule. */
  .controls :global(.topics:last-child) {
    padding-bottom: 0.55rem;
    border-bottom: 1px solid var(--line);
  }

  .card :global(.eras) {
    margin-top: 0.85rem;
    padding: 0.55rem 0;
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }

  .card :global(.topics [role="tab"]) {
    font-family: var(--display);
    font-size: 0.9rem;
    letter-spacing: 0.1em;
  }

  .card :global(.eras [role="tab"]) {
    font-size: 0.95rem;
  }

  /* Stronger than academic.css, which gives selected tabs its accent color. */
  .card :global([role="tab"][aria-selected="true"]) {
    border-bottom-color: var(--ink);
  }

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

  .councils .la {
    width: 22%;
  }

  .councils .en {
    width: 18%;
  }

  .years {
    width: 10%;
  }

  .popes .name,
  .popes .birth-name {
    width: 27%;
  }

  .popes .years {
    width: 20%;
  }

  .from {
    padding-right: 0;
  }

  .about {
    padding-right: 0;
    font-size: 0.95rem;
  }

  a {
    color: var(--accent);
  }

  /* Wider screens: the card fits the window, its heading and tabs stay put, and only the list of ranks scrolls. */
  @media (min-width: 34.01rem) and (min-height: 34rem) {
    .photo-page {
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

    .section,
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

    .card :global(.topics) {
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

    .card :global(.topics) {
      padding-bottom: 0.1rem;
    }

    .card :global(.eras.many) {
      flex-wrap: nowrap;
      overflow-x: auto;
      overscroll-behavior-x: contain;
    }

    .card :global(.eras.many [role="tab"]) {
      flex: none;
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
    .gods .greek,
    .councils .la,
    .councils .en,
    .popes .name,
    .popes .birth-name {
      width: auto;
    }

    .birth-name::before {
      content: " (born ";
    }

    .birth-name::after {
      content: ")";
    }

    .birth-name.none {
      display: none;
    }

    .popes .years {
      width: auto;
    }

    .from {
      display: block;
      margin-top: 0.2rem;
      color: var(--muted);
    }

    .from::before {
      content: "From: ";
    }

    .years {
      display: block;
      width: auto;
      margin-top: 0.2rem;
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
