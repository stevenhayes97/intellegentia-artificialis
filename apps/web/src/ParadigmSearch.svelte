<script lang="ts">
  import { ApiError, fetchParadigm, type ParadigmHit } from "./api";

  let { kind }: { kind: "noun" | "verb" } = $props();

  const inputId = $derived(`paradigm-lookup-${kind}`);

  let query = $state("");
  let message = $state("");
  let hit = $state<ParadigmHit | null>(null);
  let dialogEl = $state<HTMLDialogElement | null>(null);
  let requestId = 0;

  $effect(() => {
    if (hit && dialogEl && !dialogEl.open) dialogEl.showModal();
  });

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    const current = query.trim();
    message = "";
    if (!current) return;
    requestId += 1;
    const generation = requestId;
    void fetchParadigm(current, kind)
      .then((result) => {
        if (generation !== requestId) return;
        hit = result;
      })
      .catch((err: unknown) => {
        if (generation !== requestId) return;
        hit = null;
        message = err instanceof ApiError ? err.message : "Could not look up that word.";
      });
  }

  function close() {
    dialogEl?.close();
  }

  function onDialogClose() {
    hit = null;
  }

  function onBackdrop(event: MouseEvent) {
    if (event.target === dialogEl) close();
  }
</script>

<form class="lookup" onsubmit={onSubmit}>
  <label for={inputId}>Look up a word</label>
  <div class="row">
    <input
      id={inputId}
      type="text"
      bind:value={query}
      autocomplete="off"
      spellcheck="false"
      lang="la"
      placeholder="Latin word"
    />
    <button type="submit">Show</button>
  </div>
  {#if message}
    <p class="message">{message}</p>
  {/if}
</form>

<dialog bind:this={dialogEl} aria-labelledby="{inputId}-title" onclick={onBackdrop} onclose={onDialogClose}>
  {#if hit}
    <div class="sheet">
      <h2 id="{inputId}-title" lang="la">{hit.word.headword}</h2>
      {#if hit.word.principal}
        <p class="principal" lang="la">{hit.word.principal}</p>
      {/if}
      {#if hit.word.gloss}
        <p class="gloss">{hit.word.gloss}</p>
      {/if}
      {#if hit.table}
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                {#each hit.table.columns as column}
                  <th scope="col">{column}</th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each hit.table.rows as row}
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
      {:else}
        <p class="message">This word is in the dictionary. A full paradigm table is not available for it.</p>
      {/if}
      <button type="button" class="close" onclick={close}>Close</button>
    </div>
  {/if}
</dialog>

<style>
  .lookup {
    margin: 1.1rem 0 0;
  }

  label,
  .message,
  .gloss,
  .principal,
  thead th,
  th[scope="row"] {
    color: var(--muted);
  }

  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.95rem;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  input,
  button {
    font: inherit;
    height: 2.75rem;
  }

  input {
    flex: 1 1 14rem;
    min-width: 0;
    padding: 0 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
  }

  input:focus-visible {
    border-color: var(--accent);
  }

  button {
    padding: 0 1.2rem;
    border: 0;
    border-radius: var(--radius);
    background: var(--accent);
    color: #fffdf8;
    font-family: var(--display);
    font-size: 0.8rem;
    letter-spacing: 0.12em;
    cursor: pointer;
  }

  button:hover {
    background: var(--accent-dark);
  }

  .message {
    margin: 0.55rem 0 0;
    font-size: 0.95rem;
  }

  dialog {
    width: min(40rem, calc(100vw - 2rem));
    max-height: calc(100vh - 2rem);
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
    box-shadow: var(--shadow);
  }

  dialog::backdrop {
    background: rgba(36, 28, 20, 0.45);
  }

  .sheet {
    padding: 1.5rem 1.6rem 1.3rem;
    overflow: auto;
    max-height: calc(100vh - 2rem);
    outline: 1px solid var(--line);
    outline-offset: -5px;
  }

  h2 {
    margin: 0;
    font-size: 2rem;
    text-align: center;
  }

  .principal,
  .gloss {
    margin: 0.2rem 0 0;
    text-align: center;
  }

  .table-wrap {
    overflow-x: auto;
    margin-top: 1rem;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 0.32rem 0.75rem 0.32rem 0;
    text-align: left;
    vertical-align: baseline;
    border-bottom: 1px solid var(--line);
    font-weight: normal;
    white-space: nowrap;
  }

  thead th {
    padding-bottom: 0.4rem;
    border-bottom-color: var(--rule);
    font-family: var(--display);
    font-size: 0.7rem;
    letter-spacing: 0.14em;
  }

  tbody tr:last-child th,
  tbody tr:last-child td {
    border-bottom-color: var(--rule);
  }

  td {
    font-size: 1.15rem;
  }

  .close {
    margin-top: 1.1rem;
  }

  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
