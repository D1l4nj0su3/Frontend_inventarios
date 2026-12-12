<!--
Archivo: lib/components/inventario/ModalReponer.svelte
Propósito: Sumar stock a una sede y, opcionalmente para admin, registrar costo de compra y tasa para el historial.
Importa de: lucide-svelte, comunes/Modal.svelte, db/operaciones.js, estado del POS y utilidades de formato.
Usado por: routes/inventario/+page.svelte.
-->
<script>
	import { PackagePlus } from 'lucide-svelte';
	import Modal from '#lib/components/comunes/Modal.svelte';
	import { ajustarStockLocal } from '#lib/db/operaciones.js';
	import { esAdmin, notificar, pos, recargarTodo } from '#lib/estado/pos.svelte.js';
	import {
		formatearBs,
		formatearCantidad,
		formatearUsd,
		redondearMoneda
	} from '#lib/utilidades/formato.js';

	let { abierto = false, producto = null, alCerrar = () => {} } = $props();

	let sucursalId = $state('');
	let cantidad = $state('');
	let registrarCosto = $state(false);
	let monedaFactura = $state('BS');
	let costoIngresado = $state('');
	let tasaCompraTipo = $state('ref');
	let tasaCompraManual = $state('');
	let recalcularPrecio = $state(false);
	let guardando = $state(false);

	let tasaBcv = $derived(Number(pos.sesion?.tasas?.global?.valor ?? 55) || 55);
	let tasaRef = $derived(Number(pos.sesion?.tasas?.paralela?.valor ?? tasaBcv) || tasaBcv);
	let tasaCompraEfectiva = $derived(
		tasaCompraTipo === 'bcv'
			? tasaBcv
			: tasaCompraTipo === 'ref'
				? tasaRef
				: Number(tasaCompraManual) > 0
					? Number(tasaCompraManual)
					: tasaRef
	);

	let montoCosto = $derived(Number(costoIngresado) || 0);
	let costoUsdPreview = $derived(
		monedaFactura === 'USD'
			? redondearMoneda(montoCosto)
			: tasaCompraEfectiva > 0
				? redondearMoneda(montoCosto / tasaCompraEfectiva)
				: 0
	);
	let costoBsPreview = $derived(
		monedaFactura === 'BS'
			? redondearMoneda(montoCosto)
			: tasaCompraEfectiva > 0
				? redondearMoneda(montoCosto * tasaCompraEfectiva)
				: 0
	);

	$effect(() => {
		if (!abierto) return;
		sucursalId = esAdmin()
			? (pos.sesion?.sucursal_activa_id ?? pos.sesion?.sucursales?.[0]?.id ?? '')
			: (pos.sesion?.usuario?.sucursal_id ?? '');
		cantidad = producto?.tipo_producto === 'granel' ? 20 : 10;
		registrarCosto = false;
		monedaFactura = producto?.costo_moneda === 'USD' ? 'USD' : 'BS';
		costoIngresado = '';
		tasaCompraTipo = producto?.tasa_compra_tipo ?? 'ref';
		tasaCompraManual = tasaRef;
		recalcularPrecio = false;
	});

	let stockActual = $derived(Number(producto?.inventario?.[sucursalId]?.stock ?? 0));

	async function reponer(evento) {
		evento.preventDefault();
		if (guardando || !producto) return;
		const valor = Number(cantidad);
		if (!Number.isFinite(valor) || valor <= 0) {
			notificar('La cantidad a reponer debe ser mayor que cero.', 'error');
			return;
		}

		let compraCosto = null;
		if (esAdmin() && registrarCosto && montoCosto > 0) {
			compraCosto = {
				moneda_factura: monedaFactura,
				costo_ingresado: montoCosto,
				tasa_compra_tipo: tasaCompraTipo,
				tasa_compra_valor: tasaCompraEfectiva,
				actualizar_costo: true,
				recalcular_precio: recalcularPrecio
			};
		}

		guardando = true;
		try {
			await ajustarStockLocal(producto.id, sucursalId, valor, compraCosto);
			await recargarTodo();
			notificar(
				compraCosto ? 'Stock y costo de compra registrados en historial.' : 'Stock actualizado.',
				'success'
			);
			alCerrar();
		} catch (error) {
			notificar(error.message, 'error');
		} finally {
			guardando = false;
		}
	}
</script>

<Modal
	{abierto}
	titulo="Reponer Stock"
	subtitulo={producto ? `${producto.nombre} (${producto.sku})` : ''}
	ancho="max-w-md"
	{alCerrar}
>
	<form onsubmit={reponer} class="space-y-3">
		<label class="block">
			<span class="mb-1 block text-xs font-bold text-slate-600">Sucursal destino</span>
			<select class="input-base text-xs font-bold" bind:value={sucursalId} disabled={!esAdmin()}>
				{#each pos.sesion?.sucursales ?? [] as sucursal}
					<option value={sucursal.id}>{sucursal.nombre}</option>
				{/each}
			</select>
		</label>

		<div class="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-bold">
			<span class="text-slate-500">Stock actual</span>
			<span class="text-slate-800">
				{formatearCantidad(stockActual, producto?.unidad_venta ?? '')}
			</span>
		</div>

		<label class="block">
			<span class="mb-1 block text-xs font-bold text-slate-600">
				Cantidad a sumar{producto?.unidad_venta ? ` (${producto.unidad_venta})` : ''}
			</span>
			<input
				type="number"
				min={producto?.tipo_producto === 'granel' ? 0.5 : 1}
				step={producto?.tipo_producto === 'granel' ? 0.5 : 1}
				class="input-base text-sm font-extrabold"
				bind:value={cantidad}
				required
				placeholder="0"
			/>
		</label>

		{#if esAdmin()}
			<div class="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
				<label class="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
					<input
						type="checkbox"
						class="h-4 w-4 rounded border-slate-300"
						bind:checked={registrarCosto}
					/>
					<span>Registrar costo de factura (guarda historial de aumentos)</span>
				</label>

				{#if registrarCosto}
					<div class="space-y-2 pt-1">
						<div class="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[10px]">
							<button
								type="button"
								class="transicion-ui pulso-tactil rounded-md px-2.5 py-1 font-extrabold {monedaFactura === 'BS'
									? 'bg-slate-900 text-white'
									: 'text-slate-600'}"
								onclick={() => (monedaFactura = 'BS')}
							>
								Factura en Bs
							</button>
							<button
								type="button"
								class="transicion-ui pulso-tactil rounded-md px-2.5 py-1 font-extrabold {monedaFactura === 'USD'
									? 'bg-slate-900 text-white'
									: 'text-slate-600'}"
								onclick={() => (monedaFactura = 'USD')}
							>
								Factura en USD
							</button>
						</div>

						<div class="grid grid-cols-2 gap-2">
							<label class="block">
								<span class="mb-1 block text-[10px] font-bold text-slate-500">
									Costo unit. ({monedaFactura})
								</span>
								<input
									type="number"
									min="0.01"
									step="0.01"
									class="input-base py-1.5 text-xs font-extrabold"
									placeholder={monedaFactura === 'BS' ? '5500' : '5.00'}
									bind:value={costoIngresado}
								/>
							</label>

							<label class="block">
								<span class="mb-1 block text-[10px] font-bold text-slate-500">Tasa de compra</span>
								<select class="input-base py-1.5 text-xs font-bold" bind:value={tasaCompraTipo}>
									<option value="bcv">BCV ({formatearBs(tasaBcv)})</option>
									<option value="ref">Ref. ({formatearBs(tasaRef)})</option>
									<option value="manual">Manual…</option>
								</select>
							</label>
						</div>

						{#if tasaCompraTipo === 'manual'}
							<input
								type="number"
								min="0.01"
								step="0.01"
								class="input-base py-1.5 text-xs font-bold"
								placeholder="Tasa exacta de factura (Bs)"
								bind:value={tasaCompraManual}
							/>
						{/if}

						{#if montoCosto > 0}
							<div class="rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-bold text-slate-600">
								Costo real: {formatearUsd(costoUsdPreview)} · {formatearBs(costoBsPreview)}
							</div>
						{/if}

						{#if producto?.moneda_precio !== 'BS' && producto?.margen_objetivo_pct !== null && producto?.margen_objetivo_pct !== undefined}
							<label class="flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-slate-600">
								<input type="checkbox" bind:checked={recalcularPrecio} />
								<span>
									Recalcular precio de venta con +{producto.margen_objetivo_pct}% objetivo
								</span>
							</label>
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		<div class="flex items-center justify-end gap-2 pt-1">
			<button
				type="button"
				class="transicion-ui pulso-tactil rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
				onclick={alCerrar}
			>
				Cancelar
			</button>
			<button
				type="submit"
				class="btn-brand shadow-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
				disabled={guardando}
			>
				<PackagePlus class="h-3.5 w-3.5" />
				{guardando ? 'Guardando…' : 'Sumar existencias'}
			</button>
		</div>
	</form>
</Modal>
