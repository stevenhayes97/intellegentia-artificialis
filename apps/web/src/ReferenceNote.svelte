<!-- Marks an entry that is a false reading, or that only points to another entry. -->
<script lang="ts">
  import { referenceHref, referenceNote, referenceTag, spuriousSource, type EntryReference } from "./entry-reference";

  let {
    reference,
    hasOwnDefinition,
    hasSenses,
  }: {
    reference: EntryReference;
    /** The page shows curated definitions. */
    hasOwnDefinition: boolean;
    /** The page shows Lewis & Short senses below this note. */
    hasSenses: boolean;
  } = $props();

  const note = $derived(referenceNote(reference, { hasOwnDefinition, hasSenses }));
  const href = $derived(referenceHref(reference));
  const source = $derived(spuriousSource(reference));
</script>

<p class="reference-note" class:spurious={reference.relation === "spurious"} role="note">
  <span class="reference-note-label">
    {hasOwnDefinition && reference.relation !== "spurious" ? "Lewis & Short" : referenceTag(reference).label}
  </span>
  {note.before}{#if reference.target}{#if href}<a lang="la" {href}>{reference.target}</a>{:else}<span lang="la">
        {reference.target}
      </span>{/if}{/if}{note.after}
  {#if source}
    <span class="reference-source">
      <span class="reference-source-label">Lewis &amp; Short:</span> <span lang="la">{source}</span>
    </span>
  {/if}
</p>

<style>
  .reference-note {
    margin: 0.75rem 0 1rem;
    padding: 0.6rem 0.8rem;
    border-left: 3px solid var(--accent);
    background: var(--sheet);
    line-height: 1.5;
  }

  .reference-note.spurious {
    border-left-style: dashed;
  }

  .reference-note a {
    color: var(--accent);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-decoration-color: var(--rule);
    text-underline-offset: 0.2em;
  }

  .reference-note a:hover {
    color: var(--ink);
    text-decoration-color: var(--ink);
  }

  .reference-source {
    display: block;
    margin-top: 0.4rem;
    color: var(--muted);
    font-size: 0.95em;
  }

  .reference-source-label {
    font-style: italic;
  }

  .reference-note-label {
    display: block;
    margin-bottom: 0.2rem;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
