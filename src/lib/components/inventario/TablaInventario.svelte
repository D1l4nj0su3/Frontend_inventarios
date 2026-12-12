<!--
Archivo: lib/components/inventario/TablaInventario.svelte
Propósito: Tabla multisede con SVGs, ajuste Ref./BCV/Bs Fijo, costo USD/Bs e historial de aumentos.
Importa de: lucide-svelte, comunes/VisualProducto.svelte, estado del POS y utilidades de formato.
Usado por: routes/inventario/+page.svelte.
-->
<script>
	import { Camera, Pencil, Pin, Plus, ShieldCheck } from 'lucide-svelte';
	import VisualProducto from '#lib/components/comunes/VisualProducto.svelte';
	import { pos, tasaActual, tasaRefActual } from '#lib/estado/pos.svelte.js';
	import {
		enriquecerHistorialCostos,
		formatearBs,
		formatearCantidad,
		formatearRef,
		formatearUsd,
		resolverPrecioProducto
	} from '#lib/utilidades/formato.js';

	let {
		productos = [],
		sucursalFiltro = 'todas',
		esAdmin = false,
		alEditar = () => {},
		alReponer = () => {},
		alFoto = () => {},
		alLimpiarFiltros = null,
		alNuevo = null
	} = $props();

	let tasa = $derived(tasaActual());
	let tasaRef = $derived(tasaRefActual());
	let sucursalesVisibles = $derived(
		sucursalFiltro === 'todas'
			? (pos.sesion?.sucursales ?? [])
			: (pos.sesion?.sucursales ?? []).filter((sucursal) => sucursal.id === sucursalFiltro)
	);

	function bajo(producto, sedeId) {
		if (producto.tipo_producto === 'servicio') return false;
		const registro = producto.inventario?.[sedeId];
		return registro ? Number(registro.stock) <= Number(registro.stock_minimo) : false;
	}

	function ultimoCambioCosto(producto) {
		const hist = enriquecerHistorialCostos(producto.historial_costos, tasa.valor);
		return hist[0] ?? null;
	}
</script>

<div class="scroll-thin overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
	<table class="w-full min-w-[840px] border-collapse text-left text-xs">
		<thead>
			<tr
				class="border-b border-slate-100 bg-slate-50 text-[10px] font-extrabold tracking-wider text-slate-500 uppercase"
			>
				<th class="px-3 py-3">Producto / Foto</th>
				<th class="px-2 py-3">Modo Precio</th>
				<th class="px-2 py-3 text-right">Precio Venta</th>
				{#if esAdmin}
					<th class="px-2 py-3 text-right">Costo (USD / Bs)</th>
				{/if}
				{#each sucursalesVisibles as sucursal}
					<th class="px-2 py-3 text-right">{sucursal.nombre}</th>
				{/each}
				<th class="px-2 py-3 text-right">Stock Global</th>
				<th class="px-3 py-3 text-right">Acciones</th>
			</tr>
		</thead>
		<tbody class="divide-y divide-slate-100">
			{#each productos as producto (producto.id)}
				{@const precios = resolverPrecioProducto(producto, tasa.valor, tasaRef)}
				{@const fijo = producto.moneda_precio === 'BS'}
				{@const usaRef = precios.usa_ref}
				{@const ultimoCosto = esAdmin ? ultimoCambioCosto(producto) : null}
				{@const costoBsMostrar =
					producto.costo_bs ??
					(Number(producto.costo_usd ?? 0) > 0
						? Number(producto.costo_usd) * (producto.tasa_compra_valor || tasa.valor)
						: 0)}
				<tr class="transition-colors hover:bg-slate-50/75">
					<td class="px-3 py-2.5">
						<div class="flex items-center gap-3">
							<div
								class="group relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
							>
								<VisualProducto {producto} />
								{#if esAdmin}
									<button
										type="button"
										class="accion-hover-escritorio pulso-tactil absolute inset-0 flex items-center justify-center bg-slate-900/55 text-white"
										onclick={() => alFoto(producto)}
										title="Cambiar foto"
										aria-label="Cambiar foto de {producto.nombre}"
									>
										<Camera class="h-4 w-4" />
									</button>
								{/if}
							</div>
							<div class="min-w-0">
								<div class="font-bold text-slate-900">{producto.nombre}</div>
								<div class="font-mono text-[10px] text-slate-500">
									{producto.sku} · {producto.categoria} · {producto.unidad_venta}
								</div>
							</div>
						</div>
					</td>
					<td class="px-2 py-2.5 whitespace-nowrap">
						{#if fijo}
							<span
								class="inline-flex items-center gap-1 rounded-lg bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800"
							>
								<Pin class="h-3 w-3" />
								Bs Fijo
							</span>
						{:else if usaRef}
							<span
								class="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900"
							>
								<ShieldCheck class="h-3 w-3" />
								Protegido Ref.
							</span>
						{:else}
							<span
								class="bg-brand-soft text-brand-dark rounded-lg px-2 py-0.5 text-[10px] font-extrabold"
							>
								Anclado BCV
							</span>
						{/if}
					</td>
					<td class="px-2 py-2.5 text-right whitespace-nowrap">
						{#if fijo}
							<div class="font-extrabold text-indigo-700">
								{formatearBs(precios.precio_unit_bs)}
							</div>
							<div class="text-[10px] text-slate-500">
								≈ {formatearRef(precios.precio_unit_usd)}
							</div>
						{:else}
							<div class="font-extrabold {usaRef ? 'text-amber-700' : 'text-slate-900'}">
								{formatearRef(precios.precio_unit_usd)}
							</div>
							<div class="text-[10px] text-slate-500">
								{formatearBs(precios.precio_unit_bs)}
							</div>
						{/if}
					</td>
					{#if esAdmin}
						{@const variacionMostrar =
							ultimoCosto?.variacion_bs_pct !== null && ultimoCosto?.variacion_bs_pct !== undefined
								? ultimoCosto.variacion_bs_pct
								: ultimoCosto?.variacion_usd_pct}
						<td class="px-2 py-2.5 text-right whitespace-nowrap">
							<div class="font-semibold text-slate-700">{formatearUsd(producto.costo_usd ?? 0)}</div>
							<div class="text-[10px] text-slate-500">
								{formatearBs(costoBsMostrar)}
								{#if variacionMostrar !== null && variacionMostrar !== undefined}
									<span
										class="ml-1 font-extrabold {variacionMostrar > 0
											? 'text-rose-700'
											: 'text-emerald-700'}"
									>
										{variacionMostrar > 0 ? '▲' : '▼'}{Math.abs(variacionMostrar)}%
									</span>
								{/if}
							</div>
						</td>
					{/if}
					{#each sucursalesVisibles as sucursal}
						{@const stockBajo = bajo(producto, sucursal.id)}
						<td class="px-2 py-2.5 text-right whitespace-nowrap">
							{#if producto.tipo_producto === 'servicio'}
								<span class="text-slate-500">Servicio</span>
							{:else}
								<span
									class="rounded-lg px-2 py-0.5 text-[11px] font-bold {stockBajo
										? 'bg-amber-100 text-amber-900'
										: 'bg-emerald-50 text-emerald-800'}"
								>
									{formatearCantidad(
										producto.inventario?.[sucursal.id]?.stock ?? 0,
										producto.unidad_venta
									)}
								</span>
							{/if}
						</td>
					{/each}
					<td class="px-2 py-2.5 text-right font-extrabold whitespace-nowrap text-slate-800">
						{producto.tipo_producto === 'servicio'
							? 'N/A'
							: formatearCantidad(producto.stock_global ?? 0, producto.unidad_venta)}
					</td>
					<td class="px-3 py-2.5 text-right whitespace-nowrap">
						<div class="inline-flex items-center gap-1.5">
							{#if esAdmin}
								<button
									type="button"
									class="transicion-ui pulso-tactil inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
									onclick={() => alEditar(producto)}
								>
									<Pencil class="h-3 w-3" />
									<span>Editar</span>
								</button>
							{/if}
							{#if producto.tipo_producto !== 'servicio'}
								<button
									type="button"
									class="bg-brand-soft text-brand-dark transicion-ui pulso-tactil inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold hover:opacity-90"
									onclick={() => alReponer(producto)}
								>
									<Plus class="h-3.5 w-3.5" />
									<span>Reponer</span>
								</button>
							{/if}
						</div>
					</td>
				</tr>
			{:else}
				<tr>
					<td
						colspan={5 + (esAdmin ? 1 : 0) + sucursalesVisibles.length}
						class="p-8 text-center"
					>
						<p class="text-xs font-bold text-slate-700">
							No hay productos que coincidan con estos filtros.
						</p>
						<p class="mt-1 text-xs text-slate-500">
							Prueba limpiando la búsqueda o crea un producto nuevo en el catálogo.
						</p>
						<div class="mt-3 flex flex-wrap items-center justify-center gap-2">
							{#if alLimpiarFiltros}
								<button
									type="button"
									class="transicion-ui pulso-tactil rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
									onclick={alLimpiarFiltros}
								>
									Limpiar filtros
								</button>
							{/if}
							{#if esAdmin && alNuevo}
								<button
									type="button"
									class="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
									onclick={alNuevo}
								>
									<Plus class="h-3.5 w-3.5" />
									Nuevo producto
								</button>
							{/if}
						</div>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
