<script lang="ts">
  import basilica from "./assets/st-peters-basilica.jpg";
  import { keepForBack, keptForBack } from "./keep-for-back.ts";
  import { PRAYERS, prayerById, prayerLabel } from "./prayers.ts";

  const kept = keptForBack<string>("prayer");
  let selectedId = $state(kept ?? "");
  keepForBack<string>("prayer", () => selectedId);

  const selected = $derived(selectedId ? prayerById(selectedId) : undefined);
</script>

<main class="page">
  <img
    class="ground"
    src={basilica}
    width="1800"
    height="1200"
    alt="The façade and colonnades of Saint Peter's Basilica in Rome."
  />

  <article class="card">
    <p class="where">Saint Peter's Basilica, Rome</p>
    <h1>Common prayers</h1>
    <p class="lede">
      Ecclesiastical Latin with an English rendering for study and devotion. The <em>Doxology</em> is the short Glory be at
      the end of psalms and many devotions.
    </p>

    <div class="picker">
      <label for="prayer-select">Prayer</label>
      <select id="prayer-select" bind:value={selectedId} aria-describedby="prayer-picker-hint">
        <option value="">Choose a prayer</option>
        {#each PRAYERS as prayer (prayer.id)}
          <option value={prayer.id}>{prayerLabel(prayer)}</option>
        {/each}
      </select>
      <p class="hint" id="prayer-picker-hint">
        Pick a prayer from the list to read the Latin and English side by side.
      </p>
    </div>

    {#if selected}
      <section class="prayer" aria-labelledby="prayer-heading">
        <h2 id="prayer-heading">
          {selected.latinTitle} <span>({selected.englishTitle})</span>
        </h2>

        <p class="latin" lang="la">{selected.latinText}</p>

        <hr class="rule" />

        <p class="english">{selected.englishText}</p>

        <hr class="rule" />

        <p class="disclaimer">
          The English text is a familiar rendering for prayer and study. It may not translate the Latin line for line or
          word for word.
        </p>
      </section>
    {/if}

    <p class="credit">
      Photograph: Saint Peter's Basilica,
      <a href="https://commons.wikimedia.org/wiki/File:Basilica_Sancti_Petri_blue_hour.jpg">Jebulon</a>
      (CC0 1.0).
    </p>
  </article>
</main>

<style>
  .page {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: clamp(4.5rem, 16vh, 9rem) 1.25rem 3rem;
  }

  .ground {
    object-position: center 35%;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: min(40rem, 100%);
    margin: 0 auto;
    padding: 1.7rem 1.75rem 1.3rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    outline: 1px solid var(--line);
    outline-offset: -5px;
    background: var(--sheet);
    box-shadow: var(--shadow);
  }

  h1 {
    margin: 0;
    font-size: clamp(1.9rem, 6.5vw, 2.4rem);
    text-align: center;
    letter-spacing: 0.05em;
  }

  .where,
  .lede,
  label,
  .hint,
  h2 span,
  .disclaimer,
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

  .lede {
    margin: 0.4rem 0 1.25rem;
    text-align: center;
    font-size: 0.95rem;
    line-height: 1.45;
  }

  .picker {
    margin-bottom: 0.5rem;
  }

  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.95rem;
  }

  select {
    width: 100%;
    padding: 0.55rem 2.4rem 0.55rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background-color: var(--card);
    color: var(--ink);
    font: inherit;
  }

  select:focus-visible {
    border-color: var(--accent);
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .hint {
    margin: 0.45rem 0 0;
    font-size: 0.9rem;
    line-height: 1.45;
  }

  .prayer {
    margin-top: 1.5rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--line);
  }

  h2 {
    margin: 0 0 1rem;
    font-size: 1.35rem;
    text-align: center;
    letter-spacing: 0.05em;
  }

  h2 span {
    font-family: var(--text);
    font-size: 1rem;
    letter-spacing: 0;
    font-weight: inherit;
  }

  .latin,
  .english {
    margin: 0;
    white-space: pre-line;
    line-height: 1.65;
    font-size: 1.05rem;
  }

  .latin {
    font-size: 1.1rem;
    letter-spacing: 0.02em;
  }

  .rule {
    margin: 1.25rem 0;
    border: 0;
    border-top: 1px solid var(--rule);
  }

  .disclaimer {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
  }

  .credit {
    margin: 1.5rem 0 0;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
    font-size: 0.82rem;
    line-height: 1.45;
    text-align: center;
  }

  a {
    color: var(--accent);
  }
</style>
