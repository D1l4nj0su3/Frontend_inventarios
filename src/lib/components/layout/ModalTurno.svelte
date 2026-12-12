<!--
Archivo: lib/components/layout/ModalTurno.svelte
Propósito: Cambiar de usuario validando el PIN y mostrando la sede asignada, alineado a la maqueta.
Importa de: comunes/Modal.svelte, lib/estado/pos.svelte.js y utilidades de formato.
Usado por: routes/+layout.svelte.
-->
<script>
	import Modal from '#lib/components/comunes/Modal.svelte';
	import { cambiarUsuario, pos } from '#lib/estado/pos.svelte.js';
	import { obtenerIniciales } from '#lib/utilidades/formato.js';

	let { abierto = false, alCerrar = () => {} } = $props();

	let seleccionado = $state('');
	let pin = $state('');
	let enviando = $state(false);

	$effect(() => {
		if (abierto) {
			seleccionado = pos.sesion?.usuario?.id ?? '';
			pin = '';
		}
	});

	function descripcionUsuario(usuario) {
		if (usuario.rol === 'admin') return 'Admin · Acceso a ambas sedes';
		const sede =
			pos.sesion?.sucursales?.find((sucursal) => sucursal.id === usuario.sucursal_id)?.nombre ??
			'Sin sede';
		return `Cajero · Fijo en ${sede}`;
	}

	async function entrar(evento) {
		evento.preventDefault();
		if (!seleccionado || enviando) return;
		enviando = true;
		const ok = await cambiarUsuario(seleccionado, pin);
		enviando = false;
		if (ok) alCerrar();
	}
</script>

<Modal
	{abierto}
	titulo="Cambiar Turno (PIN)"
	subtitulo="Las ventas guardadas en este equipo se mantienen seguras."
	ancho="max-w-sm"
	{alCerrar}
>
	<form onsubmit={entrar} class="space-y-4">
		<div class="space-y-2">
			{#each pos.sesion?.usuarios ?? [] as usuario}
				{@const esSeleccionado = seleccionado === usuario.id}
				{@const esActual = pos.sesion?.usuario?.id === usuario.id}
				<button
					type="button"
					class="transicion-ui pulso-tactil flex w-full items-center justify-between rounded-xl border p-3 text-left {esSeleccionado
						? 'border-brand bg-brand-soft'
						: 'border-slate-200 hover:bg-slate-50'}"
					onclick={() => (seleccionado = usuario.id)}
				>
					<div class="flex min-w-0 items-center gap-2.5">
						<div
							class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-800"
						>
							{obtenerIniciales(usuario.nombre)}
						</div>
						<div class="min-w-0">
							<div class="truncate text-xs font-extrabold text-slate-900">{usuario.nombre}</div>
							<div class="truncate text-[10px] font-medium text-slate-500">
								{descripcionUsuario(usuario)}
							</div>
						</div>
					</div>
					{#if esActual}
						<span class="text-brand-dark shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold">
							Actual
						</span>
					{/if}
				</button>
			{/each}
		</div>

		<div class="space-y-1.5">
			<div class="flex items-center justify-between gap-2">
				<label for="turno-pin-input" class="text-xs font-bold text-slate-700">PIN de 4 dígitos</label>
				<span class="text-[10px] font-semibold text-slate-500">Demo: 0000 · 1111 · 2222 · 3333</span>
			</div>
			<input
				id="turno-pin-input"
				type="password"
				inputmode="numeric"
				maxlength="8"
				autocomplete="off"
				class="ring-brand w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center text-base font-extrabold tracking-[0.45em]"
				placeholder="••••"
				bind:value={pin}
				required
			/>
		</div>

		<div class="flex items-center justify-end gap-2">
			<button
				type="button"
				class="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100"
				onclick={alCerrar}
			>
				Cancelar
			</button>
			<button
				type="submit"
				class="btn-brand shadow-brand rounded-xl px-4 py-2 text-xs font-bold"
				disabled={enviando || !seleccionado || pin.length < 4}
			>
				{enviando ? 'Validando…' : 'Ingresar turno'}
			</button>
		</div>
	</form>
</Modal>
