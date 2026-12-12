<!--
Archivo: routes/inventario/+page.svelte
Propósito: Inventario multisede con búsqueda difusa, filtro de stock bajo y modales de producto.
Importa de: componentes de inventario, estado del POS y utilidades.
Usado por: navegación principal del POS.
-->
<script>
	import { AlertTriangle, Package, Plus, Search } from 'lucide-svelte';
	import TablaInventario from '#lib/components/inventario/TablaInventario.svelte';
	import ModalProducto from '#lib/components/inventario/ModalProducto.svelte';
	import ModalReponer from '#lib/components/inventario/ModalReponer.svelte';
	import { actualizarImagenProducto } from '#lib/db/operaciones.js';
	import { esAdmin, notificar, pos, recargarTodo } from '#lib/estado/pos.svelte.js';
	import { ui } from '#lib/estado/ui.svelte.js';
	import { filtrarProductos } from '#lib/utilidades/busquedaDifusa.js';
	import { comprimirImagenLocal } from '#lib/utilidades/imagenes.js';

	let busqueda = $state('');
	let sucursalFiltro = $state('todas');
	let modoFiltro = $state('todos');
	let soloBajo = $state(false);
	let productoEditando = $state(null);
	let productoReponiendo = $state(null);
	let modalProducto = $state(false);
	let inputFoto;
	let fotoProductoId = $state(null);

	$effect(() => {
		if (!ui.filtroInventario) return;
		soloBajo = Boolean(ui.filtroInventario.soloBajo);
		sucursalFiltro = ui.filtroInventario.sucursal ?? 'todas';
		ui.filtroInventario = null;
	});

	let resultado = $derived(filtrarProductos(pos.catalogo, busqueda));

	let productos = $derived.by(() => {
		let lista = resultado.productos;
		if (modoFiltro !== 'todos') {
			lista = lista.filter((producto) => producto.moneda_precio === modoFiltro);
		}
		if (!soloBajo) return lista;
		return lista.filter((producto) => {
			if (producto.tipo_producto === 'servicio') return false;
			const sedes =
				sucursalFiltro === 'todas'
					? (pos.sesion?.sucursales ?? []).map((sucursal) => sucursal.id)
					: [sucursalFiltro];
			return sedes.some((sede) => {
				const registro = producto.inventario?.[sede];
				return registro ? Number(registro.stock) <= Number(registro.stock_minimo) : false;
			});
		});
	});

	function abrirNuevo() {
		productoEditando = null;
		modalProducto = true;
	}

	function abrirEdicion(producto) {
		productoEditando = producto;
		modalProducto = true;
	}

	function abrirReponer(producto) {
		productoReponiendo = producto;
	}

	function abrirFoto(producto) {
		fotoProductoId = producto.id;
		inputFoto?.click();
	}

	async function subirFoto(evento) {
		const archivo = evento.currentTarget.files?.[0];
		evento.currentTarget.value = '';
		if (!archivo || !fotoProductoId) return;
		try {
			const data = await comprimirImagenLocal(archivo);
			await actualizarImagenProducto(fotoProductoId, data);
			await recargarTodo();
			notificar('Foto actualizada.', 'success');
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

<div class="flex h-full min-h-0 flex-col p-3 sm:p-4">
	<div
		class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
	>
		<div class="shrink-0 space-y-3 border-b border-slate-100 p-4">
			<div class="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
				<div>
					<h1 class="text-base font-extrabold text-slate-900">Gestión de Inventario Multisede</h1>
					<p class="text-xs text-slate-600">
						{pos.catalogo.length} productos · precios en REF o Bs Fijo · existencias por sede.
					</p>
				</div>
				{#if esAdmin()}
					<button
						type="button"
						class="btn-brand shadow-brand inline-flex items-center gap-2 self-start rounded-xl px-3.5 py-2 text-xs font-bold sm:self-auto"
						onclick={abrirNuevo}
					>
						<Plus class="h-4 w-4" />
						Nuevo Producto
					</button>
				{/if}
			</div>

			<div class="flex flex-col gap-2 lg:flex-row">
				<div class="relative flex-1">
					<Search
						class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
					/>
					<input
						type="search"
						class="input-base py-2 pl-10"
						placeholder="Buscar por nombre o código (tolera errores de escritura)…"
						aria-label="Buscar producto en inventario"
						bind:value={busqueda}
					/>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<select
						class="input-base w-auto py-2 text-xs font-bold"
						bind:value={sucursalFiltro}
						aria-label="Filtrar por sede"
					>
						<option value="todas">Todas las sedes</option>
						{#each pos.sesion?.sucursales ?? [] as sucursal}
							<option value={sucursal.id}>{sucursal.nombre}</option>
						{/each}
					</select>

					<select
						class="input-base w-auto py-2 text-xs font-bold"
						bind:value={modoFiltro}
						aria-label="Filtrar por tipo de precio"
					>
						<option value="todos">Precio: Todos</option>
						<option value="USD">Anclados a REF (BCV / Ref.)</option>
						<option value="BS">Precio Fijo Bs</option>
					</select>

					<button
						type="button"
						class="transicion-ui pulso-tactil inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs {soloBajo
							? 'border-amber-400 bg-amber-100 font-extrabold text-amber-900'
							: 'border-slate-200 bg-white font-bold text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900'}"
						onclick={() => (soloBajo = !soloBajo)}
						aria-pressed={soloBajo}
					>
						<AlertTriangle class="h-3.5 w-3.5" />
						Solo stock bajo
					</button>
				</div>
			</div>
		</div>

		<div class="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-auto bg-[#f9fafb] p-4">
			{#if resultado.corrigio}
				<p class="text-brand-dark flex items-center gap-1.5 px-1 text-[10px] font-bold">
					<Package class="h-3 w-3" />
					Mostrando coincidencias aproximadas para «{busqueda}»
				</p>
			{/if}

			<TablaInventario
				productos={productos}
				{sucursalFiltro}
				esAdmin={esAdmin()}
				alEditar={abrirEdicion}
				alReponer={abrirReponer}
				alFoto={abrirFoto}
				alNuevo={abrirNuevo}
				alLimpiarFiltros={() => {
					busqueda = '';
					sucursalFiltro = 'todas';
					modoFiltro = 'todos';
					soloBajo = false;
				}}
			/>
		</div>
	</div>
</div>

<ModalProducto
	abierto={modalProducto}
	producto={productoEditando}
	alCerrar={() => (modalProducto = false)}
/>

<ModalReponer
	abierto={Boolean(productoReponiendo)}
	producto={productoReponiendo}
	alCerrar={() => (productoReponiendo = null)}
/>
