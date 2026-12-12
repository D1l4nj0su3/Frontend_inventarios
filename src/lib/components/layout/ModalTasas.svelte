<!--
Archivo: lib/components/layout/ModalTasas.svelte
Propósito: Actualizar tasas BCV y USDT automáticamente (scraping/Binance P2P) o de forma manual.
Importa de: lucide-svelte, comunes/Modal.svelte, lib/estado/pos.svelte.js, lib/estado/ui.svelte.js y formato.
Usado por: routes/+layout.svelte.
-->
<script>
	import { RefreshCw, Save } from 'lucide-svelte';
	import Modal from '#lib/components/comunes/Modal.svelte';
	import {
		guardarTasasDelDia,
		pos,
		sincronizarTasasExternas
	} from '#lib/estado/pos.svelte.js';
	import { ui } from '#lib/estado/ui.svelte.js';
	import { formatearFechaHora } from '#lib/utilidades/formato.js';

	let bcv = $state('');
	let paralela = $state('');
	let guardando = $state(false);

	$effect(() => {
		if (!ui.modalTasas) return;
		bcv = pos.sesion?.tasas?.global?.valor ?? '';
		paralela = pos.sesion?.tasas?.paralela?.valor ?? '';
	});

	async function consultarAutomaticas() {
		const res = await sincronizarTasasExternas({ forzar: true });
		if (res.ok) {
			bcv = pos.sesion?.tasas?.global?.valor ?? bcv;
			paralela = pos.sesion?.tasas?.paralela?.valor ?? paralela;
		}
	}

	async function guardar() {
		if (guardando) return;
		guardando = true;
		const ok = await guardarTasasDelDia(bcv, paralela);
		guardando = false;
		if (ok) ui.modalTasas = false;
	}
</script>

<Modal
	abierto={ui.modalTasas}
	titulo="Actualizar Tasas del Día"
	subtitulo="BCV oficial + tasa Ref. (referencia interna Binance P2P). En recibos solo se muestra REF y Bs."
	ancho="max-w-sm"
	alCerrar={() => (ui.modalTasas = false)}
>
	<div class="space-y-3">
		<button
			type="button"
			class="border-brand-soft bg-brand-soft text-brand-dark transicion-ui pulso-tactil flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold hover:opacity-90 disabled:opacity-50"
			onclick={consultarAutomaticas}
			disabled={pos.actualizandoTasas || Boolean(pos.sesion?.modo_offline_simulado)}
		>
			<RefreshCw class="h-3.5 w-3.5 {pos.actualizandoTasas ? 'animate-spin' : ''}" />
			<span>
				{pos.actualizandoTasas ? 'Consultando BCV y Ref.…' : 'Actualizar automático (BCV + Ref.)'}
			</span>
		</button>

		<label class="block">
			<div class="mb-1 flex items-center justify-between gap-2">
				<span class="text-xs font-bold text-slate-700">Tasa BCV (Bs por REF)</span>
				<span class="text-[10px] font-semibold text-slate-500">
					{pos.sesion?.tasas?.global?.fuente ?? 'BCV'}
				</span>
			</div>
			<input
				type="number"
				min="0.01"
				step="0.01"
				class="input-base text-sm font-extrabold"
				bind:value={bcv}
			/>
		</label>

		<label class="block">
			<div class="mb-1 flex items-center justify-between gap-2">
				<span class="text-xs font-bold text-slate-700">Tasa Ref. (Bs por REF · Binance P2P)</span>
				<span class="text-[10px] font-semibold text-slate-500">
					{pos.sesion?.tasas?.paralela?.fuente ?? 'Ref.'}
				</span>
			</div>
			<input
				type="number"
				min="0.01"
				step="0.01"
				class="input-base text-sm font-extrabold"
				bind:value={paralela}
			/>
		</label>

		{#if pos.sesion?.tasas?.global?.actualizada_en}
			<p class="text-[11px] font-medium text-slate-500">
				Última actualización: {formatearFechaHora(pos.sesion.tasas.global.actualizada_en)}
			</p>
		{/if}
	</div>

	<div class="mt-4 flex items-center justify-end gap-2">
		<button
			type="button"
			class="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
			onclick={() => (ui.modalTasas = false)}
		>
			Cancelar
		</button>
		<button
			type="button"
			class="btn-brand shadow-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
			onclick={guardar}
			disabled={guardando}
		>
			<Save class="h-3.5 w-3.5" />
			{guardando ? 'Guardando…' : 'Guardar y recalcular'}
		</button>
	</div>
</Modal>
