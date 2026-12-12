<!--
Archivo: routes/registro/+page.svelte
Propósito: Alta de nuevos comercios con prueba gratis de 30 días y redirección al asistente /onboarding.
Importa de: $app/navigation, lucide-svelte y lib/estado/saas.svelte.js.
Usado por: flujo de registro público del Mini-SaaS.
-->
<script>
	import { goto } from '$app/navigation';
	import {
		AlertTriangle,
		ArrowRight,
		Building2,
		CheckCircle2,
		Lock,
		Mail,
		Store,
		User
	} from 'lucide-svelte';
	import { registrarComercioSaas, TRIAL_DIAS_DEFAULT } from '#lib/estado/saas.svelte.js';

	let nombreDueno = $state('');
	let nombreEmpresa = $state('');
	let email = $state('');
	let password = $state('');
	let confirmar = $state('');
	let enviando = $state(false);
	let error = $state('');

	async function registrar(evento) {
		evento.preventDefault();
		if (enviando) return;
		error = '';

		if (password !== confirmar) {
			error = 'Las contraseñas no coinciden.';
			return;
		}

		enviando = true;
		try {
			const res = await registrarComercioSaas({
				nombreDueno,
				nombreEmpresa,
				email,
				password
			});
			if (!res.ok) {
				error = res.error;
				return;
			}
			await goto('/onboarding');
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head>
	<title>Crear cuenta · {TRIAL_DIAS_DEFAULT} días gratis · POS Multisede</title>
</svelte:head>

<div class="flex min-h-dvh flex-col items-center justify-center bg-[#f6f7f9] px-4 py-8">
	<div class="w-full max-w-md space-y-5">
		<div class="text-center">
			<div
				class="bg-brand shadow-brand mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-white"
			>
				<Store class="h-6 w-6" />
			</div>
			<h1 class="mt-3 text-xl font-extrabold tracking-tight text-slate-900">
				Registra tu comercio gratis
			</h1>
			<p class="mt-1 text-xs font-medium text-slate-600">
				Comienza con {TRIAL_DIAS_DEFAULT} días de prueba completa, sin tarjeta y listo en 2 minutos.
			</p>
		</div>

		<div class="bg-brand-soft border-brand-soft text-brand-dark flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-2xl border px-4 py-2.5 text-[11px] font-bold">
			<span class="inline-flex items-center gap-1">
				<CheckCircle2 class="h-3.5 w-3.5" />
				{TRIAL_DIAS_DEFAULT} días gratis
			</span>
			<span class="inline-flex items-center gap-1">
				<CheckCircle2 class="h-3.5 w-3.5" />
				Hasta 2 sedes
			</span>
			<span class="inline-flex items-center gap-1">
				<CheckCircle2 class="h-3.5 w-3.5" />
				Respaldo de caja offline
			</span>
		</div>

		<div class="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
			{#if error}
				<div
					class="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
					role="alert"
				>
					<AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
					<p class="leading-relaxed font-semibold">{error}</p>
				</div>
			{/if}

			<form onsubmit={registrar} class="space-y-3.5">
				<div>
					<label for="reg-dueno" class="mb-1 block text-xs font-bold text-slate-700">
						Tu nombre completo
					</label>
					<div class="relative">
						<User
							class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							id="reg-dueno"
							type="text"
							required
							class="input-base py-2.5 pl-9"
							placeholder="Ej. Laura González"
							bind:value={nombreDueno}
						/>
					</div>
				</div>

				<div>
					<label for="reg-empresa" class="mb-1 block text-xs font-bold text-slate-700">
						Nombre de tu negocio
					</label>
					<div class="relative">
						<Building2
							class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							id="reg-empresa"
							type="text"
							required
							class="input-base py-2.5 pl-9"
							placeholder="Ej. Abasto San José"
							bind:value={nombreEmpresa}
						/>
					</div>
				</div>

				<div>
					<label for="reg-email" class="mb-1 block text-xs font-bold text-slate-700">
						Correo electrónico
					</label>
					<div class="relative">
						<Mail
							class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							id="reg-email"
							type="email"
							autocomplete="email"
							required
							class="input-base py-2.5 pl-9"
							placeholder="correo@tunegocio.com"
							bind:value={email}
						/>
					</div>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div>
						<label for="reg-pass" class="mb-1 block text-xs font-bold text-slate-700">
							Contraseña
						</label>
						<div class="relative">
							<Lock
								class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
							/>
							<input
								id="reg-pass"
								type="password"
								autocomplete="new-password"
								minlength="6"
								required
								class="input-base py-2.5 pl-9"
								placeholder="Mín. 6 caracteres"
								bind:value={password}
							/>
						</div>
					</div>

					<div>
						<label for="reg-confirm" class="mb-1 block text-xs font-bold text-slate-700">
							Repetir contraseña
						</label>
						<input
							id="reg-confirm"
							type="password"
							autocomplete="new-password"
							minlength="6"
							required
							class="input-base py-2.5"
							placeholder="Repite la clave"
							bind:value={confirmar}
						/>
					</div>
				</div>

				<button
					type="submit"
					class="btn-brand shadow-brand mt-1 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold"
					disabled={enviando}
				>
					<span>{enviando ? 'Creando tu espacio…' : 'Crear cuenta y configurar negocio'}</span>
					<ArrowRight class="h-4 w-4" />
				</button>
			</form>

			<div class="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
				¿Ya tienes cuenta?
				<a href="/login" class="text-brand-dark ml-1 font-extrabold hover:underline">
					Inicia sesión aquí
				</a>
			</div>
		</div>
	</div>
</div>
