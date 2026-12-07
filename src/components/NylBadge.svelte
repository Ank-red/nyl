<script lang="ts">
  interface Props {
    label?: string;
  }

  let { label = "ANKRED Nyl" }: Props = $props();
</script>

<span class="nyl-brand-badge">{label}</span>

<style>
  .nyl-brand-badge {
    display: inline-flex;
    align-items: center;
    font-size: 0.75rem;
    letter-spacing: 0.08em;
    opacity: 0.85;
  }
</style>
