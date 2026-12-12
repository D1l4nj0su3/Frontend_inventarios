<!--
Archivo: routes/login/+page.svelte
Propósito: Inicio de sesión general del Mini-SaaS (comercios y Superadmin) con accesos rápidos de demo.
Importa de: $app/navigation, lucide-svelte, lib/estado/saas.svelte.js y lib/estado/pos.svelte.js.
Usado por: navegación general antes de ingresar al POS o al panel /admin.
-->
<script>
	import { goto } from '$app/navigation';
	import {
		AlertTriangle,
		ArrowRight,
		Eye,
		EyeOff,
		Lock,
		Mail,
		Store
	} from 'lucide-svelte';
	import { recargarTodo } from '#lib/estado/pos.svelte.js';
	import { iniciarSesionSaas } from '#lib/estado/saas.svelte.js';

	let email = $state('');
	let password = $state('');
	let mostrarClave = $state(false);
	let enviando = $state(false);
	let error = $state('');
	let suspendida = $state(false);

	async function entrar(correo = email, clave = password) {
		if (enviando) return;
		error = '';
		suspendida = false;
		enviando = true;
		try {
			const res = await iniciarSesionSaas(correo, clave);
			if (!res.ok) {
				error = res.error;
				suspendida = res.codigo === 'SUSCRIPCION_SUSPENDIDA';
				return;
			}
			await recargarTodo();
			await goto(res.onboarding_completado ? '/' : '/onboarding');
		} finally {
			enviando = false;
		}
	}

	function alEnviar(evento) {
		evento.preventDefault();
		entrar();
	}
</script>

<svelte:head>
	<title>Iniciar sesión · POS Multisede</title>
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
				Accede a tu punto de venta
			</h1>
			<p class="mt-1 text-xs font-medium text-slate-600">
				Ingresa con el correo y contraseña de tu comercio para abrir la caja.
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
			{#if error}
				<div
					class="mb-4 flex items-start gap-2.5 rounded-xl border p-3 text-xs {suspendida
						? 'border-amber-300 bg-amber-50 text-amber-900'
						: 'border-rose-200 bg-rose-50 text-rose-800'}"
					role="alert"
				>
					<AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
					<p class="leading-relaxed font-semibold">{error}</p>
				</div>
			{/if}

			<form onsubmit={alEnviar} class="space-y-4">
				<div>
					<label for="login-email" class="mb-1.5 block text-xs font-bold text-slate-700">
						Correo electrónico
					</label>
					<div class="relative">
						<Mail
							class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							id="login-email"
							type="email"
							autocomplete="email"
							required
							class="input-base py-2.5 pl-9"
							placeholder="tu-correo@comercio.com"
							bind:value={email}
						/>
					</div>
				</div>

				<div>
					<label for="login-password" class="mb-1.5 block text-xs font-bold text-slate-700">
						Contraseña
					</label>
					<div class="relative">
						<Lock
							class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							id="login-password"
							type={mostrarClave ? 'text' : 'password'}
							autocomplete="current-password"
							required
							class="input-base py-2.5 pr-11 pl-9"
							placeholder="Tu contraseña"
							bind:value={password}
						/>
						<button
							type="button"
							class="transicion-ui pulso-tactil absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
							onclick={() => (mostrarClave = !mostrarClave)}
							aria-label={mostrarClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
						>
							{#if mostrarClave}
								<EyeOff class="h-4 w-4" />
							{:else}
								<Eye class="h-4 w-4" />
							{/if}
						</button>
					</div>
				</div>

				<button
					type="submit"
					class="btn-brand shadow-brand flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold"
					disabled={enviando}
				>
					<span>{enviando ? 'Verificando acceso…' : 'Entrar al sistema'}</span>
					<ArrowRight class="h-4 w-4" />
				</button>
			</form>

			<div class="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
				¿Nuevo negocio?
				<a href="/registro" class="text-brand-dark ml-1 font-extrabold hover:underline">
					Crea tu cuenta con 30 días gratis
				</a>
			</div>
		</div>

		<div class="rounded-2xl border border-slate-200/80 bg-white/80 p-4">
			<p class="mb-2 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
				¿Quieres explorar primero?
			</p>
			<button
				type="button"
				class="transicion-ui pulso-tactil flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:border-slate-300 hover:bg-slate-50"
				onclick={() => {
					email = 'maria@mascotasycia.com';
					password = 'demo1234';
					entrar('maria@mascotasycia.com', 'demo1234');
				}}
			>
				<Store class="text-brand h-3.5 w-3.5" />
				<span>Entrar al Comercio Demo (Mascotas & Cía)</span>
			</button>
		</div>
	</div>
</div>
