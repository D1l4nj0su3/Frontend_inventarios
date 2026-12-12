<!--
Archivo: routes/ajustes/+page.svelte
Propósito: Configuración de tasas, marca blanca, dispositivo, conectividad, reportes y datos.
Importa de: componentes comunes, estado del POS, db/dispositivo.js y utilidades de marca.
Usado por: navegación principal del POS.
-->
<script>
	import { onMount } from 'svelte';
	import {
		Database,
		ImagePlus,
		Mail,
		Monitor,
		Paintbrush,
		RefreshCw,
		RotateCcw,
		Save,
		Trash2,
		Wifi,
		WifiOff
	} from 'lucide-svelte';
	import Modal from '#lib/components/comunes/Modal.svelte';
	import { obtenerIdentidadDispositivo, renombrarDispositivo } from '#lib/db/dispositivo.js';
	import {
		alternarOffline,
		borrarTodoLocal,
		esAdmin,
		guardarCorreoReportes,
		guardarMarca,
		guardarTasasDelDia,
		limpiarAntiguas,
		notificar,
		pos,
		reiniciarDemo,
		sincronizarCola,
		sincronizarTasasExternas
	} from '#lib/estado/pos.svelte.js';
	import { comprimirImagenLocal } from '#lib/utilidades/imagenes.js';
	import { TEMAS_MARCA } from '#lib/utilidades/marca.js';

	let bcv = $state('');
	let paralela = $state('');
	let colorSeleccionado = $state('#047857');
	let logoUrl = $state('');
	let correo = $state('');
	let etiquetaDispositivo = $state('');
	let confirmacion = $state(null);
	let inputLogo = $state(null);

	$effect(() => {
		bcv = pos.sesion?.tasas?.global?.valor ?? '';
		paralela = pos.sesion?.tasas?.paralela?.valor ?? '';
		const colorGuardado = pos.sesion?.empresa?.color_primario ?? '#047857';
		colorSeleccionado =
			colorGuardado === '#059669'
				? '#047857'
				: colorGuardado === '#f97316'
					? '#c2410c'
					: colorGuardado;
		logoUrl = pos.sesion?.empresa?.logo_url ?? '';
		correo = pos.sesion?.empresa?.email_reportes ?? '';
	});

	onMount(() => {
		etiquetaDispositivo = obtenerIdentidadDispositivo()?.etiqueta ?? '';
	});

	let pendientes = $derived(
		pos.ventas.filter((venta) => venta.estado_sync === 'pendiente').length
	);
	let offline = $derived(Boolean(pos.sesion?.modo_offline_simulado));

	async function guardarTasas() {
		const ok = await guardarTasasDelDia(bcv, paralela);
		if (!ok) {
			bcv = pos.sesion?.tasas?.global?.valor ?? '';
			paralela = pos.sesion?.tasas?.paralela?.valor ?? '';
		}
	}

	async function subirLogo(evento) {
		const archivo = evento.currentTarget.files?.[0];
		evento.currentTarget.value = '';
		if (!archivo) return;
		try {
			logoUrl = await comprimirImagenLocal(archivo, 240, 0.8);
		} catch (error) {
			notificar(error.message, 'error');
		}
	}

	async function guardarLogo() {
		await guardarMarca({ color_primario: colorSeleccionado, logo_url: logoUrl || null });
	}

	function guardarEtiqueta() {
		const identidad = renombrarDispositivo(etiquetaDispositivo);
		if (identidad) {
			etiquetaDispositivo = identidad.etiqueta;
			notificar('Nombre del dispositivo actualizado.', 'success');
		}
	}

	function confirmar({ titulo, mensaje, etiqueta, accion }) {
		confirmacion = { titulo, mensaje, etiqueta, accion };
	}

	async function ejecutarConfirmacion() {
		if (!confirmacion) return;
		const accion = confirmacion.accion;
		confirmacion = null;
		await accion();
	}
</script>

<div class="mx-auto max-w-4xl space-y-4 p-3 lg:p-5">
	<div>
		<h1 class="text-lg font-extrabold text-slate-900">Ajustes</h1>
		<p class="text-xs font-medium text-slate-500">
			Configuración local del POS · {pos.sesion?.usuario?.nombre} ({pos.sesion?.usuario?.rol})
		</p>
	</div>

	<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex items-center gap-2">
				<div class="bg-brand-soft text-brand-dark flex h-8 w-8 items-center justify-center rounded-lg">
					<RefreshCw class="h-4 w-4" />
				</div>
				<div>
					<h2 class="text-sm font-extrabold text-slate-900">Tasas de cambio (BCV y Ref.)</h2>
					<p class="text-[11px] font-semibold text-slate-500">
						{pos.sesion?.tasas?.global?.fuente ?? 'BCV'} ·
						{pos.sesion?.tasas?.paralela?.fuente ?? 'Ref. (Binance P2P)'}
					</p>
				</div>
			</div>
			<button
				type="button"
				class="border-brand-soft bg-brand-soft text-brand-dark transicion-ui pulso-tactil inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold hover:opacity-90 disabled:opacity-50"
				onclick={() => sincronizarTasasExternas({ forzar: true })}
				disabled={pos.actualizandoTasas || offline}
			>
				<RefreshCw class="h-3.5 w-3.5 {pos.actualizandoTasas ? 'animate-spin' : ''}" />
				<span>{pos.actualizandoTasas ? 'Consultando…' : 'Actualizar automático'}</span>
			</button>
		</div>

		<div class="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
			<label class="block">
				<span class="mb-1 block text-[10px] font-extrabold text-slate-500">BCV (Bs / REF)</span>
				<input
					type="number"
					min="0.01"
					step="0.01"
					class="input-base"
					bind:value={bcv}
					disabled={!esAdmin()}
				/>
			</label>
			<label class="block">
				<span class="mb-1 block text-[10px] font-extrabold text-slate-500">
					Tasa Ref. (Bs / REF · Binance P2P)
				</span>
				<input
					type="number"
					min="0.01"
					step="0.01"
					class="input-base"
					bind:value={paralela}
					disabled={!esAdmin()}
				/>
			</label>
			{#if esAdmin()}
				<button
					type="button"
					class="btn-brand mt-4 inline-flex h-[38px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold"
					onclick={guardarTasas}
				>
					<Save class="h-4 w-4" />
					Guardar
				</button>
			{/if}
		</div>
	</section>

	<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
		<div class="flex items-center gap-2">
			<div class="bg-brand-soft text-brand-dark flex h-8 w-8 items-center justify-center rounded-lg">
				<Paintbrush class="h-4 w-4" />
			</div>
			<div>
				<h2 class="text-sm font-extrabold text-slate-900">Identidad del negocio</h2>
				<p class="text-[11px] font-semibold text-slate-500">
					Color principal y logo de tu tienda
				</p>
			</div>
		</div>

		<div class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
			<div>
				<p class="mb-1.5 text-[11px] font-extrabold text-slate-600">Color principal</p>
				<div class="flex flex-wrap gap-2">
					{#each TEMAS_MARCA as tema}
						<button
							type="button"
							class="transicion-ui pulso-tactil flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold {colorSeleccionado ===
							tema.color
								? 'border-slate-800 bg-slate-50 text-slate-900'
								: 'border-slate-200 text-slate-600 hover:border-slate-300'}"
							onclick={() => (colorSeleccionado = tema.color)}
							disabled={!esAdmin()}
						>
							<span class="h-3.5 w-3.5 rounded-full" style="background-color: {tema.color}"></span>
							{tema.nombre}
						</button>
					{/each}
				</div>

				<details class="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
					<summary class="text-[11px] font-bold text-slate-600">
						Opciones avanzadas de logo (enlace web)
					</summary>
					<label class="mt-2 block">
						<span class="mb-1 block text-[10px] font-extrabold text-slate-600">Enlace de imagen del logo (opcional)</span>
						<input
							type="text"
							class="input-base"
							bind:value={logoUrl}
							placeholder="https://ejemplo.com/logo.png"
							disabled={!esAdmin()}
						/>
					</label>
				</details>
			</div>

			<div class="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
				{#if logoUrl}
					<img src={logoUrl} alt="Logo de la empresa" class="h-16 w-16 rounded-xl object-cover" />
				{:else}
					<div class="flex h-16 w-16 items-center justify-center rounded-xl bg-white text-slate-300">
						<ImagePlus class="h-6 w-6" />
					</div>
				{/if}
				{#if esAdmin()}
					<input
						bind:this={inputLogo}
						type="file"
						accept="image/*"
						class="hidden"
						aria-hidden="true"
						tabindex="-1"
						onchange={subirLogo}
					/>
					<button
						type="button"
						class="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-600 hover:bg-slate-50"
						onclick={() => inputLogo?.click()}
					>
						Subir logo
					</button>
				{/if}
			</div>
		</div>

		{#if esAdmin()}
			<button
				type="button"
				class="btn-brand mt-3 inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold"
				onclick={guardarLogo}
			>
				<Save class="h-4 w-4" />
				Guardar marca
			</button>
		{/if}
	</section>

	<div class="grid gap-4 sm:grid-cols-2">
		<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
			<div class="flex items-center gap-2">
				<div class="bg-brand-soft text-brand-dark flex h-8 w-8 items-center justify-center rounded-lg">
					<Monitor class="h-4 w-4" />
				</div>
				<h2 class="text-sm font-extrabold text-slate-900">Nombre de esta caja</h2>
			</div>
			<label class="mt-3 block">
				<span class="mb-1 block text-[11px] font-extrabold text-slate-600">Cómo aparece en los recibos</span>
				<input class="input-base" bind:value={etiquetaDispositivo} placeholder="Caja Centro" />
			</label>
			<button
				type="button"
				class="transicion-ui pulso-tactil mt-2 inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-50"
				onclick={guardarEtiqueta}
			>
				<Save class="h-3.5 w-3.5" />
				Guardar nombre
			</button>
		</section>

		<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
			<div class="flex items-center gap-2">
				<div class="bg-brand-soft text-brand-dark flex h-8 w-8 items-center justify-center rounded-lg">
					{#if offline}
						<WifiOff class="h-4 w-4" />
					{:else}
						<Wifi class="h-4 w-4" />
					{/if}
				</div>
				<h2 class="text-sm font-extrabold text-slate-900">Conexión y prueba sin internet</h2>
			</div>
			<p class="mt-2 text-xs font-medium text-slate-600">
				{offline
					? 'Modo sin internet activo: las ventas se guardan en este equipo hasta reconectar.'
					: 'Conectado: las ventas se respaldan al instante.'}
			</p>
			<div class="mt-2.5 flex flex-wrap gap-2">
				<button
					type="button"
					class="transicion-ui pulso-tactil min-h-[36px] rounded-xl border px-3 py-1.5 text-[11px] font-extrabold {offline
						? 'border-amber-300 bg-amber-50 text-amber-900'
						: 'border-emerald-300 bg-emerald-50 text-emerald-800'}"
					onclick={alternarOffline}
				>
					{offline ? 'Volver a En línea' : 'Simular corte de internet'}
				</button>
				<button
					type="button"
					class="transicion-ui pulso-tactil inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-50"
					onclick={sincronizarCola}
				>
					<RefreshCw class="h-3.5 w-3.5" />
					Subir pendientes ({pendientes})
				</button>
			</div>
		</section>
	</div>

	{#if esAdmin()}
		<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
			<div class="flex items-center gap-2">
				<div class="bg-brand-soft text-brand-dark flex h-8 w-8 items-center justify-center rounded-lg">
					<Mail class="h-4 w-4" />
				</div>
				<div>
					<h2 class="text-sm font-extrabold text-slate-900">Correo para reportes mensuales</h2>
					<p class="text-[11px] font-semibold text-slate-500">
						A dónde se enviará el resumen en archivo Excel (CSV)
					</p>
				</div>
			</div>
			<div class="mt-3 flex flex-wrap gap-2">
				<input
					type="email"
					class="input-base max-w-sm flex-1"
					bind:value={correo}
					aria-label="Correo electrónico para reportes"
					placeholder="reportes@empresa.com"
				/>
				<button
					type="button"
					class="btn-brand inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold"
					onclick={() => guardarCorreoReportes(correo)}
				>
					<Save class="h-4 w-4" />
					Guardar
				</button>
			</div>
		</section>

		<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
			<div class="flex items-center gap-2">
				<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
					<Database class="h-4 w-4" />
				</div>
				<div>
					<h2 class="text-sm font-extrabold text-slate-900">Mantenimiento de datos locales</h2>
					<p class="text-[11px] font-semibold text-slate-500">
						Opciones de soporte técnico. Las ventas respaldadas de más de 30 días se limpian solas.
					</p>
				</div>
			</div>

			<div class="mt-3 grid gap-2 sm:grid-cols-3">
				<button
					type="button"
					class="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[10px] font-extrabold text-slate-600 hover:bg-slate-50"
					onclick={() =>
						confirmar({
							titulo: 'Reiniciar demo',
							mensaje:
								'Se borran las ventas y productos actuales y se vuelve a sembrar el demo de dos semanas. ¿Continuar?',
							etiqueta: 'Reiniciar demo',
							accion: reiniciarDemo
						})}
				>
					<RotateCcw class="h-3.5 w-3.5" />
					Reiniciar demo
				</button>
				<button
					type="button"
					class="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[10px] font-extrabold text-slate-600 hover:bg-slate-50"
					onclick={() =>
						confirmar({
							titulo: 'Limpiar ventas antiguas',
							mensaje:
								'Se eliminan las ventas sincronizadas con más de 30 días. Las pendientes se conservan. ¿Continuar?',
							etiqueta: 'Limpiar antiguas',
							accion: limpiarAntiguas
						})}
				>
					<Trash2 class="h-3.5 w-3.5" />
					Limpiar antiguas
				</button>
				<button
					type="button"
					class="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[10px] font-extrabold text-rose-700 hover:bg-rose-100"
					onclick={() =>
						confirmar({
							titulo: 'Borrar datos locales',
							mensaje:
								'Se elimina toda la base local y se recarga el demo. Si hay ventas pendientes, la operación se bloquea. ¿Continuar?',
							etiqueta: 'Borrar y recargar',
							accion: borrarTodoLocal
						})}
				>
					<Database class="h-3.5 w-3.5" />
					Borrar todo local
				</button>
			</div>
		</section>
	{/if}
</div>

<Modal
	abierto={Boolean(confirmacion)}
	titulo={confirmacion?.titulo ?? ''}
	subtitulo="Confirmación requerida"
	ancho="max-w-md"
	alCerrar={() => (confirmacion = null)}
>
	<p class="text-xs font-medium text-slate-500">{confirmacion?.mensaje ?? ''}</p>
	<div class="mt-4 flex justify-end gap-2">
		<button
			type="button"
			class="rounded-xl border border-slate-200 px-4 py-2 text-xs font-extrabold text-slate-600 hover:bg-slate-50"
			onclick={() => (confirmacion = null)}
		>
			Cancelar
		</button>
		<button
			type="button"
			class="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
			onclick={ejecutarConfirmacion}
		>
			{confirmacion?.etiqueta ?? 'Continuar'}
		</button>
	</div>
</Modal>
