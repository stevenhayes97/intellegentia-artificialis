<script lang="ts">
  import rose from "./assets/chartres-north-rose.jpg";
  import pantheon from "./assets/pantheon-latin-inscription.jpg";
  import apse from "./assets/santa-maria-maggiore-apse.jpg";

  let { open }: { open: () => void } = $props();
</script>

<div class="option-b">
  <figure class="tablet">
    <img
      src={pantheon}
      width="1800"
      height="1217"
      alt="Marble tablet on the Pantheon in Rome, carved with a Latin inscription beneath a papal coat of arms."
    />
    <figcaption>Pantheon, Rome</figcaption>
  </figure>

  <section class="invite">
    <p class="kicker">Latin tutor</p>
    <h1>One line at a time.</h1>
    <p>Choose a direction and a difficulty. Classical spelling. Macrons are optional.</p>
    <button class="open" type="button" onclick={open}>Open the tutor</button>
  </section>

  <section class="works" aria-label="Apse mosaic and north rose window">
    <figure>
      <img
        class="apse"
        src={apse}
        width="1800"
        height="1197"
        alt="Apse mosaic of Santa Maria Maggiore: Mary seated on gold as Christ crowns her, with saints and angels to either side."
      />
      <figcaption>
        <span class="title">Santa Maria Maggiore</span>
        <span class="detail">Apse mosaic</span>
      </figcaption>
    </figure>
    <figure>
      <img
        class="rose"
        src={rose}
        width="1300"
        height="1800"
        alt="North rose window of Chartres Cathedral, stained glass above five lancets, photographed in the dark of the church."
      />
      <figcaption>
        <span class="title">Chartres Cathedral</span>
        <span class="detail">North rose</span>
      </figcaption>
    </figure>
  </section>

  <footer>
    <p>
      Photographs: Pantheon inscription,
      <a href="https://commons.wikimedia.org/wiki/File:Pantheon_Inscription_(5671824002).jpg">Son of Groucho</a>,
      <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>. Santa Maria Maggiore,
      <a href="https://commons.wikimedia.org/wiki/File:Apse_mosaic_SM_Maggiore.jpg">Marie-Lan Nguyen</a>
      (public domain). Chartres north rose,
      <a href="https://commons.wikimedia.org/wiki/File:Chartres_-_cath%C3%A9drale_-_rosace_nord.jpg">Eusebius</a>
      (public domain).
    </p>
  </footer>
</div>

<style>
  .tablet {
    margin: 0 auto;
    padding: 1.25rem 1.25rem 0;
    max-width: 62rem;
  }

  .tablet img {
    display: block;
    width: min(100%, 44rem);
    height: auto;
    margin: 0 auto;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--card);
  }

  .tablet figcaption {
    margin: 0.5rem 0 0;
    text-align: center;
    color: var(--muted);
    font-size: 0.98rem;
  }

  .invite {
    max-width: 36rem;
    margin: 0 auto;
    padding: 1.6rem 1.25rem 1.35rem;
    text-align: center;
  }

  .kicker {
    margin: 0 0 0.45rem;
    color: var(--muted);
    font-size: 0.82rem;
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  h1 {
    margin: 0;
    font-size: clamp(2.3rem, 4vw, 3.15rem);
    font-weight: normal;
    font-style: italic;
    letter-spacing: 0.01em;
    line-height: 1.15;
  }

  .invite p:not(.kicker) {
    max-width: 34rem;
    margin: 0.75rem auto 1.2rem;
    color: var(--muted);
    font-size: 1.15rem;
    text-wrap: balance;
  }

  .works {
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(13rem, 0.62fr);
    gap: 1rem 1.1rem;
    align-items: start;
    max-width: 72rem;
    margin: 0 auto;
    padding: 0 1.25rem;
  }

  .works figure {
    margin: 0;
    min-width: 0;
  }

  .apse,
  .rose {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 8px;
  }

  .apse {
    aspect-ratio: 1800 / 1197;
    object-fit: cover;
    object-position: center 40%;
    border: 1px solid var(--line);
    background: var(--card);
  }

  .rose {
    aspect-ratio: 1300 / 1800;
    object-fit: cover;
    object-position: center center;
    background: #0c0c0c;
  }

  .works figcaption {
    margin-top: 0.45rem;
    font-size: 0.98rem;
  }

  .title {
    color: var(--ink);
  }

  .detail {
    color: var(--muted);
  }

  .detail::before {
    content: " · ";
  }

  footer {
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.15rem 1.25rem 2.5rem;
  }

  footer p {
    margin: 0;
    color: var(--muted);
    font-size: 0.88rem;
    line-height: 1.45;
  }

  footer a {
    color: inherit;
  }

  footer a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  @media (max-width: 860px) {
    .works {
      grid-template-columns: 1fr;
    }

    .apse,
    .rose {
      height: 22rem;
    }
  }
</style>
