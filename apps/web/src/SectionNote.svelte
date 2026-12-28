<!-- A labelled note that closes a section of a word page. -->
<script lang="ts">
  let { text }: { text: string } = $props();
</script>

<p><span>Note</span> {text}</p>

<style>
  p {
    margin: 0.75rem 0 0;
    font-size: 0.88rem;
    line-height: 1.45;
    color: var(--muted);
  }

  span {
    margin-right: 0.3rem;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }
</style>
