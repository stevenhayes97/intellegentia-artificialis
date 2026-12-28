<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  let {
    secondary = false,
    small = false,
    children,
    ...attributes
  }: HTMLButtonAttributes & {
    /** Outlined instead of filled. */
    secondary?: boolean;
    small?: boolean;
    children: Snippet;
  } = $props();
</script>

<button class:secondary class:small {...attributes}>{@render children()}</button>

<style>
  button {
    min-height: 2.75rem;
    padding: 0 1.2rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    background: var(--accent);
    color: #fffdf8;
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

  button.secondary {
    background: transparent;
    color: var(--accent);
  }

  button.secondary:hover:not(:disabled) {
    background: var(--accent);
    color: #fffdf8;
  }

  .small {
    min-height: 2.35rem;
    padding: 0 0.9rem;
    font-size: 0.72rem;
    letter-spacing: 0.1em;
  }

  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
