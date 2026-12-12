<!--
Archivo: lib/components/layout/BarraSuperior.svelte
Propósito: Cabecera compacta con menú, sede, tasas editables, estado de conexión, ayuda rápida y carrito móvil.
Importa de: lucide-svelte, lib/estado/pos.svelte.js, lib/estado/ui.svelte.js y utilidades de formato.
Usado por: routes/+layout.svelte.
-->
<script>
	import { page } from '$app/state';
	import {
		HelpCircle,
		LockKeyhole,
		Menu,
		Pencil,
		RefreshCw,
		ShoppingBag,
		Store
	} from 'lucide-svelte';
	import {
		cambiarSucursal,
		esAdmin,
		pos,
		sincronizarCola,
		sincronizarTasasExternas
	} from '#lib/estado/pos.svelte.js';
	import { ui } from '#lib/estado/ui.svelte.js';
	import { formatearBs } from '#lib/utilidades/formato.js';

	let pendientes = $derived(
		pos.ventas.filter((venta) => venta.estado_sync === 'pendiente').length
	);
	let offline = $derived(Boolean(pos.sesion?.modo_offline_simulado));
	let enCaja = $derived(page.url.pathname === '/');

	function abrirTasas() {
		if (esAdmin()) ui.modalTasas = true;
	}
</script>

<header class="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 bg-white px-3 py-2 sm:px-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div class="flex items-center gap-2">
			<button
				type="button"
				class="transicion-ui pulso-tactil inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-slate-300 hover:bg-slate-50"
				onclick={() => (ui.menuAbierto = !ui.menuAbierto)}
				aria-label="Abrir navegación"
				title="Abrir menú de módulos"
			>
				<Menu class="h-4 w-4 text-slate-600" />
				<span class="hidden sm:inline">Menú</span>
			</button>

			<div
				class="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50 px-2.5 py-1"
			>
				<Store class="text-brand h-4 w-4 shrink-0" />
				<select
					class="rounded-md bg-transparent pr-1 text-xs font-bold text-slate-800 disabled:opacity-70"
					value={pos.sesion?.sucursal_activa_id ?? ''}
					disabled={!esAdmin()}
					onchange={(evento) => cambiarSucursal(evento.currentTarget.value)}
					aria-label="Sucursal activa"
				>
					{#each pos.sesion?.sucursales ?? [] as sucursal}
						<option value={sucursal.id}>{sucursal.nombre}</option>
					{/each}
				</select>
				{#if !esAdmin()}
					<span
						class="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
						title="Sede bloqueada por rol de cajero"
					>
						<LockKeyhole class="h-3 w-3" />
						<span class="hidden sm:inline">Fija</span>
					</span>
				{/if}
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			<button
				type="button"
				class="group transicion-ui pulso-tactil flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs hover:border-slate-300 hover:bg-slate-50 disabled:opacity-70"
				onclick={abrirTasas}
				disabled={!esAdmin()}
				title="Tasa oficial {pos.sesion?.tasas?.global?.fuente ?? 'BCV'} · clic para editar"
			>
				<span class="bg-brand h-2 w-2 rounded-full"></span>
				<span class="font-semibold text-slate-600">BCV:</span>
				<span class="font-extrabold text-slate-900">
					{formatearBs(pos.sesion?.tasas?.global?.valor ?? 0)}
				</span>
				{#if esAdmin()}
					<Pencil class="h-3 w-3 text-slate-500 group-hover:text-slate-800" />
				{/if}
			</button>

			<button
				type="button"
				class="group transicion-ui pulso-tactil flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs hover:border-slate-300 hover:bg-slate-50 disabled:opacity-70"
				onclick={abrirTasas}
				disabled={!esAdmin()}
				title="Tasa de referencia ({pos.sesion?.tasas?.paralela?.fuente ?? 'Ref. Binance P2P'}) · clic para editar"
			>
				<span class="h-2 w-2 rounded-full bg-amber-600"></span>
				<span class="font-semibold text-slate-600">Ref.:</span>
				<span class="font-extrabold text-slate-900">
					{formatearBs(pos.sesion?.tasas?.paralela?.valor ?? 0)}
				</span>
				{#if esAdmin()}
					<Pencil class="h-3 w-3 text-slate-500 group-hover:text-slate-800" />
				{/if}
			</button>

			<button
				type="button"
				class="transicion-ui pulso-tactil inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
				onclick={() => sincronizarTasasExternas({ forzar: true })}
				disabled={pos.actualizandoTasas || offline}
				title="Actualizar tasas BCV y Ref. automáticamente"
				aria-label="Actualizar tasas BCV y Ref."
			>
				<RefreshCw class="h-3.5 w-3.5 {pos.actualizandoTasas ? 'animate-spin text-brand' : ''}" />
			</button>
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			<div
				class="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold {offline
					? 'border-rose-200 bg-rose-50 text-rose-800'
					: 'border-emerald-200 bg-emerald-50 text-emerald-800'}"
				title={offline
					? 'Trabajando sin conexión. Las ventas se guardan en este equipo.'
					: 'Conectado correctamente.'}
			>
				<span class="h-2 w-2 rounded-full {offline ? 'bg-rose-600' : 'bg-emerald-600'}"></span>
				<span class="hidden sm:inline">{offline ? 'Sin internet' : 'En línea'}</span>
				<span class="sm:hidden">{offline ? 'Offline' : 'Online'}</span>
			</div>

			{#if pendientes > 0}
				<button
					type="button"
					class="btn-brand shadow-brand inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold"
					onclick={sincronizarCola}
					title="Subir {pendientes} venta(s) guardada(s) sin internet"
				>
					<RefreshCw class="h-3.5 w-3.5" />
					<span>Subir ({pendientes})</span>
				</button>
			{/if}

			<button
				type="button"
				class="transicion-ui pulso-tactil inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-slate-300 hover:bg-slate-50"
				onclick={() => (ui.guiaAbierta = true)}
				title="Ver guía rápida paso a paso"
				aria-label="Abrir guía rápida de ayuda"
			>
				<HelpCircle class="text-brand h-4 w-4" />
				<span class="hidden md:inline">Ayuda</span>
			</button>

			{#if enCaja}
				<button
					type="button"
					class="btn-brand shadow-brand inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold lg:hidden"
					onclick={() => (ui.carritoAbierto = true)}
					aria-label="Abrir carrito"
				>
					<ShoppingBag class="h-3.5 w-3.5" />
					<span>{pos.carrito.length}</span>
				</button>
			{/if}
		</div>
	</div>
</header>
