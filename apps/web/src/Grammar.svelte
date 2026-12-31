<script lang="ts">
  import bust from "./assets/bust-julius-caesar.jpg";
  import { GRAMMAR_SECTIONS, type GrammarSection } from "./grammar.ts";
  import { SET_PHRASE_GROUPS, type SetPhraseGroup } from "./set-phrases.ts";
  import SetPhraseList from "./SetPhraseList.svelte";
  import { replaceAddress } from "./history-spots.ts";
  import { grammarHref } from "./page-links.ts";
  import TabRow from "./TabRow.svelte";

  type SetPhraseSection = { id: string; title: string; see?: undefined; groups: readonly SetPhraseGroup[] };

  const SECTIONS: readonly (GrammarSection | SetPhraseSection)[] = [
    ...GRAMMAR_SECTIONS,
    { id: "set-phrases", title: "Set phrases", groups: SET_PHRASE_GROUPS },
  ];

  let chosenId = $state(sectionIdFromAddress());

  const section = $derived(SECTIONS.find((item) => item.id === chosenId) ?? SECTIONS[0]);

  function groupAnchor(groupId: string): string {
    return `grammar-${section.id}-${groupId}`;
  }

  function jumpTo(groupId: string) {
    const target = document.getElementById(groupAnchor(groupId));
    if (!target) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    target.focus({ preventScroll: true });
  }

  /** The tab in the address, or the first one for plain #grammar. */
  function sectionIdFromAddress(): string {
    return (SECTIONS.find((item) => grammarHref(item.id) === location.hash) ?? SECTIONS[0]).id;
  }

  /**
   * Keeps the tab in the address, so Back from a word's page reopens it. The address is replaced, not added, so Back
   * does not step through every tab the reader opened.
   */
  function chooseSection(id: string) {
    chosenId = id;
    replaceAddress(grammarHref(id));
  }
</script>

<svelte:window onhashchange={() => (chosenId = sectionIdFromAddress())} />

<main class="photo-page">
  <img
    class="ground"
    src={bust}
    width="1800"
    height="1522"
    alt="Marble bust of Julius Caesar in the Vatican Museums."
  />

  <article class="card">
    <p class="where">Julius Caesar, Vatican Museums</p>
    <h1>Grammar</h1>
    <p class="lede ruled">A quick reference: one line on each form, with a short example.</p>

    <TabRow
      class="topics"
      label="Grammar topics"
      items={SECTIONS}
      selected={section.id}
      onselect={chooseSection}
      idPrefix="grammar-tab"
      panelId="grammar-panel"
    />

    <div class="panel" role="tabpanel" id="grammar-panel" aria-labelledby="grammar-tab-{section.id}">
      <nav class="jumps" aria-label="{section.title} topics">
        {#each section.groups as group (group.id)}
          <button type="button" onclick={() => jumpTo(group.id)}>{group.title}</button>
        {/each}
      </nav>

      {#each section.groups as group (group.id)}
        <section class="group" aria-labelledby={groupAnchor(group.id)}>
          <h2 id={groupAnchor(group.id)} tabindex="-1">{group.title}</h2>
          {#if "phrases" in group}
            <SetPhraseList phrases={group.phrases} />
          {:else}
            <dl>
              {#each group.entries as entry (entry.name)}
                <div class="entry">
                  <dt>{entry.name}</dt>
                  <dd>
                    <span class="explain">{entry.explain}</span>
                    <span class="example">
                      <span class="la" lang="la">{entry.latin}</span>
                      <span class="en">{entry.english}</span>
                    </span>
                  </dd>
                </div>
              {/each}
            </dl>
          {/if}
        </section>
      {/each}

      {#if section.see}
        <p class="see"><a href={section.see.href}>{section.see.label}</a></p>
      {/if}
    </div>

    <p class="credit">
      Photograph: Bust of Julius Caesar, Vatican Museums,
      <a href="https://commons.wikimedia.org/wiki/File:Bust_of_Julius_Caesar.jpg">Wilfredor</a>
      (CC0 1.0).
    </p>
  </article>
</main>

<style>
  .photo-page {
    padding-top: clamp(8rem, 32vh, 18rem);
  }

  .ground {
    object-position: center 30%;
  }

  .card {
    max-width: 46rem;
  }

  .explain,
  .en {
    color: var(--muted);
  }

  .card :global(.topics) {
    margin-top: 1.15rem;
    padding-top: 0.9rem;
    border-top: 1px solid var(--line);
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

  .card :global([role="tab"]) {
    font-family: var(--display);
    font-size: 0.9rem;
    letter-spacing: 0.1em;
  }

  /* Stronger than academic.css, which gives selected tabs its accent color. */
  .card :global([role="tab"][aria-selected="true"]) {
    border-bottom-color: var(--ink);
  }

  button:focus-visible,
  a:focus-visible,
  h2:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  h2:focus:not(:focus-visible) {
    outline: none;
  }

  .panel {
    margin-top: 0.75rem;
  }

  .jumps {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 1rem;
    font-size: 0.9rem;
  }

  .group {
    margin-top: 1.5rem;
  }

  h2 {
    margin: 0 0 0.2rem;
    padding-bottom: 0.3rem;
    border-bottom: 1px solid var(--rule);
    font-size: 1.15rem;
    letter-spacing: 0.05em;
    scroll-margin-top: 1rem;
  }

  dl {
    margin: 0;
  }

  .entry {
    display: grid;
    grid-template-columns: 10rem 1fr;
    gap: 0 1rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }

  .entry:last-child {
    border-bottom: 0;
  }

  dt {
    font-family: var(--display);
    font-size: 0.85rem;
    letter-spacing: 0.06em;
    padding-top: 0.15rem;
  }

  dd {
    margin: 0;
    line-height: 1.4;
  }

  .explain {
    display: block;
    font-size: 0.95rem;
  }

  .example {
    display: block;
    margin-top: 0.15rem;
  }

  .la {
    font-style: italic;
    margin-right: 0.5rem;
  }

  .en {
    font-size: 0.95rem;
  }

  .see {
    margin: 1.25rem 0 0;
    font-size: 0.95rem;
  }

  a {
    color: var(--accent);
  }

  @media (max-width: 34rem) {
    .card {
      padding: 1.4rem 1.1rem 1.1rem;
    }

    .entry {
      grid-template-columns: 1fr;
    }
  }
</style>
