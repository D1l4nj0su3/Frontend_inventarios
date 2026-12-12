<!--
Archivo: lib/components/comunes/Modal.svelte
Propósito: Ventana modal reutilizable con fondo, cierre por clic/tecla Escape y pie opcional.
Importa de: Nada (Svelte 5).
Usado por: ModalTurno, ModalProducto, ModalReponer, Ventas y Ajustes.
-->
<script>
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { transicionModal } from '#lib/utilidades/animaciones.js';

	let {
		abierto = false,
		titulo = '',
		subtitulo = '',
		ancho = 'max-w-lg',
		alCerrar = () => {},
		children,
		pie
	} = $props();

	function alTeclear(evento) {
		if (evento.key === 'Escape' && abierto) alCerrar();
	}

	function alClicFondo(evento) {
		if (evento.target === evento.currentTarget) alCerrar();
	}
</script>

<svelte:window onkeydown={alTeclear} />

{#if abierto}
	<div
		transition:fade={{ duration: 200, easing: cubicOut }}
		class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-4"
		role="presentation"
		onclick={alClicFondo}
	>
		<div
			in:transicionModal={{ duracion: 240, desplazamiento: 12 }}
			out:transicionModal={{ duracion: 170, desplazamiento: 6 }}
			class="flex max-h-[92dvh] w-full {ancho} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
			role="dialog"
			aria-modal="true"
			aria-label={titulo}
		>
			<header class="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
				<div>
					<h2 class="text-base font-extrabold text-slate-900">{titulo}</h2>
					{#if subtitulo}
						<p class="mt-0.5 text-xs font-medium text-slate-600">{subtitulo}</p>
					{/if}
				</div>
				<button
					type="button"
					class="transicion-ui pulso-tactil flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800"
					onclick={alCerrar}
					aria-label="Cerrar"
				>
					<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M18 6 6 18M6 6l12 12" />
					</svg>
				</button>
			</header>

			<div class="scroll-thin flex-1 overflow-y-auto px-5 py-4">
				{@render children()}
			</div>

			{#if pie}
				<footer class="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
					{@render pie()}
				</footer>
			{/if}
		</div>
	</div>
{/if}
