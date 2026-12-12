<!--
Archivo: routes/onboarding/+page.svelte
Propósito: Asistente de 3 pasos para configurar empresa, RIF, apariencia, sedes y PIN antes de usar el POS.
Importa de: $app/navigation, svelte/transition, lucide-svelte, estado SaaS/POS y utilidades de imagen/marca.
Usado por: comercios nuevos recién registrados en /registro.
-->
<script>
	import { goto } from '$app/navigation';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import {
		ArrowLeft,
		ArrowRight,
		Building2,
		Check,
		ImagePlus,
		KeyRound,
		Paintbrush,
		Plus,
		Store,
		Trash2
	} from 'lucide-svelte';
	import { notificar, recargarTodo } from '#lib/estado/pos.svelte.js';
	import {
		completarOnboardingSaas,
		empresaActivaSaas,
		saas
	} from '#lib/estado/saas.svelte.js';
	import { comprimirImagenLocal } from '#lib/utilidades/imagenes.js';
	import { aplicarTemaMarca, TEMAS_MARCA } from '#lib/utilidades/marca.js';

	let paso = $state(1);
	let guardando = $state(false);
	let error = $state('');
	let inputLogo;

	let empresa = $derived(empresaActivaSaas());
	let maxSedes = $derived(Number(empresa?.max_sucursales ?? 2) || 2);

	let nombre = $state('');
	let rif_cedula = $state('');
	let email_reportes = $state('');
	let color_primario = $state('#047857');
	let logo_url = $state('');
	let sedes = $state([{ id: 'suc-principal', nombre: 'Sede Principal', direccion: '' }]);
	let pinAdmin = $state('0000');
	let agregarCajero = $state(false);
	let cajeroNombre = $state('');
	let cajeroPin = $state('1111');
	let cajeroSedeIdx = $state(0);

	let inicializado = $state(false);
	$effect(() => {
		if (inicializado || !saas.listo || !empresa) return;
		nombre = empresa.nombre ?? '';
		rif_cedula = empresa.rif_cedula ?? '';
		email_reportes = empresa.email_reportes ?? saas.sesion?.email ?? '';
		color_primario = empresa.color_primario ?? '#047857';
		logo_url = empresa.logo_url ?? '';
		inicializado = true;
	});

	function seleccionarColor(color) {
		color_primario = color;
		aplicarTemaMarca(color);
	}

	async function subirLogo(evento) {
		const archivo = evento.currentTarget.files?.[0];
		evento.currentTarget.value = '';
		if (!archivo) return;
		try {
			logo_url = await comprimirImagenLocal(archivo, 240, 0.8);
		} catch (err) {
			error = err.message;
		}
	}

	function anadirSede() {
		if (sedes.length >= maxSedes) return;
		sedes = [
			...sedes,
			{ id: `suc-${sedes.length + 1}`, nombre: `Sede ${sedes.length + 1}`, direccion: '' }
		];
	}

	function quitarSede(indice) {
		if (sedes.length <= 1) return;
		sedes = sedes.filter((_, i) => i !== indice);
		if (cajeroSedeIdx >= sedes.length) cajeroSedeIdx = 0;
	}

	function avanzar() {
		error = '';
		if (paso === 1) {
			if (!nombre.trim()) {
				error = 'Escribe el nombre de tu negocio.';
				return;
			}
			if (!rif_cedula.trim()) {
				error = 'Escribe tu RIF o Cédula para mostrarlo en los recibos.';
				return;
			}
		}
		paso = Math.min(3, paso + 1);
	}

	async function finalizar(evento) {
		evento.preventDefault();
		if (guardando) return;
		error = '';

		const sedesValidas = sedes.filter((s) => s.nombre.trim());
		if (sedesValidas.length === 0) {
			error = 'Debes definir al menos una sede.';
			return;
		}
		if (!/^\d{4,8}$/.test(pinAdmin.trim())) {
			error = 'El PIN del administrador debe tener entre 4 y 8 números.';
			return;
		}
		if (agregarCajero && cajeroNombre.trim() && !/^\d{4,8}$/.test(cajeroPin.trim())) {
			error = 'El PIN del cajero debe tener entre 4 y 8 números.';
			return;
		}

		guardando = true;
		try {
			const cajero =
				agregarCajero && cajeroNombre.trim()
					? {
							nombre: cajeroNombre.trim(),
							pin: cajeroPin.trim(),
							sucursal_id: sedesValidas[cajeroSedeIdx]?.id ?? sedesValidas[0].id
						}
					: null;

			const res = await completarOnboardingSaas({
				nombre,
				rif_cedula,
				email_reportes,
				color_primario,
				logo_url,
				sedes: sedesValidas,
				pinAdmin: pinAdmin.trim(),
				cajero
			});
			if (!res.ok) {
				error = res.error;
				return;
			}

			await recargarTodo();
			notificar(`¡Listo! ${nombre.trim()} configurado con 30 días de prueba gratis.`, 'success');
			await goto('/');
		} catch (err) {
			error = err?.message ?? 'No se pudo guardar la configuración inicial.';
		} finally {
			guardando = false;
		}
	}

	const PASOS = [
		{ num: 1, etiqueta: 'Tu negocio', icono: Building2 },
		{ num: 2, etiqueta: 'Apariencia', icono: Paintbrush },
		{ num: 3, etiqueta: 'Sedes y PIN', icono: Store }
	];
</script>

<svelte:head>
	<title>Configura tu comercio · POS Multisede</title>
</svelte:head>

<input
	bind:this={inputLogo}
	type="file"
	accept="image/*"
	class="hidden"
	aria-hidden="true"
	tabindex="-1"
	onchange={subirLogo}
/>

<div class="flex min-h-dvh flex-col items-center justify-center bg-[#f6f7f9] px-4 py-8">
	<div class="w-full max-w-xl space-y-5">
		<div class="text-center">
			<span class="bg-brand-soft text-brand-dark inline-flex rounded-full px-3 py-1 text-[11px] font-extrabold">
				Configuración inicial · 3 pasos rápidos
			</span>
			<h1 class="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900">
				Prepara tu caja antes de empezar
			</h1>
			<p class="mt-1 text-xs font-medium text-slate-600">
				Podrás cambiar cualquiera de estos datos más adelante desde Ajustes.
			</p>
		</div>

		<ol class="grid grid-cols-3 gap-2">
			{#each PASOS as item}
				{@const Icono = item.icono}
				{@const completado = paso > item.num}
				{@const actual = paso === item.num}
				<li
					class="transicion-ui flex items-center justify-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-bold {actual
						? 'border-brand bg-white text-slate-900 shadow-sm'
						: completado
							? 'border-brand-soft bg-brand-soft text-brand-dark'
							: 'border-slate-200 bg-white/70 text-slate-500'}"
				>
					<span
						class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold {actual ||
						completado
							? 'bg-brand text-white'
							: 'bg-slate-200 text-slate-600'}"
					>
						{#if completado}
							<Check class="h-3 w-3" />
						{:else}
							{item.num}
						{/if}
					</span>
					<span class="hidden sm:inline">{item.etiqueta}</span>
					<Icono class="h-3.5 w-3.5 sm:hidden" />
				</li>
			{/each}
		</ol>

		<form
			onsubmit={finalizar}
			class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6"
		>
			{#if error}
				<div
					class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
					role="alert"
				>
					{error}
				</div>
			{/if}

			{#if paso === 1}
				<div in:fade={{ duration: 160, easing: cubicOut }} class="space-y-4">
					<div>
						<h2 class="text-base font-extrabold text-slate-900">1. Datos de tu empresa</h2>
						<p class="text-xs text-slate-600">
							Estos datos aparecerán en la cabecera de tus recibos y notas de entrega.
						</p>
					</div>

					<div>
						<label for="onb-nombre" class="mb-1 block text-xs font-bold text-slate-700">
							Nombre comercial del negocio
						</label>
						<input
							id="onb-nombre"
							type="text"
							required
							class="input-base py-2.5"
							placeholder="Ej. Mascotas & Cía"
							bind:value={nombre}
						/>
					</div>

					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<div>
							<label for="onb-rif" class="mb-1 block text-xs font-bold text-slate-700">
								RIF o Cédula
							</label>
							<input
								id="onb-rif"
								type="text"
								required
								class="input-base py-2.5 font-mono uppercase"
								placeholder="Ej. J-50123456-7"
								bind:value={rif_cedula}
							/>
						</div>
						<div>
							<label for="onb-correo" class="mb-1 block text-xs font-bold text-slate-700">
								Correo para reportes mensuales
							</label>
							<input
								id="onb-correo"
								type="email"
								class="input-base py-2.5"
								placeholder="reportes@tunegocio.com"
								bind:value={email_reportes}
							/>
						</div>
					</div>
				</div>
			{:else if paso === 2}
				<div in:fade={{ duration: 160, easing: cubicOut }} class="space-y-4">
					<div>
						<h2 class="text-base font-extrabold text-slate-900">2. Color y logo de tu tienda</h2>
						<p class="text-xs text-slate-600">
							Personaliza los botones y el menú con la identidad visual de tu comercio.
						</p>
					</div>

					<div>
						<p class="mb-2 text-xs font-bold text-slate-700">Elige tu color principal</p>
						<div class="flex flex-wrap gap-2">
							{#each TEMAS_MARCA as tema}
								<button
									type="button"
									class="transicion-ui pulso-tactil flex min-h-[38px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold {color_primario ===
									tema.color
										? 'border-slate-900 bg-slate-50 text-slate-900'
										: 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}"
									onclick={() => seleccionarColor(tema.color)}
								>
									<span class="h-4 w-4 rounded-full" style="background-color: {tema.color}"></span>
									<span>{tema.nombre}</span>
								</button>
							{/each}
						</div>
					</div>

					<div class="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row">
						{#if logo_url}
							<img
								src={logo_url}
								alt="Vista previa del logo"
								class="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 bg-white object-cover"
							/>
						{:else}
							<div
								class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500"
							>
								<ImagePlus class="h-6 w-6" />
							</div>
						{/if}
						<div class="flex-1 text-center sm:text-left">
							<p class="text-xs font-bold text-slate-800">Logo del negocio (opcional)</p>
							<p class="mt-0.5 text-[11px] text-slate-600">
								Se optimiza automáticamente para cargar rápido incluso sin internet.
							</p>
							<div class="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
								<button
									type="button"
									class="transicion-ui pulso-tactil rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
									onclick={() => inputLogo?.click()}
								>
									{logo_url ? 'Cambiar imagen' : 'Subir logo'}
								</button>
								{#if logo_url}
									<button
										type="button"
										class="transicion-ui pulso-tactil rounded-xl px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
										onclick={() => (logo_url = '')}
									>
										Quitar
									</button>
								{/if}
							</div>
						</div>
					</div>
				</div>
			{:else}
				<div in:fade={{ duration: 160, easing: cubicOut }} class="space-y-4">
					<div class="flex items-start justify-between gap-2">
						<div>
							<h2 class="text-base font-extrabold text-slate-900">3. Sedes habilitadas y PIN</h2>
							<p class="text-xs text-slate-600">
								Tu plan permite hasta <strong>{maxSedes} sede(s)</strong> con inventario independiente.
							</p>
						</div>
						{#if sedes.length < maxSedes}
							<button
								type="button"
								class="bg-brand-soft text-brand-dark border-brand-soft transicion-ui pulso-tactil inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold"
								onclick={anadirSede}
							>
								<Plus class="h-3.5 w-3.5" />
								<span>Agregar sede</span>
							</button>
						{/if}
					</div>

					<div class="space-y-2.5">
						{#each sedes as sede, idx (sede.id)}
							<div class="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
								<Store class="text-brand h-4 w-4 shrink-0" />
								<input
									type="text"
									required
									class="input-base py-2 text-xs font-bold"
									placeholder="Ej. Sede Centro"
									aria-label="Nombre de sede {idx + 1}"
									bind:value={sede.nombre}
								/>
								{#if sedes.length > 1}
									<button
										type="button"
										class="transicion-ui pulso-tactil flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-700"
										onclick={() => quitarSede(idx)}
										aria-label="Quitar sede {idx + 1}"
									>
										<Trash2 class="h-4 w-4" />
									</button>
								{/if}
							</div>
						{/each}
					</div>

					<div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
						<div class="flex items-center gap-2">
							<KeyRound class="text-brand h-4 w-4" />
							<span class="text-xs font-extrabold text-slate-800">PIN rápido para cambio de turno</span>
						</div>

						<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div>
								<label for="onb-pin-admin" class="mb-1 block text-[11px] font-bold text-slate-700">
									Tu PIN de administrador (4 dígitos)
								</label>
								<input
									id="onb-pin-admin"
									type="password"
									inputmode="numeric"
									maxlength="8"
									required
									class="input-base py-2 text-center font-mono tracking-[0.35em]"
									bind:value={pinAdmin}
								/>
							</div>
							<div class="flex items-end">
								<label class="flex cursor-pointer items-center gap-2 pb-2 text-xs font-bold text-slate-700">
									<input type="checkbox" class="h-4 w-4 rounded" bind:checked={agregarCajero} />
									<span>Agregar un primer cajero</span>
								</label>
							</div>
						</div>

						{#if agregarCajero}
							<div class="grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 sm:grid-cols-3">
								<input
									type="text"
									class="input-base py-2 text-xs"
									placeholder="Nombre del cajero"
									aria-label="Nombre del cajero"
									bind:value={cajeroNombre}
								/>
								<select
									class="input-base py-2 text-xs font-bold"
									bind:value={cajeroSedeIdx}
									aria-label="Sede asignada al cajero"
								>
									{#each sedes as sede, idx}
										<option value={idx}>{sede.nombre || `Sede ${idx + 1}`}</option>
									{/each}
								</select>
								<input
									type="password"
									inputmode="numeric"
									maxlength="8"
									class="input-base py-2 text-center font-mono text-xs tracking-[0.3em]"
									placeholder="PIN (1111)"
									aria-label="PIN del cajero"
									bind:value={cajeroPin}
								/>
							</div>
						{/if}
					</div>
				</div>
			{/if}

			<div class="mt-6 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
				{#if paso > 1}
					<button
						type="button"
						class="transicion-ui pulso-tactil inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
						onclick={() => {
							error = '';
							paso -= 1;
						}}
					>
						<ArrowLeft class="h-3.5 w-3.5" />
						<span>Anterior</span>
					</button>
				{:else}
					<span class="text-[11px] font-semibold text-slate-500">Paso 1 de 3</span>
				{/if}

				{#if paso < 3}
					<button
						type="button"
						class="btn-brand shadow-brand inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-extrabold"
						onclick={avanzar}
					>
						<span>Siguiente</span>
						<ArrowRight class="h-3.5 w-3.5" />
					</button>
				{:else}
					<button
						type="submit"
						class="btn-brand shadow-brand inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-extrabold"
						disabled={guardando}
					>
						<Check class="h-4 w-4" />
						<span>{guardando ? 'Guardando…' : 'Finalizar y abrir mi Caja'}</span>
					</button>
				{/if}
			</div>
		</form>
	</div>
</div>
