<!--
Archivo: lib/components/caja/CatalogoCaja.svelte
Propósito: Catálogo de la caja con búsqueda difusa, filtros, tarjetas/tabla y foto rápida.
Importa de: lucide-svelte, utilidades de búsqueda/formato/imágenes, db/operaciones.js y estado del POS.
Usado por: routes/+page.svelte.
-->
<script>
	import {
		AlertTriangle,
		Camera,
		LayoutGrid,
		Pin,
		Plus,
		Search,
		SearchX,
		ShieldCheck,
		Table2,
		X
	} from 'lucide-svelte';
	import VisualProducto from '#lib/components/comunes/VisualProducto.svelte';
	import { actualizarImagenProducto } from '#lib/db/operaciones.js';
	import { notificar, pos, recargarTodo } from '#lib/estado/pos.svelte.js';
	import {
		formatearBs,
		formatearCantidad,
		formatearRef,
		resolverPrecioProducto
	} from '#lib/utilidades/formato.js';
	import { comprimirImagenLocal } from '#lib/utilidades/imagenes.js';

	let {
		productos = [],
		categorias = [],
		busqueda = $bindable(''),
		categoria = $bindable('Todos'),
		vista = $bindable('tarjetas'),
		corrigio = false,
		esAdmin = false,
		tasa = 0,
		tasaRef = 0,
		alAgregar = () => {}
	} = $props();

	let inputFoto;
	let productoFotoId = $state(null);

	let nombreSede = $derived(
		pos.sesion?.sucursales?.find((sucursal) => sucursal.id === pos.sesion?.sucursal_activa_id)
			?.nombre ?? 'esta sede'
	);

	let visibles = $derived(
		categoria === 'Todos' ? productos : productos.filter((producto) => producto.categoria === categoria)
	);

	function sinStock(producto) {
		return producto.tipo_producto !== 'servicio' && Number(producto.stock_sede) <= 0;
	}

	function abrirFoto(productoId) {
		productoFotoId = productoId;
		inputFoto?.click();
	}

	async function subirFoto(evento) {
		const archivo = evento.currentTarget.files?.[0];
		evento.currentTarget.value = '';
		if (!archivo || !productoFotoId) return;
		try {
			const data = await comprimirImagenLocal(archivo);
			await actualizarImagenProducto(productoFotoId, data);
			await recargarTodo();
			notificar('Foto del producto actualizada.', 'success');
		} catch (error) {
			notificar(error.message, 'error');
		}
	}
</script>

<input
	bind:this={inputFoto}
	type="file"
	accept="image/*"
	class="hidden"
	aria-hidden="true"
	tabindex="-1"
	onchange={subirFoto}
/>

<section class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="shrink-0 space-y-3 border-b border-slate-100 p-3.5 sm:p-4">
		<div class="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-sm font-extrabold text-slate-900 sm:text-base">Catálogo de Caja</h2>
				<span class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
					{visibles.length} producto{visibles.length === 1 ? '' : 's'}
				</span>
			</div>

			<div class="inline-flex self-start rounded-xl border border-slate-200/60 bg-slate-100 p-1 sm:self-auto">
				<button
					type="button"
					class="transicion-ui pulso-tactil flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs {vista === 'tarjetas'
						? 'bg-white font-bold text-slate-900 shadow-sm'
						: 'font-semibold text-slate-600 hover:text-slate-900'}"
					onclick={() => (vista = 'tarjetas')}
					aria-pressed={vista === 'tarjetas'}
				>
					<LayoutGrid class="h-3.5 w-3.5" />
					<span>Tarjetas</span>
				</button>
				<button
					type="button"
					class="transicion-ui pulso-tactil flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs {vista === 'tabla'
						? 'bg-white font-bold text-slate-900 shadow-sm'
						: 'font-semibold text-slate-600 hover:text-slate-900'}"
					onclick={() => (vista = 'tabla')}
					aria-pressed={vista === 'tabla'}
				>
					<Table2 class="h-3.5 w-3.5" />
					<span>Tabla compacta</span>
				</button>
			</div>
		</div>

		<div class="relative">
			<Search
				class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
			/>
			<input
				type="search"
				autocomplete="off"
				class="ring-brand transicion-ui w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-10 pl-10 text-xs text-slate-800 placeholder:text-slate-500 sm:pr-44 sm:text-sm"
				placeholder="Buscar producto o código (ej. perarina, jabon, colar, pelukeria)…"
				bind:value={busqueda}
				aria-label="Buscar producto o código"
			/>
			<div class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
				{#if corrigio && busqueda.trim()}
					<span
						class="bg-brand-soft text-brand-dark border-brand-soft hidden rounded-lg border px-2 py-0.5 text-[10px] font-bold sm:inline"
					>
						Búsqueda flexible activa
					</span>
				{/if}
				{#if busqueda.trim()}
					<button
						type="button"
						class="transicion-ui pulso-tactil flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
						onclick={() => (busqueda = '')}
						title="Limpiar búsqueda"
						aria-label="Limpiar búsqueda"
					>
						<X class="h-4 w-4" />
					</button>
				{/if}
			</div>
		</div>

		{#if corrigio && busqueda.trim()}
			<p class="text-brand-dark flex items-center gap-1.5 px-1 text-[10px] font-bold sm:hidden">
				<SearchX class="h-3 w-3" />
				Mostrando coincidencias aproximadas para «{busqueda}»
			</p>
		{/if}

		<div class="scroll-thin flex items-center gap-1.5 overflow-x-auto pb-0.5">
			{#each categorias as item}
				<button
					type="button"
					class="transicion-ui pulso-tactil shrink-0 min-h-[34px] rounded-xl px-3 py-1.5 text-xs font-bold {categoria === item
						? 'bg-brand text-white shadow-sm'
						: 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'}"
					onclick={() => (categoria = item)}
				>
					{item}
				</button>
			{/each}
		</div>
	</div>

	<div class="scroll-thin min-h-0 flex-1 overflow-y-auto bg-[#f9fafb] p-3.5 sm:p-4">
		{#if visibles.length === 0}
			<div class="flex h-full min-h-[240px] flex-col items-center justify-center p-6 text-center">
				<div class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
					<SearchX class="h-6 w-6" />
				</div>
				<p class="text-sm font-bold text-slate-800">
					{busqueda.trim() ? `Sin resultados para "${busqueda}"` : 'No hay productos en esta categoría'}
				</p>
				<p class="mt-1 text-xs text-slate-500">
					Prueba con otro nombre o restablece los filtros para ver todo el catálogo.
				</p>
				<button
					type="button"
					class="btn-brand mt-4 rounded-xl px-4 py-2 text-xs font-bold"
					onclick={() => {
						busqueda = '';
						categoria = 'Todos';
					}}
				>
					Ver todos los productos
				</button>
			</div>
		{:else if vista === 'tabla'}
			<div class="scroll-thin overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
				<table class="w-full min-w-[720px] border-collapse text-left">
					<thead>
						<tr
							class="border-b border-slate-100 bg-slate-50 text-[10px] font-extrabold tracking-wider text-slate-500 uppercase"
						>
							<th class="px-3 py-2.5">Producto</th>
							<th class="px-2 py-2.5">Modo</th>
							<th class="px-2 py-2.5 text-right">Precio Principal / Equiv.</th>
							<th class="px-2 py-2.5 text-right">Stock ({nombreSede})</th>
							<th class="px-3 py-2.5 text-right">Acción</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100 text-xs">
						{#each visibles as producto (producto.id)}
							{@const precios = resolverPrecioProducto(producto, tasa, tasaRef)}
							{@const fijo = producto.moneda_precio === 'BS'}
							{@const usaRef = precios.usa_ref}
							{@const bajo =
								producto.tipo_producto !== 'servicio' &&
								Number(producto.stock_sede) <= Number(producto.stock_minimo_sede)}
							<tr class="transition-colors hover:bg-slate-50/80">
								<td class="px-3 py-2.5">
									<div class="flex items-center gap-2.5">
										<div
											class="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
										>
											<VisualProducto {producto} />
										</div>
										<div class="min-w-0">
											<div class="max-w-[210px] truncate font-bold text-slate-900">
												{producto.nombre}
											</div>
											<div class="text-[10px] font-mono text-slate-500">
												{producto.sku} · {producto.categoria}
											</div>
										</div>
									</div>
								</td>
								<td class="px-2 py-2.5 whitespace-nowrap">
									{#if fijo}
										<span
											class="inline-flex items-center gap-1 rounded-lg bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800"
										>
											<Pin class="h-2.5 w-2.5" />
											Bs Fijo
										</span>
									{:else if usaRef}
										<span
											class="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900"
										>
											<ShieldCheck class="h-2.5 w-2.5" />
											Ref.
										</span>
									{:else}
										<span
											class="bg-brand-soft text-brand-dark rounded-lg px-2 py-0.5 text-[10px] font-bold"
										>
											BCV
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
										<div class="font-extrabold {usaRef ? 'text-amber-700' : 'text-brand'}">
											{formatearRef(precios.precio_unit_usd)}
										</div>
										<div class="text-[10px] text-slate-500">
											{formatearBs(precios.precio_unit_bs)}
										</div>
									{/if}
								</td>
								<td class="px-2 py-2.5 text-right whitespace-nowrap">
									{#if producto.tipo_producto === 'servicio'}
										<span class="text-[11px] text-slate-500">Servicio · Sin stock</span>
									{:else}
										<span
											class="rounded-lg px-2 py-0.5 text-[11px] font-bold {bajo
												? 'bg-amber-100 text-amber-800'
												: 'bg-slate-100 text-slate-700'}"
										>
											{formatearCantidad(producto.stock_sede, producto.unidad_venta)}
										</span>
									{/if}
								</td>
								<td class="px-3 py-2.5 text-right whitespace-nowrap">
									{#if producto.tipo_producto === 'granel' && !sinStock(producto)}
										<div class="inline-flex items-center gap-1">
											<button
												type="button"
												class="border-brand-soft bg-brand-soft text-brand-dark hover:bg-brand transicion-ui pulso-tactil inline-flex min-h-[34px] items-center gap-0.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold hover:text-white disabled:opacity-40"
												onclick={() => alAgregar(producto, 0.5)}
												disabled={Number(producto.stock_sede) < 0.5}
											>
												<Plus class="h-3 w-3" />
												<span>0.5 kg</span>
											</button>
											<button
												type="button"
												class="btn-brand inline-flex min-h-[34px] items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40"
												onclick={() => alAgregar(producto, 1)}
												disabled={Number(producto.stock_sede) < 1}
											>
												<Plus class="h-3 w-3" />
												<span>1 kg</span>
											</button>
										</div>
									{:else}
										<button
											type="button"
											class="btn-brand inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-40"
											onclick={() => alAgregar(producto)}
											disabled={sinStock(producto)}
										>
											<Plus class="h-3 w-3" />
											<span>Agregar</span>
										</button>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
				{#each visibles as producto (producto.id)}
					{@const precios = resolverPrecioProducto(producto, tasa, tasaRef)}
					{@const fijo = producto.moneda_precio === 'BS'}
					{@const usaRef = precios.usa_ref}
					{@const bajo =
						producto.tipo_producto !== 'servicio' &&
						Number(producto.stock_sede) <= Number(producto.stock_minimo_sede)}
					{@const agotado = sinStock(producto)}
					<article
						class="group tarjeta-catalogo transicion-ui flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm hover:border-slate-300 hover:shadow-md"
					>
						<div class="relative h-28 overflow-hidden bg-slate-100">
							<VisualProducto {producto} />

							<div class="absolute top-2 left-2 flex items-center gap-1">
								<span
									class="rounded-lg bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-sm"
								>
									{producto.categoria}
								</span>
								{#if fijo}
									<span
										class="inline-flex items-center gap-0.5 rounded-lg bg-indigo-700 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm"
									>
										<Pin class="h-2.5 w-2.5" />
										Bs Fijo
									</span>
								{:else if usaRef}
									<span
										class="inline-flex items-center gap-0.5 rounded-lg bg-amber-700 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm"
									>
										<ShieldCheck class="h-2.5 w-2.5" />
										Ref.
									</span>
								{:else}
									<span
										class="rounded-lg bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-white"
									>
										REF
									</span>
								{/if}
							</div>

							{#if bajo}
								<span
									class="absolute top-2 right-2 rounded-lg bg-amber-700 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm"
								>
									Stock bajo
								</span>
							{/if}

							{#if esAdmin}
								<button
									type="button"
									class="accion-hover-escritorio pulso-tactil absolute right-2 bottom-2 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/80 text-white hover:bg-slate-900"
									title="Cambiar foto del producto"
									aria-label="Cambiar foto de {producto.nombre}"
									onclick={() => abrirFoto(producto.id)}
								>
									<Camera class="h-3.5 w-3.5" />
								</button>
							{/if}
						</div>

						<div class="flex flex-1 flex-col justify-between gap-2.5 p-3">
							<div>
								<h3 class="line-clamp-2 text-xs leading-snug font-extrabold text-slate-900">
									{producto.nombre}
								</h3>
								<div class="mt-1 flex items-center justify-between gap-1">
									<span class="text-[10px] font-mono text-slate-500">{producto.sku}</span>
									<span
										class="text-[10px] font-bold {agotado
											? 'text-rose-700'
											: bajo
												? 'text-amber-700'
												: 'text-slate-600'}"
									>
										{producto.tipo_producto === 'servicio'
											? 'Servicio · Sin stock'
											: `Stock: ${formatearCantidad(producto.stock_sede, producto.unidad_venta)}`}
									</span>
								</div>
							</div>

							<div class="flex items-baseline justify-between gap-1 border-t border-slate-100 pt-2">
								{#if fijo}
									<div>
										<span class="text-sm font-extrabold text-indigo-700">
											{formatearBs(precios.precio_unit_bs)}
										</span>
										<span class="text-[10px] text-slate-500"> / {producto.unidad_venta}</span>
									</div>
									<span class="text-[11px] font-semibold text-slate-600">
										≈ {formatearRef(precios.precio_unit_usd)}
									</span>
								{:else}
									<div>
										<span class="text-sm font-extrabold {usaRef ? 'text-amber-700' : 'text-brand'}">
											{formatearRef(precios.precio_unit_usd)}
										</span>
										<span class="text-[10px] text-slate-500"> / {producto.unidad_venta}</span>
									</div>
									<span class="text-[11px] font-semibold text-slate-600">
										{formatearBs(precios.precio_unit_bs)}
									</span>
								{/if}
							</div>

							{#if producto.tipo_producto === 'granel' && !agotado}
								<div class="grid grid-cols-2 gap-1.5">
									<button
										type="button"
										class="border-brand-soft bg-brand-soft text-brand-dark hover:bg-brand transicion-ui pulso-tactil flex min-h-[38px] items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-bold hover:text-white disabled:opacity-40"
										onclick={() => alAgregar(producto, 0.5)}
										disabled={Number(producto.stock_sede) < 0.5}
									>
										<Plus class="h-3.5 w-3.5" />
										<span>0.5 kg</span>
									</button>
									<button
										type="button"
										class="btn-brand flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold disabled:opacity-40"
										onclick={() => alAgregar(producto, 1)}
										disabled={Number(producto.stock_sede) < 1}
									>
										<Plus class="h-3.5 w-3.5" />
										<span>1 kg</span>
									</button>
								</div>
							{:else}
								<button
									type="button"
									class="btn-brand flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-40"
									onclick={() => alAgregar(producto)}
									disabled={agotado}
								>
									{#if agotado}
										<AlertTriangle class="h-3.5 w-3.5" />
										<span>Agotado en esta sede</span>
									{:else}
										<Plus class="h-3.5 w-3.5" />
										<span>Agregar a caja</span>
									{/if}
								</button>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</div>
</section>
