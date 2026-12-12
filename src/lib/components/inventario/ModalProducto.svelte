<!--
Archivo: lib/components/inventario/ModalProducto.svelte
Propósito: Crear/editar producto con costo en USD o Bs, tasa de compra congelada, ajuste Ref., % ganancia e historial.
Importa de: lucide-svelte, comunes/Modal.svelte, comunes/VisualProducto.svelte, db/operaciones.js y utilidades.
Usado por: routes/inventario/+page.svelte.
-->
<script>
	import { untrack } from 'svelte';
	import {
		Camera,
		DollarSign,
		History,
		Image,
		Percent,
		Pin,
		ShieldCheck,
		Trash2
	} from 'lucide-svelte';
	import Modal from '#lib/components/comunes/Modal.svelte';
	import VisualProducto from '#lib/components/comunes/VisualProducto.svelte';
	import { crearProducto, editarProducto } from '#lib/db/operaciones.js';
	import { notificar, pos, recargarTodo } from '#lib/estado/pos.svelte.js';
	import {
		enriquecerHistorialCostos,
		formatearBs,
		formatearFechaHora,
		formatearNumero,
		formatearRef,
		formatearUsd,
		redondearMoneda
	} from '#lib/utilidades/formato.js';
	import { comprimirImagenLocal } from '#lib/utilidades/imagenes.js';

	let { abierto = false, producto = null, alCerrar = () => {} } = $props();

	const PORCENTAJES_SUGERIDOS = [20, 30, 40, 50, 70, 100];

	let nombre = $state('');
	let sku = $state('');
	let categoria = $state('Accesorios');
	let tipo_producto = $state('unidad');
	let unidad_venta = $state('und');
	let moneda_precio = $state('USD');
	let referencia_tasa = $state('bcv');
	let precio_usd = $state('');
	let precio_bs_fijo = $state('');

	// Costo flexible en USD o Bs + tasa a la que se compró esa factura
	let costo_moneda = $state('USD');
	let costo_ingresado = $state('');
	let tasa_compra_tipo = $state('bcv');
	let tasa_compra_manual = $state('');
	let ganancia_pct = $state('');

	let imagenData = $state(null);
	let stocks = $state({});
	let guardando = $state(false);
	let inputImagen;

	let editando = $derived(Boolean(producto?.id));
	let esServicio = $derived(tipo_producto === 'servicio');
	let tasaBcv = $derived(Number(pos.sesion?.tasas?.global?.valor ?? 55) || 55);
	let tasaRef = $derived(Number(pos.sesion?.tasas?.paralela?.valor ?? tasaBcv) || tasaBcv);

	let tasaCompraEfectiva = $derived(
		tasa_compra_tipo === 'bcv'
			? tasaBcv
			: tasa_compra_tipo === 'ref'
				? tasaRef
				: Number(tasa_compra_manual) > 0
					? Number(tasa_compra_manual)
					: tasaRef
	);

	let montoCosto = $derived(Number(costo_ingresado) || 0);
	let costoUsdReal = $derived(
		costo_moneda === 'USD'
			? redondearMoneda(montoCosto)
			: tasaCompraEfectiva > 0
				? redondearMoneda(montoCosto / tasaCompraEfectiva)
				: 0
	);
	let costoBsReal = $derived(
		costo_moneda === 'BS'
			? redondearMoneda(montoCosto)
			: tasaCompraEfectiva > 0
				? redondearMoneda(montoCosto * tasaCompraEfectiva)
				: 0
	);
	let costoUsdEquivBcv = $derived(tasaBcv > 0 ? redondearMoneda(costoBsReal / tasaBcv) : costoUsdReal);
	let brechaCompraPct = $derived(
		tasaBcv > 0 && tasaCompraEfectiva > 0
			? redondearMoneda(((tasaCompraEfectiva - tasaBcv) / tasaBcv) * 100)
			: 0
	);

	let valorUsd = $derived(Number(precio_usd) || 0);
	let valorBs = $derived(Number(precio_bs_fijo) || 0);

	// Precio final en Bs y ganancia real en ambas monedas (comparando contra costo real de reposición).
	let tasaVentaProducto = $derived(referencia_tasa === 'ref' ? tasaRef : tasaBcv);
	let precioVentaBs = $derived(
		moneda_precio === 'BS' ? redondearMoneda(valorBs) : redondearMoneda(valorUsd * tasaVentaProducto)
	);
	let precioVentaRefBcv = $derived(tasaBcv > 0 ? redondearMoneda(precioVentaBs / tasaBcv) : valorUsd);
	let gananciaBs = $derived(redondearMoneda(precioVentaBs - costoBsReal));
	let gananciaUsd = $derived(
		tasaCompraEfectiva > 0
			? redondearMoneda(precioVentaBs / tasaCompraEfectiva - costoUsdReal)
			: redondearMoneda(valorUsd - costoUsdReal)
	);
	let gananciaRealPct = $derived(
		costoBsReal > 0 ? redondearMoneda((gananciaBs / costoBsReal) * 100) : null
	);

	let historialCostos = $derived(
		enriquecerHistorialCostos(producto?.historial_costos, tasaBcv)
	);

	function calcularMarkupInicial(prod) {
		if (!prod) return '';
		if (prod.margen_objetivo_pct !== null && prod.margen_objetivo_pct !== undefined) {
			return prod.margen_objetivo_pct;
		}
		const costo = Number(prod.costo_usd ?? 0);
		if (costo <= 0) return '';
		const precioRef =
			prod.moneda_precio === 'BS'
				? Number(prod.precio_bs_fijo ?? 0) / tasaBcv
				: Number(prod.precio_usd ?? 0);
		if (precioRef <= 0) return '';
		return redondearMoneda(((precioRef - costo) / costo) * 100);
	}

	$effect(() => {
		if (!abierto) return;
		const prod = producto;
		untrack(() => {
			nombre = prod?.nombre ?? '';
			sku = prod?.sku ?? `PRD-${String(pos.catalogo.length + 1).padStart(3, '0')}`;
			categoria = prod?.categoria ?? 'Accesorios';
			tipo_producto = prod?.tipo_producto ?? 'unidad';
			unidad_venta = prod?.unidad_venta ?? 'und';
			moneda_precio = prod?.moneda_precio ?? 'USD';
			referencia_tasa = prod?.referencia_tasa === 'ref' ? 'ref' : 'bcv';
			precio_usd = prod?.precio_usd ?? '';
			precio_bs_fijo = prod?.precio_bs_fijo ?? '';

			const monedaInicial = prod?.costo_moneda === 'BS' ? 'BS' : 'USD';
			costo_moneda = monedaInicial;
			tasa_compra_tipo = ['bcv', 'ref', 'manual'].includes(prod?.tasa_compra_tipo)
				? prod.tasa_compra_tipo
				: 'bcv';
			tasa_compra_manual =
				prod?.tasa_compra_tipo === 'manual' && prod?.tasa_compra_valor
					? prod.tasa_compra_valor
					: tasaRef;
			costo_ingresado =
				monedaInicial === 'BS'
					? (prod?.costo_bs ?? '')
					: (prod?.costo_usd ?? '');
			ganancia_pct = calcularMarkupInicial(prod);

			imagenData = prod?.imagen_data ?? null;
			stocks = Object.fromEntries(
				(pos.sesion?.sucursales ?? []).map((sucursal) => [
					sucursal.id,
					{
						stock: prod?.inventario?.[sucursal.id]?.stock ?? 10,
						minimo: prod?.inventario?.[sucursal.id]?.stock_minimo ?? 5
					}
				])
			);
		});
	});

	function cambiarTipo(evento) {
		tipo_producto = evento.currentTarget.value;
		if (tipo_producto === 'granel') unidad_venta = 'kg';
		if (tipo_producto === 'unidad') unidad_venta = 'und';
		if (tipo_producto === 'paquete') unidad_venta = 'paquete';
		if (tipo_producto === 'servicio') unidad_venta = 'servicio';
	}

	function elegirModoPrecio(moneda, refTipo = 'bcv') {
		moneda_precio = moneda;
		referencia_tasa = moneda === 'BS' ? 'bcv' : refTipo;
	}

	function cambiarMonedaCosto(nuevaMoneda) {
		if (nuevaMoneda === costo_moneda) return;
		const actual = Number(costo_ingresado) || 0;
		costo_moneda = nuevaMoneda;
		if (actual > 0 && tasaCompraEfectiva > 0) {
			costo_ingresado =
				nuevaMoneda === 'BS'
					? redondearMoneda(actual * tasaCompraEfectiva)
					: redondearMoneda(actual / tasaCompraEfectiva);
		}
	}

	function recalcularDesdePorcentaje(pctValor, costoBaseUsd = costoUsdReal, costoBaseBs = costoBsReal) {
		const pct = Number(pctValor);
		if (String(pctValor).trim() === '' || !Number.isFinite(pct) || pct < 0) return;

		if (moneda_precio === 'BS') {
			if (costoBaseBs > 0) {
				precio_bs_fijo = redondearMoneda(costoBaseBs * (1 + pct / 100));
			}
			return;
		}

		// Si el producto está en BCV pero se compró a tasa más alta, sugerimos sobre el costo ajustado.
		if (costoBaseBs > 0 && tasaVentaProducto > 0) {
			const ventaBsObjetivo = costoBaseBs * (1 + pct / 100);
			precio_usd = redondearMoneda(ventaBsObjetivo / tasaVentaProducto);
		} else if (costoBaseUsd > 0) {
			precio_usd = redondearMoneda(costoBaseUsd * (1 + pct / 100));
		}
	}

	function alCambiarCosto(valor) {
		costo_ingresado = valor;
		const num = Number(valor) || 0;
		const usd =
			costo_moneda === 'USD'
				? redondearMoneda(num)
				: tasaCompraEfectiva > 0
					? redondearMoneda(num / tasaCompraEfectiva)
					: 0;
		const bs =
			costo_moneda === 'BS'
				? redondearMoneda(num)
				: tasaCompraEfectiva > 0
					? redondearMoneda(num * tasaCompraEfectiva)
					: 0;
		if (moneda_precio !== 'BS' && num > 0 && String(ganancia_pct).trim() !== '') {
			recalcularDesdePorcentaje(ganancia_pct, usd, bs);
		}
	}

	function aplicarPorcentaje(pctValor) {
		ganancia_pct = pctValor;
		recalcularDesdePorcentaje(pctValor);
	}

	function alCambiarPrecioUsd(valor) {
		precio_usd = valor;
		const precio = Number(valor);
		if (costoBsReal > 0 && precio > 0 && tasaVentaProducto > 0) {
			const ventaBs = precio * tasaVentaProducto;
			ganancia_pct = redondearMoneda(((ventaBs - costoBsReal) / costoBsReal) * 100);
		} else if (costoUsdReal > 0 && precio > 0) {
			ganancia_pct = redondearMoneda(((precio - costoUsdReal) / costoUsdReal) * 100);
		}
	}

	function alCambiarPrecioBs(valor) {
		precio_bs_fijo = valor;
		const bs = Number(valor);
		if (costoBsReal > 0 && bs > 0) {
			ganancia_pct = redondearMoneda(((bs - costoBsReal) / costoBsReal) * 100);
		}
	}

	async function subirImagen(evento) {
		const archivo = evento.currentTarget.files?.[0];
		evento.currentTarget.value = '';
		if (!archivo) return;
		try {
			imagenData = await comprimirImagenLocal(archivo);
		} catch (error) {
			notificar(error.message, 'error');
		}
	}

	async function guardar(evento) {
		evento.preventDefault();
		if (guardando) return;
		guardando = true;
		try {
			const inventario = Object.fromEntries(
				Object.entries(stocks).map(([sede, registro]) => [
					sede,
					esServicio
						? { stock: 0, stock_minimo: 0 }
						: {
								stock: Number(registro.stock) || 0,
								stock_minimo: Number(registro.minimo) || 0
							}
				])
			);

			const pctNum = Number(ganancia_pct);
			const datos = {
				nombre,
				sku,
				categoria,
				tipo_producto,
				unidad_venta,
				moneda_precio,
				referencia_tasa: moneda_precio === 'BS' ? 'bcv' : referencia_tasa,
				precio_usd: moneda_precio === 'USD' ? Number(precio_usd) : null,
				precio_bs_fijo: moneda_precio === 'BS' ? Number(precio_bs_fijo) : null,
				costo_usd: costoUsdReal,
				costo_bs: costoBsReal > 0 ? costoBsReal : null,
				costo_moneda,
				tasa_compra_tipo,
				tasa_compra_valor: tasaCompraEfectiva,
				margen_objetivo_pct:
					String(ganancia_pct).trim() !== '' && Number.isFinite(pctNum) && pctNum >= 0
						? redondearMoneda(pctNum)
						: null,
				imagen_data: imagenData,
				inventario
			};

			if (editando) {
				await editarProducto(producto.id, datos);
			} else {
				await crearProducto(datos);
			}

			await recargarTodo();
			notificar(editando ? 'Producto actualizado.' : 'Producto creado.', 'success');
			alCerrar();
		} catch (error) {
			notificar(error.message, 'error');
		} finally {
			guardando = false;
		}
	}
</script>

<input
	bind:this={inputImagen}
	type="file"
	accept="image/*"
	class="hidden"
	aria-hidden="true"
	tabindex="-1"
	onchange={subirImagen}
/>

<Modal
	{abierto}
	titulo={editando ? `Editar: ${producto.nombre}` : 'Nuevo Producto / Servicio'}
	ancho="max-w-xl"
	{alCerrar}
>
	<form onsubmit={guardar} class="space-y-4">
		<div class="flex flex-col items-start gap-4 sm:flex-row">
			<div class="flex shrink-0 flex-col items-center gap-2">
				<div
					class="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
				>
					{#if imagenData}
						<img src={imagenData} alt="Foto del producto" class="h-full w-full object-cover" />
					{:else if editando}
						<VisualProducto {producto} imagen={null} />
					{:else}
						<Image class="h-7 w-7 text-slate-300" />
					{/if}
				</div>
				<div class="flex items-center gap-1">
					<button
						type="button"
						class="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-200/80"
						onclick={() => inputImagen?.click()}
					>
						<Camera class="h-3.5 w-3.5" />
						<span>Subir foto</span>
					</button>
					{#if imagenData}
						<button
							type="button"
							class="transicion-ui pulso-tactil flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
							onclick={() => (imagenData = null)}
							title="Quitar foto"
							aria-label="Quitar foto"
						>
							<Trash2 class="h-3.5 w-3.5" />
						</button>
					{/if}
				</div>
			</div>

			<div class="w-full flex-1 space-y-2.5">
				<label class="block">
					<span class="mb-1 block text-[11px] font-bold text-slate-700">
						Nombre del producto o servicio
					</span>
					<input
						class="input-base py-2 text-xs font-semibold"
						bind:value={nombre}
						required
						placeholder="Ej. Collar Nylon o Corte de Uñas"
					/>
				</label>
				<div class="grid grid-cols-2 gap-2">
					<label class="block">
						<span class="mb-1 block text-[11px] font-bold text-slate-700">Código del producto</span>
						<input
							class="input-base py-2 font-mono text-xs font-semibold uppercase"
							bind:value={sku}
							required
							placeholder="Ej. SRV-004"
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-[11px] font-bold text-slate-700">Categoría</span>
						<input
							list="categorias-pos"
							class="input-base py-2 text-xs font-semibold"
							bind:value={categoria}
							placeholder="Alimentos"
						/>
						<datalist id="categorias-pos">
							<option value="Alimentos"></option>
							<option value="Accesorios"></option>
							<option value="Higiene"></option>
							<option value="Servicios"></option>
						</datalist>
					</label>
				</div>
			</div>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="mb-1 block text-[11px] font-bold text-slate-600">Tipo de artículo</span>
				<select class="input-base py-2 text-xs font-semibold" value={tipo_producto} onchange={cambiarTipo}>
					<option value="unidad">Físico (unidad)</option>
					<option value="paquete">Físico (paquete)</option>
					<option value="granel">A granel (decimales kg)</option>
					<option value="servicio">Servicio (sin stock)</option>
				</select>
			</label>
			<label class="block">
				<span class="mb-1 block text-[11px] font-bold text-slate-600">Unidad de venta</span>
				<input
					list="unidades-pos"
					class="input-base py-2 text-xs font-semibold"
					bind:value={unidad_venta}
					placeholder="und, kg, paquete"
				/>
				<datalist id="unidades-pos">
					<option value="und"></option>
					<option value="kg"></option>
					<option value="paquete"></option>
					<option value="servicio"></option>
				</datalist>
			</label>
		</div>

		<!-- Bloque 1: Costo de compra (USD o Bs) + Tasa congelada del día (divulgación progresiva) -->
		<details
			class="rounded-2xl border border-slate-200/80 bg-slate-50"
			open={Boolean(montoCosto > 0)}
		>
			<summary
				class="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3.5 py-3 text-xs font-extrabold text-slate-800 select-none"
			>
				<div>
					<span class="text-[11px] tracking-wider text-slate-700 uppercase">
						1. Costo de Compra y Tasa (Solo Admin)
					</span>
					<p class="mt-0.5 text-[10px] font-medium text-slate-500">
						Opcional: coloca cuánto te costó para calcular tu % de ganancia y proteger la brecha.
					</p>
				</div>
				{#if montoCosto > 0}
					<span class="rounded-lg bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-700 shadow-xs">
						{formatearUsd(costoUsdReal)} · {formatearBs(costoBsReal)}
					</span>
				{:else}
					<span class="text-brand-dark text-[10px] font-bold">Desplegar</span>
				{/if}
			</summary>

			<div class="space-y-3 border-t border-slate-200/70 p-3.5">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="text-[11px] font-bold text-slate-600">Moneda de la factura del proveedor</span>
					<div class="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[10px]">
						<button
							type="button"
							class="transicion-ui pulso-tactil rounded-md px-2.5 py-1 font-extrabold {costo_moneda === 'USD'
								? 'bg-slate-900 text-white'
								: 'text-slate-600 hover:text-slate-900'}"
							onclick={() => cambiarMonedaCosto('USD')}
						>
							Factura en USD
						</button>
						<button
							type="button"
							class="transicion-ui pulso-tactil rounded-md px-2.5 py-1 font-extrabold {costo_moneda === 'BS'
								? 'bg-slate-900 text-white'
								: 'text-slate-600 hover:text-slate-900'}"
							onclick={() => cambiarMonedaCosto('BS')}
						>
							Factura en Bs
						</button>
					</div>
				</div>

				<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
					<label class="block">
						<span class="mb-1 block text-[11px] font-bold text-slate-700">
							Costo unitario ({costo_moneda === 'BS' ? 'Bs' : 'USD'})
						</span>
						<input
							type="number"
							min="0"
							step="0.01"
							placeholder={costo_moneda === 'BS' ? 'Ej. 5500' : 'Ej. 5.00'}
							class="input-base text-sm font-extrabold"
							value={costo_ingresado}
							oninput={(evento) => alCambiarCosto(evento.currentTarget.value)}
						/>
					</label>

					<div>
						<span class="mb-1 block text-[11px] font-bold text-slate-700">
							¿A qué tasa se compró?
						</span>
						<div class="grid grid-cols-3 gap-1">
							<button
								type="button"
								class="transicion-ui pulso-tactil rounded-lg border px-1.5 py-2 text-[10px] font-extrabold {tasa_compra_tipo ===
								'bcv'
									? 'border-brand bg-brand-soft text-brand-dark'
									: 'border-slate-200 bg-white text-slate-700'}"
								onclick={() => (tasa_compra_tipo = 'bcv')}
							>
								BCV
							</button>
							<button
								type="button"
								class="transicion-ui pulso-tactil rounded-lg border px-1.5 py-2 text-[10px] font-extrabold {tasa_compra_tipo ===
								'ref'
									? 'border-amber-500 bg-amber-50 text-amber-900'
									: 'border-slate-200 bg-white text-slate-700'}"
								onclick={() => (tasa_compra_tipo = 'ref')}
							>
								Tasa Ref.
							</button>
							<button
								type="button"
								class="transicion-ui pulso-tactil rounded-lg border px-1.5 py-2 text-[10px] font-extrabold {tasa_compra_tipo ===
								'manual'
									? 'border-slate-800 bg-slate-900 text-white'
									: 'border-slate-200 bg-white text-slate-700'}"
								onclick={() => (tasa_compra_tipo = 'manual')}
							>
								Otra tasa
							</button>
						</div>
					</div>
				</div>

				{#if tasa_compra_tipo === 'manual'}
					<label class="block">
						<span class="mb-1 block text-[11px] font-bold text-slate-700">
							Tasa exacta de la factura de compra (Bs por USD)
						</span>
						<input
							type="number"
							min="0.01"
							step="0.01"
							placeholder="Ej. 1100"
							class="input-base py-1.5 text-xs font-extrabold"
							bind:value={tasa_compra_manual}
						/>
					</label>
				{/if}

				{#if montoCosto > 0}
					<div
						class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px]"
					>
						<div>
							<span class="font-bold text-slate-800">
								{formatearUsd(costoUsdReal)} · {formatearBs(costoBsReal)}
							</span>
							<span class="text-slate-500"> (tasa {formatearBs(tasaCompraEfectiva)})</span>
						</div>
						{#if brechaCompraPct > 1}
							<span class="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
								Equiv. BCV: {formatearUsd(costoUsdEquivBcv)} (brecha +{brechaCompraPct}%)
							</span>
						{/if}
					</div>
				{/if}
			</div>
		</details>

		<!-- Bloque 2: Modo de Precio + Ajuste por brecha (Ref.) + % Ganancia -->
		<div class="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
			<div class="text-[11px] font-extrabold tracking-wider text-slate-500 uppercase">
				2. Modo de Venta y % Ganancia
			</div>

			<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
				<button
					type="button"
					class="transicion-ui pulso-tactil rounded-xl p-2.5 text-left {moneda_precio === 'USD' &&
					referencia_tasa === 'bcv'
						? 'border-brand bg-brand-soft text-brand-dark border-2'
						: 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}"
					onclick={() => elegirModoPrecio('USD', 'bcv')}
				>
					<div class="flex items-center gap-1 text-xs font-extrabold">
						<DollarSign class="h-3.5 w-3.5 shrink-0" />
						<span>Anclado BCV</span>
					</div>
					<p class="mt-0.5 text-[10px] opacity-90">Sigue la tasa oficial BCV</p>
				</button>

				<button
					type="button"
					class="transicion-ui pulso-tactil rounded-xl p-2.5 text-left {moneda_precio === 'USD' &&
					referencia_tasa === 'ref'
						? 'border-2 border-amber-600 bg-amber-50 text-amber-900'
						: 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}"
					onclick={() => elegirModoPrecio('USD', 'ref')}
				>
					<div class="flex items-center gap-1 text-xs font-extrabold">
						<ShieldCheck class="h-3.5 w-3.5 shrink-0" />
						<span>Protegido Ref.</span>
					</div>
					<p class="mt-0.5 text-[10px] opacity-90">Ajusta Bs a tasa Ref.</p>
				</button>

				<button
					type="button"
					class="transicion-ui pulso-tactil rounded-xl p-2.5 text-left {moneda_precio === 'BS'
						? 'border-2 border-indigo-600 bg-indigo-50 text-indigo-900'
						: 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}"
					onclick={() => elegirModoPrecio('BS', 'bcv')}
				>
					<div class="flex items-center gap-1 text-xs font-extrabold">
						<Pin class="h-3.5 w-3.5 shrink-0" />
						<span>Bs Fijo</span>
					</div>
					<p class="mt-0.5 text-[10px] opacity-90">Congelado en bolívares</p>
				</button>
			</div>

			{#if brechaCompraPct > 1 && moneda_precio === 'USD' && referencia_tasa === 'bcv'}
				<div
					class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"
				>
					<span class="font-semibold">
						Este producto se compró con brecha (+{brechaCompraPct}%).
					</span>
					<button
						type="button"
						class="rounded-lg bg-amber-600 px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-amber-700"
						onclick={() => {
							referencia_tasa = 'ref';
							if (String(ganancia_pct).trim() !== '') recalcularDesdePorcentaje(ganancia_pct);
						}}
					>
						Proteger con Ref.
					</button>
				</div>
			{/if}

			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
				<label class="block">
					<span class="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
						<span>% Ganancia sobre costo</span>
						<span class="text-[10px] font-medium text-slate-500">Opcional</span>
					</span>
					<div class="relative">
						<input
							type="number"
							min="0"
							step="0.01"
							placeholder="Ej. 30"
							class="input-base pr-8 text-sm font-extrabold"
							value={ganancia_pct}
							oninput={(evento) => aplicarPorcentaje(evento.currentTarget.value)}
						/>
						<Percent
							class="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
						/>
					</div>
				</label>

				{#if moneda_precio === 'USD'}
					<label class="block">
						<span class="mb-1 block text-[11px] font-bold text-slate-600">
							Precio final ({referencia_tasa === 'ref' ? 'REF protegido' : 'REF / BCV'})
						</span>
						<input
							type="number"
							min="0.01"
							step="0.01"
							placeholder="0.00"
							class="input-base text-sm font-extrabold"
							value={precio_usd}
							oninput={(evento) => alCambiarPrecioUsd(evento.currentTarget.value)}
							required
						/>
					</label>
				{:else}
					<label class="block">
						<span class="mb-1 block text-[11px] font-bold text-slate-600">
							Precio fijo congelado (Bs)
						</span>
						<input
							type="number"
							min="0.01"
							step="0.50"
							placeholder="0.00"
							class="input-base text-sm font-extrabold"
							value={precio_bs_fijo}
							oninput={(evento) => alCambiarPrecioBs(evento.currentTarget.value)}
							required
						/>
					</label>
				{/if}
			</div>

			<div class="flex flex-wrap items-center gap-1.5">
				<span class="text-[10px] font-bold text-slate-500">Sugeridos:</span>
				{#each PORCENTAJES_SUGERIDOS as pct}
					{@const activo = Number(ganancia_pct) === pct && String(ganancia_pct).trim() !== ''}
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg border px-2.5 py-1 text-[11px] font-extrabold {activo
							? 'border-brand bg-brand text-white'
							: 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'}"
						onclick={() => aplicarPorcentaje(pct)}
						disabled={montoCosto <= 0}
						title={montoCosto <= 0 ? 'Ingresa primero el costo' : `Aplicar +${pct}% sobre el costo`}
					>
						+{pct}%
					</button>
				{/each}
			</div>

			<!-- Vista previa bimoneda + ganancia real en USD y Bs -->
			<div
				class="space-y-1.5 rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-[11px]"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					{#if moneda_precio === 'BS'}
						<div>
							<span class="font-extrabold text-indigo-700">{formatearBs(valorBs)} congelados</span>
							<span class="text-slate-500"> (no sube con la tasa)</span>
						</div>
						<div class="text-right font-semibold text-slate-600">
							BCV: ≈ {formatearRef(valorBs / tasaBcv)}
						</div>
					{:else if referencia_tasa === 'ref'}
						<div>
							<span class="font-extrabold text-amber-800">{formatearBs(precioVentaBs)}</span>
							<span class="text-slate-500"> (Ref. {formatearNumero(valorUsd)} × {formatearNumero(tasaRef)})</span>
						</div>
						<div class="text-right font-semibold text-slate-600">
							Equiv. BCV: {formatearRef(precioVentaRefBcv)}
						</div>
					{:else}
						<div>
							<span class="text-brand font-extrabold">{formatearRef(valorUsd)}</span>
							<span class="text-slate-500"> (sigue BCV)</span>
						</div>
						<div class="text-right font-semibold text-slate-600">
							BCV: {formatearBs(valorUsd * tasaBcv)} · Ref.: {formatearBs(valorUsd * tasaRef)}
						</div>
					{/if}
				</div>

				{#if montoCosto > 0 && precioVentaBs > 0}
					<div
						class="flex flex-wrap items-center justify-between gap-1 border-t border-slate-100 pt-1.5 text-[11px] font-bold {gananciaBs < 0
							? 'text-rose-600'
							: 'text-emerald-700'}"
					>
						<span>Ganancia real por {unidad_venta || 'und'}:</span>
						<span>
							{gananciaUsd >= 0 ? '+' : ''}{formatearUsd(gananciaUsd)} /
							{gananciaBs >= 0 ? '+' : ''}{formatearBs(gananciaBs)}
							{#if gananciaRealPct !== null}
								({gananciaRealPct >= 0 ? '+' : ''}{formatearNumero(gananciaRealPct, 1)}%)
							{/if}
						</span>
					</div>
				{/if}
			</div>
		</div>

		{#if editando && historialCostos.length > 0}
			<details class="rounded-2xl border border-slate-200/80 bg-white">
				<summary
					class="flex cursor-pointer items-center justify-between px-3.5 py-2.5 text-xs font-extrabold text-slate-700 select-none"
				>
					<span class="inline-flex items-center gap-1.5">
						<History class="text-brand h-3.5 w-3.5" />
						Historial de costos y aumentos ({historialCostos.length})
					</span>
					{#if historialCostos[0]?.variacion_bs_pct !== null}
						<span
							class="rounded-md px-2 py-0.5 text-[10px] font-extrabold {historialCostos[0]
								.variacion_bs_pct > 0
								? 'bg-rose-50 text-rose-700'
								: 'bg-emerald-50 text-emerald-700'}"
						>
							Último cambio: {historialCostos[0].variacion_bs_pct > 0 ? '+' : ''}{historialCostos[0]
								.variacion_bs_pct}% Bs
						</span>
					{/if}
				</summary>
				<div class="max-h-40 space-y-1.5 overflow-y-auto border-t border-slate-100 p-3 text-[11px]">
					{#each historialCostos as reg}
						<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
							<div>
								<div class="font-bold text-slate-800">
									{formatearUsd(reg.costo_usd)} · {formatearBs(reg.costo_bs)}
									<span class="font-normal text-slate-500">
										(tasa {reg.tasa_compra_tipo.toUpperCase()} {formatearBs(reg.tasa_compra_valor)})
									</span>
								</div>
								<div class="text-[10px] text-slate-500">
									{formatearFechaHora(reg.fecha)} · Factura {reg.moneda_factura}
									{#if reg.cantidad_comprada}
										· +{reg.cantidad_comprada} {unidad_venta}
									{/if}
									{#if reg.brecha_pct > 1}
										· Equiv. BCV {formatearUsd(reg.costo_usd_bcv)} (+{reg.brecha_pct}%)
									{/if}
								</div>
							</div>
							{#if reg.variacion_usd_pct !== null || reg.variacion_bs_pct !== null}
								<div class="text-right text-[10px] font-extrabold">
									{#if reg.variacion_usd_pct !== null}
										<span class={reg.variacion_usd_pct > 0 ? 'text-rose-600' : 'text-emerald-700'}>
											{reg.variacion_usd_pct > 0 ? '▲' : '▼'} {Math.abs(reg.variacion_usd_pct)}% USD
										</span>
									{/if}
									{#if reg.variacion_bs_pct !== null}
										<span class="ml-1.5 {reg.variacion_bs_pct > 0 ? 'text-rose-600' : 'text-emerald-700'}">
											{reg.variacion_bs_pct > 0 ? '▲' : '▼'} {Math.abs(reg.variacion_bs_pct)}% Bs
										</span>
									{/if}
								</div>
							{/if}
						</div>
					{/each}
				</div>
			</details>
		{/if}

		{#if !esServicio}
			<div class="grid gap-2.5 sm:grid-cols-2">
				{#each pos.sesion?.sucursales ?? [] as sucursal}
					{#if stocks[sucursal.id]}
						<div class="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
							<p class="mb-1.5 text-[11px] font-bold text-slate-700">{sucursal.nombre}</p>
							<div class="grid grid-cols-2 gap-2">
								<label class="block">
									<span class="mb-1 block text-[10px] font-bold text-slate-500">Stock actual</span>
									<input
										type="number"
										min="0"
										step={tipo_producto === 'granel' ? 0.5 : 1}
										class="input-base py-1.5 text-xs font-bold"
										bind:value={stocks[sucursal.id].stock}
									/>
								</label>
								<label class="block">
									<span class="mb-1 block text-[10px] font-bold text-slate-500">Stock mínimo</span>
									<input
										type="number"
										min="0"
										step={tipo_producto === 'granel' ? 0.5 : 1}
										class="input-base py-1.5 text-xs font-bold"
										bind:value={stocks[sucursal.id].minimo}
									/>
								</label>
							</div>
						</div>
					{/if}
				{/each}
			</div>
		{/if}

		<div class="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
			<button
				type="button"
				class="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100"
				onclick={alCerrar}
			>
				Cancelar
			</button>
			<button
				type="submit"
				class="btn-brand shadow-brand rounded-xl px-4 py-2 text-xs font-bold"
				disabled={guardando}
			>
				{guardando ? 'Guardando…' : 'Guardar producto'}
			</button>
		</div>
	</form>
</Modal>
