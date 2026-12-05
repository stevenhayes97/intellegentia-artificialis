<script lang="ts">
  import bust from "./assets/bust-julius-caesar.jpg";
  import { GRAMMAR_SECTIONS, highlightParts } from "./grammar.ts";

  let chosenId = $state(GRAMMAR_SECTIONS[0]?.id ?? "");
  let tabs: HTMLButtonElement[] = [];

  const section = $derived(GRAMMAR_SECTIONS.find((item) => item.id === chosenId) ?? GRAMMAR_SECTIONS[0]);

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

  function selectTab(index: number) {
    const next = GRAMMAR_SECTIONS[index];
    if (!next) return;
    chosenId = next.id;
    tabs[index]?.focus();
  }

  function onTabKeydown(event: KeyboardEvent) {
    const count = GRAMMAR_SECTIONS.length;
    const index = GRAMMAR_SECTIONS.findIndex((item) => item.id === section.id);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % count;
    else if (event.key === "ArrowLeft") next = (index - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else return;
    event.preventDefault();
    selectTab(next);
  }
</script>

<main class="page">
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
    <p class="lede">How Latin works, part by part, with English examples beside the Latin. Macrons mark long vowels.</p>

    <div class="tablist" role="tablist" aria-label="Parts of speech" tabindex="-1" onkeydown={onTabKeydown}>
      {#each GRAMMAR_SECTIONS as item, index (item.id)}
        <button
          type="button"
          role="tab"
          id="grammar-tab-{item.id}"
          bind:this={tabs[index]}
          aria-selected={item.id === section.id}
          aria-controls="grammar-panel"
          tabindex={item.id === section.id ? 0 : -1}
          onclick={() => (chosenId = item.id)}
        >
          {item.title}
        </button>
      {/each}
    </div>

    <div class="panel" role="tabpanel" id="grammar-panel" aria-labelledby="grammar-tab-{section.id}">
      <p class="intro">{section.intro}</p>

      <nav class="contents" aria-label="{section.title} topics">
        <p class="kicker">Contents</p>
        <ol>
          {#each section.groups as group (group.id)}
            <li>
              <button type="button" class="jump" onclick={() => jumpTo(group.id)}>{group.title}</button>
            </li>
          {/each}
        </ol>
      </nav>

      {#each section.groups as group (group.id)}
        <section class="group" aria-labelledby={groupAnchor(group.id)}>
          <h2 id={groupAnchor(group.id)} tabindex="-1">{group.title}</h2>
          {#if group.intro}
            <p class="group-intro">{group.intro}</p>
          {/if}

          {#each group.topics as topic (topic.id)}
            <section class="topic" aria-labelledby="grammar-topic-{topic.id}">
              <h3 id="grammar-topic-{topic.id}">
                {topic.name}
                {#if topic.aka}
                  <span class="aka" lang={/[āēīōū]/.test(topic.aka) ? "la" : undefined}>{topic.aka}</span>
                {/if}
              </h3>
              <p class="summary">{topic.summary}</p>

              <dl>
                <dt>English</dt>
                <dd class="english">
                  {#each highlightParts(topic.english) as part, partIndex (partIndex)}
                    {#if part.strong}<strong>{part.text}</strong>{:else}{part.text}{/if}
                  {/each}
                </dd>

                <dt>Latin</dt>
                <dd>
                  <ul class="examples">
                    {#each topic.latin as example (example.la)}
                      <li>
                        <span class="la" lang="la">{example.la}</span>
                        <span class="en">{example.en}</span>
                      </li>
                    {/each}
                  </ul>
                </dd>

                {#if topic.formation}
                  <dt>Formed</dt>
                  <dd>{topic.formation}</dd>
                {/if}

                {#if topic.forms}
                  <dt>Forms</dt>
                  <dd class="forms" lang="la">{topic.forms}</dd>
                {/if}

                {#if topic.note}
                  <dt>Note</dt>
                  <dd>{topic.note}</dd>
                {/if}

                {#if topic.see}
                  <dt>See</dt>
                  <dd><a href={topic.see.href}>{topic.see.label}</a></dd>
                {/if}
              </dl>
            </section>
          {/each}
        </section>
      {/each}
    </div>

    <p class="credit">
      Photograph: Bust of Julius Caesar, Vatican Museums,
      <a href="https://commons.wikimedia.org/wiki/File:Bust_of_Julius_Caesar.jpg">Wilfredor</a>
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
    object-position: center 30%;
    pointer-events: none;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 46rem;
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
  .kicker,
  .group-intro,
  .aka,
  dt,
  .en,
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

  [role="tab"] {
    font-family: var(--display);
    font-size: 0.9rem;
    letter-spacing: 0.1em;
  }

  [role="tab"][aria-selected="true"] {
    color: var(--ink);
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
    margin-top: 0.9rem;
  }

  .intro {
    margin: 0;
    line-height: 1.55;
  }

  .contents {
    margin: 1.1rem 0 0;
    padding: 0.8rem 1rem 0.9rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
  }

  .kicker {
    margin: 0 0 0.4rem;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.16em;
  }

  .contents ol {
    margin: 0;
    padding-left: 1.4rem;
    columns: 2 14rem;
    column-gap: 2rem;
  }

  .contents li {
    break-inside: avoid;
    padding: 0.08rem 0;
  }

  .group {
    margin-top: 2rem;
  }

  h2 {
    margin: 0;
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--rule);
    font-size: 1.35rem;
    letter-spacing: 0.05em;
    scroll-margin-top: 1rem;
  }

  .group-intro {
    margin: 0.6rem 0 0;
    font-size: 0.95rem;
    line-height: 1.5;
  }

  .topic {
    margin-top: 1.1rem;
    padding-bottom: 1.1rem;
    border-bottom: 1px solid var(--line);
  }

  .topic:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }

  h3 {
    margin: 0;
    font-size: 1.08rem;
    letter-spacing: 0.04em;
  }

  .aka {
    margin-left: 0.4rem;
    font-family: var(--text);
    font-size: 0.95rem;
    font-style: italic;
    letter-spacing: 0;
  }

  .summary {
    margin: 0.35rem 0 0.6rem;
    line-height: 1.5;
  }

  dl {
    display: grid;
    grid-template-columns: 5.5rem 1fr;
    gap: 0.4rem 0.9rem;
    margin: 0;
  }

  dt {
    padding-top: 0.2rem;
    font-family: var(--display);
    font-size: 0.66rem;
    letter-spacing: 0.14em;
  }

  dd {
    margin: 0;
    line-height: 1.45;
  }

  .english strong {
    color: var(--accent);
    font-weight: normal;
    border-bottom: 1px solid currentColor;
  }

  .examples {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .examples li + li {
    margin-top: 0.3rem;
  }

  .la {
    display: block;
    font-size: 1.08rem;
    font-style: italic;
  }

  .en {
    display: block;
    font-size: 0.95rem;
  }

  .forms {
    font-style: italic;
  }

  a {
    color: var(--accent);
  }

  .credit {
    margin: 1.6rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }

  @media (max-width: 34rem) {
    .card {
      padding: 1.4rem 1.1rem 1.1rem;
    }

    dl {
      grid-template-columns: 1fr;
      gap: 0.15rem;
    }

    dt {
      padding-top: 0.45rem;
    }
  }
</style>
