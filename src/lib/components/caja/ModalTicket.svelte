<!--
Archivo: lib/components/caja/ModalTicket.svelte
Propósito: Mostrar e imprimir Recibo / Nota de Entrega en Bs y REF (sin mencionar USDT ni USD en factura).
Importa de: lucide-svelte, lib/estado/pos.svelte.js y utilidades de formato.
Usado por: routes/+page.svelte y routes/ventas/+page.svelte.
-->
<script>
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { Printer, ReceiptText, X } from 'lucide-svelte';
	import { pos } from '#lib/estado/pos.svelte.js';
	import { transicionModal } from '#lib/utilidades/animaciones.js';
	import {
		formatearBs,
		formatearCantidad,
		formatearFechaHora,
		formatearRef
	} from '#lib/utilidades/formato.js';

	let {
		abierto = false,
		venta = null,
		cambio = 0,
		cambioUsd = 0,
		cambioBs = 0,
		recibido = null,
		moneda = 'USD',
		alCerrar = () => {}
	} = $props();

	let sucursal = $derived(
		pos.sesion?.sucursales?.find((item) => item.id === venta?.sucursal_id) ?? null
	);
	let anulada = $derived(venta?.estado === 'anulada');
	let pendiente = $derived(venta?.estado_sync === 'pendiente');

	function etiquetaMetodoRecibo(metodo = '') {
		return String(metodo).replace(/\bUSD\b/gi, 'Divisa').replace(/\bUSDT\b/gi, 'Ref.');
	}

	function imprimir() {
		document.body.classList.add('imprimiendo-ticket');
		window.print();
		setTimeout(() => document.body.classList.remove('imprimiendo-ticket'), 400);
	}

	function alFondo(evento) {
		if (evento.target === evento.currentTarget) alCerrar();
	}
</script>

<svelte:window onkeydown={(evento) => evento.key === 'Escape' && abierto && alCerrar()} />

{#if abierto && venta}
	<div
		transition:fade={{ duration: 200, easing: cubicOut }}
		class="print-ticket fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-4"
		role="presentation"
		onclick={alFondo}
	>
		<div
			in:transicionModal={{ duracion: 240, desplazamiento: 12 }}
			out:transicionModal={{ duracion: 170, desplazamiento: 6 }}
			class="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
			role="dialog"
			aria-modal="true"
			aria-label="Recibo / Nota de Entrega"
		>
			<div
				class="no-print flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5"
			>
				<span class="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
					<ReceiptText class="text-brand h-4 w-4" />
					Recibo / Nota de Entrega
				</span>
				<button
					type="button"
					class="transicion-ui pulso-tactil flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
					onclick={alCerrar}
					aria-label="Cerrar recibo"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<div class="scroll-thin space-y-3 overflow-y-auto p-5 text-xs">
				<div class="space-y-0.5 border-b border-dashed border-slate-300 pb-3 text-center">
					<div class="text-base font-extrabold text-slate-900">
						{pos.sesion?.empresa?.nombre ?? 'Mascotas & Cía'}
					</div>
					<div class="text-[11px] text-slate-600">
						RIF {pos.sesion?.empresa?.rif_cedula || 'N/D'} ·
						{sucursal?.nombre ?? venta.sucursal_id}
					</div>
					<div class="pt-1 text-[11px] font-bold text-slate-700">
						NOTA DE ENTREGA #{venta.id.slice(0, 8).toUpperCase()}
					</div>
					<div class="inline-flex items-center gap-1.5 pt-1">
						<span
							class="rounded px-2 py-0.5 text-[10px] font-bold uppercase {anulada
								? 'bg-rose-100 text-rose-700'
								: 'bg-emerald-100 text-emerald-800'}"
						>
							{venta.estado}
						</span>
						<span
							class="rounded px-2 py-0.5 text-[10px] font-bold uppercase {pendiente
								? 'bg-amber-100 text-amber-800'
								: 'bg-slate-100 text-slate-600'}"
						>
							{venta.estado_sync}
						</span>
					</div>
				</div>

				<div
					class="grid grid-cols-2 gap-1 border-b border-dashed border-slate-300 pb-3 text-[11px] text-slate-700"
				>
					<div><span class="text-slate-500">Fecha:</span> {formatearFechaHora(venta.fecha)}</div>
					<div class="text-right">
						<span class="text-slate-500">Tasa:</span>
						{venta.tasa_cambio_id === 'paralela' ? 'Ref.' : 'BCV'}
						{formatearBs(venta.tasa_aplicada)}
					</div>
					<div><span class="text-slate-500">Cajero:</span> {venta.cajero_nombre_snapshot}</div>
					<div class="text-right">
						<span class="text-slate-500">Equipo:</span> {venta.dispositivo_etiqueta}
					</div>
					<div class="col-span-2">
						<span class="text-slate-500">Cliente:</span>
						{venta.cliente_nombre || 'Consumidor Final'}{venta.cliente_doc
							? ` (${venta.cliente_doc})`
							: ''}
					</div>
				</div>

				<div class="space-y-2 border-b border-dashed border-slate-300 pb-3">
					<div class="flex justify-between text-[10px] font-bold text-slate-500 uppercase">
						<span>Ítems facturados</span>
						<span>Subtotal</span>
					</div>
					{#each venta.items ?? [] as item}
						{@const esBs = (item.moneda_precio_snapshot ?? item.moneda_precio) === 'BS'}
						{@const usaRef = item.referencia_tasa_snapshot === 'ref'}
						<div class="flex justify-between gap-2">
							<div>
								<div class="font-bold text-slate-800">
									{item.nombre_snapshot}
									<span
										class="ml-1 rounded px-1.5 py-0.5 text-[9px] font-extrabold {esBs
											? 'bg-indigo-100 text-indigo-800'
											: usaRef
												? 'bg-amber-100 text-amber-900'
												: 'bg-slate-100 text-slate-600'}"
									>
										{esBs ? 'Bs Fijo' : 'REF'}
									</span>
								</div>
								<div class="text-[10px] text-slate-500">
									{formatearCantidad(item.cantidad, item.unidad_venta)} ×
									{esBs ? formatearBs(item.precio_unit_bs) : formatearRef(item.precio_unit_usd)}
								</div>
							</div>
							<div class="text-right whitespace-nowrap">
								<div class="font-bold text-slate-900">{formatearBs(item.subtotal_bs)}</div>
								<div class="text-[10px] text-slate-500">{formatearRef(item.subtotal_usd)}</div>
							</div>
						</div>
					{/each}
				</div>

				<div class="space-y-1 border-b border-dashed border-slate-300 pb-3">
					<div class="text-brand flex justify-between text-sm font-extrabold">
						<span>TOTAL BOLÍVARES</span>
						<span>{formatearBs(venta.total_bs)}</span>
					</div>
					<div class="flex justify-between text-xs font-extrabold text-slate-700">
						<span>TOTAL REF.</span>
						<span>{formatearRef(venta.total_usd)}</span>
					</div>
				</div>

				<div class="space-y-1">
					<div class="text-[10px] font-bold text-slate-500 uppercase">Métodos de pago</div>
					{#each venta.pagos ?? [] as pago}
						<div class="flex justify-between text-[11px] text-slate-700">
							<span>
								{etiquetaMetodoRecibo(pago.metodo)}{pago.referencia ? ` · Ref: ${pago.referencia}` : ''}
							</span>
							<span class="font-bold">
								{pago.moneda === 'USD' ? formatearRef(pago.monto) : formatearBs(pago.monto)}
							</span>
						</div>
					{/each}

					{#if recibido !== null && recibido > 0}
						<div class="flex justify-between pt-1 text-[11px] text-slate-500">
							<span>Recibido</span>
							<span class="font-semibold">
								{moneda === 'USD' ? formatearRef(recibido) : formatearBs(recibido)}
							</span>
						</div>
					{/if}

					{#if cambio > 0}
						<div class="flex justify-between text-[11px] font-extrabold text-emerald-700">
							<span>Vuelto</span>
							<span>{formatearBs(cambioBs)} / {formatearRef(cambioUsd)}</span>
						</div>
					{/if}
				</div>
			</div>

			<div
				class="no-print flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3"
			>
				<button
					type="button"
					class="transicion-ui pulso-tactil rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200/70"
					onclick={alCerrar}
				>
					Cerrar
				</button>
				<button
					type="button"
					class="btn-brand shadow-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
					onclick={imprimir}
				>
					<Printer class="h-3.5 w-3.5" />
					<span>Imprimir recibo</span>
				</button>
			</div>
		</div>
	</div>
{/if}
