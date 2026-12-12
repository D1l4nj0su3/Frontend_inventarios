<!--
Archivo: lib/components/layout/BloqueoPestana.svelte
Propósito: Pantalla de bloqueo cuando otra pestaña ya tiene el control del POS.
Importa de: lucide-svelte
Usado por: routes/+layout.svelte.
-->
<script>
	import { MonitorX, RefreshCw } from 'lucide-svelte';

	let { alTomarControl = () => {} } = $props();
</script>

<div class="flex min-h-dvh items-center justify-center bg-slate-100 p-6">
	<div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl">
		<div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50">
			<MonitorX class="h-7 w-7 text-rose-600" />
		</div>
		<h1 class="mt-4 text-lg font-extrabold text-slate-900">El POS ya está abierto</h1>
		<p class="mt-2 text-sm font-medium text-slate-600">
			Otra pestaña está operando la caja en este dispositivo. Para evitar ventas duplicadas, esta
			pestaña quedó bloqueada.
		</p>
		<button
			type="button"
			class="btn-brand shadow-brand mt-6 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold"
			onclick={alTomarControl}
		>
			<RefreshCw class="h-4 w-4" />
			Usar esta pestaña
		</button>
	</div>
</div>
