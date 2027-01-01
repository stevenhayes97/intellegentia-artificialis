<script lang="ts">
  import { onMount } from "svelte";
  import forum from "./assets/forum-romanum-columns.jpg";
  import { ApiError, fetchDailyVocabulary } from "./api";
  import { flashcardGrammar, flashcardLatin, type Flashcard } from "./flashcards";
  import MetaParts from "./MetaParts.svelte";
  import { wordHref } from "./page-links";
  import { onEachChicagoMidnight } from "./word-of-the-day";

  let words = $state<Flashcard[]>([]);
  let problem = $state("");

  onMount(() => {
    const load = async () => {
      try {
        words = await fetchDailyVocabulary();
        problem = "";
      } catch (error) {
        // At midnight, yesterday's words are better than an error.
        if (words.length > 0) return;
        problem = error instanceof ApiError ? error.message : "The daily vocabulary is unavailable.";
      }
    };

    void load();
    return onEachChicagoMidnight(() => void load());
  });
</script>

<main class="photo-page">
  <img
    class="ground"
    src={forum}
    width="1800"
    height="1200"
    alt="Columns in the Roman Forum, seen through the Arch of Septimius Severus."
  />

  <article class="card">
    <p class="where">Vocabulary</p>
    <h1>Daily vocabulary</h1>
    <p class="lede small">Five common words to learn today. Choose a word for its full dictionary entry.</p>

    {#if problem}
      <p class="problem" role="alert">{problem}</p>
    {/if}

    <ol>
      {#each words as word (word.key)}
        <li>
          <p class="latin" lang="la"><a href={wordHref(word.key)}>{flashcardLatin(word)}</a></p>
          <p class="english">{word.english}</p>
          <p class="grammar">
            <MetaParts parts={flashcardGrammar(word)} />
            {#if word.pronunciation}<span class="pronunciation">{word.pronunciation}</span>{/if}
          </p>
        </li>
      {/each}
    </ol>

    <p class="credit centered">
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
  .photo-page {
    padding-top: clamp(3rem, 10vh, 6rem);
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 1rem 0;
    border-top: 1px solid var(--line);
    text-align: center;
  }

  li p {
    margin: 0;
  }

  a {
    color: var(--accent);
  }

  .latin {
    font-size: 1.3rem;
    line-height: 1.35;
  }

  .english {
    font-size: 1.05rem;
  }

  .grammar {
    color: var(--muted);
    font-size: 0.92rem;
  }

  .pronunciation {
    margin-left: 0.6rem;
    color: var(--accent);
    font-family: var(--display);
    font-size: 0.85rem;
    letter-spacing: 0.08em;
  }

  .problem {
    color: var(--bad);
    text-align: center;
  }
</style>
