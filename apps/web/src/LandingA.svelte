<script lang="ts">
  import aachen from "./assets/aachen-cathedral.jpg";
  import colosseum from "./assets/colosseum-rome.jpg";
  import florence from "./assets/florence-duomo.jpg";
  import peters from "./assets/st-peters-basilica.jpg";

  let { open }: { open: () => void } = $props();

  const gallery = [
    {
      src: florence,
      alt: "Marble facade of Florence Cathedral, with the rose window and a row of saints in Gothic niches.",
      title: "Florence Cathedral",
      detail: "Facade",
      position: "center center",
      width: 1800,
      height: 1201,
      crop: false,
    },
    {
      src: colosseum,
      alt: "The Colosseum in Rome, seen from below, with tiers of stone arches.",
      title: "The Colosseum",
      detail: "Rome",
      position: "center center",
      width: 1800,
      height: 1200,
      crop: false,
    },
    {
      src: aachen,
      alt: "West front of Aachen Cathedral: dark Gothic stone, a tall spire, and statues along the windows.",
      title: "Aachen Cathedral",
      detail: "West front",
      position: "center top",
      width: 1350,
      height: 1800,
      crop: true,
    },
  ];
</script>

<div class="option-a">
  <section class="hero">
    <div class="copy">
      <p class="kicker">Latin tutor</p>
      <h1>Translate one sentence.</h1>
      <p class="lede">
        English into Latin, or Latin into English. Classical spelling. Macrons are optional.
      </p>
      <button class="open" type="button" onclick={open}>Open the tutor</button>
      <p class="place">St. Peter's Basilica</p>
    </div>
    <figure class="hero-photo">
      <img
        src={peters}
        width="1800"
        height="1282"
        alt="Facade of St. Peter's Basilica at dusk, dome and Latin frieze lit against a pale sky."
      />
    </figure>
  </section>

  <section class="gallery" aria-label="Florence, the Colosseum, and Aachen">
    {#each gallery as place (place.title)}
      <figure>
        {#if place.crop}
          <div class="crop">
            <img src={place.src} alt={place.alt} width={place.width} height={place.height} />
          </div>
        {:else}
          <img
            src={place.src}
            alt={place.alt}
            width={place.width}
            height={place.height}
            style:object-position={place.position}
          />
        {/if}
        <figcaption>
          <span class="title">{place.title}</span>
          <span class="detail">{place.detail}</span>
        </figcaption>
      </figure>
    {/each}
  </section>

  <footer>
    <p>
      Photographs: St. Peter's Basilica,
      <a href="https://commons.wikimedia.org/wiki/File:Basilica_Sancti_Petri_blue_hour.jpg">Jebulon</a>
      (CC0). Florence Cathedral,
      <a href="https://commons.wikimedia.org/wiki/File:Florence_Cathedral_-_Duomo_-_Cathedral_of_Santa_Maria_del_Fiore_(51350518807).jpg">Nan Palmero</a>,
      <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>. The Colosseum,
      <a href="https://commons.wikimedia.org/wiki/File:Exterior_of_the_Colosseum_(1).jpg">Joseolgon</a>,
      <a href="https://creativecommons.org/licenses/by/4.0">CC BY 4.0</a>. Aachen Cathedral,
      <a href="https://commons.wikimedia.org/wiki/File:Aachener_Dom_West.jpg">BeeaBee</a>
      (CC0).
    </p>
  </footer>
</div>

<style>
  .hero {
    display: grid;
    grid-template-columns: minmax(22rem, 34rem) minmax(0, 1fr);
    align-items: stretch;
    min-height: 26rem;
    height: 52vh;
    border-bottom: 1px solid var(--line);
  }

  .copy {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    padding: 2.5rem 3rem;
  }

  .kicker {
    margin: 0 0 0.55rem;
    color: var(--muted);
    font-size: 0.82rem;
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  h1 {
    margin: 0;
    max-width: 12ch;
    font-size: clamp(2.4rem, 4vw, 3.35rem);
    font-weight: normal;
    letter-spacing: 0.01em;
    line-height: 1.12;
  }

  .lede {
    margin: 0.9rem 0 1.4rem;
    max-width: 28rem;
    color: var(--muted);
    font-size: 1.15rem;
  }

  .hero-photo {
    position: relative;
    margin: 0;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .hero-photo img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 36%;
  }

  .place {
    margin: 1.15rem 0 0;
    color: var(--muted);
    font-size: 0.98rem;
  }

  .gallery {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem 1rem;
    max-width: 76rem;
    margin: 0 auto;
    padding: 1.35rem 1.5rem 0.5rem;
  }

  .gallery figure {
    margin: 0;
    min-width: 0;
  }

  .gallery img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 3 / 2;
    object-fit: cover;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--card);
  }

  .crop {
    overflow: hidden;
    aspect-ratio: 3 / 2;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--card);
  }

  .gallery .crop img {
    width: 150%;
    max-width: none;
    height: auto;
    aspect-ratio: auto;
    margin: -24.44% 0 0 -46.67%;
    border: 0;
    border-radius: 0;
    object-fit: fill;
  }

  .gallery figcaption {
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
    max-width: 76rem;
    margin: 0 auto;
    padding: 1rem 1.5rem 2.5rem;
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
    .hero {
      grid-template-columns: 1fr;
      height: auto;
    }

    .hero-photo {
      height: 18rem;
    }

    .copy {
      padding: 1.75rem 1.25rem 1.5rem;
    }

    .gallery {
      grid-template-columns: 1fr;
    }
  }
</style>
