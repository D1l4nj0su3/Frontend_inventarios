<!--
Archivo: lib/components/analitica/TarjetaKpi.svelte
Propósito: Tarjeta KPI semanal alineada a la maqueta con valor, detalle, insignia y variación.
Importa de: Svelte 5.
Usado por: routes/analitica/+page.svelte.
-->
<script>
	let {
		titulo = '',
		valor = '',
		sufijo = '',
		insignia = '',
		detalle = '',
		detalleClase = 'text-[11px] text-slate-500 mt-0.5',
		variacion = null,
		icono: Icono,
		tono = 'brand',
		pie
	} = $props();

	const tonos = {
		brand: 'bg-brand-soft text-brand',
		emerald: 'bg-emerald-50 text-emerald-700',
		blue: 'bg-blue-50 text-blue-600',
		amber: 'bg-amber-50 text-amber-700',
		slate: 'bg-slate-100 text-slate-600'
	};

	let subida = $derived(variacion !== null && variacion >= 0);
</script>

<div class="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
	<div class="flex items-center justify-between gap-2">
		<span class="text-xs font-bold text-slate-500">{titulo}</span>
		{#if Icono}
			<div class="flex h-8 w-8 items-center justify-center rounded-xl {tonos[tono] ?? tonos.brand}">
				<Icono class="h-4 w-4" />
			</div>
		{/if}
	</div>

	<div>
		<div class="flex items-baseline gap-2">
			<span class="text-2xl font-extrabold text-slate-900">
				{valor}{#if sufijo}{' '}<span class="text-xs font-semibold text-slate-500">{sufijo}</span>{/if}
			</span>
			{#if insignia}
				<span class="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-800">
					{insignia}
				</span>
			{/if}
		</div>
		{#if detalle}
			<div class={detalleClase}>{detalle}</div>
		{/if}
	</div>

	<div>
		{#if pie}
			{@render pie()}
		{:else if variacion !== null}
			<span
				class="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold {subida
					? 'bg-emerald-50 text-emerald-700'
					: 'bg-rose-50 text-rose-700'}"
			>
				{subida ? '▲' : '▼'} {Math.abs(variacion)}% vs. sem. ant.
			</span>
		{/if}
	</div>
</div>
