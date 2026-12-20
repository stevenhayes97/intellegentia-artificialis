<script lang="ts">
  import inscription from "./assets/pantheon-latin-inscription.jpg";
  import {
    ApiError,
    prepareTutorProof,
    TRANSLATE_DAILY_LIMIT,
    TRANSLATE_TEXT_LIMIT,
    translateToLatin,
    type TranslateResult,
  } from "./api";

  let text = $state("");
  let loading = $state(false);
  let error = $state("");
  let result = $state<TranslateResult | null>(null);

  const used = $derived(text.length);
  const canSubmit = $derived(!loading && text.trim().length > 0 && used <= TRANSLATE_TEXT_LIMIT);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    loading = true;
    error = "";
    try {
      result = await translateToLatin(text);
    } catch (err) {
      result = null;
      error =
        err instanceof ApiError ? err.message : "The translator is temporarily unavailable. Try again in a moment.";
    } finally {
      loading = false;
    }
  }

  function remainingLabel(r: TranslateResult): string {
    if (r.remaining <= 0) return "That was your last translation for the next 24 hours.";
    return `${r.remaining} of ${r.limit} ${r.remaining === 1 ? "translation" : "translations"} left in the next 24 hours.`;
  }
</script>

<main class="page">
  <img
    class="ground"
    src={inscription}
    width="1217"
    height="1800"
    alt="A carved Latin inscription at the Pantheon in Rome, dated MDCXXXII."
  />

  <article class="card">
    <p class="where">Pantheon, Rome</p>
    <h1>Translate</h1>
    <p class="lede">
      Turn a short passage into Classical Latin. You can translate up to {TRANSLATE_DAILY_LIMIT} texts every 24 hours, each
      up to {TRANSLATE_TEXT_LIMIT} characters.
    </p>

    <form onsubmit={submit}>
      <label for="translate-text">Text to translate</label>
      <textarea
        id="translate-text"
        bind:value={text}
        maxlength={TRANSLATE_TEXT_LIMIT}
        rows="5"
        placeholder="The girl walks in the garden."
        aria-describedby="translate-count"
        onfocus={prepareTutorProof}
        disabled={loading}></textarea>
      <div class="row">
        <p class="count" id="translate-count" aria-live="polite">{used} / {TRANSLATE_TEXT_LIMIT} characters</p>
        <button type="submit" disabled={!canSubmit}>{loading ? "Translating..." : "Translate into Latin"}</button>
      </div>
    </form>

    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}

    {#if result}
      <section class="result" aria-labelledby="translate-result-heading" aria-live="polite">
        <h2 id="translate-result-heading">Latine</h2>
        <p class="latin" lang="la">{result.latin}</p>
        {#if result.notes}
          <p class="notes">{result.notes}</p>
        {/if}
        <hr class="rule" />
        <p class="remaining">{remainingLabel(result)}</p>
        <p class="disclaimer">
          Machine translation can make mistakes. Check important wording against the dictionary or a Latinist.
        </p>
      </section>
    {/if}

    <p class="credit">
      Photograph: Pantheon inscription,
      <a href="https://commons.wikimedia.org/wiki/File:Pantheon_Inscription_(5671824002).jpg">Son of Groucho</a>
      (<a href="https://creativecommons.org/licenses/by/2.0">CC BY 2.0</a>).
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
    object-position: center 40%;
    pointer-events: none;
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
  .count,
  .notes,
  .remaining,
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

  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.95rem;
  }

  textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 7rem;
    padding: 0.6rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
    font: inherit;
    line-height: 1.5;
    resize: vertical;
  }

  textarea:focus-visible,
  button:focus-visible {
    border-color: var(--accent);
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 0.6rem;
  }

  .count {
    margin: 0;
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }

  button {
    min-height: 2.75rem;
    padding: 0 1.2rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    background: var(--accent);
    color: var(--card);
    font-family: var(--display);
    font-size: 0.8rem;
    letter-spacing: 0.12em;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    background: var(--accent-dark);
    border-color: var(--accent-dark);
  }

  button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .error {
    margin: 1rem 0 0;
    color: var(--bad);
    line-height: 1.45;
  }

  .result {
    margin-top: 1.5rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--line);
  }

  h2 {
    margin: 0 0 0.75rem;
    font-size: 1.35rem;
    text-align: center;
    letter-spacing: 0.05em;
  }

  .latin {
    margin: 0;
    white-space: pre-line;
    font-size: 1.15rem;
    line-height: 1.65;
    letter-spacing: 0.02em;
  }

  .notes {
    margin: 0.9rem 0 0;
    font-size: 0.95rem;
    line-height: 1.5;
  }

  .rule {
    margin: 1.25rem 0;
    border: 0;
    border-top: 1px solid var(--rule);
  }

  .remaining,
  .disclaimer {
    margin: 0 0 0.4rem;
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
