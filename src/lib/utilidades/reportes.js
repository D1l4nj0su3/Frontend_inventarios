// Archivo: lib/utilidades/reportes.js
// Propósito: Generar y descargar el reporte mensual CSV de ventas e inventario.
// Importa de: ./formato.js
// Usado por: routes/analitica/+page.svelte.

import { formatearCantidad, formatearFechaHora, redondearMoneda } from './formato.js';

function escapar(valor) {
	return `"${String(valor ?? '').replace(/"/g, '""')}"`;
}

export function generarCsvMensual({ ventas = [], productos = [], empresa = {}, rol = 'admin', fecha = new Date() } = {}) {
	const inicioMes = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
	const finMes = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 1);
	const ventasMes = ventas
		.filter((venta) => {
			const valor = new Date(venta.fecha).getTime();
			return valor >= inicioMes.getTime() && valor < finMes.getTime();
		})
		.sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

	const filas = [];
	filas.push(['REPORTE MENSUAL - ' + String(empresa.nombre ?? 'POS').toUpperCase()]);
	filas.push(['RIF', empresa.rif_cedula ?? '']);
	filas.push(['Correo destino', empresa.email_reportes ?? '']);
	filas.push(['Generado', formatearFechaHora(fecha)]);
	filas.push([]);
	filas.push(['VENTAS DEL MES']);
	filas.push([
		'ID',
		'Fecha',
		'Sucursal',
		'Cajero',
		'Dispositivo',
		'Estado',
		'Sync',
		'Tasa',
		'Total USD',
		'Total Bs',
		'Costo USD'
	]);

	for (const venta of ventasMes) {
		filas.push([
			venta.id,
			formatearFechaHora(venta.fecha),
			venta.sucursal_id,
			venta.cajero_nombre_snapshot ?? '',
			venta.dispositivo_etiqueta ?? '',
			venta.estado,
			venta.estado_sync,
			`${venta.tasa_cambio_id} ${venta.tasa_aplicada}`,
			redondearMoneda(venta.total_usd),
			redondearMoneda(venta.total_bs),
			rol === 'admin' ? redondearMoneda(venta.costo_total_usd) : 'N/A'
		]);
	}

	filas.push([]);
	filas.push(['CIERRE DE INVENTARIO MULTISEDE']);
	filas.push([
		'SKU',
		'Producto',
		'Categoría',
		'Modo Precio',
		'Precio USD',
		'Precio Bs Fijo',
		'Stock Centro',
		'Stock Norte',
		'Stock Global'
	]);

	for (const producto of productos) {
		const inventario = producto.inventario ?? {};
		const centro = inventario['suc-centro']?.stock;
		const norte = inventario['suc-norte']?.stock;
		const global =
			producto.tipo_producto === 'servicio'
				? null
				: Object.values(inventario).reduce((total, registro) => total + Number(registro?.stock ?? 0), 0);

		filas.push([
			producto.sku,
			producto.nombre,
			producto.categoria,
			producto.moneda_precio,
			producto.moneda_precio === 'USD' ? redondearMoneda(producto.precio_usd) : '',
			producto.moneda_precio === 'BS' ? redondearMoneda(producto.precio_bs_fijo) : '',
			producto.tipo_producto === 'servicio' ? 'Servicio' : formatearCantidad(centro ?? 0, producto.unidad_venta),
			producto.tipo_producto === 'servicio' ? 'Servicio' : formatearCantidad(norte ?? 0, producto.unidad_venta),
			global === null ? 'Servicio' : formatearCantidad(global, producto.unidad_venta)
		]);
	}

	return '\uFEFF' + filas.map((fila) => fila.map(escapar).join(',')).join('\n');
}

export function descargarCsv(nombre, contenido) {
	if (typeof document === 'undefined') return;
	const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
	const url = URL.createObjectURL(blob);
	const enlace = document.createElement('a');
	enlace.href = url;
	enlace.download = nombre;
	document.body.appendChild(enlace);
	enlace.click();
	enlace.remove();
	URL.revokeObjectURL(url);
}
