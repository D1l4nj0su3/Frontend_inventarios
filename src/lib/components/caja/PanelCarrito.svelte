<!--
Archivo: lib/components/caja/PanelCarrito.svelte
Propósito: Carrito fijo (cajón en móvil) con cantidades, tasa, cobro simple/mixto y cierre de venta.
Importa de: lucide-svelte, pos/caja.js, pos/pagos.js, db/operaciones.js, estado del POS y de UI.
Usado por: routes/+page.svelte.
-->
<script>
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import {
		AlertTriangle,
		Banknote,
		CheckCircle2,
		CreditCard,
		Landmark,
		Pin,
		PlusCircle,
		Send,
		ShoppingBag,
		ShoppingCart,
		Smartphone,
		Trash2,
		X
	} from 'lucide-svelte';
	import VisualProducto from '#lib/components/comunes/VisualProducto.svelte';
	import { registrarVenta } from '#lib/db/operaciones.js';
	import {
		cambiarCantidadCarrito,
		cambiarTipoTasa,
		notificar,
		pos,
		quitarDelCarrito,
		recargarTodo,
		sucursalActiva,
		tasaActual,
		tasaRefActual,
		vaciarCarrito
	} from '#lib/estado/pos.svelte.js';
	import { ui } from '#lib/estado/ui.svelte.js';
	import { calcularTotales, validarCarrito } from '#lib/pos/caja.js';
	import {
		agregarLineaPago,
		calcularResumenPagos,
		editarLineaPago,
		quitarLineaPago,
		validarPagos
	} from '#lib/pos/pagos.js';
	import {
		formatearBs,
		formatearCantidad,
		formatearRef,
		redondearMoneda
	} from '#lib/utilidades/formato.js';
	import { transicionItem } from '#lib/utilidades/animaciones.js';

	let { alCobrar = () => {} } = $props();

	const OPCIONES = [
		{ id: 'efectivo-usd', metodo: 'Efectivo Divisa', moneda: 'USD', etiquetaMoneda: 'REF', icono: Banknote, referencia: false },
		{ id: 'pago-movil', metodo: 'Pago Móvil', moneda: 'BS', etiquetaMoneda: 'Bs', icono: Smartphone, referencia: true },
		{ id: 'punto', metodo: 'Punto de Venta', moneda: 'BS', etiquetaMoneda: 'Bs', icono: CreditCard, referencia: false },
		{ id: 'efectivo-bs', metodo: 'Efectivo Bs', moneda: 'BS', etiquetaMoneda: 'Bs', icono: Landmark, referencia: false },
		{ id: 'zelle', metodo: 'Zelle', moneda: 'USD', etiquetaMoneda: 'REF', icono: Send, referencia: true }
	];

	let tasa = $derived(tasaActual());
	let tasaRef = $derived(tasaRefActual());
	let totales = $derived(calcularTotales(pos.carrito, tasa.valor, tasaRef));
	let errorCarrito = $derived(validarCarrito(pos.carrito));
	let incluyeBsFijo = $derived(pos.carrito.some((item) => item.moneda_precio === 'BS'));
	let incluyeRefProtegido = $derived(pos.carrito.some((item) => item.usa_ref));

	let clienteNombre = $state('');
	let clienteDoc = $state('');
	let modo = $state('simple');
	let metodoId = $state('efectivo-usd');
	let recibido = $state('');
	let referencia = $state('');
	let pagosMixtos = $state([]);
	let cobrando = $state(false);

	let opcion = $derived(OPCIONES.find((item) => item.id === metodoId) ?? OPCIONES[0]);
	let totalMetodo = $derived(opcion.moneda === 'USD' ? totales.total_usd : totales.total_bs);
	let recibidoNumero = $derived(Number(recibido) || 0);
	let sinRecibido = $derived(String(recibido).trim() === '');
	let montoRecibido = $derived(sinRecibido ? totalMetodo : recibidoNumero);
	let diferencia = $derived(redondearMoneda(montoRecibido - totalMetodo));
	let cambioUsd = $derived(
		opcion.moneda === 'USD' ? diferencia : tasa.valor > 0 ? redondearMoneda(diferencia / tasa.valor) : 0
	);
	let cambioBs = $derived(
		opcion.moneda === 'BS' ? diferencia : redondearMoneda(diferencia * tasa.valor)
	);
	let resumenMixto = $derived(calcularResumenPagos(pagosMixtos, totales.total_usd, tasa.valor));

	let errorSimple = $derived.by(() => {
		if (pos.carrito.length === 0) return 'Agrega al menos un producto.';
		if (tasa.valor <= 0) return 'La tasa de cambio no es válida.';
		if (errorCarrito) return errorCarrito;
		if (!sinRecibido && recibidoNumero > 0 && montoRecibido < totalMetodo - 0.01) {
			return 'El monto recibido no cubre el total.';
		}
		return null;
	});

	let errorMixto = $derived.by(() => {
		if (pos.carrito.length === 0) return 'Agrega al menos un producto.';
		if (tasa.valor <= 0) return 'La tasa de cambio no es válida.';
		if (errorCarrito) return errorCarrito;
		return validarPagos(pagosMixtos, totales.total_usd, tasa.valor);
	});

	function activarMixto() {
		modo = 'mixto';
		if (pagosMixtos.length === 0) {
			const mitadUsd = redondearMoneda(totales.total_usd / 2);
			pagosMixtos = [
				{
					opcion_id: 'efectivo-usd',
					metodo: 'Efectivo Divisa',
					moneda: 'USD',
					monto: mitadUsd,
					referencia: ''
				},
				{
					opcion_id: 'pago-movil',
					metodo: 'Pago Móvil',
					moneda: 'BS',
					monto: redondearMoneda((totales.total_usd - mitadUsd) * tasa.valor),
					referencia: ''
				}
			];
		}
	}

	function cambiarMetodoLinea(indice, opcionId) {
		const nueva = OPCIONES.find((item) => item.id === opcionId);
		if (!nueva) return;
		pagosMixtos = editarLineaPago(
			pagosMixtos,
			indice,
			{ opcion_id: nueva.id, metodo: nueva.metodo, moneda: nueva.moneda },
			tasa.valor
		);
	}

	function actualizarMonto(indice, valor) {
		pagosMixtos = editarLineaPago(pagosMixtos, indice, { monto: valor }, tasa.valor);
	}

	function actualizarReferencia(indice, valor) {
		pagosMixtos = editarLineaPago(pagosMixtos, indice, { referencia: valor }, tasa.valor);
	}

	function agregarMetodo() {
		pagosMixtos = agregarLineaPago(pagosMixtos, OPCIONES[1], totales.total_usd, tasa.valor);
	}

	function quitarMetodo(indice) {
		pagosMixtos = quitarLineaPago(pagosMixtos, indice);
	}

	function reiniciarCobro() {
		clienteNombre = '';
		clienteDoc = '';
		modo = 'simple';
		metodoId = 'efectivo-usd';
		recibido = '';
		referencia = '';
		pagosMixtos = [];
	}

	function cerrar() {
		ui.carritoAbierto = false;
	}

	async function cobrar() {
		if (cobrando) return;
		const error = modo === 'simple' ? errorSimple : errorMixto;
		if (error) {
			notificar(error, 'error');
			return;
		}

		const pagos =
			modo === 'simple'
				? [
						{
							metodo: opcion.metodo,
							moneda: opcion.moneda,
							monto: totalMetodo,
							referencia: referencia.trim()
						}
					]
				: pagosMixtos
						.filter((pago) => Number(pago.monto) > 0)
						.map((pago) => ({
							metodo: pago.metodo,
							moneda: pago.moneda,
							monto: Number(pago.monto),
							referencia: String(pago.referencia ?? '').trim()
						}));

		cobrando = true;
		try {
			const venta = await registrarVenta({
				items: pos.carrito.map((item) => ({
					producto_id: item.producto_id,
					cantidad: item.cantidad
				})),
				pagos,
				tipoTasa: pos.tipoTasa,
				cliente_nombre: clienteNombre,
				cliente_doc: clienteDoc
			});

			const cambio = modo === 'simple' && !sinRecibido && montoRecibido > totalMetodo ? diferencia : 0;
			const detalle = {
				venta,
				cambio,
				cambioUsd,
				cambioBs,
				recibido: modo === 'simple' && !sinRecibido && recibidoNumero > 0 ? recibidoNumero : null,
				moneda: opcion.moneda
			};

			vaciarCarrito();
			reiniciarCobro();
			await recargarTodo();
			cerrar();
			alCobrar(detalle);
			notificar('Venta registrada correctamente.', 'success');
		} catch (errorVenta) {
			notificar(errorVenta.message, 'error');
		} finally {
			cobrando = false;
		}
	}
</script>

<aside
	class="transicion-cajon fixed inset-y-0 right-0 z-50 flex w-full max-w-[380px] shrink-0 flex-col border-l border-slate-200/80 bg-white lg:static lg:z-auto lg:h-full lg:w-[390px] lg:translate-x-0 xl:w-[415px] {ui.carritoAbierto
		? 'translate-x-0'
		: 'translate-x-full'}"
	aria-label="Detalle de venta"
>
	<div class="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3.5">
		<div class="flex items-center gap-2.5">
			<div class="bg-brand-soft text-brand flex h-8 w-8 items-center justify-center rounded-xl">
				<ShoppingBag class="h-4 w-4" />
			</div>
			<div>
				<h3 class="text-sm leading-tight font-extrabold text-slate-900">Detalle de Venta</h3>
				<p class="text-[11px] text-slate-500">
					{pos.carrito.length} línea(s) en {sucursalActiva()?.nombre ?? 'la sede'}
				</p>
			</div>
		</div>
		<div class="flex items-center gap-1">
			{#if pos.carrito.length > 0}
				<button
					type="button"
					class="transicion-ui pulso-tactil min-h-[34px] rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
					onclick={vaciarCarrito}
				>
					Vaciar
				</button>
			{/if}
			<button
				type="button"
				class="transicion-ui pulso-tactil flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
				onclick={cerrar}
				aria-label="Cerrar carrito"
			>
				<X class="h-4 w-4" />
			</button>
		</div>
	</div>

	<div class="shrink-0 space-y-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
		<div class="flex items-center justify-between gap-2">
			<span class="text-[11px] font-bold text-slate-600">Tasa de cobro</span>
			<div class="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
				<button
					type="button"
					class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {pos.tipoTasa === 'bcv'
						? 'bg-brand font-bold text-white shadow-sm'
						: 'font-semibold text-slate-600 hover:text-slate-900'}"
					onclick={() => cambiarTipoTasa('bcv')}
				>
					BCV · {formatearBs(pos.sesion?.tasas?.global?.valor ?? 0).replace('Bs ', '')}
				</button>
				<button
					type="button"
					class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {pos.tipoTasa === 'paralela'
						? 'bg-brand font-bold text-white shadow-sm'
						: 'font-semibold text-slate-600 hover:text-slate-900'}"
					onclick={() => cambiarTipoTasa('paralela')}
				>
					Ref. · {formatearBs(pos.sesion?.tasas?.paralela?.valor ?? 0).replace('Bs ', '')}
				</button>
			</div>
		</div>

		<div class="grid grid-cols-2 gap-1.5">
			<input
				type="text"
				placeholder="Cliente (opcional)"
				class="ring-brand rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs placeholder:text-slate-500"
				bind:value={clienteNombre}
				aria-label="Nombre del cliente"
			/>
			<input
				type="text"
				placeholder="C.I. / RIF"
				class="ring-brand rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs placeholder:text-slate-500"
				bind:value={clienteDoc}
				aria-label="Cédula o RIF del cliente"
			/>
		</div>
	</div>

	<div class="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
		{#if pos.carrito.length === 0}
			<div class="flex h-full min-h-[150px] flex-col items-center justify-center px-4 text-center">
				<div class="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
					<ShoppingCart class="h-5 w-5" />
				</div>
				<p class="text-xs font-bold text-slate-800">Caja lista para facturar</p>
				<p class="mt-1 text-[11px] text-slate-500">
					Toca cualquier producto del catálogo para agregarlo aquí.
				</p>
			</div>
		{:else}
			{#each pos.carrito as item (item.producto_id)}
				{@const fijo = item.moneda_precio === 'BS'}
				<div
					animate:flip={{ duration: 220, easing: cubicOut }}
					in:transicionItem={{ duracion: 210, desplazamiento: -6 }}
					out:fade={{ duration: 150, easing: cubicOut }}
					class="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5"
				>
					<div class="flex items-start gap-2.5">
						<div
							class="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
						>
							<VisualProducto producto={item} />
						</div>
						<div class="min-w-0 flex-1">
							<div class="flex items-start justify-between gap-1">
								<p class="line-clamp-2 text-xs leading-tight font-bold text-slate-900">
									{item.nombre}
								</p>
								<button
									type="button"
									class="transicion-ui pulso-tactil flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
									onclick={() => quitarDelCarrito(item.producto_id)}
									aria-label="Quitar {item.nombre}"
								>
									<Trash2 class="h-3.5 w-3.5" />
								</button>
							</div>
							<div class="mt-0.5 flex items-center gap-1.5">
								{#if fijo}
									<span class="rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-extrabold text-indigo-800">
										Bs Fijo
									</span>
									<span class="text-[10px] text-slate-600">
										{formatearBs(item.precio_unit_bs)} / {item.unidad_venta}
									</span>
								{:else if item.usa_ref}
									<span class="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900">
										Ref.
									</span>
									<span class="text-[10px] text-slate-600">
										{formatearRef(item.precio_unit_usd)} / {item.unidad_venta}
									</span>
								{:else}
									<span class="text-[10px] text-slate-600">
										{formatearRef(item.precio_unit_usd)} / {item.unidad_venta}
									</span>
								{/if}
							</div>
						</div>
					</div>

					<div class="flex items-center justify-between gap-2">
						<div class="flex items-center gap-1">
							<div class="flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
								<button
									type="button"
									class="transicion-ui pulso-tactil flex h-8 w-8 items-center justify-center text-sm font-bold text-slate-700 hover:bg-slate-100 sm:h-7 sm:w-7"
									onclick={() =>
										cambiarCantidadCarrito(
											item.producto_id,
											Math.max(
												item.tipo_producto === 'granel' ? 0.05 : 1,
												Number(item.cantidad) - (item.tipo_producto === 'granel' ? 0.5 : 1)
											)
										)}
									aria-label="Restar cantidad"
								>
									-
								</button>
								<input
									type="number"
									class="h-8 w-12 border-x border-slate-200 bg-white text-center text-xs font-extrabold text-slate-800 sm:h-7"
									value={item.cantidad}
									min={item.tipo_producto === 'granel' ? 0.05 : 1}
									step={item.tipo_producto === 'granel' ? 0.05 : 1}
									onchange={(evento) =>
										cambiarCantidadCarrito(item.producto_id, evento.currentTarget.value)}
									aria-label="Cantidad de {item.nombre}"
								/>
								<button
									type="button"
									class="transicion-ui pulso-tactil flex h-8 w-8 items-center justify-center text-sm font-bold text-slate-700 hover:bg-slate-100 sm:h-7 sm:w-7"
									onclick={() =>
										cambiarCantidadCarrito(
											item.producto_id,
											Number(item.cantidad) + (item.tipo_producto === 'granel' ? 0.5 : 1)
										)}
									aria-label="Sumar cantidad"
								>
									+
								</button>
							</div>
							{#if item.tipo_producto === 'granel'}
								<button
									type="button"
									class="transicion-ui pulso-tactil rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
									onclick={() => cambiarCantidadCarrito(item.producto_id, Number(item.cantidad) + 0.5)}
								>
									+0.5
								</button>
								<button
									type="button"
									class="transicion-ui pulso-tactil rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
									onclick={() => cambiarCantidadCarrito(item.producto_id, Number(item.cantidad) + 1)}
								>
									+1kg
								</button>
							{/if}
						</div>

						<div class="text-right leading-tight">
							<div class="text-xs font-extrabold {fijo ? 'text-indigo-700' : 'text-slate-900'}">
								{fijo ? formatearBs(item.subtotal_bs) : formatearRef(item.subtotal_usd)}
							</div>
							<div class="text-[10px] font-medium text-slate-500">
								{fijo ? `≈ ${formatearRef(item.subtotal_usd)}` : formatearBs(item.subtotal_bs)}
							</div>
						</div>
					</div>

					{#if item.tipo_producto !== 'servicio' && Number(item.cantidad) > Number(item.stock_sede)}
						<p class="flex items-center gap-1 text-[9px] font-bold text-rose-600">
							<AlertTriangle class="h-3 w-3" />
							Supera el stock disponible ({formatearCantidad(item.stock_sede, item.unidad_venta)}).
						</p>
					{/if}
				</div>
			{/each}
		{/if}
	</div>

	<div class="safe-bottom shrink-0 space-y-3 border-t border-slate-200/80 bg-white p-4">
		<div class="space-y-1 rounded-2xl border border-slate-200/80 bg-slate-50 p-3">
			<div class="flex items-baseline justify-between">
				<span class="text-xs font-semibold text-slate-600">Total REF (equiv.)</span>
				<span class="text-lg font-extrabold text-slate-900">{formatearRef(totales.total_usd)}</span>
			</div>
			<div class="flex items-baseline justify-between">
				<span class="text-xs font-semibold text-slate-600">Total Bolívares</span>
				<span class="text-brand text-base font-extrabold">{formatearBs(totales.total_bs)}</span>
			</div>
			{#if incluyeBsFijo}
				<div
					class="flex items-center gap-1 border-t border-slate-200/70 pt-1 text-[10px] font-semibold text-indigo-700"
				>
					<Pin class="h-3 w-3 shrink-0" />
					<span>Incluye ítem(s) con Bs Fijo inmune a cambios de tasa.</span>
				</div>
			{/if}
			{#if incluyeRefProtegido}
				<div
					class="flex items-center gap-1 border-t border-slate-200/70 pt-1 text-[10px] font-semibold text-amber-800"
				>
					<span>Incluye ítem(s) con ajuste cambiario Ref. protegido.</span>
				</div>
			{/if}
		</div>

		<div class="space-y-2">
			<div class="grid grid-cols-2 rounded-xl border border-slate-200/60 bg-slate-100 p-1">
				<button
					type="button"
					class="transicion-ui pulso-tactil min-h-[34px] rounded-lg py-1.5 text-xs {modo === 'simple'
						? 'bg-white font-bold text-slate-900 shadow-sm'
						: 'font-semibold text-slate-600 hover:text-slate-900'}"
					onclick={() => (modo = 'simple')}
				>
					Pago simple
				</button>
				<button
					type="button"
					class="transicion-ui pulso-tactil min-h-[34px] rounded-lg py-1.5 text-xs {modo === 'mixto'
						? 'bg-white font-bold text-slate-900 shadow-sm'
						: 'font-semibold text-slate-600 hover:text-slate-900'}"
					onclick={activarMixto}
				>
					Pago mixto
				</button>
			</div>

			{#if modo === 'simple'}
				<div class="space-y-1.5">
					<select
						class="ring-brand w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
						value={metodoId}
						onchange={(evento) => {
							metodoId = evento.currentTarget.value;
							recibido = '';
							referencia = '';
						}}
						aria-label="Método de pago"
					>
						{#each OPCIONES as metodo}
							<option value={metodo.id}>{metodo.metodo} ({metodo.etiquetaMoneda})</option>
						{/each}
					</select>

					<div class="grid gap-1.5 {opcion.referencia ? 'grid-cols-2' : 'grid-cols-1'}">
						<input
							type="number"
							min="0"
							step="0.01"
							class="ring-brand rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs placeholder:text-slate-500"
							placeholder="Recibido en {opcion.etiquetaMoneda} (opcional)"
							aria-label="Monto recibido"
							bind:value={recibido}
						/>
						{#if opcion.referencia}
							<input
								type="text"
								class="ring-brand rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs placeholder:text-slate-500"
								placeholder="Ref. {opcion.metodo}"
								aria-label="Número de referencia"
								bind:value={referencia}
							/>
						{/if}
					</div>

					{#if recibidoNumero > 0 && totales.total_usd > 0}
						<div
							class="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-bold {diferencia <
							-0.01
								? 'border border-amber-200 bg-amber-50 text-amber-800'
								: 'border border-emerald-200 bg-emerald-50 text-emerald-800'}"
						>
							<span>{diferencia < -0.01 ? 'Falta por pagar:' : 'Vuelto:'}</span>
							<span>
								{formatearRef(Math.abs(cambioUsd))} / {formatearBs(Math.abs(cambioBs))}
							</span>
						</div>
					{/if}
				</div>
			{:else}
				<div class="space-y-2">
					<div class="scroll-thin max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
						{#each pagosMixtos as pago, indice}
							{@const meta = OPCIONES.find((item) => item.id === pago.opcion_id) ?? OPCIONES[0]}
							<div class="space-y-1 rounded-xl border border-slate-200/80 bg-slate-50 p-2">
								<div class="flex items-center gap-1.5">
									<select
										class="ring-brand flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700"
										value={pago.opcion_id ?? 'efectivo-usd'}
										onchange={(evento) => cambiarMetodoLinea(indice, evento.currentTarget.value)}
										aria-label="Método de pago mixto"
									>
										{#each OPCIONES as metodo}
											<option value={metodo.id}>{metodo.metodo} ({metodo.etiquetaMoneda})</option>
										{/each}
									</select>
									<input
										type="number"
										min="0"
										step="0.01"
										class="ring-brand w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-[11px] font-extrabold"
										placeholder={meta.etiquetaMoneda}
										value={pago.monto}
										oninput={(evento) => actualizarMonto(indice, evento.currentTarget.value)}
										aria-label="Monto del pago"
									/>
									{#if pagosMixtos.length > 1}
										<button
											type="button"
											class="transicion-ui pulso-tactil flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
											onclick={() => quitarMetodo(indice)}
											aria-label="Quitar pago"
										>
											<X class="h-3.5 w-3.5" />
										</button>
									{/if}
								</div>
								{#if meta.referencia}
									<input
										type="text"
										class="ring-brand w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] placeholder:text-slate-500"
										placeholder="Ref. {meta.metodo} (opcional)"
										aria-label="Referencia de {meta.metodo}"
										value={pago.referencia}
										oninput={(evento) => actualizarReferencia(indice, evento.currentTarget.value)}
									/>
								{/if}
							</div>
						{/each}
					</div>

					<div class="flex items-center justify-between gap-2">
						<button
							type="button"
							class="text-brand-dark inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
							onclick={agregarMetodo}
						>
							<PlusCircle class="h-3.5 w-3.5" />
							<span>Agregar pago</span>
						</button>
						{#if totales.total_usd > 0}
							{#if resumenMixto.restante_usd > 0.01}
								<span class="text-right text-[11px] font-extrabold text-amber-700">
									Falta: {formatearRef(resumenMixto.restante_usd)} ({formatearBs(resumenMixto.restante_bs)})
								</span>
							{:else if resumenMixto.restante_usd < -0.01}
								<span class="text-right text-[11px] font-extrabold text-emerald-700">
									Vuelto: {formatearRef(Math.abs(resumenMixto.restante_usd))} ({formatearBs(
										Math.abs(resumenMixto.restante_bs)
									)})
								</span>
							{:else}
								<span class="text-[11px] font-extrabold text-emerald-700">Pago exacto ✓</span>
							{/if}
						{/if}
					</div>
				</div>
			{/if}
		</div>

		{#if (modo === 'simple' ? errorSimple : errorMixto) && pos.carrito.length > 0}
			<p class="flex items-start gap-1 text-[10px] font-bold text-amber-700">
				<AlertTriangle class="mt-0.5 h-3 w-3 shrink-0" />
				{modo === 'simple' ? errorSimple : errorMixto}
			</p>
		{/if}

		<button
			type="button"
			class="btn-brand shadow-brand flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold disabled:shadow-none"
			disabled={cobrando || Boolean(modo === 'simple' ? errorSimple : errorMixto)}
			onclick={cobrar}
		>
			<CheckCircle2 class="h-4 w-4" />
			{cobrando ? 'Registrando…' : 'Cobrar Venta'}
		</button>
	</div>
</aside>
