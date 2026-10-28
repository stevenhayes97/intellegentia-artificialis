<script lang="ts">
  import forum from "./assets/forum-romanum-columns.jpg";
  import { findEntry } from "./dictionary";

  const entry = findEntry("puella");
</script>

<main class="detail">
  <img
    class="ground"
    src={forum}
    width="1800"
    height="1202"
    alt="Columns in the Roman Forum, seen through the Arch of Septimius Severus."
  />

  {#if entry}
    <article class="card">
      <p class="where">Roman Forum, Rome</p>
      <h1>{entry.lemma}</h1>
      <p class="principal">{entry.principal}</p>
      <p class="meta">{entry.part}</p>
      <p class="def">{entry.gloss}</p>

      <section>
        <h2>Forms <span>Placeholder</span></h2>
        <ul>
          <li><span class="form">puella</span> nominative singular</li>
          <li><span class="form">puellam</span> accusative singular</li>
        </ul>
        <p class="note">
          These forms are placeholders, not from the dictionary. A full example is on the
          <a href="#declensions">declension table</a>.
        </p>
      </section>

      <section>
        <h2>Example <span>Placeholder</span></h2>
        <p class="latin">Puella in foro stat.</p>
        <p class="english">The girl stands in the forum.</p>
        <p class="note">This line is a placeholder, not from the dictionary.</p>
      </section>

      <p class="credit">
        Photograph: Roman Forum, through the Arch of Septimius Severus,
        <a href="https://commons.wikimedia.org/wiki/File:Forum_Romanum_through_Arch_of_Septimius_Severus_Forum_Romanum_Rome.jpg">Jebulon</a>
        (CC0).
      </p>
    </article>
  {/if}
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
  h2 span {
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

  h2 span {
    margin-left: 0.4rem;
    font-size: 0.8rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    margin: 0.2rem 0;
  }

  .form,
  .latin {
    font-size: 1.15rem;
  }

  .latin {
    margin: 0;
  }

  .english,
  .note {
    margin: 0.2rem 0 0;
  }

  .note {
    font-size: 0.9rem;
  }

  .note a {
    color: var(--accent);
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
