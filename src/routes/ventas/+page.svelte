<!--
Archivo: routes/ventas/+page.svelte
Propósito: Historial de ventas con filtros, trazabilidad, ticket y anulación con retorno de stock.
Importa de: componentes de caja, db/operaciones.js, estado del POS y utilidades.
Usado por: navegación principal del POS.
-->
<script>
	import { ReceiptText, RotateCcw, Search } from 'lucide-svelte';
	import Modal from '#lib/components/comunes/Modal.svelte';
	import ModalTicket from '#lib/components/caja/ModalTicket.svelte';
	import { anularVenta } from '#lib/db/operaciones.js';
	import { esAdmin, notificar, pos, recargarTodo } from '#lib/estado/pos.svelte.js';
	import {
		formatearBs,
		formatearFechaHora,
		formatearUsd
	} from '#lib/utilidades/formato.js';

	let busqueda = $state('');
	let sucursalFiltro = $state('todas');
	let cajeroFiltro = $state('todos');
	let estadoFiltro = $state('todas');
	let syncFiltro = $state('todos');
	let ventaTicket = $state(null);
	let ventaAnular = $state(null);
	let anulando = $state(false);

	let ventas = $derived.by(() => {
		const texto = busqueda.trim().toLowerCase();
		return pos.ventas.filter((venta) => {
			if (!esAdmin() && venta.sucursal_id !== pos.sesion?.sucursal_activa_id) return false;
			if (esAdmin() && sucursalFiltro !== 'todas' && venta.sucursal_id !== sucursalFiltro) {
				return false;
			}
			if (cajeroFiltro !== 'todos' && venta.usuario_id !== cajeroFiltro) return false;
			if (estadoFiltro !== 'todas' && venta.estado !== estadoFiltro) return false;
			if (syncFiltro !== 'todos' && venta.estado_sync !== syncFiltro) return false;
			if (texto) {
				const objetivo =
					`${venta.id} ${venta.cajero_nombre_snapshot} ${venta.cliente_nombre ?? ''} ${venta.dispositivo_etiqueta}`.toLowerCase();
				if (!objetivo.includes(texto)) return false;
			}
			return true;
		});
	});

	function nombreSede(id) {
		return pos.sesion?.sucursales?.find((sucursal) => sucursal.id === id)?.nombre ?? id;
	}

	async function confirmarAnulacion() {
		if (!ventaAnular || anulando) return;
		anulando = true;
		try {
			await anularVenta(ventaAnular.id);
			await recargarTodo();
			notificar('Venta anulada y stock devuelto.', 'success');
			ventaAnular = null;
		} catch (error) {
			notificar(error.message, 'error');
		} finally {
			anulando = false;
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col p-3 sm:p-4">
	<div
		class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
	>
		<div class="shrink-0 border-b border-slate-100 p-4">
			<div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
				<div>
					<h1 class="text-base font-extrabold text-slate-900">Historial de Ventas y Auditoría</h1>
					<p class="text-xs text-slate-500">
						Trazabilidad por cajero, dispositivo emisor, tasa congelada y estado de sincronización.
					</p>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					{#if esAdmin()}
						<select class="input-base w-auto py-2 text-xs font-bold" bind:value={sucursalFiltro} aria-label="Filtrar por sede">
							<option value="todas">Sede: Todas</option>
							{#each pos.sesion?.sucursales ?? [] as sucursal}
								<option value={sucursal.id}>{sucursal.nombre}</option>
							{/each}
						</select>
					{/if}

					<select class="input-base w-auto py-2 text-xs font-bold" bind:value={cajeroFiltro} aria-label="Filtrar por cajero">
						<option value="todos">Cajero: Todos</option>
						{#each pos.sesion?.usuarios ?? [] as usuario}
							<option value={usuario.id}>{usuario.nombre}</option>
						{/each}
					</select>

					<select class="input-base w-auto py-2 text-xs font-bold" bind:value={syncFiltro} aria-label="Filtrar por respaldo">
						<option value="todos">Respaldo: Todas</option>
						<option value="pendiente">Pendientes por subir</option>
						<option value="sincronizado">Ya guardadas</option>
					</select>

					<select class="input-base w-auto py-2 text-xs font-bold" bind:value={estadoFiltro} aria-label="Filtrar por estado">
						<option value="todas">Estado: Todos</option>
						<option value="completada">Completadas</option>
						<option value="anulada">Anuladas</option>
					</select>
				</div>
			</div>

			<div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
				<div class="relative flex-1">
					<Search
						class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
					/>
					<input
						type="search"
						class="input-base py-2 pl-10"
						placeholder="Buscar por número de recibo, cliente, cajero o equipo…"
						aria-label="Buscar en historial de ventas"
						bind:value={busqueda}
					/>
				</div>
				<div class="flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] font-extrabold text-slate-600 sm:self-auto">
					<ReceiptText class="h-3.5 w-3.5" />
					{pos.ventas.filter((venta) => venta.estado_sync === 'pendiente').length} pendiente(s) por subir
				</div>
			</div>
		</div>

		<div class="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[#f9fafb] p-4">
			{#each ventas as venta (venta.id)}
				{@const anulada = venta.estado === 'anulada'}
				{@const pendiente = venta.estado_sync === 'pendiente'}
				{@const incluyeBsFijo = (venta.items ?? []).some(
					(item) => (item.moneda_precio_snapshot ?? item.moneda_precio) === 'BS'
				)}
				<div
					class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center {anulada
						? 'opacity-60'
						: ''}"
				>
					<div class="space-y-1">
						<div class="flex flex-wrap items-center gap-1.5">
							<span
								class="rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase {anulada
									? 'bg-rose-100 text-rose-700'
									: 'bg-emerald-100 text-emerald-800'}"
							>
								{venta.estado}
							</span>
							<span
								class="rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase {pendiente
									? 'bg-amber-100 text-amber-800'
									: 'bg-slate-100 text-slate-600'}"
							>
								{venta.estado_sync}
							</span>
							{#if incluyeBsFijo}
								<span class="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
									Incluye Bs Fijo
								</span>
							{/if}
							<span class="font-mono text-[11px] text-slate-500">#{venta.id.slice(0, 8)}</span>
						</div>
						<div class="text-sm font-extrabold text-slate-900">
							{venta.cajero_nombre_snapshot}
							<span class="text-xs font-normal text-slate-500">
								· Cliente: {venta.cliente_nombre || 'Consumidor Final'}
							</span>
						</div>
						<div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
							<span class="font-bold text-slate-700">{formatearFechaHora(venta.fecha)}</span>
							<span>•</span>
							<span class="font-semibold text-slate-700">{nombreSede(venta.sucursal_id)}</span>
							<span>•</span>
							<span>{venta.dispositivo_etiqueta}</span>
							<span>•</span>
							<span>
								{venta.tasa_cambio_id === 'paralela' ? 'Ref.' : 'BCV'}
								{formatearBs(venta.tasa_aplicada)}
							</span>
							<span>•</span>
							<span>
								{(venta.pagos ?? []).map((pago) => pago.metodo).join(' + ') || 'Sin pagos'}
							</span>
						</div>
					</div>

					<div class="flex shrink-0 items-center justify-between gap-2 sm:flex-col sm:items-end">
						<div class="text-left sm:text-right">
							<div class="text-sm font-extrabold text-slate-900 {anulada ? 'line-through' : ''}">
								{formatearUsd(venta.total_usd)}
							</div>
							<div class="text-[11px] font-semibold text-slate-500">
								{formatearBs(venta.total_bs)}
							</div>
						</div>
						<div class="flex items-center gap-1.5">
							<button
								type="button"
								class="transicion-ui pulso-tactil inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
								onclick={() => (ventaTicket = venta)}
							>
								<ReceiptText class="h-3.5 w-3.5" />
								<span>Ver Recibo</span>
							</button>
							{#if !anulada}
								<button
									type="button"
									class="transicion-ui pulso-tactil min-h-[34px] rounded-xl border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
									onclick={() => (ventaAnular = venta)}
								>
									Anular
								</button>
							{/if}
						</div>
					</div>
				</div>
			{:else}
				<div class="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
					<p class="text-xs font-bold text-slate-700">
						No hay recibos para los filtros seleccionados.
					</p>
					<p class="mt-1 text-xs text-slate-500">
						Limpia los filtros para ver todo el historial o ve a Caja para registrar una venta.
					</p>
					<div class="mt-3 flex flex-wrap items-center justify-center gap-2">
						<button
							type="button"
							class="transicion-ui pulso-tactil rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
							onclick={() => {
								busqueda = '';
								sucursalFiltro = 'todas';
								cajeroFiltro = 'todos';
								estadoFiltro = 'todas';
								syncFiltro = 'todos';
							}}
						>
							Limpiar filtros
						</button>
						<a
							href="/"
							class="btn-brand inline-flex items-center rounded-xl px-3.5 py-2 text-xs font-bold"
						>
							Ir a Caja
						</a>
					</div>
				</div>
			{/each}
		</div>
	</div>
</div>

<ModalTicket
	abierto={Boolean(ventaTicket)}
	venta={ventaTicket}
	alCerrar={() => (ventaTicket = null)}
/>

<Modal
	abierto={Boolean(ventaAnular)}
	titulo="¿Anular esta venta?"
	ancho="max-w-sm"
	alCerrar={() => (ventaAnular = null)}
>
	{#if ventaAnular}
		<div class="space-y-4 text-xs">
			<div class="flex items-start gap-3">
				<div
					class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600"
				>
					<RotateCcw class="h-5 w-5" />
				</div>
				<p class="leading-relaxed text-slate-500">
					La factura <strong class="font-mono text-slate-700">#{ventaAnular.id.slice(0, 8)}</strong>
					({formatearUsd(ventaAnular.total_usd)} · {nombreSede(ventaAnular.sucursal_id)}) pasará a estado
					<strong>ANULADA</strong>, se devolverá el stock a la sucursal y se recalcularán los gráficos y
					KPIs al instante.
				</p>
			</div>
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100"
					onclick={() => (ventaAnular = null)}
				>
					Cancelar
				</button>
				<button
					type="button"
					class="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
					onclick={confirmarAnulacion}
					disabled={anulando}
				>
					{anulando ? 'Anulando…' : 'Sí, anular venta'}
				</button>
			</div>
		</div>
	{/if}
</Modal>
