<!--
Archivo: routes/admin/acceso/+page.svelte
Propósito: Puerta privada de acceso exclusivo para Superadmin (Google Sign-In + respaldo local), separada del /login público.
Importa de: $app/navigation, lucide-svelte y lib/estado/saas.svelte.js.
Usado por: acceso directo del administrador de la plataforma (/admin/acceso).
-->
<script>
	import { goto } from '$app/navigation';
	import { AlertTriangle, ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-svelte';
	import {
		iniciarSesionSuperadmin,
		iniciarSesionSuperadminGoogle
	} from '#lib/estado/saas.svelte.js';

	let email = $state('');
	let password = $state('');
	let enviando = $state(false);
	let error = $state('');

	async function entrarConGoogle() {
		if (enviando) return;
		error = '';
		enviando = true;
		try {
			// En producción: envía el id_token de Google Identity Services a POST /api/v1/admin/auth/google.
			const res = await iniciarSesionSuperadminGoogle('admin@pos.com');
			if (!res.ok) {
				error = res.error;
				return;
			}
			await goto('/admin');
		} finally {
			enviando = false;
		}
	}

	async function entrarConClave(evento) {
		evento.preventDefault();
		if (enviando) return;
		error = '';
		enviando = true;
		try {
			const res = await iniciarSesionSuperadmin(email, password);
			if (!res.ok) {
				error = res.error;
				return;
			}
			await goto('/admin');
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head>
	<title>Acceso Administrativo · POS SaaS</title>
</svelte:head>

<div class="flex min-h-dvh flex-col items-center justify-center bg-slate-900 px-4 py-8">
	<div class="w-full max-w-sm space-y-5">
		<div class="text-center">
			<div
				class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg"
			>
				<ShieldCheck class="h-6 w-6" />
			</div>
			<h1 class="mt-3 text-lg font-extrabold tracking-tight text-white">
				Consola Superadmin
			</h1>
			<p class="mt-1 text-xs font-medium text-slate-300">
				Acceso restringido al propietario de la plataforma.
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
			{#if error}
				<div
					class="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800"
					role="alert"
				>
					<AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
					<span>{error}</span>
				</div>
			{/if}

			<button
				type="button"
				class="transicion-ui pulso-tactil flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 shadow-xs hover:border-slate-400 hover:bg-slate-50"
				onclick={entrarConGoogle}
				disabled={enviando}
			>
				<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
					<path
						fill="#4285F4"
						d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
					/>
					<path
						fill="#34A853"
						d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.09A12 12 0 0 0 12 24Z"
					/>
					<path
						fill="#FBBC05"
						d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09Z"
					/>
					<path
						fill="#EA4335"
						d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.29 6.62l3.99 3.09C6.23 6.87 8.88 4.76 12 4.76Z"
					/>
				</svg>
				<span>Continuar con Google (Superadmin)</span>
			</button>

			<p class="mt-2 text-center text-[10px] font-medium text-slate-500">
				En producción valida tu cuenta autorizada vía Google OAuth + 2FA.
			</p>

			<div class="my-4 flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase">
				<span class="h-px flex-1 bg-slate-200"></span>
				<span>o respaldo local</span>
				<span class="h-px flex-1 bg-slate-200"></span>
			</div>

			<form onsubmit={entrarConClave} class="space-y-3">
				<div>
					<label for="admin-email" class="mb-1 block text-xs font-bold text-slate-700">
						Correo autorizado
					</label>
					<div class="relative">
						<Mail
							class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							id="admin-email"
							type="email"
							required
							class="input-base py-2 pl-9"
							placeholder="admin@pos.com"
							bind:value={email}
						/>
					</div>
				</div>

				<div>
					<label for="admin-pass" class="mb-1 block text-xs font-bold text-slate-700">
						Contraseña
					</label>
					<div class="relative">
						<Lock
							class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							id="admin-pass"
							type="password"
							required
							class="input-base py-2 pl-9"
							placeholder="••••••••"
							bind:value={password}
						/>
					</div>
				</div>

				<button
					type="submit"
					class="btn-brand flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold"
					disabled={enviando}
				>
					<span>Ingresar a la consola</span>
					<ArrowRight class="h-3.5 w-3.5" />
				</button>
			</form>
		</div>
	</div>
</div>
