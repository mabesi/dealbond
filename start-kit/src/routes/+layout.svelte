<script lang="ts">
    import '../app.css';

    let { children } = $props();
</script>

<div class="min-h-screen bg-[#FAF7F2] text-[#1F1A17]">
    {@render children()}
</div>
