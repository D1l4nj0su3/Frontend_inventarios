// Archivo: lib/db/operaciones.js
// Propósito: Centralizar sesión, tasas, marca, catálogo V3, ventas y limpieza local.
// Importa de: ./conexion.js, ./seguridad.js, ./dispositivo.js, ../pos/pagos.js y ../utilidades/formato.js
// Usado por: routes/+layout.svelte, vistas Caja/Inventario/Ventas/Analítica/Ajustes y datosDemo.js.

import { db } from './conexion.js';
import { obtenerIdentidadDispositivo } from './dispositivo.js';
import {
	esCantidadEntera,
	hashearPin,
	redondearMoneda,
	sanitizarProductoPorRol,
	sanitizarVentaPorRol,
	verificarPin
} from './seguridad.js';
import { normalizarPagos, validarPagos } from '../pos/pagos.js';
import { generarId, resolverPrecioProducto } from '../utilidades/formato.js';
import { esBackendActivo } from '../api/cliente.js';

const TIPOS_PRODUCTO = ['granel', 'unidad', 'paquete', 'servicio'];
const MONEDAS_PRECIO = ['USD', 'BS'];
const DIAS_RETENCION = 30;

export async function obtenerSesionActual() {
	return (await db.sesion_config.get('actual')) ?? null;
}

export function obtenerTasaEfectiva(sesion, tipoTasa = 'bcv') {
	if (!sesion?.tasas) return null;

	const tasa = tipoTasa === 'paralela' ? sesion.tasas.paralela : sesion.tasas.global;
	const valor = Number(tasa?.valor);
	if (!Number.isFinite(valor) || valor <= 0) return null;

	return {
		valor,
		fuente: tasa.fuente ?? (tipoTasa === 'paralela' ? 'Paralelo' : 'BCV'),
		actualizada_en: tasa.actualizada_en ?? null,
		origen: tipoTasa === 'paralela' ? 'paralela' : 'bcv'
	};
}

async function guardarTasa(clave, valor, fuente) {
	const numero = Number(valor);
	if (!Number.isFinite(numero) || numero <= 0) throw new Error('La tasa debe ser mayor que cero.');

	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin') throw new Error('Solo un administrador puede editar las tasas.');

	const registro = {
		valor: redondearMoneda(numero),
		fuente,
		actualizada_en: new Date().toISOString()
	};
	const tasas = { ...sesion.tasas, [clave]: registro };
	await db.sesion_config.update('actual', { tasas });
	return registro;
}

export async function actualizarTasa(valor, fuente = 'BCV') {
	return guardarTasa('global', valor, fuente);
}

export async function actualizarTasaParalela(valor, fuente = 'USDT (Manual)') {
	return guardarTasa('paralela', valor, fuente);
}

// Aplica tasas obtenidas del endpoint /api/tasas (BCV + USDT) sin exigir edición manual.
export async function aplicarTasasAutomaticas({ bcv = null, usdt = null } = {}) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');

	const ahora = new Date().toISOString();
	const tasas = { ...(sesion.tasas ?? {}) };
	let cambio = false;

	if (bcv && Number.isFinite(Number(bcv.valor)) && Number(bcv.valor) > 0) {
		tasas.global = {
			valor: redondearMoneda(bcv.valor),
			fuente: bcv.fuente ?? 'BCV',
			metadata: {
				valor_exacto: Number(bcv.valor_exacto ?? bcv.valor),
				origen: bcv.origen ?? null,
				fecha_referencia: bcv.fecha_referencia ?? null
			},
			actualizada_en: ahora
		};
		cambio = true;
	}

	if (usdt && Number.isFinite(Number(usdt.valor)) && Number(usdt.valor) > 0) {
		tasas.paralela = {
			valor: redondearMoneda(usdt.valor),
			fuente: usdt.fuente ?? 'USDT (Binance P2P)',
			metadata: {
				valor_exacto: Number(usdt.valor_exacto ?? usdt.valor),
				origen: usdt.origen ?? null,
				muestras: usdt.muestras ?? null
			},
			actualizada_en: ahora
		};
		cambio = true;
	}

	if (cambio) {
		await db.sesion_config.update('actual', { tasas });
	}
	return tasas;
}

export async function actualizarTemaEmpresa({ color_primario, logo_url } = {}) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin') throw new Error('Solo un administrador puede cambiar la marca.');

	const color = /^#[0-9a-fA-F]{6}$/.test(String(color_primario ?? ''))
		? String(color_primario)
		: (sesion.empresa?.color_primario ?? '#047857');
	const logo = logo_url ? String(logo_url).trim() : null;

	const empresa = { ...sesion.empresa, color_primario: color, logo_url: logo };
	await db.sesion_config.update('actual', { empresa });
	return { color_primario: color, logo_url: logo };
}

export async function actualizarCorreoReportes(correo) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin') {
		throw new Error('Solo un administrador puede cambiar el correo de reportes.');
	}

	const email = String(correo ?? '').trim();
	if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
		throw new Error('El correo de reportes no es válido.');
	}

	const empresa = { ...sesion.empresa, email_reportes: email };
	await db.sesion_config.update('actual', { empresa });
	return email;
}

export async function alternarModoOfflineSimulado(activo) {
	const modo = Boolean(activo);
	const cambios = await db.sesion_config.update('actual', { modo_offline_simulado: modo });
	if (!cambios) throw new Error('No hay una sesión configurada.');
	return modo;
}

export async function cambiarUsuarioTurno(usuarioId, pinIngresado) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');

	const usuario = sesion.usuarios?.find((item) => item.id === usuarioId);
	if (!usuario) throw new Error('Usuario no encontrado.');

	const pinValido = await verificarPin(String(pinIngresado ?? ''), usuario.pin_sal, usuario.pin_hash);
	if (!pinValido) throw new Error('PIN incorrecto.');

	const usuarioSesion = {
		id: usuario.id,
		nombre: usuario.nombre,
		email: usuario.email ?? '',
		rol: usuario.rol,
		sucursal_id: usuario.sucursal_id ?? null
	};

	// Un cajero siempre queda amarrado a su sede; el cambio nunca toca cola_ventas.
	const sucursalActiva = usuario.rol === 'cajero' ? usuario.sucursal_id : sesion.sucursal_activa_id;
	if (usuario.rol === 'cajero' && !sucursalActiva) {
		throw new Error('El cajero no tiene una sucursal asignada.');
	}

	await db.sesion_config.update('actual', {
		usuario: usuarioSesion,
		sucursal_activa_id: sucursalActiva
	});

	return { ...sesion, usuario: usuarioSesion, sucursal_activa_id: sucursalActiva };
}

export async function cambiarSucursalActiva(sucursalId) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin') {
		throw new Error('Solo un administrador puede cambiar de sucursal.');
	}

	const existe = sesion.sucursales?.some((sucursal) => sucursal.id === sucursalId);
	if (!existe) throw new Error('Sucursal no encontrada.');

	await db.sesion_config.update('actual', { sucursal_activa_id: sucursalId });
	return { ...sesion, sucursal_activa_id: sucursalId };
}

export async function obtenerCatalogoConStock(sucursalId) {
	const sesion = await obtenerSesionActual();
	const rol = sesion?.usuario?.rol ?? 'cajero';
	const sede = sucursalId ?? sesion?.sucursal_activa_id;
	const productos = await db.catalogo_local.toArray();

	return productos
		.filter((producto) => Boolean(producto.activo))
		.map((producto) => {
			const inventario = producto.inventario ?? {};
			const stockSede = inventario[sede] ?? { stock: 0, stock_minimo: 0 };
			const stockGlobal = Object.values(inventario).reduce(
				(total, actual) => total + Number(actual?.stock ?? 0),
				0
			);

			return {
				...sanitizarProductoPorRol(producto, rol),
				stock_sede: redondearMoneda(stockSede.stock ?? 0),
				stock_minimo_sede: redondearMoneda(stockSede.stock_minimo ?? 0),
				stock_global: redondearMoneda(stockGlobal)
			};
		})
		.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

const MAX_HISTORIAL_COSTOS = 30;

function construirRegistroCosto({
	monedaFactura = 'USD',
	costoUsd = 0,
	costoBs = null,
	tasaCompraTipo = 'bcv',
	tasaCompraValor = 0,
	tasaBcvDia = 0,
	cantidadComprada = null,
	motivo = 'edicion'
}) {
	const tasaCompra =
		Number(tasaCompraValor) > 0 ? redondearMoneda(tasaCompraValor) : redondearMoneda(tasaBcvDia);
	const usdReal = redondearMoneda(costoUsd);
	const bsReal =
		Number(costoBs) > 0
			? redondearMoneda(costoBs)
			: tasaCompra > 0
				? redondearMoneda(usdReal * tasaCompra)
				: 0;

	return {
		fecha: new Date().toISOString(),
		motivo,
		moneda_factura: monedaFactura === 'BS' ? 'BS' : 'USD',
		costo_usd: usdReal,
		costo_bs: bsReal,
		tasa_compra_tipo: ['bcv', 'ref', 'manual'].includes(tasaCompraTipo) ? tasaCompraTipo : 'bcv',
		tasa_compra_valor: tasaCompra,
		cantidad_comprada: Number(cantidadComprada) > 0 ? redondearMoneda(cantidadComprada) : null
	};
}

export async function ajustarStockLocal(productoId, sucursalId, deltaCantidad, compraCosto = null) {
	const delta = Number(deltaCantidad);
	if (!Number.isFinite(delta) || delta === 0) {
		throw new Error('El ajuste de stock debe ser distinto de cero.');
	}

	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin' && sesion.sucursal_activa_id !== sucursalId) {
		throw new Error('Un cajero solo puede reponer stock en su sede.');
	}

	return db.transaction('rw', db.catalogo_local, async () => {
		const producto = await db.catalogo_local.get(productoId);
		if (!producto) throw new Error('Producto no encontrado.');
		if (producto.tipo_producto === 'servicio') throw new Error('Los servicios no manejan stock.');

		const inventario = { ...(producto.inventario ?? {}) };
		const actual = inventario[sucursalId] ?? { stock: 0, stock_minimo: 0 };
		const nuevoStock = redondearMoneda(Number(actual.stock ?? 0) + delta);
		if (nuevoStock < 0) throw new Error('El ajuste deja el stock en negativo.');

		inventario[sucursalId] = { ...actual, stock: nuevoStock };
		const cambios = {
			inventario,
			updated_at: new Date().toISOString()
		};

		// Si el administrador registra el costo de factura de esta reposición, guarda historial y actualiza costo.
		if (compraCosto && sesion.usuario?.rol === 'admin') {
			const tasaBcv = Number(sesion.tasas?.global?.valor ?? 0);
			const tasaRef = Number(sesion.tasas?.paralela?.valor ?? tasaBcv);
			const tipoTasa = ['bcv', 'ref', 'manual'].includes(compraCosto.tasa_compra_tipo)
				? compraCosto.tasa_compra_tipo
				: 'bcv';
			const tasaCompra =
				tipoTasa === 'bcv'
					? tasaBcv
					: tipoTasa === 'ref'
						? tasaRef
						: Number(compraCosto.tasa_compra_valor) || tasaBcv;
			const monedaFactura = compraCosto.moneda_factura === 'BS' ? 'BS' : 'USD';
			const montoIngresado = Number(compraCosto.costo_ingresado);

			if (Number.isFinite(montoIngresado) && montoIngresado > 0 && tasaCompra > 0) {
				const costoBs = monedaFactura === 'BS' ? redondearMoneda(montoIngresado) : redondearMoneda(montoIngresado * tasaCompra);
				const costoUsd = monedaFactura === 'USD' ? redondearMoneda(montoIngresado) : redondearMoneda(montoIngresado / tasaCompra);
				const historialPrevio = Array.isArray(producto.historial_costos) ? producto.historial_costos : [];
				const registro = construirRegistroCosto({
					monedaFactura,
					costoUsd,
					costoBs,
					tasaCompraTipo: tipoTasa,
					tasaCompraValor: tasaCompra,
					tasaBcvDia: tasaBcv,
					cantidadComprada: delta,
					motivo: 'reposicion'
				});

				cambios.historial_costos = [registro, ...historialPrevio].slice(0, MAX_HISTORIAL_COSTOS);
				if (compraCosto.actualizar_costo !== false) {
					cambios.costo_usd = costoUsd;
					cambios.costo_bs = costoBs;
					cambios.costo_moneda = monedaFactura;
					cambios.tasa_compra_tipo = tipoTasa;
					cambios.tasa_compra_valor = tasaCompra;

					if (
						compraCosto.recalcular_precio &&
						producto.moneda_precio !== 'BS' &&
						Number(producto.margen_objetivo_pct) >= 0 &&
						producto.margen_objetivo_pct !== null &&
						producto.margen_objetivo_pct !== undefined
					) {
						cambios.precio_usd = redondearMoneda(
							costoUsd * (1 + Number(producto.margen_objetivo_pct) / 100)
						);
					}
				}
			}
		}

		await db.catalogo_local.update(productoId, cambios);

		return { producto_id: productoId, sucursal_id: sucursalId, stock: nuevoStock };
	});
}

function validarPrecios(monedaPrecio, precioUsd, precioBsFijo) {
	if (monedaPrecio === 'BS') {
		if (!Number.isFinite(precioBsFijo) || precioBsFijo <= 0) {
			throw new Error('El precio fijo en Bs debe ser mayor que cero.');
		}
		return { precio_usd: null, precio_bs_fijo: redondearMoneda(precioBsFijo) };
	}
	if (!Number.isFinite(precioUsd) || precioUsd <= 0) {
		throw new Error('El precio en USD debe ser mayor que cero.');
	}
	return { precio_usd: redondearMoneda(precioUsd), precio_bs_fijo: null };
}

function normalizarInventario(inventario, sesion) {
	const limpio = {};
	for (const sucursal of sesion?.sucursales ?? []) {
		const registro = inventario?.[sucursal.id] ?? {};
		const stock = Number(registro.stock ?? 0);
		const minimo = Number(registro.stock_minimo ?? 0);
		if (!Number.isFinite(stock) || stock < 0 || !Number.isFinite(minimo) || minimo < 0) {
			throw new Error('El stock y el mínimo deben ser números mayores o iguales a cero.');
		}
		limpio[sucursal.id] = { stock: redondearMoneda(stock), stock_minimo: redondearMoneda(minimo) };
	}
	return limpio;
}

export async function crearProducto(datosProducto = {}) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin') throw new Error('Solo un administrador puede crear productos.');

	const nombre = String(datosProducto.nombre ?? '').trim();
	const sku = String(datosProducto.sku ?? '').trim().toUpperCase();
	const categoria = String(datosProducto.categoria ?? '').trim();
	const tipo = TIPOS_PRODUCTO.includes(datosProducto.tipo_producto)
		? datosProducto.tipo_producto
		: 'unidad';
	const unidad = String(datosProducto.unidad_venta ?? 'und').trim() || 'und';
	const monedaPrecio = MONEDAS_PRECIO.includes(datosProducto.moneda_precio)
		? datosProducto.moneda_precio
		: 'USD';

	if (!nombre || !sku) throw new Error('El nombre y el SKU son obligatorios.');

	const existente = await db.catalogo_local.where('sku').equals(sku).first();
	if (existente) throw new Error(`El SKU ${sku} ya existe.`);

	const precios = validarPrecios(
		monedaPrecio,
		Number(datosProducto.precio_usd),
		Number(datosProducto.precio_bs_fijo)
	);
	const costo = Math.max(0, Number(datosProducto.costo_usd ?? 0));
	const costoMoneda = datosProducto.costo_moneda === 'BS' ? 'BS' : 'USD';
	const tasaBcv = Number(sesion.tasas?.global?.valor ?? 0);
	const tasaRef = Number(sesion.tasas?.paralela?.valor ?? tasaBcv);
	const tasaCompraTipo = ['bcv', 'ref', 'manual'].includes(datosProducto.tasa_compra_tipo)
		? datosProducto.tasa_compra_tipo
		: 'bcv';
	const tasaCompraValor =
		Number(datosProducto.tasa_compra_valor) > 0
			? redondearMoneda(datosProducto.tasa_compra_valor)
			: tasaCompraTipo === 'ref'
				? tasaRef
				: tasaBcv;
	const costoBs =
		Number(datosProducto.costo_bs) > 0
			? redondearMoneda(datosProducto.costo_bs)
			: costo > 0 && tasaCompraValor > 0
				? redondearMoneda(costo * tasaCompraValor)
				: null;
	const referenciaTasa = datosProducto.referencia_tasa === 'ref' ? 'ref' : 'bcv';
	const margenObjetivo = Number(datosProducto.margen_objetivo_pct);
	const inventario = normalizarInventario(datosProducto.inventario, sesion);
	const ahora = new Date().toISOString();

	const historialCostos =
		costo > 0
			? [
					construirRegistroCosto({
						monedaFactura: costoMoneda,
						costoUsd: costo,
						costoBs,
						tasaCompraTipo,
						tasaCompraValor,
						tasaBcvDia: tasaBcv,
						motivo: 'creacion'
					})
				]
			: [];

	const producto = {
		id: generarId(),
		sku,
		nombre,
		categoria: categoria || 'General',
		tipo_producto: tipo,
		unidad_venta: unidad,
		moneda_precio: monedaPrecio,
		referencia_tasa: monedaPrecio === 'BS' ? 'bcv' : referenciaTasa,
		...precios,
		costo_usd: redondearMoneda(costo),
		costo_bs: costoBs,
		costo_moneda: costoMoneda,
		tasa_compra_tipo: tasaCompraTipo,
		tasa_compra_valor: tasaCompraValor,
		margen_objetivo_pct:
			Number.isFinite(margenObjetivo) && margenObjetivo >= 0 ? redondearMoneda(margenObjetivo) : null,
		historial_costos: historialCostos,
		imagen_data: datosProducto.imagen_data ?? null,
		activo: true,
		inventario,
		created_at: ahora,
		updated_at: ahora
	};

	await db.catalogo_local.add(producto);
	return producto;
}

export async function editarProducto(productoId, cambios = {}) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin') throw new Error('Solo un administrador puede editar productos.');

	return db.transaction('rw', db.catalogo_local, async () => {
		const producto = await db.catalogo_local.get(productoId);
		if (!producto) throw new Error('Producto no encontrado.');

		const nombre = cambios.nombre !== undefined ? String(cambios.nombre).trim() : producto.nombre;
		const sku =
			cambios.sku !== undefined ? String(cambios.sku).trim().toUpperCase() : producto.sku;
		if (!nombre || !sku) throw new Error('El nombre y el SKU son obligatorios.');

		if (sku !== producto.sku) {
			const existente = await db.catalogo_local.where('sku').equals(sku).first();
			if (existente && existente.id !== productoId) throw new Error(`El SKU ${sku} ya existe.`);
		}

		const tipo =
			cambios.tipo_producto !== undefined && TIPOS_PRODUCTO.includes(cambios.tipo_producto)
				? cambios.tipo_producto
				: producto.tipo_producto;
		const monedaPrecio =
			cambios.moneda_precio !== undefined && MONEDAS_PRECIO.includes(cambios.moneda_precio)
				? cambios.moneda_precio
				: producto.moneda_precio ?? 'USD';

		const precios = validarPrecios(
			monedaPrecio,
			cambios.precio_usd !== undefined ? Number(cambios.precio_usd) : Number(producto.precio_usd),
			cambios.precio_bs_fijo !== undefined
				? Number(cambios.precio_bs_fijo)
				: Number(producto.precio_bs_fijo)
		);
		const costo =
			cambios.costo_usd !== undefined
				? Math.max(0, Number(cambios.costo_usd))
				: Number(producto.costo_usd ?? 0);
		const tasaBcv = Number(sesion.tasas?.global?.valor ?? 0);
		const tasaRef = Number(sesion.tasas?.paralela?.valor ?? tasaBcv);
		const costoMoneda =
			cambios.costo_moneda !== undefined
				? cambios.costo_moneda === 'BS'
					? 'BS'
					: 'USD'
				: (producto.costo_moneda ?? 'USD');
		const tasaCompraTipo =
			cambios.tasa_compra_tipo !== undefined && ['bcv', 'ref', 'manual'].includes(cambios.tasa_compra_tipo)
				? cambios.tasa_compra_tipo
				: (producto.tasa_compra_tipo ?? 'bcv');
		const tasaCompraValor =
			cambios.tasa_compra_valor !== undefined && Number(cambios.tasa_compra_valor) > 0
				? redondearMoneda(cambios.tasa_compra_valor)
				: (producto.tasa_compra_valor ?? (tasaCompraTipo === 'ref' ? tasaRef : tasaBcv));
		const costoBs =
			cambios.costo_bs !== undefined
				? Number(cambios.costo_bs) > 0
					? redondearMoneda(cambios.costo_bs)
					: null
				: costo > 0 && tasaCompraValor > 0
					? redondearMoneda(costo * tasaCompraValor)
					: (producto.costo_bs ?? null);
		const referenciaTasa =
			monedaPrecio === 'BS'
				? 'bcv'
				: cambios.referencia_tasa !== undefined
					? cambios.referencia_tasa === 'ref'
						? 'ref'
						: 'bcv'
					: (producto.referencia_tasa ?? 'bcv');
		const margenObjetivo =
			cambios.margen_objetivo_pct !== undefined
				? Number.isFinite(Number(cambios.margen_objetivo_pct)) && Number(cambios.margen_objetivo_pct) >= 0
					? redondearMoneda(cambios.margen_objetivo_pct)
					: null
				: (producto.margen_objetivo_pct ?? null);

		const historialPrevio = Array.isArray(producto.historial_costos) ? producto.historial_costos : [];
		const cambioCosto =
			costo > 0 &&
			(redondearMoneda(costo) !== redondearMoneda(producto.costo_usd ?? 0) ||
				(costoBs && redondearMoneda(costoBs) !== redondearMoneda(producto.costo_bs ?? 0)) ||
				redondearMoneda(tasaCompraValor) !== redondearMoneda(producto.tasa_compra_valor ?? 0) ||
				historialPrevio.length === 0);

		const historialCostos = cambioCosto
			? [
					construirRegistroCosto({
						monedaFactura: costoMoneda,
						costoUsd: costo,
						costoBs,
						tasaCompraTipo,
						tasaCompraValor,
						tasaBcvDia: tasaBcv,
						motivo: 'edicion'
					}),
					...historialPrevio
				].slice(0, MAX_HISTORIAL_COSTOS)
			: historialPrevio;

		const ahora = new Date().toISOString();
		const actualizado = {
			...producto,
			nombre,
			sku,
			categoria: cambios.categoria !== undefined ? String(cambios.categoria).trim() : producto.categoria,
			tipo_producto: tipo,
			unidad_venta:
				cambios.unidad_venta !== undefined
					? String(cambios.unidad_venta).trim() || producto.unidad_venta
					: producto.unidad_venta,
			moneda_precio: monedaPrecio,
			referencia_tasa: referenciaTasa,
			...precios,
			costo_usd: redondearMoneda(costo),
			costo_bs: costoBs,
			costo_moneda: costoMoneda,
			tasa_compra_tipo: tasaCompraTipo,
			tasa_compra_valor: tasaCompraValor,
			margen_objetivo_pct: margenObjetivo,
			historial_costos: historialCostos,
			imagen_data: cambios.imagen_data !== undefined ? cambios.imagen_data : producto.imagen_data,
			activo: Boolean(producto.activo ?? true),
			inventario:
				cambios.inventario !== undefined
					? normalizarInventario(cambios.inventario, sesion)
					: producto.inventario,
			created_at: producto.created_at ?? producto.updated_at ?? ahora,
			updated_at: ahora
		};

		await db.catalogo_local.put(actualizado);
		return actualizado;
	});
}

export async function actualizarImagenProducto(productoId, imagenData) {
	const sesion = await obtenerSesionActual();
	if (!sesion) throw new Error('No hay una sesión configurada.');
	if (sesion.usuario?.rol !== 'admin') {
		throw new Error('Solo un administrador puede cambiar las fotos de productos.');
	}

	const imagen = imagenData ? String(imagenData) : null;
	if (imagen && !imagen.startsWith('data:image/')) {
		throw new Error('La imagen debe ser un DataURL válido.');
	}

	const producto = await db.catalogo_local.get(productoId);
	if (!producto) throw new Error('Producto no encontrado.');

	await db.catalogo_local.update(productoId, {
		imagen_data: imagen,
		updated_at: new Date().toISOString()
	});
	return { ...producto, imagen_data: imagen };
}

export async function actualizarPrecioProducto(productoId, nuevoPrecioUsd) {
	const precio = Number(nuevoPrecioUsd);
	if (!Number.isFinite(precio) || precio <= 0) {
		throw new Error('El precio debe ser mayor que cero.');
	}

	return db.transaction('rw', db.catalogo_local, async () => {
		const producto = await db.catalogo_local.get(productoId);
		if (!producto) throw new Error('Producto no encontrado.');

		const precioFinal = redondearMoneda(precio);
		const updated_at = new Date().toISOString();
		await db.catalogo_local.update(productoId, {
			moneda_precio: 'USD',
			precio_usd: precioFinal,
			precio_bs_fijo: null,
			updated_at
		});

		return { ...producto, moneda_precio: 'USD', precio_usd: precioFinal, precio_bs_fijo: null, updated_at };
	});
}

export async function registrarVenta({
	items,
	pagos,
	tipoTasa = 'bcv',
	cliente_nombre = '',
	cliente_doc = ''
} = {}) {
	if (!Array.isArray(items) || items.length === 0) {
		throw new Error('La venta debe tener al menos un ítem.');
	}
	if (!['bcv', 'paralela'].includes(tipoTasa)) {
		throw new Error('El tipo de tasa no es válido.');
	}

	return db.transaction('rw', db.sesion_config, db.cola_ventas, db.catalogo_local, async () => {
		const sesion = await db.sesion_config.get('actual');
		if (!sesion) throw new Error('No hay una sesión configurada.');

		const sucursalId = sesion.sucursal_activa_id;
		const tasa = obtenerTasaEfectiva(sesion, tipoTasa);
		if (!tasa) {
			throw new Error(
				tipoTasa === 'paralela' ? 'No hay una tasa paralela configurada.' : 'No hay una tasa BCV configurada.'
			);
		}

		const identidad = obtenerIdentidadDispositivo() ?? { id: 'local', etiqueta: 'Caja local' };
		const cantidadesPorProducto = new Map();
		const itemsVenta = [];

		for (const item of items) {
			const productoId = item.producto_id ?? item.id;
			const cantidad = Number(item.cantidad);

			if (!productoId || !Number.isFinite(cantidad) || cantidad <= 0) {
				throw new Error('Hay un ítem con producto o cantidad inválida.');
			}

			const producto = await db.catalogo_local.get(productoId);
			if (!producto) throw new Error('Producto no encontrado en el catálogo.');
			if (!producto.activo) {
				throw new Error(`El producto ${producto.nombre} está inactivo.`);
			}
			if (producto.tipo_producto !== 'granel' && !esCantidadEntera(cantidad)) {
				throw new Error(`La cantidad de ${producto.nombre} debe ser entera.`);
			}

			const inventario = producto.inventario?.[sucursalId] ?? { stock: 0, stock_minimo: 0 };
			const acumulado = (cantidadesPorProducto.get(producto.id) ?? 0) + cantidad;
			if (producto.tipo_producto !== 'servicio' && acumulado > Number(inventario.stock ?? 0)) {
				throw new Error(`Stock insuficiente para ${producto.nombre}.`);
			}
			cantidadesPorProducto.set(producto.id, acumulado);

			const tasaRefValor = Number(sesion.tasas?.paralela?.valor ?? tasa.valor);
			const precios = resolverPrecioProducto(producto, tasa.valor, tasaRefValor);
			const esBsFijo = producto.moneda_precio === 'BS';
			// El Bs fijo o Ref. protegida fija su Bs exacto y expresa el equivalente sobre la tasa de factura.
			const subtotal_bs =
				esBsFijo || precios.usa_ref
					? redondearMoneda(precios.precio_unit_bs * cantidad)
					: redondearMoneda(redondearMoneda(precios.precio_unit_usd * cantidad) * tasa.valor);
			const subtotal_usd =
				esBsFijo || precios.usa_ref
					? redondearMoneda(subtotal_bs / tasa.valor)
					: redondearMoneda(precios.precio_unit_usd * cantidad);

			itemsVenta.push({
				producto_id: producto.id,
				sku: producto.sku,
				nombre_snapshot: producto.nombre,
				tipo_producto: producto.tipo_producto,
				unidad_venta: producto.unidad_venta,
				moneda_precio_snapshot: producto.moneda_precio ?? 'USD',
				referencia_tasa_snapshot: precios.usa_ref ? 'ref' : 'bcv',
				tasa_item_aplicada: precios.tasa_usada || tasa.valor,
				cantidad,
				costo_unit_usd_snapshot: redondearMoneda(producto.costo_usd ?? 0),
				precio_unit_usd: precios.precio_unit_usd,
				precio_unit_bs: precios.precio_unit_bs,
				subtotal_usd,
				subtotal_bs
			});
		}

		const total_usd = redondearMoneda(itemsVenta.reduce((total, item) => total + item.subtotal_usd, 0));
		const total_bs = redondearMoneda(itemsVenta.reduce((total, item) => total + item.subtotal_bs, 0));
		const costo_total_usd = redondearMoneda(
			itemsVenta.reduce((total, item) => total + item.costo_unit_usd_snapshot * item.cantidad, 0)
		);

		const pagosVenta = normalizarPagos(pagos);
		const errorPagos = validarPagos(pagosVenta, total_usd, tasa.valor);
		if (errorPagos) throw new Error(errorPagos);

		const fecha = new Date().toISOString();
		const nombreCliente = String(cliente_nombre ?? '').trim();
		const docCliente = String(cliente_doc ?? '').trim();
		const venta = {
			id: generarId(),
			sucursal_id: sucursalId,
			usuario_id: sesion.usuario?.id ?? 'sin-usuario',
			cajero_nombre_snapshot: sesion.usuario?.nombre ?? 'Sin usuario',
			cliente_nombre: nombreCliente || 'Consumidor Final',
			cliente_doc: docCliente,
			dispositivo_id: identidad.id,
			dispositivo_etiqueta: identidad.etiqueta,
			fecha,
			tasa_cambio_id: tasa.origen,
			tasa_aplicada: tasa.valor,
			costo_total_usd,
			items: itemsVenta,
			pagos: pagosVenta,
			total_usd,
			total_bs,
			estado: 'completada',
			estado_sync: esBackendActivo() || sesion.modo_offline_simulado ? 'pendiente' : 'sincronizado',
			creado_en: fecha,
			sincronizado_en: esBackendActivo() || sesion.modo_offline_simulado ? null : fecha,
			anulada_en: null,
			anulada_por: null,
			anulada_por_nombre: null
		};

		await db.cola_ventas.add(venta);

		// Descuenta stock de la sede activa; los servicios no manejan inventario.
		for (const item of itemsVenta) {
			if (item.tipo_producto === 'servicio') continue;

			const producto = await db.catalogo_local.get(item.producto_id);
			const inventario = { ...(producto.inventario ?? {}) };
			const actual = inventario[sucursalId] ?? { stock: 0, stock_minimo: 0 };
			inventario[sucursalId] = {
				...actual,
				stock: redondearMoneda(Number(actual.stock ?? 0) - item.cantidad)
			};
			await db.catalogo_local.update(item.producto_id, {
				inventario,
				updated_at: new Date().toISOString()
			});
		}

		return sanitizarVentaPorRol(venta, sesion.usuario?.rol);
	});
}

export async function anularVenta(ventaId) {
	return db.transaction('rw', db.sesion_config, db.cola_ventas, db.catalogo_local, async () => {
		const venta = await db.cola_ventas.get(ventaId);
		if (!venta) throw new Error('Venta no encontrada.');
		if (venta.estado === 'anulada') throw new Error('La venta ya está anulada.');

		const sesion = await db.sesion_config.get('actual');
		if (sesion?.usuario?.rol !== 'admin' && venta.sucursal_id !== sesion?.sucursal_activa_id) {
			throw new Error('Un cajero solo puede anular ventas de su sede.');
		}

		const ahora = new Date().toISOString();

		// La anulación también debe viajar al servidor en la próxima sincronización.
		await db.cola_ventas.update(ventaId, {
			estado: 'anulada',
			anulada_en: ahora,
			anulada_por: sesion?.usuario?.id ?? null,
			anulada_por_nombre: sesion?.usuario?.nombre ?? null,
			estado_sync: 'pendiente'
		});

		for (const item of venta.items ?? []) {
			if (item.tipo_producto === 'servicio') continue;

			const producto = await db.catalogo_local.get(item.producto_id);
			if (!producto) continue;

			const inventario = { ...(producto.inventario ?? {}) };
			const actual = inventario[venta.sucursal_id] ?? { stock: 0, stock_minimo: 0 };
			inventario[venta.sucursal_id] = {
				...actual,
				stock: redondearMoneda(Number(actual.stock ?? 0) + Number(item.cantidad))
			};
			await db.catalogo_local.update(producto.id, { inventario, updated_at: ahora });
		}

		return sanitizarVentaPorRol(
			{
				...venta,
				estado: 'anulada',
				anulada_en: ahora,
				estado_sync: 'pendiente'
			},
			sesion?.usuario?.rol
		);
	});
}

export async function purgarVentasAntiguas(dias = DIAS_RETENCION) {
	const limite = new Date();
	limite.setDate(limite.getDate() - Number(dias || DIAS_RETENCION));

	const antiguas = await db.cola_ventas.where('fecha').below(limite.toISOString()).toArray();
	const eliminables = antiguas.filter((venta) => venta.estado_sync !== 'pendiente');
	if (eliminables.length > 0) {
		await db.cola_ventas.bulkDelete(eliminables.map((venta) => venta.id));
	}
	return eliminables.length;
}

export async function sincronizarColaSimulada() {
	const pendientes = await db.transaction('rw', db.cola_ventas, db.sesion_config, async () => {
		const lista = await db.cola_ventas.where('estado_sync').equals('pendiente').toArray();
		const ahora = new Date().toISOString();

		if (lista.length > 0) {
			await db.cola_ventas.where('estado_sync').equals('pendiente').modify({
				estado_sync: 'sincronizado',
				sincronizado_en: ahora
			});
		}

		await db.sesion_config.update('actual', { ultima_sync: ahora });
		return lista.length;
	});

	await purgarVentasAntiguas();
	return pendientes;
}

export async function obtenerVentas({ sucursalId, usuarioId, soloHoy, estado, estadoSync } = {}) {
	const sesion = await obtenerSesionActual();
	const rol = sesion?.usuario?.rol ?? 'cajero';
	const sede = rol === 'cajero' ? sesion?.sucursal_activa_id : sucursalId;

	let ventas;
	if (sede) {
		ventas = await db.cola_ventas.where('sucursal_id').equals(sede).toArray();
	} else if (usuarioId) {
		ventas = await db.cola_ventas.where('usuario_id').equals(usuarioId).toArray();
	} else {
		ventas = await db.cola_ventas.toArray();
	}

	if (usuarioId) ventas = ventas.filter((venta) => venta.usuario_id === usuarioId);
	if (estado) ventas = ventas.filter((venta) => venta.estado === estado);
	if (estadoSync) ventas = ventas.filter((venta) => venta.estado_sync === estadoSync);

	if (soloHoy) {
		const hoy = new Date();
		ventas = ventas.filter((venta) => {
			const fecha = new Date(venta.fecha);
			return (
				fecha.getFullYear() === hoy.getFullYear() &&
				fecha.getMonth() === hoy.getMonth() &&
				fecha.getDate() === hoy.getDate()
			);
		});
	}

	return ventas
		.sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
		.map((venta) => sanitizarVentaPorRol(venta, rol));
}

// Aplica la configuración del asistente inicial (onboarding) sobre la sesión POS local en IndexedDB.
export async function aplicarOnboardingLocal({
	empresa,
	adminNombre,
	adminEmail,
	pinAdmin = '0000',
	sedes = [],
	cajero = null
} = {}) {
	const sesionActual = await obtenerSesionActual();
	const ahora = new Date().toISOString();
	const sedesLimpias = (sedes ?? [])
		.map((sede, indice) => ({
			id: sede.id || `suc-${indice + 1}`,
			nombre: String(sede.nombre ?? '').trim() || `Sede ${indice + 1}`,
			direccion: String(sede.direccion ?? '').trim(),
			dispositivo: `Caja ${String(sede.nombre ?? '').trim() || indice + 1}`,
			activa: true
		}))
		.slice(0, Math.max(1, Number(empresa?.max_sucursales ?? 2)));

	if (sedesLimpias.length === 0) {
		sedesLimpias.push({
			id: 'suc-principal',
			nombre: 'Sede Principal',
			direccion: '',
			dispositivo: 'Caja Principal',
			activa: true
		});
	}

	const adminSal = generarId();
	const adminHash = await hashearPin(String(pinAdmin || '0000'), adminSal);
	const usuarios = [
		{
			id: empresa?.admin_id ?? 'usr-admin',
			nombre: String(adminNombre ?? 'Administrador').trim() || 'Administrador',
			email: String(adminEmail ?? '').trim(),
			rol: 'admin',
			sucursal_id: null,
			pin_sal: adminSal,
			pin_hash: adminHash
		}
	];

	if (cajero?.nombre && String(cajero.nombre).trim()) {
		const cajeroSal = generarId();
		const cajeroHash = await hashearPin(String(cajero.pin || '1111'), cajeroSal);
		usuarios.push({
			id: generarId(),
			nombre: String(cajero.nombre).trim(),
			email: '',
			rol: 'cajero',
			sucursal_id: cajero.sucursal_id || sedesLimpias[0].id,
			pin_sal: cajeroSal,
			pin_hash: cajeroHash
		});
	}

	const tasas = sesionActual?.tasas ?? {
		global: { valor: 55, fuente: 'BCV', actualizada_en: ahora },
		paralela: { valor: 62, fuente: 'USDT (Binance P2P)', actualizada_en: ahora }
	};

	const nuevaSesion = {
		id: 'actual',
		empresa: {
			id: empresa?.id ?? generarId(),
			nombre: String(empresa?.nombre ?? 'Mi Negocio').trim() || 'Mi Negocio',
			rif_cedula: String(empresa?.rif_cedula ?? '').trim().toUpperCase(),
			moneda_base: 'USD',
			color_primario: empresa?.color_primario ?? '#047857',
			logo_url: empresa?.logo_url ?? null,
			email_reportes: String(empresa?.email_reportes ?? adminEmail ?? '').trim(),
			plan: empresa?.plan ?? 'trial',
			estado_suscripcion: empresa?.estado_suscripcion ?? 'trial',
			fecha_vencimiento:
				empresa?.fecha_vencimiento ??
				new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
			onboarding_completado: true,
			max_sucursales: Number(empresa?.max_sucursales ?? 2) || 2
		},
		sucursales: sedesLimpias,
		usuarios,
		usuario: {
			id: usuarios[0].id,
			nombre: usuarios[0].nombre,
			email: usuarios[0].email,
			rol: 'admin',
			sucursal_id: null
		},
		sucursal_activa_id: sedesLimpias[0].id,
		tasas,
		modo_offline_simulado: false,
		ultima_sync: ahora,
		creado_en: sesionActual?.creado_en ?? ahora
	};

	await db.transaction('rw', db.sesion_config, db.catalogo_local, async () => {
		await db.sesion_config.put(nuevaSesion);
		// Asegura que el catálogo local existente tenga entradas de stock para las nuevas sedes.
		await db.catalogo_local.toCollection().modify((producto) => {
			const inv = { ...(producto.inventario ?? {}) };
			const primerStock = Object.values(inv)[0] ?? { stock: 10, stock_minimo: 3 };
			for (const sede of sedesLimpias) {
				if (!inv[sede.id]) {
					inv[sede.id] = {
						stock: producto.tipo_producto === 'servicio' ? 999 : primerStock.stock,
						stock_minimo: producto.tipo_producto === 'servicio' ? 0 : primerStock.stock_minimo
					};
				}
			}
			producto.inventario = inv;
		});
	});

	return nuevaSesion;
}

// Sincroniza los datos del comercio recién autenticado en sesion_config al cambiar de cuenta en el mismo equipo.
export async function sincronizarTenantSesionLocal(empresa, cuenta) {
	if (!empresa || !cuenta) return null;
	const sesionActual = await obtenerSesionActual();
	if (!sesionActual) return null;
	if (sesionActual.empresa?.id === empresa.id) return sesionActual;

	const sedes =
		empresa.id === 'emp-mascotas'
			? [
					{ id: 'suc-centro', nombre: 'Sede Centro', direccion: 'Av. Principal, Local 12', dispositivo: 'Caja Centro', activa: true },
					{ id: 'suc-norte', nombre: 'Sede Norte', direccion: 'Calle 5, Galpón 3', dispositivo: 'Caja Norte', activa: true }
				]
			: (empresa.sedes ?? ['Sede Principal']).map((nombreSede, idx) => ({
					id: idx === 0 ? 'suc-principal' : `suc-${idx + 1}`,
					nombre: typeof nombreSede === 'string' ? nombreSede : (nombreSede?.nombre ?? `Sede ${idx + 1}`),
					direccion: '',
					dispositivo: `Caja ${typeof nombreSede === 'string' ? nombreSede : idx + 1}`,
					activa: true
				}));

	const adminSal = generarId();
	const adminHash = await hashearPin('0000', adminSal);
	const usuariosExistentes = Array.isArray(sesionActual.usuarios) ? sesionActual.usuarios : [];
	const adminExistente = usuariosExistentes.find((u) => u.id === cuenta.id);
	const usuarios =
		empresa.id === 'emp-mascotas' && usuariosExistentes.some((u) => u.id === 'usr-ana')
			? usuariosExistentes
			: [
					adminExistente ?? {
						id: cuenta.id,
						nombre: cuenta.nombre,
						email: cuenta.email,
						rol: 'admin',
						sucursal_id: null,
						pin_sal: adminSal,
						pin_hash: adminHash
					}
				];

	const actualizada = {
		...sesionActual,
		empresa: {
			id: empresa.id,
			nombre: empresa.nombre,
			rif_cedula: empresa.rif_cedula ?? '',
			moneda_base: 'USD',
			color_primario: empresa.color_primario ?? '#047857',
			logo_url: empresa.logo_url ?? null,
			email_reportes: empresa.email_reportes ?? cuenta.email ?? '',
			plan: empresa.plan ?? 'trial',
			estado_suscripcion: empresa.estado_suscripcion ?? 'trial',
			fecha_vencimiento: empresa.fecha_vencimiento ?? null,
			onboarding_completado: Boolean(empresa.onboarding_completado),
			max_sucursales: Number(empresa.max_sucursales ?? 2) || 2
		},
		sucursales: sedes,
		sucursal_activa_id: sedes[0]?.id ?? 'suc-principal',
		usuarios,
		usuario: {
			id: cuenta.id,
			nombre: cuenta.nombre,
			email: cuenta.email ?? '',
			rol: 'admin',
			sucursal_id: null
		}
	};

	await db.transaction('rw', db.sesion_config, db.catalogo_local, async () => {
		await db.sesion_config.put(actualizada);
		await db.catalogo_local.toCollection().modify((producto) => {
			const inv = { ...(producto.inventario ?? {}) };
			const primerStock = Object.values(inv)[0] ?? { stock: 10, stock_minimo: 3 };
			for (const sede of sedes) {
				if (!inv[sede.id]) {
					inv[sede.id] = {
						stock: producto.tipo_producto === 'servicio' ? 999 : primerStock.stock,
						stock_minimo: producto.tipo_producto === 'servicio' ? 0 : primerStock.stock_minimo
					};
				}
			}
			producto.inventario = inv;
		});
	});

	return actualizada;
}

export async function obtenerVentasPendientes() {
	return db.cola_ventas.where('estado_sync').equals('pendiente').toArray();
}

export async function marcarVentasSincronizadas(ids = [], fechaSync = new Date().toISOString()) {
	const unicos = Array.from(new Set(ids.filter(Boolean)));
	await db.transaction('rw', db.cola_ventas, db.sesion_config, async () => {
		for (const id of unicos) {
			await db.cola_ventas.update(id, {
				estado_sync: 'sincronizado',
				sincronizado_en: fechaSync
			});
		}
		await db.sesion_config.update('actual', { ultima_sync: fechaSync });
	});
	await purgarVentasAntiguas();
	return unicos.length;
}

// Hidrata los 3 Object Stores desde GET /api/v1/sync/bootstrap conservando ventas pendientes locales.
export async function hidratarDesdeBootstrap({ sesion_config, catalogo_local = [], cola_ventas_30d = [] } = {}) {
	if (!sesion_config) return null;

	await db.transaction('rw', db.sesion_config, db.catalogo_local, db.cola_ventas, async () => {
		const sesionPrevia = await db.sesion_config.get('actual');
		const pendientes = await db.cola_ventas.where('estado_sync').equals('pendiente').toArray();
		const pendientesIds = new Set(pendientes.map((v) => v.id));

		await db.sesion_config.put({
			...sesion_config,
			id: 'actual',
			modo_offline_simulado: Boolean(sesionPrevia?.modo_offline_simulado)
		});

		await db.catalogo_local.clear();
		if (Array.isArray(catalogo_local) && catalogo_local.length > 0) {
			await db.catalogo_local.bulkPut(catalogo_local);
		}

		// Solo borra ventas sincronizadas previas; nunca elimina ventas pendientes locales.
		const ventasActuales = await db.cola_ventas.toArray();
		const aBorrar = ventasActuales
			.filter((v) => v.estado_sync !== 'pendiente')
			.map((v) => v.id);
		if (aBorrar.length > 0) {
			await db.cola_ventas.bulkDelete(aBorrar);
		}

		const remotasSinConflicto = (cola_ventas_30d ?? []).filter((v) => !pendientesIds.has(v.id));
		if (remotasSinConflicto.length > 0) {
			await db.cola_ventas.bulkPut(remotasSinConflicto);
		}
	});

	return obtenerSesionActual();
}

// Aplica cambios incrementales desde GET /api/v1/sync/delta sin perder ventas pendientes.
export async function aplicarDeltaSync({ sesion_config = null, productos = [], inventario = [], servidor_en = null } = {}) {
	await db.transaction('rw', db.sesion_config, db.catalogo_local, async () => {
		if (sesion_config) {
			const previa = await db.sesion_config.get('actual');
			await db.sesion_config.put({
				...sesion_config,
				id: 'actual',
				sucursal_activa_id:
					previa?.usuario?.rol === 'admin' &&
					sesion_config.sucursales?.some((s) => s.id === previa?.sucursal_activa_id)
						? previa.sucursal_activa_id
						: sesion_config.sucursal_activa_id,
				modo_offline_simulado: Boolean(previa?.modo_offline_simulado),
				ultima_sync: servidor_en || new Date().toISOString()
			});
		}

		if (Array.isArray(productos) && productos.length > 0) {
			await db.catalogo_local.bulkPut(productos);
		}

		for (const item of inventario ?? []) {
			const prod = await db.catalogo_local.get(item.producto_id);
			if (!prod) continue;
			const inv = { ...(prod.inventario ?? {}) };
			inv[item.sucursal_id] = {
				stock: redondearMoneda(item.stock ?? 0),
				stock_minimo: redondearMoneda(item.stock_minimo ?? 0)
			};
			await db.catalogo_local.update(prod.id, {
				inventario: inv,
				updated_at: item.updated_at || new Date().toISOString()
			});
		}
	});
}

export async function limpiarDatosLocalesSeguros() {
	const pendientes = await db.cola_ventas.where('estado_sync').equals('pendiente').count();

	if (pendientes > 0) {
		return {
			ok: false,
			pendientes,
			mensaje: `Hay ${pendientes} venta(s) pendiente(s) de sincronizar. Sincroniza antes de borrar los datos.`
		};
	}

	await db.delete();
	await db.open();

	return {
		ok: true,
		pendientes: 0,
		mensaje: 'Datos locales eliminados correctamente.'
	};
}
