// Archivo: lib/pos/caja.js
// Propósito: Calcular y validar el carrito bimoneda (BCV, Ref. protegida y Bs fijo) sin UI.
// Importa de: ../utilidades/formato.js
// Usado por: routes/+page.svelte y lib/estado/pos.svelte.js.

import { redondearMoneda, resolverPrecioProducto } from '../utilidades/formato.js';

export function calcularLinea(item, tasa, tasaRef = null) {
	const precios = resolverPrecioProducto(item, tasa, tasaRef);
	const esBsFijo = item.moneda_precio === 'BS';
	const cantidad = Number(item.cantidad) || 0;
	const tasaVenta = Number(tasa || 0);

	let subtotal_bs = 0;
	let subtotal_usd = 0;

	if (esBsFijo) {
		subtotal_bs = redondearMoneda(precios.precio_unit_bs * cantidad);
		subtotal_usd = tasaVenta > 0 ? redondearMoneda(subtotal_bs / tasaVenta) : 0;
	} else if (precios.usa_ref) {
		subtotal_bs = redondearMoneda(precios.precio_unit_bs * cantidad);
		subtotal_usd = tasaVenta > 0 ? redondearMoneda(subtotal_bs / tasaVenta) : redondearMoneda(precios.precio_base_ref * cantidad);
	} else {
		subtotal_usd = redondearMoneda(precios.precio_unit_usd * cantidad);
		subtotal_bs = redondearMoneda(subtotal_usd * tasaVenta);
	}

	return {
		precio_unit_usd: precios.precio_unit_usd,
		precio_base_ref: precios.precio_base_ref ?? precios.precio_unit_usd,
		precio_unit_bs: precios.precio_unit_bs,
		usa_ref: precios.usa_ref,
		tasa_usada: precios.tasa_usada || tasaVenta,
		subtotal_usd,
		subtotal_bs
	};
}

function crearItem(producto, tasa, cantidadPersonalizada = null, tasaRef = null) {
	const paso =
		Number(cantidadPersonalizada) > 0
			? redondearMoneda(cantidadPersonalizada)
			: producto.tipo_producto === 'granel'
				? 0.5
				: 1;
	const base = {
		producto_id: producto.id,
		sku: producto.sku,
		nombre: producto.nombre,
		categoria: producto.categoria ?? '',
		tipo_producto: producto.tipo_producto,
		unidad_venta: producto.unidad_venta,
		moneda_precio: producto.moneda_precio ?? 'USD',
		referencia_tasa: producto.referencia_tasa ?? 'bcv',
		precio_usd: producto.precio_usd ?? null,
		precio_bs_fijo: producto.precio_bs_fijo ?? null,
		costo_usd: producto.costo_usd ?? 0,
		stock_sede: producto.stock_sede,
		imagen_data: producto.imagen_data ?? null,
		cantidad: paso
	};
	return { ...base, ...calcularLinea(base, tasa, tasaRef) };
}

export function agregarProducto(carrito, producto, tasa, cantidadPersonalizada = null, tasaRef = null) {
	const paso =
		Number(cantidadPersonalizada) > 0
			? redondearMoneda(cantidadPersonalizada)
			: producto.tipo_producto === 'granel'
				? 0.5
				: 1;
	const existente = carrito.find((item) => item.producto_id === producto.id);
	if (!existente) return [...carrito, crearItem(producto, tasa, paso, tasaRef)];

	const cantidad = redondearMoneda(existente.cantidad + paso);
	return carrito.map((item) =>
		item.producto_id === producto.id
			? { ...item, cantidad, ...calcularLinea({ ...item, cantidad }, tasa, tasaRef) }
			: item
	);
}

export function cambiarCantidad(carrito, productoId, cantidad, tasa, tasaRef = null) {
	const numero = Number(cantidad);
	return carrito.map((item) => {
		if (item.producto_id !== productoId) return item;
		const nueva = Number.isFinite(numero) && numero > 0 ? numero : 0;
		return { ...item, cantidad: nueva, ...calcularLinea({ ...item, cantidad: nueva }, tasa, tasaRef) };
	});
}

export function quitarProducto(carrito, productoId) {
	return carrito.filter((item) => item.producto_id !== productoId);
}

// Recalcula los precios del carrito cuando cambia la tasa de cobro o la tasa Ref.
export function recalcularCarrito(carrito, tasa, tasaRef = null) {
	return carrito.map((item) => ({ ...item, ...calcularLinea(item, tasa, tasaRef) }));
}

export function calcularTotales(carrito, tasa, tasaRef = null) {
	const total_usd = redondearMoneda(
		carrito.reduce((total, item) => total + calcularLinea(item, tasa, tasaRef).subtotal_usd, 0)
	);
	const total_bs = redondearMoneda(
		carrito.reduce((total, item) => total + calcularLinea(item, tasa, tasaRef).subtotal_bs, 0)
	);
	const costo_usd = redondearMoneda(
		carrito.reduce((total, item) => total + Number(item.costo_usd ?? 0) * item.cantidad, 0)
	);
	return { total_usd, total_bs, costo_usd };
}

export function validarCarrito(carrito) {
	if (carrito.length === 0) return 'Agrega al menos un producto.';

	for (const item of carrito) {
		if (!Number.isFinite(item.cantidad) || item.cantidad <= 0) {
			return `La cantidad de ${item.nombre} debe ser mayor que cero.`;
		}
		if (item.tipo_producto !== 'servicio' && item.cantidad > Number(item.stock_sede ?? 0)) {
			return `Stock insuficiente para ${item.nombre}.`;
		}
	}

	return null;
}
