<script lang="ts">
  import { onMount } from "svelte";
  import forum from "./assets/forum-romanum-columns.jpg";
  import { CONTRIBUTING_URL } from "./project";

  /** When the production build ran; served by /deploy-info, absent in local dev. */
  let updatedAt = $state<string | null>(null);

  function formatUpdatedAt(iso: string): string {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" });
  }

  onMount(async () => {
    try {
      const res = await fetch("/deploy-info");
      if (!res.ok) return;
      const info = (await res.json()) as { deployedAt?: unknown };
      if (typeof info.deployedAt === "string" && !Number.isNaN(Date.parse(info.deployedAt))) {
        updatedAt = info.deployedAt;
      }
    } catch {
      // No timestamp to show; the line stays hidden.
    }
  });
</script>

<main class="page">
  <img
    class="ground"
    src={forum}
    width="1800"
    height="1200"
    alt="Columns in the Roman Forum, seen through the Arch of Septimius Severus."
  />

  <article class="card">
    <p class="where">Intellegentia Artificialis</p>
    <h1>About</h1>
    <p class="lede">
      This application is built from the Lewis &amp; Short Latin dictionary (<em lang="la">A Latin Dictionary</em>).
    </p>

    <section class="body" aria-labelledby="about-dictionary">
      <h2 id="about-dictionary">The dictionary</h2>
      <p>
        Lookups, glosses, and word entries come from that lexicon. Declension and conjugation tables are derived from
        its headwords and principal parts where possible.
      </p>
    </section>

    <section class="body" aria-labelledby="about-origins">
      <h2 id="about-origins">Word origins</h2>
      <p>
        The Origin section of a word page starts from Lewis &amp; Short (1879), using the Perseus Digital Library’s
        edition of the text. Scholars have revised some of those etymologies since, so a growing number of words are
        checked by hand against newer references, which the page names.
      </p>
    </section>

    <section class="body" aria-labelledby="about-daily">
      <h2 id="about-daily">Each day</h2>
      <p>
        The home page’s word of the day, saint of the day, and feast-day banners (and one for the Ides of March) change
        at midnight US Central time (Chicago), wherever you are.
      </p>
      <p>
        The saint of the day follows the General Roman Calendar as kept in the United States: Epiphany falls on the
        Sunday between January 2 and 8, the Ascension and Corpus Christi on Sundays (as in most US dioceses), and the US
        proper saints are included.
      </p>
    </section>

    <section class="body" aria-labelledby="about-contact">
      <h2 id="about-contact">Contact</h2>
      <p>
        For issues, feedback, or corrections, write to the developer, Steven Hayes, at
        <a href="mailto:stevenhayes97@gmail.com">stevenhayes97@gmail.com</a>.
      </p>
    </section>

    <section class="body" aria-labelledby="about-contribute">
      <h2 id="about-contribute">Contributing</h2>
      <p>
        If you would like to contribute, the project is open source. Start with the
        <a href={CONTRIBUTING_URL}>contributing guide</a>.
      </p>
    </section>

    {#if updatedAt}
      <p class="updated">
        <span class="updated-label">Site last updated</span>
        <time datetime={updatedAt}>{formatUpdatedAt(updatedAt)}</time>
      </p>
    {/if}

    <p class="credit">
      Photograph: Roman Forum, through the Arch of Septimius Severus,
      <a
        href="https://commons.wikimedia.org/wiki/File:Forum_Romanum_through_Arch_of_Septimius_Severus_Forum_Romanum_Rome.jpg"
      >
        Jebulon
      </a>
      (CC0).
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
    position: fixed;
    z-index: 0;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 42%;
    pointer-events: none;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 42rem;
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
  .credit,
  .updated {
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

  .body {
    margin-top: 1.35rem;
  }

  .body h2 {
    margin: 0 0 0.45rem;
    color: var(--muted);
    font-family: var(--display);
    font-size: 0.72rem;
    font-weight: normal;
    letter-spacing: 0.14em;
  }

  .body p {
    margin: 0 0 1rem;
    line-height: 1.55;
  }

  .body p:last-child {
    margin-bottom: 0;
  }

  .body a {
    color: var(--accent);
  }

  .body a:hover {
    color: var(--ink);
  }

  .updated {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.75rem;
    margin: 1.35rem 0 0;
    padding-top: 1.1rem;
    border-top: 1px solid var(--line);
    font-size: 0.92rem;
  }

  .updated-label {
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.14em;
  }

  .updated time {
    color: var(--ink);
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

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
