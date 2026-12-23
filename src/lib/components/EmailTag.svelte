<script lang="ts">
	import type { VerificationLabel } from '#lib/types/index.js';

	// Only a finder's own "verified" (or the startup printing it) earns the green tag.
	let { verification }: { verification: VerificationLabel } = $props();
</script>

{#if verification === 'verified'}
	<span class="tag bg-green text-paper">Verified</span>
{:else if verification === 'catch_all'}
	<span class="tag border border-gold bg-paper text-ink">Catch-all</span>
{:else}
	<span class="tag border border-gold bg-paper text-ink">Not verified</span>
{/if}

<style>
	.tag {
		display: inline-flex;
		align-items: center;
		height: 24px;
		padding-inline: 12px;
		border-radius: 999px;
		font-size: var(--text-label);
		font-weight: 500;
		white-space: nowrap;
	}
</style>
