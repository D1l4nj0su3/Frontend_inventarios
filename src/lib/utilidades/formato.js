// Archivo: lib/utilidades/formato.js
// Propósito: Redondear, formatear montos/cantidades, resolver precios bimoneda y generar IDs.
// Importa de: Ninguna dependencia externa.
// Usado por: db/seguridad.js, db/operaciones.js, db/datosDemo.js, db/dispositivo.js, db/pestanaUnica.js, pos/caja.js, pos/pagos.js, analitica.js y componentes de UI.

const NUMERO = new Intl.NumberFormat('es-VE', {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2
});

const CANTIDAD = new Intl.NumberFormat('es-VE', {
	maximumFractionDigits: 2
});

const FECHA = new Intl.DateTimeFormat('es-VE', {
	day: '2-digit',
	month: 'short',
	year: 'numeric'
});

const HORA = new Intl.DateTimeFormat('es-VE', {
	hour: '2-digit',
	minute: '2-digit'
});

export function redondearMoneda(valor) {
	return Math.round((Number(valor) || 0) * 100) / 100;
}

// crypto.randomUUID no existe en HTTP por LAN; el respaldo mantiene la app operativa.
export function generarId() {
	return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatearNumero(valor, decimales = 2) {
	return Number(valor || 0).toLocaleString('es-VE', {
		minimumFractionDigits: decimales,
		maximumFractionDigits: decimales
	});
}

export function formatearUsd(valor) {
	return `USD ${NUMERO.format(Number(valor) || 0)}`;
}

export function formatearRef(valor) {
	return `REF ${NUMERO.format(Number(valor) || 0)}`;
}

export function formatearBs(valor) {
	return `Bs ${NUMERO.format(Number(valor) || 0)}`;
}

export function formatearCantidad(valor, unidad = '') {
	const limpio = CANTIDAD.format(Number(valor) || 0);
	return unidad ? `${limpio} ${unidad}` : limpio;
}

export function formatearFecha(fecha) {
	if (!fecha) return 'N/D';
	return FECHA.format(new Date(fecha));
}

export function formatearHora(fecha) {
	if (!fecha) return 'N/D';
	return HORA.format(new Date(fecha));
}

export function formatearFechaHora(fecha) {
	if (!fecha) return 'N/D';
	return `${FECHA.format(new Date(fecha))} · ${HORA.format(new Date(fecha))}`;
}

export function obtenerIniciales(nombre = '') {
	return String(nombre)
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((parte) => parte[0].toUpperCase())
		.join('');
}

// Resuelve precios bimoneda respetando:
// - BS fijo: Bs exacto e inmune a la tasa.
// - USD con referencia_tasa === 'ref': protegido con la tasa Ref. (brecha cambiaria).
// - USD estándar: sigue la tasa elegida en la venta (BCV por defecto).
export function resolverPrecioProducto(producto, tasa, tasaRef = null) {
	const valorTasa = Number(tasa);
	const valorRef = Number(tasaRef);
	const esBsFijo = producto?.moneda_precio === 'BS';

	if (esBsFijo) {
		const bs = redondearMoneda(producto?.precio_bs_fijo ?? 0);
		const usd = valorTasa > 0 ? redondearMoneda(bs / valorTasa) : 0;
		return {
			precio_unit_usd: usd,
			precio_unit_bs: bs,
			es_bs_fijo: true,
			usa_ref: false,
			tasa_usada: valorTasa > 0 ? valorTasa : 0
		};
	}

	const usaRef = producto?.referencia_tasa === 'ref' && Number.isFinite(valorRef) && valorRef > 0;
	const precioBase = redondearMoneda(producto?.precio_usd ?? 0);

	if (usaRef) {
		const bs = redondearMoneda(precioBase * valorRef);
		const usdEquiv = valorTasa > 0 ? redondearMoneda(bs / valorTasa) : precioBase;
		return {
			precio_unit_usd: usdEquiv,
			precio_base_ref: precioBase,
			precio_unit_bs: bs,
			es_bs_fijo: false,
			usa_ref: true,
			tasa_usada: valorRef
		};
	}

	const bs = valorTasa > 0 ? redondearMoneda(precioBase * valorTasa) : 0;
	return {
		precio_unit_usd: precioBase,
		precio_base_ref: precioBase,
		precio_unit_bs: bs,
		es_bs_fijo: false,
		usa_ref: false,
		tasa_usada: valorTasa > 0 ? valorTasa : 0
	};
}

// Calcula al vuelo brecha_pct, costo_usd_bcv y variaciones % a partir del historial crudo V3.3.
export function enriquecerHistorialCostos(historial = [], tasaBcvActual = 0) {
	if (!Array.isArray(historial) || historial.length === 0) return [];
	const bcvGlobal = Number(tasaBcvActual) > 0 ? Number(tasaBcvActual) : 0;

	return historial.map((reg, indice) => {
		const costoUsd = redondearMoneda(Number(reg?.costo_usd ?? reg?.costo_usd_real ?? 0));
		const tasaCompra = Number(reg?.tasa_compra_valor) > 0 ? redondearMoneda(reg.tasa_compra_valor) : 0;
		const costoBs =
			Number(reg?.costo_bs) > 0
				? redondearMoneda(reg.costo_bs)
				: tasaCompra > 0
					? redondearMoneda(costoUsd * tasaCompra)
					: 0;
		const tasaBcv = bcvGlobal > 0 ? bcvGlobal : tasaCompra;
		const costoUsdBcv = tasaBcv > 0 ? redondearMoneda(costoBs / tasaBcv) : costoUsd;
		const brechaPct =
			tasaBcv > 0 && tasaCompra > 0
				? redondearMoneda(((tasaCompra - tasaBcv) / tasaBcv) * 100)
				: 0;

		const anterior = historial[indice + 1] ?? null;
		const prevUsd = Number(anterior?.costo_usd ?? anterior?.costo_usd_real ?? 0);
		const prevTasa = Number(anterior?.tasa_compra_valor ?? 0);
		const prevBs =
			Number(anterior?.costo_bs) > 0
				? Number(anterior.costo_bs)
				: prevTasa > 0 && prevUsd > 0
					? redondearMoneda(prevUsd * prevTasa)
					: 0;

		const variacionUsdPct =
			prevUsd > 0 ? redondearMoneda(((costoUsd - prevUsd) / prevUsd) * 100) : null;
		const variacionBsPct =
			prevBs > 0 ? redondearMoneda(((costoBs - prevBs) / prevBs) * 100) : null;

		return {
			fecha: reg?.fecha ?? null,
			motivo: reg?.motivo ?? 'edicion',
			moneda_factura: reg?.moneda_factura === 'BS' ? 'BS' : 'USD',
			costo_usd: costoUsd,
			costo_bs: costoBs,
			tasa_compra_tipo: ['bcv', 'ref', 'manual'].includes(reg?.tasa_compra_tipo)
				? reg.tasa_compra_tipo
				: 'bcv',
			tasa_compra_valor: tasaCompra,
			cantidad_comprada:
				reg?.cantidad_comprada !== undefined && reg?.cantidad_comprada !== null
					? Number(reg.cantidad_comprada)
					: null,
			costo_usd_bcv: costoUsdBcv,
			brecha_pct: brechaPct,
			variacion_usd_pct: variacionUsdPct,
			variacion_bs_pct: variacionBsPct
		};
	});
}
