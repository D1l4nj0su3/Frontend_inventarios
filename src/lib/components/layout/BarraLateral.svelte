<!--
Archivo: lib/components/layout/BarraLateral.svelte
Propósito: Navegación lateral desplegable con marca, módulos, guía rápida y tarjeta de turno.
Importa de: lucide-svelte, $app/state, lib/estado/pos.svelte.js, lib/estado/ui.svelte.js y utilidades.
Usado por: routes/+layout.svelte.
-->
<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		BarChart3,
		Boxes,
		HelpCircle,
		KeyRound,
		LogOut,
		PawPrint,
		ReceiptText,
		Settings2,
		ShoppingCart,
		X
	} from 'lucide-svelte';
	import { esAdmin, pos, sucursalActiva } from '#lib/estado/pos.svelte.js';
	import {
		cerrarSesionSaas,
		diasHastaVencimiento,
		empresaActivaSaas
	} from '#lib/estado/saas.svelte.js';
	import { ui } from '#lib/estado/ui.svelte.js';
	import { obtenerIniciales } from '#lib/utilidades/formato.js';

	let { alAbrirTurno = () => {} } = $props();

	let empresaSaas = $derived(empresaActivaSaas());
	let diasRestantes = $derived(
		empresaSaas?.fecha_vencimiento ? diasHastaVencimiento(empresaSaas.fecha_vencimiento) : null
	);

	const enlaces = [
		{ href: '/', etiqueta: 'Caja (POS)', icono: ShoppingCart },
		{ href: '/analitica', etiqueta: 'Analítica y Ganancias', icono: BarChart3 },
		{ href: '/inventario', etiqueta: 'Inventario', icono: Boxes, badge: 'stock' },
		{ href: '/ventas', etiqueta: 'Historial de Ventas', icono: ReceiptText, badge: 'ventas' },
		{ href: '/ajustes', etiqueta: 'Ajustes', icono: Settings2 }
	];

	let stockBajo = $derived.by(() => {
		let total = 0;
		for (const producto of pos.catalogo) {
			if (producto.tipo_producto === 'servicio') continue;
			const bajo = Object.values(producto.inventario ?? {}).some(
				(registro) => Number(registro.stock) <= Number(registro.stock_minimo)
			);
			if (bajo) total++;
		}
		return total;
	});

	function activo(href) {
		const ruta = page.url.pathname;
		return href === '/' ? ruta === '/' : ruta.startsWith(href);
	}

	function abrirTurno() {
		ui.menuAbierto = false;
		alAbrirTurno();
	}

	function abrirGuia() {
		ui.menuAbierto = false;
		ui.guiaAbierta = true;
	}

	async function cerrarSesion() {
		ui.menuAbierto = false;
		ui.carritoAbierto = false;
		cerrarSesionSaas();
		await goto('/login');
	}
</script>

<aside
	class="transicion-cajon fixed inset-y-0 left-0 z-50 flex w-[256px] shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white shadow-2xl {ui.menuAbierto
		? 'translate-x-0'
		: '-translate-x-full shadow-none'}"
	aria-label="Menú lateral"
>
	<div class="scroll-thin flex flex-col gap-5 overflow-y-auto p-4">
		<div class="flex items-center justify-between gap-2">
			<div class="flex min-w-0 items-center gap-2.5">
				{#if pos.sesion?.empresa?.logo_url}
					<img
						src={pos.sesion.empresa.logo_url}
						alt="Logo de la empresa"
						class="h-10 w-10 shrink-0 rounded-2xl object-cover"
					/>
				{:else}
					<div
						class="bg-brand shadow-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white"
					>
						<PawPrint class="h-5 w-5" />
					</div>
				{/if}
				<div class="min-w-0 leading-tight">
					<h1 class="truncate text-sm font-extrabold tracking-tight text-slate-900">
						{pos.sesion?.empresa?.nombre ?? 'Mascotas & Cía'}
					</h1>
					<p class="truncate text-[11px] font-medium text-slate-500">POS Multisede</p>
				</div>
			</div>
			<button
				type="button"
				class="transicion-ui pulso-tactil flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800"
				onclick={() => (ui.menuAbierto = false)}
				aria-label="Cerrar menú"
			>
				<X class="h-4 w-4" />
			</button>
		</div>

		<nav class="space-y-1" aria-label="Navegación principal">
			<div class="px-2.5 pb-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
				Módulos
			</div>
			{#each enlaces as enlace}
				{@const Icono = enlace.icono}
				<a
					href={enlace.href}
					class="transicion-ui pulso-tactil flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-xs {activo(
						enlace.href
					)
						? 'bg-brand shadow-brand font-bold text-white'
						: 'font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900'}"
					aria-current={activo(enlace.href) ? 'page' : undefined}
					onclick={() => {
						ui.menuAbierto = false;
						ui.carritoAbierto = false;
					}}
				>
					<span class="flex items-center gap-2.5">
						<Icono class="h-4 w-4 shrink-0" />
						<span>{enlace.etiqueta}</span>
					</span>
					{#if enlace.badge === 'stock' && stockBajo > 0}
						<span class="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
							{stockBajo}
						</span>
					{:else if enlace.badge === 'ventas'}
						<span
							class="rounded-md px-1.5 py-0.5 text-[10px] font-bold {activo(enlace.href)
								? 'bg-white/20 text-white'
								: 'bg-slate-100 text-slate-700'}"
						>
							{pos.ventas.length}
						</span>
					{/if}
				</a>
			{/each}
		</nav>

		<button
			type="button"
			class="bg-brand-soft border-brand-soft text-brand-dark transicion-ui pulso-tactil flex w-full items-start gap-2.5 rounded-2xl border p-3 text-left text-[11px] hover:opacity-95"
			onclick={abrirGuia}
		>
			<HelpCircle class="mt-0.5 h-4 w-4 shrink-0" />
			<div>
				<div class="font-extrabold">Guía rápida de uso</div>
				<p class="mt-0.5 leading-relaxed opacity-90">
					Aprende en 3 pasos cómo cobrar, ajustar tasas y revisar ganancias.
				</p>
			</div>
		</button>
	</div>

	<div class="safe-bottom border-t border-slate-100 bg-slate-50/70 p-3.5">
		<div class="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
			<div class="flex items-center gap-2.5">
				<div
					class="bg-brand-soft text-brand-dark border-brand-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold"
				>
					{obtenerIniciales(pos.sesion?.usuario?.nombre ?? '')}
				</div>
				<div class="min-w-0 leading-tight">
					<div class="truncate text-xs font-bold text-slate-900">
						{pos.sesion?.usuario?.nombre ?? 'Sin usuario'}
					</div>
					<div class="truncate text-[11px] font-semibold text-slate-600">
						{esAdmin() ? 'Admin · Ambas sedes' : `Cajero · ${sucursalActiva()?.nombre ?? 'Sin sede'}`}
					</div>
				</div>
			</div>
			<button
				type="button"
				class="transicion-ui pulso-tactil flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200/80"
				onclick={abrirTurno}
			>
				<KeyRound class="text-brand h-3.5 w-3.5" />
				<span>Cambiar turno (PIN)</span>
			</button>
			<div class="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
				{#if empresaSaas}
					<span class="truncate text-[10px] font-bold text-slate-600">
						{empresaSaas.plan === 'trial' ? 'Prueba' : 'Plan'} ·
						{diasRestantes !== null && diasRestantes >= 0
							? `${diasRestantes}d`
							: 'Por renovar'}
					</span>
				{/if}
				<button
					type="button"
					class="transicion-ui pulso-tactil inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
					onclick={cerrarSesion}
				>
					<LogOut class="h-3.5 w-3.5" />
					<span>Salir</span>
				</button>
			</div>
		</div>
	</div>
</aside>
