<!--
Archivo: lib/components/analitica/PanelRentabilidadRotacion.svelte
Propósito: Panel de rentabilidad por producto, tráfico/sin movimiento, demanda por sede y sugerencias IA.
Importa de: lucide-svelte, comunes/VisualProducto.svelte y utilidades de formato.
Usado por: routes/analitica/+page.svelte.
-->
<script>
	import {
		AlertTriangle,
		ArrowRightLeft,
		Flame,
		Lightbulb,
		PauseCircle,
		Store,
		TrendingDown,
		TrendingUp
	} from 'lucide-svelte';
	import VisualProducto from '#lib/components/comunes/VisualProducto.svelte';
	import { formatearBs, formatearCantidad, formatearUsd } from '#lib/utilidades/formato.js';

	let {
		contexto,
		esAdmin = false,
		diasSinMovimiento = $bindable(5)
	} = $props();

	let filtroVista = $state('todos');
	let orden = $state(esAdmin ? 'ganancia' : 'ingresos');

	$effect(() => {
		if (!esAdmin && (orden === 'ganancia' || orden === 'markup')) {
			orden = 'ingresos';
		}
	});

	let filas = $derived.by(() => {
		let lista = [...(contexto?.analisis ?? [])];

		if (filtroVista === 'alto') {
			lista = lista.filter((item) => item.trafico === 'alto');
		} else if (filtroVista === 'estancados') {
			lista = lista.filter(
				(item) => item.trafico === 'sin_movimiento' || item.trafico === 'bajo'
			);
		} else if (filtroVista === 'riesgo') {
			lista = lista.filter((item) => item.margen_en_riesgo);
		} else if (filtroVista === 'sedes') {
			lista = lista.filter(
				(item) => item.demanda_centro_usd > 0 || item.demanda_norte_usd > 0
			);
		}

		lista.sort((a, b) => {
			if (orden === 'ganancia' && esAdmin) return (b.ganancia_usd ?? 0) - (a.ganancia_usd ?? 0);
			if (orden === 'markup' && esAdmin) return (b.markup_pct ?? 0) - (a.markup_pct ?? 0);
			if (orden === 'volumen') return b.volumen - a.volumen;
			if (orden === 'inactividad') {
				const da = a.dias_sin_venta === null ? 9999 : a.dias_sin_venta;
				const db = b.dias_sin_venta === null ? 9999 : b.dias_sin_venta;
				return db - da;
			}
			return b.ingresos_usd - a.ingresos_usd;
		});

		return lista;
	});

	const ETIQUETAS_TRAFICO = {
		alto: { texto: 'Alto tráfico', clase: 'bg-emerald-100 text-emerald-800' },
		medio: { texto: 'Rotación media', clase: 'bg-blue-50 text-blue-700' },
		bajo: { texto: 'Baja rotación', clase: 'bg-amber-100 text-amber-800' },
		sin_movimiento: { texto: 'Sin movimiento', clase: 'bg-rose-100 text-rose-700' }
	};

	function textoInactividad(item) {
		if (item.dias_sin_venta === null) return 'Sin ventas registradas';
		if (item.dias_sin_venta === 0) return 'Vendido hoy';
		if (item.dias_sin_venta === 1) return 'Hace 1 día';
		return `Hace ${item.dias_sin_venta} días`;
	}
</script>

<section class="space-y-4">
	<!-- Bloque 1: Promoción del día y oportunidades de rotación (listo para conectar IA) -->
	<div class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
		<div class="flex flex-col justify-between gap-3 md:flex-row md:items-center">
			<div class="flex items-start gap-2.5">
				<div
					class="bg-brand-soft text-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
				>
					<TrendingUp class="h-4 w-4" />
				</div>
				<div>
					<h2 class="text-sm font-extrabold text-slate-900">
						Rotación, Promoción del Día y Demanda por Sede
					</h2>
					<p class="text-[11px] text-slate-600">
						Detecta qué productos generan más ganancia, cuáles llevan días sin salir y en qué sede se
						venden mejor.
					</p>
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
				<span class="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1 text-emerald-700">
					<Flame class="h-3.5 w-3.5" />
					{contexto?.resumen?.alto_trafico ?? 0} alto tráfico
				</span>
				<span class="inline-flex items-center gap-1 rounded-xl bg-amber-50 px-2.5 py-1 text-amber-800">
					<PauseCircle class="h-3.5 w-3.5" />
					{contexto?.resumen?.baja_rotacion ?? 0} baja rotación / sin mov.
				</span>
				{#if esAdmin && contexto?.resumen?.capital_estancado_usd !== null}
					<span class="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1 text-slate-700">
						Capital en baja rotación: {formatearUsd(contexto.resumen.capital_estancado_usd)}
					</span>
				{/if}
			</div>
		</div>

		{#if (contexto?.sugerencias ?? []).length > 0}
			<div class="mt-3.5 grid grid-cols-1 gap-2.5 lg:grid-cols-3">
				{#each contexto.sugerencias as sug}
					<div
						class="flex items-start gap-2.5 rounded-xl border p-3 {sug.tipo === 'promo_dia'
							? 'border-brand-soft bg-brand-soft/60'
							: sug.tipo === 'margen_riesgo'
								? 'border-rose-200 bg-rose-50/70'
								: 'border-amber-200/80 bg-amber-50/70'}"
					>
						<div
							class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg {sug.tipo ===
							'promo_dia'
								? 'bg-brand text-white'
								: sug.tipo === 'margen_riesgo'
									? 'bg-rose-600 text-white'
									: 'bg-amber-500 text-white'}"
						>
							{#if sug.tipo === 'promo_dia'}
								<Lightbulb class="h-3.5 w-3.5" />
							{:else if sug.tipo === 'margen_riesgo'}
								<AlertTriangle class="h-3.5 w-3.5" />
							{:else}
								<ArrowRightLeft class="h-3.5 w-3.5" />
							{/if}
						</div>
						<div class="min-w-0">
							<div class="text-xs font-extrabold text-slate-900">{sug.titulo}</div>
							<p class="mt-0.5 text-[11px] leading-relaxed text-slate-600">{sug.detalle}</p>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Bloque 2: Tabla interactiva de Rentabilidad, Tráfico y Demanda por Sede -->
	<div class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
		<div class="space-y-3 border-b border-slate-100 p-4">
			<div class="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
				<div class="inline-flex flex-wrap rounded-xl border border-slate-200/70 bg-slate-100 p-1">
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {filtroVista === 'todos'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (filtroVista = 'todos')}
					>
						Todos ({contexto?.analisis?.length ?? 0})
					</button>
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {filtroVista === 'alto'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (filtroVista = 'alto')}
					>
						Alto tráfico
					</button>
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {filtroVista === 'estancados'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => {
							filtroVista = 'estancados';
							orden = 'inactividad';
						}}
					>
						Sin movimiento
					</button>
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {filtroVista === 'sedes'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (filtroVista = 'sedes')}
					>
						Por sede
					</button>
					{#if esAdmin && (contexto?.resumen?.margen_en_riesgo ?? 0) > 0}
						<button
							type="button"
							class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {filtroVista === 'riesgo'
								? 'bg-rose-700 font-bold text-white shadow-sm'
								: 'font-bold text-rose-700 hover:bg-rose-50'}"
							onclick={() => (filtroVista = 'riesgo')}
						>
							Margen en riesgo ({contexto.resumen.margen_en_riesgo})
						</button>
					{/if}
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
						<span>Ordenar:</span>
						<select
							class="input-base w-auto py-1.5 text-xs font-bold"
							bind:value={orden}
							aria-label="Ordenar análisis de productos"
						>
							{#if esAdmin}
								<option value="ganancia">Mayor ganancia (USD)</option>
								<option value="markup">Mayor % sobre costo</option>
							{/if}
							<option value="ingresos">Mayor venta bruta (USD)</option>
							<option value="volumen">Mayor volumen</option>
							<option value="inactividad">Más días sin venta</option>
						</select>
					</label>

					<label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
						<span>Sin mov. ≥</span>
						<select
							class="input-base w-auto py-1.5 text-xs font-bold"
							bind:value={diasSinMovimiento}
							aria-label="Umbral de días sin movimiento"
						>
							<option value={3}>3 días</option>
							<option value={5}>5 días</option>
							<option value={7}>7 días</option>
							<option value={15}>15 días</option>
						</select>
					</label>
				</div>
			</div>
		</div>

		<div class="scroll-thin overflow-x-auto">
			<table class="w-full min-w-[820px] border-collapse text-left text-xs">
				<thead>
					<tr
						class="border-b border-slate-100 bg-slate-50 text-[10px] font-extrabold tracking-wider text-slate-500 uppercase"
					>
						<th class="px-4 py-3">Producto</th>
						<th class="px-2 py-3">Tráfico / Última venta</th>
						<th class="px-2 py-3 text-right">Venta Bruta / Vol.</th>
						{#if esAdmin}
							<th class="px-2 py-3 text-right">Ganancia Neta</th>
							<th class="px-2 py-3 text-right">Rentabilidad</th>
						{/if}
						<th class="px-4 py-3">Demanda por Sede (Centro vs. Norte)</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-100">
					{#each filas as item (item.producto_id)}
						{@const badge = ETIQUETAS_TRAFICO[item.trafico] ?? ETIQUETAS_TRAFICO.medio}
						<tr class="transition-colors hover:bg-slate-50/75">
							<td class="px-4 py-2.5">
								<div class="flex items-center gap-2.5">
									<div
										class="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
									>
										<VisualProducto
											producto={{
												id: item.producto_id,
												sku: item.sku,
												nombre: item.nombre,
												categoria: item.categoria,
												tipo_producto: item.tipo_producto,
												imagen_data: item.imagen_data
											}}
										/>
									</div>
									<div class="min-w-0">
										<div class="max-w-[210px] truncate font-bold text-slate-900">{item.nombre}</div>
										<div class="font-mono text-[10px] text-slate-500">
											{item.sku} · {item.categoria}
											{#if item.stock_actual !== null}
												· Stock: {formatearCantidad(item.stock_actual, item.unidad)}
											{/if}
										</div>
									</div>
								</div>
							</td>

							<td class="px-2 py-2.5 whitespace-nowrap">
								<span class="rounded-lg px-2 py-0.5 text-[10px] font-extrabold {badge.clase}">
									{badge.texto}
								</span>
								<div class="mt-0.5 text-[10px] font-medium text-slate-500">
									{textoInactividad(item)} · {item.transacciones} ticket(s)
								</div>
							</td>

							<td class="px-2 py-2.5 text-right whitespace-nowrap">
								<div class="font-extrabold text-slate-900">{formatearUsd(item.ingresos_usd)}</div>
								<div class="text-[10px] text-slate-500">
									{formatearCantidad(item.volumen, item.unidad)}
								</div>
							</td>

							{#if esAdmin}
								<td class="px-2 py-2.5 text-right whitespace-nowrap">
									<div
										class="font-extrabold {(item.ganancia_usd ?? 0) > 0
											? 'text-emerald-700'
											: 'text-slate-500'}"
									>
										{formatearUsd(item.ganancia_usd ?? 0)}
									</div>
									<div class="text-[10px] font-semibold text-slate-600">
										{formatearBs(item.ganancia_bs ?? 0)}
									</div>
								</td>

								<td class="px-2 py-2.5 text-right whitespace-nowrap">
									{#if item.margen_en_riesgo}
										<span
											class="inline-flex items-center gap-0.5 rounded-lg bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-800"
											title="Margen de reposición actual: {item.margen_reposicion_pct}%"
										>
											<AlertTriangle class="h-3 w-3" />
											Reposición {item.margen_reposicion_pct}%
										</span>
									{:else if item.ingresos_usd > 0}
										<span
											class="inline-flex items-center gap-0.5 rounded-lg px-2 py-0.5 text-[10px] font-extrabold {(item.markup_pct ?? 0) >= 40
												? 'bg-emerald-50 text-emerald-800'
												: 'bg-slate-100 text-slate-700'}"
										>
											{#if (item.markup_pct ?? 0) >= 40}
												<TrendingUp class="h-3 w-3" />
											{:else}
												<TrendingDown class="h-3 w-3" />
											{/if}
											+{item.markup_pct ?? 0}% ganancia
										</span>
									{:else}
										<span class="text-[10px] text-slate-500">Sin ventas</span>
									{/if}
									<div class="mt-0.5 text-[10px] text-slate-500">
										{#if item.variacion_costo_bs_pct !== null}
											Costo: {item.variacion_costo_bs_pct > 0 ? '▲' : '▼'}{Math.abs(
												item.variacion_costo_bs_pct
											)}% Bs
										{:else if item.ingresos_usd > 0}
											Margen: {item.margen_pct ?? 0}%
										{/if}
									</div>
								</td>
							{/if}

							<td class="px-4 py-2.5">
								{#if item.demanda_centro_usd > 0 || item.demanda_norte_usd > 0}
									<div class="min-w-[180px] space-y-1">
										<div class="flex items-center justify-between text-[10px] font-bold">
											<span class="text-brand">Centro {item.pct_centro}%</span>
											<span class="text-slate-600">Norte {item.pct_norte}%</span>
										</div>
										<div class="flex h-2 w-full overflow-hidden rounded-full bg-slate-200">
											<div
												class="bg-brand h-full transition-[width] duration-200"
												style="width: {item.pct_centro}%"
											></div>
											<div
												class="h-full bg-slate-400 transition-[width] duration-200"
												style="width: {item.pct_norte}%"
											></div>
										</div>
										<div class="flex flex-wrap items-center justify-between gap-1 text-[10px]">
											<span class="inline-flex items-center gap-1 font-semibold text-slate-600">
												<Store class="h-3 w-3" />
												{item.sede_lider}
											</span>
											{#if item.sugerencia_traslado}
												<span class="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900">
													Sugerido: {item.sugerencia_traslado.desde.replace('Sede ', '')} → {item.sugerencia_traslado.hacia.replace('Sede ', '')}
												</span>
											{/if}
										</div>
									</div>
								{:else}
									<span class="text-[11px] text-slate-500">Sin demanda esta semana</span>
								{/if}
							</td>
						</tr>
					{:else}
						<tr>
							<td colspan={esAdmin ? 6 : 4} class="p-8 text-center">
								<p class="text-xs font-bold text-slate-700">
									No hay productos en este filtro de rotación.
								</p>
								<button
									type="button"
									class="transicion-ui pulso-tactil mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
									onclick={() => (filtroVista = 'todos')}
								>
									Ver todos los productos
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</section>
