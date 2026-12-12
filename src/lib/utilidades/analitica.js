// Archivo: lib/utilidades/analitica.js
// Propósito: Calcular KPIs semanales, variaciones vs. semana anterior y series de gráficos.
// Importa de: ./formato.js
// Usado por: routes/analitica/+page.svelte y components/analitica/*.

import {
	enriquecerHistorialCostos,
	redondearMoneda,
	resolverPrecioProducto
} from './formato.js';

export const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const METODOS_PAGO = {
	'Efectivo USD': { label: 'Efectivo USD', moneda: 'USD', color: '#10b981' },
	'Pago Móvil': { label: 'Pago Móvil', moneda: 'BS', color: '#3b82f6' },
	'Punto de Venta': { label: 'Punto de Venta', moneda: 'BS', color: '#8b5cf6' },
	Zelle: { label: 'Zelle', moneda: 'USD', color: '#f59e0b' },
	'Efectivo BS': { label: 'Efectivo Bs', moneda: 'BS', color: '#64748b' }
};

const METODO_DESCONOCIDO = { label: 'Otro', moneda: 'USD', color: '#94a3b8' };

export function obtenerSemana(fecha = new Date()) {
	const base = new Date(fecha);
	base.setHours(0, 0, 0, 0);
	const dia = (base.getDay() + 6) % 7;
	const inicio = new Date(base);
	inicio.setDate(base.getDate() - dia);
	const fin = new Date(inicio);
	fin.setDate(inicio.getDate() + 7);
	return { inicio, fin };
}

export function obtenerSemanaAnterior(fecha = new Date()) {
	const { inicio } = obtenerSemana(fecha);
	const anterior = new Date(inicio);
	anterior.setDate(inicio.getDate() - 7);
	return obtenerSemana(anterior);
}

function dentroDeRango(fecha, rango) {
	const valor = new Date(fecha).getTime();
	return valor >= rango.inicio.getTime() && valor < rango.fin.getTime();
}

export function filtrarVentasSemana(ventas, { sucursalId = null, fecha = new Date(), rango = null } = {}) {
	const periodo = rango ?? obtenerSemana(fecha);
	return (ventas ?? []).filter((venta) => {
		if (venta.estado !== 'completada') return false;
		if (sucursalId && venta.sucursal_id !== sucursalId) return false;
		return dentroDeRango(venta.fecha, periodo);
	});
}

export function variacionPorcentual(actual, anterior) {
	const base = Number(anterior);
	if (!Number.isFinite(base) || base === 0) return Number(actual) > 0 ? 100 : 0;
	return Math.round(((Number(actual) - base) / base) * 100);
}

export function calcularKpisSemanales(ventas, productos, { sucursalId = null, rol = 'admin', fecha = new Date() } = {}) {
	const semana = obtenerSemana(fecha);
	const anterior = obtenerSemanaAnterior(fecha);
	const ventasActuales = filtrarVentasSemana(ventas, { sucursalId, rango: semana });
	const ventasPrevias = filtrarVentasSemana(ventas, { sucursalId, rango: anterior });

	const resumir = (lista) => {
		const brutaUsd = redondearMoneda(lista.reduce((total, venta) => total + Number(venta.total_usd ?? 0), 0));
		const brutaBs = redondearMoneda(lista.reduce((total, venta) => total + Number(venta.total_bs ?? 0), 0));
		const costoUsd = redondearMoneda(
			lista.reduce((total, venta) => total + Number(venta.costo_total_usd ?? 0), 0)
		);
		const count = lista.length;
		return {
			brutaUsd,
			brutaBs,
			costoUsd,
			count,
			ticket: count > 0 ? redondearMoneda(brutaUsd / count) : 0
		};
	};

	const actual = resumir(ventasActuales);
	const previa = resumir(ventasPrevias);
	const esAdmin = rol === 'admin';
	const margenUsd = esAdmin ? redondearMoneda(actual.brutaUsd - actual.costoUsd) : null;
	const margenPct = esAdmin && actual.brutaUsd > 0 ? Math.round((margenUsd / actual.brutaUsd) * 100) : 0;

	let unidades = 0;
	let capitalUsd = 0;
	let alertas = 0;
	for (const producto of productos ?? []) {
		if (producto.tipo_producto === 'servicio') continue;
		const inventario = producto.inventario ?? {};
		const sedes = sucursalId ? [sucursalId] : Object.keys(inventario);
		for (const sede of sedes) {
			const registro = inventario[sede];
			if (!registro) continue;
			const stock = Number(registro.stock ?? 0);
			const minimo = Number(registro.stock_minimo ?? 0);
			unidades = redondearMoneda(unidades + stock);
			if (esAdmin) capitalUsd = redondearMoneda(capitalUsd + stock * Number(producto.costo_usd ?? 0));
			if (stock <= minimo) alertas++;
		}
	}

	return {
		bruta_usd: actual.brutaUsd,
		bruta_bs: actual.brutaBs,
		costo_usd: esAdmin ? actual.costoUsd : null,
		margen_usd: margenUsd,
		margen_pct: margenPct,
		ventas_count: actual.count,
		ticket_promedio_usd: actual.ticket,
		capital_usd: esAdmin ? capitalUsd : null,
		unidades,
		alertas,
		variacion: {
			bruta_usd: variacionPorcentual(actual.brutaUsd, previa.brutaUsd),
			margen_usd: esAdmin
				? variacionPorcentual(margenUsd, redondearMoneda(previa.brutaUsd - previa.costoUsd))
				: null,
			ventas_count: variacionPorcentual(actual.count, previa.count),
			ticket_promedio_usd: variacionPorcentual(actual.ticket, previa.ticket)
		},
		semana
	};
}

export function serieVentaSemanal(ventas, { sucursalId = null, metrica = 'usd', fecha = new Date() } = {}) {
	const centro = new Array(7).fill(0);
	const norte = new Array(7).fill(0);

	for (const venta of filtrarVentasSemana(ventas, { sucursalId, fecha })) {
		const indice = (new Date(venta.fecha).getDay() + 6) % 7;
		const valor = metrica === 'count' ? 1 : Number(venta.total_usd ?? 0);
		if (venta.sucursal_id === 'suc-centro') centro[indice] = redondearMoneda(centro[indice] + valor);
		if (venta.sucursal_id === 'suc-norte') norte[indice] = redondearMoneda(norte[indice] + valor);
	}

	return { labels: DIAS_SEMANA, centro, norte };
}

export function topProductosSemana(ventas, { sucursalId = null, metrica = 'usd', limite = 5, fecha = new Date() } = {}) {
	const acumulado = new Map();

	for (const venta of filtrarVentasSemana(ventas, { sucursalId, fecha })) {
		for (const item of venta.items ?? []) {
			const clave = item.producto_id;
			const registro = acumulado.get(clave) ?? {
				producto_id: clave,
				nombre: item.nombre_snapshot ?? 'Producto',
				unidad: item.unidad_venta ?? '',
				ingresos_usd: 0,
				volumen: 0
			};
			registro.ingresos_usd = redondearMoneda(registro.ingresos_usd + Number(item.subtotal_usd ?? 0));
			registro.volumen = redondearMoneda(registro.volumen + Number(item.cantidad ?? 0));
			acumulado.set(clave, registro);
		}
	}

	const clave = metrica === 'vol' ? 'volumen' : 'ingresos_usd';
	return [...acumulado.values()].sort((a, b) => b[clave] - a[clave]).slice(0, limite);
}

export function distribucionPagosSemana(ventas, { sucursalId = null, fecha = new Date() } = {}) {
	const acumulado = new Map();

	for (const venta of filtrarVentasSemana(ventas, { sucursalId, fecha })) {
		const tasa = Number(venta.tasa_aplicada) || 0;
		for (const pago of venta.pagos ?? []) {
			const meta = METODOS_PAGO[pago.metodo] ?? METODO_DESCONOCIDO;
			const registro = acumulado.get(meta.label) ?? {
				metodo: pago.metodo,
				label: meta.label,
				moneda: pago.moneda ?? meta.moneda,
				color: meta.color,
				equiv_usd: 0,
				monto_nativo: 0,
				count: 0
			};
			const monto = Number(pago.monto ?? 0);
			registro.monto_nativo = redondearMoneda(registro.monto_nativo + monto);
			registro.equiv_usd = redondearMoneda(
				registro.equiv_usd + (pago.moneda === 'USD' ? monto : tasa > 0 ? monto / tasa : 0)
			);
			registro.count += 1;
			acumulado.set(meta.label, registro);
		}
	}

	const total = redondearMoneda([...acumulado.values()].reduce((suma, item) => suma + item.equiv_usd, 0));
	return [...acumulado.values()]
		.map((item) => ({ ...item, porcentaje: total > 0 ? Math.round((item.equiv_usd / total) * 100) : 0 }))
		.sort((a, b) => b.equiv_usd - a.equiv_usd);
}

const MS_DIA = 86400000;

export function analizarProductos({
	ventas = [],
	productos = [],
	sucursalId = null,
	rol = 'admin',
	fecha = new Date(),
	diasSinMovimiento = 5,
	tasaBcv = 0,
	tasaRef = 0
} = {}) {
	const esAdmin = rol === 'admin';
	const ahoraMs = new Date(fecha).getTime();
	const valorBcv = Number(tasaBcv) || 0;
	const valorRef = Number(tasaRef) || valorBcv;
	const ventasSemana = filtrarVentasSemana(ventas, { sucursalId, fecha });
	const ventasSemanaTodas = filtrarVentasSemana(ventas, { sucursalId: null, fecha });
	const ventasCompletadas = (ventas ?? []).filter(
		(venta) => venta.estado === 'completada' && (!sucursalId || venta.sucursal_id === sucursalId)
	);

	const mapa = new Map();
	for (const producto of productos ?? []) {
		const inventario = producto.inventario ?? {};
		const sedes = sucursalId ? [sucursalId] : Object.keys(inventario);
		let stockActual = 0;
		for (const sede of sedes) {
			stockActual = redondearMoneda(stockActual + Number(inventario[sede]?.stock ?? 0));
		}

		const costoUnit = esAdmin ? Number(producto.costo_usd ?? 0) : 0;
		const hist = esAdmin ? enriquecerHistorialCostos(producto.historial_costos, valorBcv) : [];
		const ultimoHist = hist[0] ?? null;

		let margenReposicionPct = null;
		let margenEnRiesgo = false;
		if (esAdmin && costoUnit > 0 && valorBcv > 0) {
			const preciosHoy = resolverPrecioProducto(producto, valorBcv, valorRef);
			const tasaReposicion =
				producto.tasa_compra_tipo === 'ref' || producto.referencia_tasa === 'ref'
					? valorRef
					: producto.tasa_compra_tipo === 'manual' && Number(producto.tasa_compra_valor) > valorBcv
						? Math.max(Number(producto.tasa_compra_valor), valorRef)
						: valorBcv;
			const costoReposicionBs = redondearMoneda(costoUnit * tasaReposicion);
			if (costoReposicionBs > 0) {
				margenReposicionPct = redondearMoneda(
					((preciosHoy.precio_unit_bs - costoReposicionBs) / costoReposicionBs) * 100
				);
				margenEnRiesgo = margenReposicionPct < 15;
			}
		}

		mapa.set(producto.id, {
			producto_id: producto.id,
			sku: producto.sku,
			nombre: producto.nombre,
			categoria: producto.categoria,
			tipo_producto: producto.tipo_producto,
			unidad: producto.unidad_venta,
			moneda_precio: producto.moneda_precio ?? 'USD',
			referencia_tasa: producto.referencia_tasa ?? 'bcv',
			imagen_data: producto.imagen_data ?? null,
			stock_actual: producto.tipo_producto === 'servicio' ? null : stockActual,
			stock_centro:
				producto.tipo_producto === 'servicio' ? null : Number(inventario['suc-centro']?.stock ?? 0),
			minimo_centro: Number(inventario['suc-centro']?.stock_minimo ?? 0),
			stock_norte:
				producto.tipo_producto === 'servicio' ? null : Number(inventario['suc-norte']?.stock ?? 0),
			minimo_norte: Number(inventario['suc-norte']?.stock_minimo ?? 0),
			capital_inmovilizado_usd:
				esAdmin && producto.tipo_producto !== 'servicio'
					? redondearMoneda(stockActual * costoUnit)
					: null,
			margen_reposicion_pct: margenReposicionPct,
			margen_en_riesgo: margenEnRiesgo,
			variacion_costo_bs_pct: esAdmin ? (ultimoHist?.variacion_bs_pct ?? null) : null,
			variacion_costo_usd_pct: esAdmin ? (ultimoHist?.variacion_usd_pct ?? null) : null,
			brecha_costo_pct: esAdmin ? (ultimoHist?.brecha_pct ?? null) : null,
			costo_usd_bcv: esAdmin ? (ultimoHist?.costo_usd_bcv ?? null) : null,
			ingresos_usd: 0,
			ingresos_bs: 0,
			costo_usd: esAdmin ? 0 : null,
			costo_bs: esAdmin ? 0 : null,
			ganancia_usd: esAdmin ? 0 : null,
			ganancia_bs: esAdmin ? 0 : null,
			margen_pct: esAdmin ? 0 : null,
			markup_pct: esAdmin ? 0 : null,
			volumen: 0,
			transacciones: 0,
			demanda_centro_usd: 0,
			demanda_norte_usd: 0,
			demanda_centro_vol: 0,
			demanda_norte_vol: 0,
			ultima_venta: null
		});
	}

	// Acumula métricas semanales en el alcance elegido.
	for (const venta of ventasSemana) {
		const tasaVenta = Number(venta.tasa_aplicada ?? 0);
		const vistosEnVenta = new Set();
		for (const item of venta.items ?? []) {
			const reg = mapa.get(item.producto_id);
			if (!reg) continue;
			const subUsd = Number(item.subtotal_usd ?? 0);
			const subBs = Number(item.subtotal_bs ?? 0);
			const qty = Number(item.cantidad ?? 0);
			reg.ingresos_usd = redondearMoneda(reg.ingresos_usd + subUsd);
			reg.ingresos_bs = redondearMoneda(reg.ingresos_bs + subBs);
			reg.volumen = redondearMoneda(reg.volumen + qty);
			if (esAdmin) {
				const costoItemUsd = Number(item.costo_unit_usd_snapshot ?? 0) * qty;
				const tasaItem = Number(item.tasa_item_aplicada ?? tasaVenta) || tasaVenta;
				reg.costo_usd = redondearMoneda(reg.costo_usd + costoItemUsd);
				reg.costo_bs = redondearMoneda(reg.costo_bs + costoItemUsd * tasaItem);
			}
			if (!vistosEnVenta.has(item.producto_id)) {
				reg.transacciones += 1;
				vistosEnVenta.add(item.producto_id);
			}
		}
	}

	// Comparativa de demanda por sede sobre todas las ventas de la semana.
	for (const venta of ventasSemanaTodas) {
		for (const item of venta.items ?? []) {
			const reg = mapa.get(item.producto_id);
			if (!reg) continue;
			const subUsd = Number(item.subtotal_usd ?? 0);
			const qty = Number(item.cantidad ?? 0);
			if (venta.sucursal_id === 'suc-centro') {
				reg.demanda_centro_usd = redondearMoneda(reg.demanda_centro_usd + subUsd);
				reg.demanda_centro_vol = redondearMoneda(reg.demanda_centro_vol + qty);
			} else if (venta.sucursal_id === 'suc-norte') {
				reg.demanda_norte_usd = redondearMoneda(reg.demanda_norte_usd + subUsd);
				reg.demanda_norte_vol = redondearMoneda(reg.demanda_norte_vol + qty);
			}
		}
	}

	// Última fecha de venta real (ignorando fechas futuras de demostración para no dar negativos).
	for (const venta of ventasCompletadas) {
		const ts = new Date(venta.fecha).getTime();
		if (!Number.isFinite(ts) || ts > ahoraMs) continue;
		for (const item of venta.items ?? []) {
			const reg = mapa.get(item.producto_id);
			if (!reg) continue;
			if (!reg.ultima_venta || ts > new Date(reg.ultima_venta).getTime()) {
				reg.ultima_venta = venta.fecha;
			}
		}
	}

	const umbral = Math.max(1, Number(diasSinMovimiento) || 5);
	const filas = [...mapa.values()].map((reg) => {
		if (esAdmin) {
			reg.ganancia_usd = redondearMoneda(reg.ingresos_usd - reg.costo_usd);
			reg.ganancia_bs = redondearMoneda(reg.ingresos_bs - reg.costo_bs);
			reg.margen_pct =
				reg.ingresos_usd > 0 ? Math.round((reg.ganancia_usd / reg.ingresos_usd) * 100) : 0;
			reg.markup_pct =
				reg.costo_usd > 0 ? Math.round((reg.ganancia_usd / reg.costo_usd) * 100) : 0;
		}

		const diasSinVenta = reg.ultima_venta
			? Math.max(0, Math.floor((ahoraMs - new Date(reg.ultima_venta).getTime()) / MS_DIA))
			: null;

		let trafico = 'medio';
		if (reg.transacciones === 0 || (diasSinVenta !== null && diasSinVenta >= umbral)) {
			trafico = 'sin_movimiento';
		} else if (reg.transacciones >= 3) {
			trafico = 'alto';
		} else if (reg.transacciones === 1) {
			trafico = 'bajo';
		}

		const totalSedesUsd = redondearMoneda(reg.demanda_centro_usd + reg.demanda_norte_usd);
		const pctCentro = totalSedesUsd > 0 ? Math.round((reg.demanda_centro_usd / totalSedesUsd) * 100) : 0;
		const pctNorte = totalSedesUsd > 0 ? 100 - pctCentro : 0;
		let sedeLider = 'Sin demanda';
		if (totalSedesUsd > 0) {
			if (Math.abs(pctCentro - pctNorte) <= 10) sedeLider = 'Equilibrada';
			else sedeLider = pctCentro > pctNorte ? 'Sede Centro' : 'Sede Norte';
		}

		let sugerenciaTraslado = null;
		if (reg.tipo_producto !== 'servicio') {
			const centroBajo = reg.stock_centro <= reg.minimo_centro;
			const norteBajo = reg.stock_norte <= reg.minimo_norte;
			const centroHolgado = reg.stock_centro > Math.max(reg.minimo_centro * 1.5, 4);
			const norteHolgado = reg.stock_norte > Math.max(reg.minimo_norte * 1.5, 4);

			if (centroBajo && norteHolgado && reg.demanda_centro_usd > 0) {
				sugerenciaTraslado = {
					desde: 'Sede Norte',
					hacia: 'Sede Centro',
					texto: `Mover stock de Norte (${reg.stock_norte} ${reg.unidad}) a Centro (${reg.stock_centro} ${reg.unidad})`
				};
			} else if (norteBajo && centroHolgado && reg.demanda_norte_usd > 0) {
				sugerenciaTraslado = {
					desde: 'Sede Centro',
					hacia: 'Sede Norte',
					texto: `Mover stock de Centro (${reg.stock_centro} ${reg.unidad}) a Norte (${reg.stock_norte} ${reg.unidad})`
				};
			}
		}

		return {
			...reg,
			dias_sin_venta: diasSinVenta,
			trafico,
			pct_centro: pctCentro,
			pct_norte: pctNorte,
			sede_lider: sedeLider,
			sugerencia_traslado: sugerenciaTraslado
		};
	});

	return filas;
}

// Genera recomendaciones deterministas hoy y deja el contrato JSON listo para conectar un modelo IA.
export function construirContextoIA({
	ventas = [],
	productos = [],
	sucursalId = null,
	rol = 'admin',
	fecha = new Date(),
	diasSinMovimiento = 5,
	tasaBcv = 0,
	tasaRef = 0
} = {}) {
	const esAdmin = rol === 'admin';
	const analisis = analizarProductos({
		ventas,
		productos,
		sucursalId,
		rol,
		fecha,
		diasSinMovimiento,
		tasaBcv,
		tasaRef
	});

	const masRentables = [...analisis]
		.filter((item) => item.ingresos_usd > 0)
		.sort((a, b) => (esAdmin ? b.ganancia_usd - a.ganancia_usd : b.ingresos_usd - a.ingresos_usd))
		.slice(0, 5);

	const altoTrafico = analisis
		.filter((item) => item.trafico === 'alto')
		.sort((a, b) => b.transacciones - a.transacciones);

	const bajaRotacion = analisis
		.filter((item) => item.trafico === 'sin_movimiento' || item.trafico === 'bajo')
		.sort((a, b) => {
			const capA = Number(a.capital_inmovilizado_usd ?? a.stock_actual ?? 0);
			const capB = Number(b.capital_inmovilizado_usd ?? b.stock_actual ?? 0);
			return capB - capA;
		});

	const traslados = analisis.filter((item) => item.sugerencia_traslado);
	const estrella = altoTrafico[0] ?? masRentables[0] ?? null;
	const candidatoPromo =
		bajaRotacion.find((item) => item.tipo_producto === 'servicio' || Number(item.stock_actual ?? 0) > 0) ??
		null;

	const sugerencias = [];
	if (candidatoPromo) {
		const motivo =
			candidatoPromo.transacciones === 0
				? 'Sin ventas en la semana actual'
				: candidatoPromo.dias_sin_venta !== null
					? `${candidatoPromo.dias_sin_venta} día(s) sin movimiento`
					: 'Baja rotación semanal';
		sugerencias.push({
			tipo: 'promo_dia',
			titulo: `Promoción del día: ${candidatoPromo.nombre}`,
			detalle: estrella && estrella.producto_id !== candidatoPromo.producto_id
				? `${motivo}. Sugerencia: ofrecerlo en combo o con 10 a 15% de descuento junto a "${estrella.nombre}" (producto de alto tráfico).`
				: `${motivo}. Sugerencia: destacarlo en mostrador con descuento promocional para acelerar su salida.`,
			producto_id: candidatoPromo.producto_id
		});
	}

	const enRiesgo = esAdmin ? analisis.filter((item) => item.margen_en_riesgo) : [];
	if (enRiesgo.length > 0) {
		const nombres = enRiesgo
			.slice(0, 2)
			.map((item) => item.nombre)
			.join(', ');
		sugerencias.push({
			tipo: 'margen_riesgo',
			titulo: `Alerta cambiaria (${enRiesgo.length} producto${enRiesgo.length === 1 ? '' : 's'})`,
			detalle: `${nombres}${enRiesgo.length > 2 ? ' y otros' : ''} tienen margen de reposición bajo (<15%) frente a la tasa actual. Revisa su precio Bs Fijo o activa "Protegido Ref." en Inventario.`,
			producto_id: enRiesgo[0].producto_id
		});
	}

	for (const item of traslados.slice(0, enRiesgo.length > 0 ? 1 : 2)) {
		sugerencias.push({
			tipo: 'traslado_sede',
			titulo: `Rebalanceo de sede: ${item.nombre}`,
			detalle: `${item.sugerencia_traslado.texto}. Demanda activa en ${item.sugerencia_traslado.hacia}.`,
			producto_id: item.producto_id
		});
	}

	const gananciaTotal = esAdmin
		? redondearMoneda(analisis.reduce((suma, item) => suma + Number(item.ganancia_usd ?? 0), 0))
		: null;
	const capitalEstancado = esAdmin
		? redondearMoneda(
				bajaRotacion.reduce((suma, item) => suma + Number(item.capital_inmovilizado_usd ?? 0), 0)
			)
		: null;

	return {
		generado_en: new Date(fecha).toISOString(),
		alcance: sucursalId ?? 'todas',
		resumen: {
			total_productos: analisis.length,
			alto_trafico: altoTrafico.length,
			rotacion_media: analisis.filter((item) => item.trafico === 'medio').length,
			baja_rotacion: bajaRotacion.length,
			sin_movimiento: analisis.filter((item) => item.trafico === 'sin_movimiento').length,
			margen_en_riesgo: enRiesgo.length,
			ganancia_semanal_usd: gananciaTotal,
			capital_estancado_usd: capitalEstancado
		},
		analisis,
		mas_rentables: masRentables,
		baja_rotacion: bajaRotacion,
		en_riesgo: enRiesgo,
		sugerencias
	};
}
