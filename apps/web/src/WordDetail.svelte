<script lang="ts">
  import forum from "./assets/forum-romanum-columns.jpg";
  import { ApiError, fetchWord, type SenseNode, type WordPage } from "./api";

  let { wordKey }: { wordKey: string } = $props();

  let page = $state<WordPage | null>(null);
  let error = $state("");
  let loading = $state(true);

  $effect(() => {
    const key = wordKey;
    let cancelled = false;
    loading = true;
    error = "";
    page = null;
    fetchWord(key)
      .then((result) => {
        if (cancelled) return;
        page = result;
        loading = false;
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        error = err instanceof ApiError ? err.message : "Could not load that word.";
        loading = false;
      });
    return () => {
      cancelled = true;
    };
  });

  const longerDefinitions = $derived(page?.customDefinition.filter((item) => item.rank > 1) ?? []);
</script>

{#snippet senseList(nodes: SenseNode[])}
  <ul class="senses">
    {#each nodes as node (node.path)}
      <li>
        <p>{node.text}</p>
        {#if node.children.length > 0}
          {@render senseList(node.children)}
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

<main class="detail">
  <img
    class="ground"
    src={forum}
    width="1800"
    height="1202"
    alt="Columns in the Roman Forum, seen through the Arch of Septimius Severus."
  />

  <article class="card">
    <p class="where">Roman Forum, Rome</p>
    {#if loading}
      <p class="note">Looking up that word.</p>
    {:else if error}
      <p class="note">{error}</p>
    {:else if page}
      <h1 lang="la">{page.word.headword}</h1>
      {#if page.word.principal}
        <p class="principal" lang="la">{page.word.principal}</p>
      {/if}
      <p class="meta">
        {page.word.class}
        {#if page.word.gender}· {page.word.gender}{/if}
        {#if page.word.declension}· declension {page.word.declension}{/if}
        {#if page.word.conjugation}· conjugation {page.word.conjugation}{/if}
      </p>
      {#if page.word.gloss}
        <p class="def">{page.word.gloss}</p>
      {/if}

      {#if page.table}
        <section>
          <h2>{page.table.kind === "declension" ? "Declension" : "Conjugation"}</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  {#each page.table.columns as column}
                    <th scope="col">{column}</th>
                  {/each}
                </tr>
              </thead>
              <tbody>
                {#each page.table.rows as row}
                  <tr>
                    <th scope="row">{row.label}</th>
                    {#each row.cells as cell}
                      <td lang="la">{cell}</td>
                    {/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </section>
      {/if}

      {#if longerDefinitions.length > 0}
        <section>
          <h2>Definition</h2>
          {#each longerDefinitions as item (item.rank)}
            <p class="sense">{item.text}</p>
          {/each}
        </section>
      {/if}

      {#if page.customSentence}
        <section>
          <h2>Sentence</h2>
          <p class="latin" lang="la">{page.customSentence.latin}</p>
          <p class="english">{page.customSentence.english}</p>
        </section>
      {/if}

      {#if page.lewisShort.length > 0}
        <section>
          <h2>Lewis &amp; Short</h2>
          {@render senseList(page.lewisShort)}
        </section>
      {/if}
    {/if}

    <p class="credit">
      Photograph: Roman Forum, through the Arch of Septimius Severus,
      <a href="https://commons.wikimedia.org/wiki/File:Forum_Romanum_through_Arch_of_Septimius_Severus_Forum_Romanum_Rome.jpg">Jebulon</a>
      (CC0).
    </p>
  </article>
</main>

<style>
  .detail {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: 2.5rem 1.25rem 3rem;
  }

  .ground {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 40%;
  }

  .card {
    position: relative;
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.4rem 1.4rem 1.2rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: rgba(246, 240, 230, 0.94);
  }

  .where,
  .meta,
  .note,
  .english,
  .credit,
  .senses {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.35rem;
    text-align: center;
    font-size: 0.95rem;
  }

  h1 {
    margin: 0;
    font-size: 2.4rem;
    font-weight: normal;
    text-align: center;
    letter-spacing: 0.01em;
  }

  .principal,
  .meta,
  .def {
    margin: 0.15rem 0 0;
    text-align: center;
  }

  .def {
    margin-bottom: 1.4rem;
    font-size: 1.15rem;
  }

  section {
    margin-top: 1.15rem;
    padding-top: 0.9rem;
    border-top: 1px solid var(--line);
  }

  h2 {
    margin: 0 0 0.45rem;
    font-size: 1.05rem;
    font-weight: normal;
  }

  .table-wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.95rem;
  }

  th,
  td {
    padding: 0.2rem 0.45rem 0.2rem 0;
    text-align: left;
    font-weight: normal;
  }

  .latin {
    margin: 0;
    font-size: 1.15rem;
  }

  .english,
  .note,
  .sense {
    margin: 0.2rem 0 0;
  }

  .sense + .sense {
    margin-top: 0.55rem;
  }

  .senses {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.95rem;
    line-height: 1.45;
  }

  .senses ul {
    margin: 0.2rem 0 0.2rem 1rem;
    padding: 0;
    list-style: none;
  }

  .senses p {
    margin: 0.35rem 0 0;
  }

  .credit {
    margin: 1.4rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
