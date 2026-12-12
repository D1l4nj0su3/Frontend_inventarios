<!--
Archivo: routes/+layout.svelte
Propósito: Shell del POS y enrutamiento Mini-SaaS (login, registro, onboarding, superadmin y caja local).
Importa de: $app/navigation, $app/state, componentes de layout, estado POS/SaaS/UI, pestanaUnica.js y animaciones.
Usado por: todas las rutas del sistema.
-->
<script>
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { fade, slide } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { AlertTriangle, HelpCircle, X } from 'lucide-svelte';
	import favicon from '#lib/assets/favicon.svg';
	import BloqueoPestana from '#lib/components/layout/BloqueoPestana.svelte';
	import BarraLateral from '#lib/components/layout/BarraLateral.svelte';
	import BarraSuperior from '#lib/components/layout/BarraSuperior.svelte';
	import ModalGuiaRapida from '#lib/components/layout/ModalGuiaRapida.svelte';
	import ModalTasas from '#lib/components/layout/ModalTasas.svelte';
	import ModalTurno from '#lib/components/layout/ModalTurno.svelte';
	import { iniciarCandadoPestana } from '#lib/db/pestanaUnica.js';
	import { iniciarPos, pos } from '#lib/estado/pos.svelte.js';
	import {
		cerrarSesionSaas,
		empresaActivaSaas,
		iniciarSaas,
		saas
	} from '#lib/estado/saas.svelte.js';
	import { cerrarPaneles, ui } from '#lib/estado/ui.svelte.js';
	import { transicionToast } from '#lib/utilidades/animaciones.js';
	import './layout.css';

	const CLAVE_BIENVENIDA = 'pos_guia_bienvenida_vista';
	const RUTAS_SAAS = ['/login', '/registro', '/onboarding', '/admin'];

	let { children } = $props();

	let bloqueada = $state(false);
	let mostrarTurno = $state(false);
	let mostrarBienvenida = $state(false);
	let candado = null;

	let rutaActual = $derived(page.url.pathname);
	let esRutaSaas = $derived(RUTAS_SAAS.some((ruta) => rutaActual.startsWith(ruta)));
	let empresaSaas = $derived(empresaActivaSaas());
	let comercioSuspendido = $derived(
		Boolean(
			saas.sesion &&
				saas.sesion.rol !== 'superadmin' &&
				empresaSaas &&
				(!empresaSaas.activa || empresaSaas.estado_suscripcion === 'suspendida')
		)
	);

	onMount(() => {
		iniciarSaas();
		iniciarPos();
		try {
			mostrarBienvenida = !localStorage.getItem(CLAVE_BIENVENIDA);
		} catch {
			mostrarBienvenida = false;
		}
		candado = iniciarCandadoPestana(
			() => (bloqueada = true),
			() => (bloqueada = false)
		);
		return () => candado?.destruir();
	});

	$effect(() => {
		if (!saas.listo) return;
		const ruta = rutaActual;

		if (!saas.sesion) {
			if (ruta === '/admin') {
				goto('/admin/acceso');
				return;
			}
			if (ruta !== '/login' && ruta !== '/registro' && ruta !== '/admin/acceso') {
				goto('/login');
			}
			return;
		}

		if (saas.sesion.rol === 'superadmin') {
			if (ruta !== '/admin') {
				goto('/admin');
			}
			return;
		}

		if (ruta.startsWith('/admin')) {
			goto('/');
			return;
		}

		if (empresaSaas && !empresaSaas.onboarding_completado) {
			if (ruta !== '/onboarding') {
				goto('/onboarding');
			}
			return;
		}

		if (ruta === '/login' || ruta === '/registro' || ruta === '/onboarding') {
			goto('/');
		}
	});

	function cerrarBienvenida() {
		mostrarBienvenida = false;
		try {
			localStorage.setItem(CLAVE_BIENVENIDA, '1');
		} catch {
			// almacenamiento bloqueado
		}
	}

	function abrirGuiaDesdeBienvenida() {
		cerrarBienvenida();
		ui.guiaAbierta = true;
	}

	async function reintentar() {
		pos.cargando = true;
		await iniciarPos();
	}

	function alTeclear(evento) {
		if (evento.key === 'Escape') cerrarPaneles();
	}

	const estilosAviso = {
		success: 'bg-emerald-800 text-white',
		error: 'bg-rose-700 text-white',
		warning: 'bg-amber-800 text-white',
		info: 'bg-slate-900 text-white'
	};
</script>

<svelte:head>
	<title>{pos.sesion?.empresa?.nombre ?? 'POS Multisede'} · POS Multisede</title>
	<meta
		name="description"
		content="Punto de venta e inventario multisede con cobro en bolívares y referencia."
	/>
	<link rel="icon" href={favicon} />
</svelte:head>

<svelte:window onkeydown={alTeclear} />

{#if !saas.listo}
	<div class="flex min-h-dvh items-center justify-center bg-slate-50">
		<p class="text-xs font-bold text-slate-600">Cargando plataforma…</p>
	</div>
{:else if esRutaSaas}
	{#key rutaActual}
		<div in:fade={{ duration: 160, easing: cubicOut }}>
			{@render children()}
		</div>
	{/key}
{:else if comercioSuspendido}
	<div class="flex min-h-dvh items-center justify-center bg-[#f6f7f9] p-6">
		<div class="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-7 text-center shadow-lg">
			<div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
				<AlertTriangle class="h-6 w-6" />
			</div>
			<h1 class="mt-4 text-base font-extrabold text-slate-900">Acceso pausado temporalmente</h1>
			<p class="mt-2 text-xs leading-relaxed font-medium text-slate-600">
				La suscripción de <strong>{empresaSaas?.nombre}</strong> se encuentra suspendida por
				mensualidad. Tus productos y ventas guardadas en este equipo siguen intactos.
			</p>
			<button
				type="button"
				class="btn-brand shadow-brand mt-5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
				onclick={() => {
					cerrarSesionSaas();
					goto('/login');
				}}
			>
				Volver a iniciar sesión
			</button>
		</div>
	</div>
{:else if bloqueada}
	<BloqueoPestana alTomarControl={() => candado?.tomarControl()} />
{:else if pos.cargando}
	<div class="flex min-h-dvh items-center justify-center bg-slate-50">
		<div class="text-center">
			<div
				class="bg-brand shadow-brand mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
			>
				<svg class="h-7 w-7 text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
					<circle cx="7" cy="7" r="2.2" />
					<circle cx="12" cy="5" r="2.2" />
					<circle cx="17" cy="7" r="2.2" />
					<path d="M12 11c-3 0-5.5 2.2-5.5 4.8 0 1.7 1.3 2.7 2.8 2.7 1 0 1.8-.5 2.7-.5s1.7.5 2.7.5c1.5 0 2.8-1 2.8-2.7C17.5 13.2 15 11 12 11Z" />
				</svg>
			</div>
			<p class="mt-4 text-sm font-extrabold text-slate-800">Preparando la caja local…</p>
			<p class="mt-1 text-xs font-medium text-slate-500">Cargando productos y ventas guardadas</p>
		</div>
	</div>
{:else if pos.error}
	<div class="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
		<div class="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-7 text-center shadow-lg">
			<h1 class="text-base font-extrabold text-slate-900">No se pudo iniciar el POS</h1>
			<p class="mt-2 text-sm font-medium text-slate-600">{pos.error}</p>
			<button
				type="button"
				class="btn-brand mt-5 rounded-xl px-4 py-2 text-xs font-extrabold"
				onclick={reintentar}
			>
				Reintentar
			</button>
		</div>
	</div>
{:else}
	<div class="flex min-h-dvh flex-col lg:h-dvh lg:flex-row lg:overflow-hidden">
		{#if ui.menuAbierto || ui.carritoAbierto}
			<button
				type="button"
				transition:fade={{ duration: 220, easing: cubicOut }}
				class="fixed inset-0 z-40 bg-slate-900/45 {ui.menuAbierto ? '' : 'lg:hidden'}"
				onclick={cerrarPaneles}
				aria-label="Cerrar panel"
			></button>
		{/if}

		<BarraLateral alAbrirTurno={() => (mostrarTurno = true)} />

		<div class="flex min-w-0 flex-1 flex-col lg:h-dvh lg:overflow-hidden">
			<BarraSuperior />
			{#if mostrarBienvenida}
				<div
					transition:slide={{ duration: 220, easing: cubicOut }}
					class="border-brand-soft bg-brand-soft text-brand-dark flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs sm:px-4"
				>
					<div class="flex items-center gap-2 font-semibold">
						<HelpCircle class="h-4 w-4 shrink-0" />
						<span>¿Primera vez usando el sistema? Aprende lo esencial en 30 segundos.</span>
					</div>
					<div class="flex items-center gap-1.5">
						<button
							type="button"
							class="btn-brand rounded-lg px-3 py-1 text-[11px] font-bold"
							onclick={abrirGuiaDesdeBienvenida}
						>
							Ver guía rápida
						</button>
						<button
							type="button"
							class="transicion-ui flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-white/70 hover:text-slate-900"
							onclick={cerrarBienvenida}
							aria-label="Ocultar aviso de bienvenida"
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</div>
				</div>
			{/if}
			<main class="scroll-thin min-w-0 flex-1 lg:min-h-0 lg:overflow-y-auto">
				{#key rutaActual}
					<div in:fade={{ duration: 180, easing: cubicOut }} class="h-full min-h-0">
						{@render children()}
					</div>
				{/key}
			</main>
		</div>
	</div>

	<ModalTurno abierto={mostrarTurno} alCerrar={() => (mostrarTurno = false)} />
	<ModalTasas />
	<ModalGuiaRapida />
{/if}

<div
	class="safe-bottom pointer-events-none fixed bottom-3 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4"
	aria-live="polite"
>
	{#each pos.toasts as aviso (aviso.id)}
		<div
			animate:flip={{ duration: 220, easing: cubicOut }}
			in:transicionToast={{ duracion: 240, desplazamiento: 14 }}
			out:transicionToast={{ duracion: 180, desplazamiento: 8 }}
			class="pointer-events-auto w-full rounded-xl px-4 py-2.5 text-center text-xs font-bold shadow-xl {estilosAviso[
				aviso.tipo
			] ?? estilosAviso.info}"
		>
			{aviso.mensaje}
		</div>
	{/each}
</div>
