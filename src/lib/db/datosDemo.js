// Archivo: lib/db/datosDemo.js
// Propósito: Sembrar el demo V3 (14 productos bimoneda y 2 semanas de ventas en ambas sedes).
// Importa de: ./conexion.js, ./seguridad.js y ../utilidades/formato.js
// Usado por: routes/+layout.svelte y routes/ajustes/+page.svelte (reinicio del demo).

import { db } from './conexion.js';
import { hashearPin, redondearMoneda } from './seguridad.js';
import { generarId, resolverPrecioProducto } from '../utilidades/formato.js';

const EMPRESA = {
	id: 'emp-mascotas',
	nombre: 'Mascotas & Cía',
	rif_cedula: 'J-50123456-7',
	moneda_base: 'USD',
	color_primario: '#047857',
	logo_url: null,
	email_reportes: 'reportes@mascotasycia.com',
	plan: 'multisede',
	estado_suscripcion: 'activa',
	fecha_vencimiento: new Date(Date.now() + 22 * 86400000).toISOString().slice(0, 10),
	onboarding_completado: true,
	max_sucursales: 2
};

const SUCURSALES = [
	{
		id: 'suc-centro',
		nombre: 'Sede Centro',
		direccion: 'Av. Principal, Local 12',
		dispositivo: 'Caja Centro',
		activa: true
	},
	{
		id: 'suc-norte',
		nombre: 'Sede Norte',
		direccion: 'Calle 5, Galpón 3',
		dispositivo: 'Caja Norte',
		activa: true
	}
];

// PINs demo: admin 0000 · Ana 1111 · Luis 2222 · Carla 3333.
const USUARIOS_DEMO = [
	{ id: 'usr-admin', nombre: 'María Pérez', email: 'maria@mascotasycia.com', rol: 'admin', sucursal_id: null, pin: '0000' },
	{ id: 'usr-ana', nombre: 'Ana Gómez', email: 'ana@mascotasycia.com', rol: 'cajero', sucursal_id: 'suc-centro', pin: '1111' },
	{ id: 'usr-luis', nombre: 'Luis Rojas', email: 'luis@mascotasycia.com', rol: 'cajero', sucursal_id: 'suc-norte', pin: '2222' },
	{ id: 'usr-carla', nombre: 'Carla Díaz', email: 'carla@mascotasycia.com', rol: 'cajero', sucursal_id: 'suc-centro', pin: '3333' }
];

const PRODUCTOS_BASE = [
	{ id: 'p1', sku: 'ALI-001', nombre: 'Perrarina Perro Adulto (granel)', categoria: 'Alimentos', tipo_producto: 'granel', unidad_venta: 'kg', moneda_precio: 'USD', precio_usd: 4.5, costo_usd: 2.65, centro: [42.5, 10], norte: [21, 10] },
	{ id: 'p2', sku: 'ALI-002', nombre: 'Alimento Gato Adulto (granel)', categoria: 'Alimentos', tipo_producto: 'granel', unidad_venta: 'kg', moneda_precio: 'USD', precio_usd: 5.2, costo_usd: 3.1, centro: [28, 8], norte: [6.5, 8] },
	{ id: 'p3', sku: 'ALI-003', nombre: 'Alimento Cachorro Premium (granel)', categoria: 'Alimentos', tipo_producto: 'granel', unidad_venta: 'kg', moneda_precio: 'USD', precio_usd: 5.8, costo_usd: 3.55, centro: [4, 8], norte: [16.5, 8] },
	{ id: 'p4', sku: 'ALI-004', nombre: 'Alimento Gato Esterilizado (granel)', categoria: 'Alimentos', tipo_producto: 'granel', unidad_venta: 'kg', moneda_precio: 'USD', precio_usd: 6.4, costo_usd: 3.95, centro: [15, 6], norte: [11.5, 6] },
	{ id: 'p5', sku: 'ACC-001', nombre: 'Collar Nylon Azul Talla M', categoria: 'Accesorios', tipo_producto: 'unidad', unidad_venta: 'und', moneda_precio: 'USD', precio_usd: 8, costo_usd: 4.1, centro: [16, 5], norte: [9, 5] },
	{ id: 'p6', sku: 'ACC-002', nombre: 'Correa Retráctil 5m Reforzada', categoria: 'Accesorios', tipo_producto: 'unidad', unidad_venta: 'und', moneda_precio: 'USD', precio_usd: 14.5, costo_usd: 8.2, centro: [7, 4], norte: [3, 4] },
	{ id: 'p7', sku: 'ACC-003', nombre: 'Cama Cojín Acolchada Mediana', categoria: 'Accesorios', tipo_producto: 'unidad', unidad_venta: 'und', moneda_precio: 'USD', precio_usd: 25, costo_usd: 14, centro: [2, 4], norte: [6, 4] },
	{ id: 'p8', sku: 'ACC-004', nombre: 'Bebedero Portátil de Paseo', categoria: 'Accesorios', tipo_producto: 'unidad', unidad_venta: 'und', moneda_precio: 'USD', precio_usd: 9.5, costo_usd: 5, centro: [11, 4], norte: [8, 4] },
	{ id: 'p9', sku: 'ACC-005', nombre: 'Bolsa Reutilizable Mascotas', categoria: 'Accesorios', tipo_producto: 'unidad', unidad_venta: 'und', moneda_precio: 'BS', precio_bs_fijo: 45, costo_usd: 0.35, centro: [34, 10], norte: [26, 10] },
	{ id: 'p10', sku: 'HIG-001', nombre: 'Jabón y Champú Antipulgas 500ml', categoria: 'Higiene', tipo_producto: 'unidad', unidad_venta: 'und', moneda_precio: 'USD', precio_usd: 6.5, costo_usd: 3.4, centro: [18, 6], norte: [12, 6] },
	{ id: 'p11', sku: 'HIG-002', nombre: 'Arena Sanitaria Aglomerante 5 kg', categoria: 'Higiene', tipo_producto: 'paquete', unidad_venta: 'paquete', moneda_precio: 'USD', precio_usd: 7.8, costo_usd: 4.4, centro: [14, 5], norte: [4, 5] },
	{ id: 'p12', sku: 'HIG-003', nombre: 'Cepillo Deslanador Mascotas', categoria: 'Higiene', tipo_producto: 'unidad', unidad_venta: 'und', moneda_precio: 'USD', precio_usd: 9.2, costo_usd: 4.8, centro: [9, 3], norte: [7, 3] },
	{ id: 'p13', sku: 'SRV-001', nombre: 'Peluquería: Corte de Uñas Express', categoria: 'Servicios', tipo_producto: 'servicio', unidad_venta: 'servicio', moneda_precio: 'BS', precio_bs_fijo: 110, costo_usd: 0.4, centro: [999, 0], norte: [999, 0] },
	{ id: 'p14', sku: 'SRV-002', nombre: 'Peluquería: Baño Rápido de Patas', categoria: 'Servicios', tipo_producto: 'servicio', unidad_venta: 'servicio', moneda_precio: 'BS', precio_bs_fijo: 250, costo_usd: 1, centro: [999, 0], norte: [999, 0] }
];

const METODOS = {
	efectivo_usd: { metodo: 'Efectivo USD', moneda: 'USD' },
	efectivo_bs: { metodo: 'Efectivo BS', moneda: 'BS' },
	pago_movil: { metodo: 'Pago Móvil', moneda: 'BS' },
	punto: { metodo: 'Punto de Venta', moneda: 'BS' },
	zelle: { metodo: 'Zelle', moneda: 'USD' }
};

// Ventas de la semana modelo (Lun–Dom); la semana anterior reutiliza las mismas
// líneas con cantidades menores para que las variaciones porcentuales tengan sentido.
const VENTAS_SEMANA = [
	{ dayIndex: 0, hora: '09:30', sucursalId: 'suc-centro', usuarioId: 'usr-ana', cliente: 'Andrés Morales', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p1', 4], ['p9', 2], ['p13', 1]], pagos: [['efectivo_usd', 20], ['pago_movil', 90, '4820']] },
	{ dayIndex: 0, hora: '14:15', sucursalId: 'suc-norte', usuarioId: 'usr-luis', cliente: 'Valeria Díaz', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p2', 3], ['p11', 2]], pagos: [['punto', 1716]] },
	{ dayIndex: 1, hora: '10:12', sucursalId: 'suc-centro', usuarioId: 'usr-ana', cliente: 'Sofía Castro', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p7', 1], ['p5', 2], ['p9', 1]], pagos: [['zelle', 41.82, 'ZL-8921']] },
	{ dayIndex: 1, hora: '16:40', sucursalId: 'suc-norte', usuarioId: 'usr-luis', cliente: 'Jorge Pérez', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p1', 3.5], ['p14', 1]], pagos: [['pago_movil', 1116.25, '1092']] },
	{ dayIndex: 1, hora: '17:25', sucursalId: 'suc-centro', usuarioId: 'usr-admin', cliente: 'Camila Vera', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p3', 2.5], ['p10', 2]], pagos: [['efectivo_usd', 27.5]] },
	{ dayIndex: 2, hora: '09:15', sucursalId: 'suc-centro', usuarioId: 'usr-ana', cliente: 'Carlos Mendoza', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p1', 5], ['p13', 2], ['p9', 3]], pagos: [['efectivo_usd', 20], ['pago_movil', 492.5, '7492']] },
	{ dayIndex: 2, hora: '11:42', sucursalId: 'suc-norte', usuarioId: 'usr-luis', cliente: 'Elena Ruiz', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p6', 1], ['p10', 2], ['p14', 1]], pagos: [['punto', 1762.5]] },
	{ dayIndex: 3, hora: '10:05', sucursalId: 'suc-centro', usuarioId: 'usr-ana', cliente: 'Daniela Soto', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p4', 3], ['p11', 2], ['p12', 1]], pagos: [['efectivo_usd', 44]] },
	{ dayIndex: 3, hora: '15:20', sucursalId: 'suc-norte', usuarioId: 'usr-luis', cliente: 'Miguel Torres', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p1', 4], ['p8', 1], ['p9', 2]], pagos: [['efectivo_bs', 1602.5]] },
	{ dayIndex: 4, hora: '11:10', sucursalId: 'suc-centro', usuarioId: 'usr-admin', cliente: 'Patricia León', tasaTipo: 'paralela', tasaValor: 62, lineas: [['p7', 1], ['p1', 4], ['p14', 1]], pagos: [['zelle', 47.03, 'ZL-4102']] },
	{ dayIndex: 4, hora: '16:18', sucursalId: 'suc-norte', usuarioId: 'usr-luis', cliente: 'Ricardo Gómez', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p2', 4], ['p5', 2], ['p13', 1]], pagos: [['pago_movil', 2134, '6621']] },
	{ dayIndex: 5, hora: '09:50', sucursalId: 'suc-centro', usuarioId: 'usr-ana', cliente: 'Lucía Herrera', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p1', 6], ['p3', 3], ['p10', 2], ['p9', 4]], pagos: [['efectivo_usd', 40], ['punto', 1137]] },
	{ dayIndex: 5, hora: '13:30', sucursalId: 'suc-norte', usuarioId: 'usr-luis', cliente: 'Fernando Silva', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p6', 2], ['p11', 2], ['p14', 2]], pagos: [['efectivo_usd', 53.69]] },
	{ dayIndex: 6, hora: '10:45', sucursalId: 'suc-centro', usuarioId: 'usr-admin', cliente: 'Gabriela Ramos', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p2', 2.5], ['p8', 2], ['p13', 2]], pagos: [['pago_movil', 1980, '9301']] },
	{ dayIndex: 6, hora: '14:05', sucursalId: 'suc-norte', usuarioId: 'usr-luis', cliente: 'Oscar Medina', tasaTipo: 'bcv', tasaValor: 55, lineas: [['p1', 3], ['p12', 1], ['p9', 2]], pagos: [['efectivo_bs', 1338.5]] }
];

function construirProductos() {
	const ahora = new Date().toISOString();
	return PRODUCTOS_BASE.map((producto) => ({
		id: producto.id,
		sku: producto.sku,
		nombre: producto.nombre,
		categoria: producto.categoria,
		tipo_producto: producto.tipo_producto,
		unidad_venta: producto.unidad_venta,
		moneda_precio: producto.moneda_precio,
		referencia_tasa: 'bcv',
		precio_usd: producto.precio_usd ?? null,
		precio_bs_fijo: producto.precio_bs_fijo ?? null,
		costo_usd: producto.costo_usd,
		costo_bs: redondearMoneda(producto.costo_usd * 55),
		costo_moneda: 'USD',
		tasa_compra_tipo: 'bcv',
		tasa_compra_valor: 55,
		margen_objetivo_pct: null,
		historial_costos: [],
		imagen_data: null,
		activo: true,
		inventario: {
			'suc-centro': { stock: producto.centro[0], stock_minimo: producto.centro[1] },
			'suc-norte': { stock: producto.norte[0], stock_minimo: producto.norte[1] }
		},
		created_at: ahora,
		updated_at: ahora
	}));
}

async function construirUsuarios() {
	return Promise.all(
		USUARIOS_DEMO.map(async ({ pin, ...usuario }) => {
			const pin_sal = generarId();
			const pin_hash = await hashearPin(pin, pin_sal);
			return { ...usuario, pin_sal, pin_hash };
		})
	);
}

function construirSesion(usuarios) {
	const ahora = new Date().toISOString();
	const admin = usuarios.find((usuario) => usuario.rol === 'admin');

	return {
		id: 'actual',
		empresa: EMPRESA,
		sucursales: SUCURSALES,
		usuarios,
		usuario: {
			id: admin.id,
			nombre: admin.nombre,
			email: admin.email,
			rol: admin.rol,
			sucursal_id: admin.sucursal_id
		},
		sucursal_activa_id: 'suc-centro',
		tasas: {
			global: { valor: 55, fuente: 'BCV', actualizada_en: ahora },
			paralela: { valor: 62, fuente: 'USDT (Binance P2P)', actualizada_en: ahora }
		},
		modo_offline_simulado: false,
		ultima_sync: ahora,
		creado_en: ahora
	};
}

function inicioSemanaActual() {
	const hoy = new Date();
	hoy.setHours(0, 0, 0, 0);
	const inicio = new Date(hoy);
	inicio.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
	return inicio;
}

function fechaDeSemana(semanaOffset, dayIndex, hora) {
	const [horas, minutos] = String(hora).split(':').map(Number);
	const fecha = inicioSemanaActual();
	fecha.setDate(fecha.getDate() + dayIndex - semanaOffset * 7);
	fecha.setHours(horas, minutos, 0, 0);
	return fecha;
}

function crearVentaDemo({ spec, productos, usuarios, semanaOffset, pendiente }) {
	const productosPorId = new Map(productos.map((producto) => [producto.id, producto]));
	const usuario = usuarios.find((item) => item.id === spec.usuarioId);
	const sucursal = SUCURSALES.find((item) => item.id === spec.sucursalId);
	const factor = semanaOffset > 0 ? 0.9 : 1;

	const items = spec.lineas.map(([productoId, cantidadBase]) => {
		const producto = productosPorId.get(productoId);
		const cantidad =
			producto.tipo_producto === 'granel'
				? Math.max(0.5, redondearMoneda(cantidadBase * factor))
				: Math.max(1, Math.round(cantidadBase * factor));
		const precios = resolverPrecioProducto(producto, spec.tasaValor);
		const subtotalUsd =
			producto.moneda_precio === 'BS'
				? redondearMoneda((precios.precio_unit_bs * cantidad) / spec.tasaValor)
				: redondearMoneda(precios.precio_unit_usd * cantidad);
		const subtotalBs =
			producto.moneda_precio === 'BS'
				? redondearMoneda(precios.precio_unit_bs * cantidad)
				: redondearMoneda(subtotalUsd * spec.tasaValor);

		return {
			producto_id: producto.id,
			sku: producto.sku,
			nombre_snapshot: producto.nombre,
			tipo_producto: producto.tipo_producto,
			unidad_venta: producto.unidad_venta,
			moneda_precio_snapshot: producto.moneda_precio,
			referencia_tasa_snapshot: 'bcv',
			tasa_item_aplicada: spec.tasaValor,
			cantidad,
			costo_unit_usd_snapshot: redondearMoneda(producto.costo_usd ?? 0),
			precio_unit_usd: precios.precio_unit_usd,
			precio_unit_bs: precios.precio_unit_bs,
			subtotal_usd: subtotalUsd,
			subtotal_bs: subtotalBs
		};
	});

	const total_usd = redondearMoneda(items.reduce((total, item) => total + item.subtotal_usd, 0));
	const total_bs = redondearMoneda(items.reduce((total, item) => total + item.subtotal_bs, 0));
	const costo_total_usd = redondearMoneda(
		items.reduce((total, item) => total + item.costo_unit_usd_snapshot * item.cantidad, 0)
	);

	// En la semana anterior los montos se recalculan con la misma proporción de cantidades.
	const pagos = spec.pagos.map(([clave, monto, referencia]) => {
		const meta = METODOS[clave];
		const ajustado = semanaOffset > 0 ? redondearMoneda(monto * factor) : redondearMoneda(monto);
		return {
			metodo: meta.metodo,
			moneda: meta.moneda,
			monto: ajustado,
			referencia: referencia ?? ''
		};
	});

	const fecha = fechaDeSemana(semanaOffset, spec.dayIndex, spec.hora);
	const fechaIso = fecha.toISOString();

	return {
		id: `${semanaOffset === 0 ? 'ven' : 'ant'}-${spec.dayIndex}-${spec.sucursalId}-${spec.hora.replace(':', '')}`,
		sucursal_id: spec.sucursalId,
		usuario_id: usuario.id,
		cajero_nombre_snapshot: usuario.nombre,
		cliente_nombre: spec.cliente ?? 'Consumidor Final',
		cliente_doc: '',
		dispositivo_id: `demo-${spec.sucursalId}`,
		dispositivo_etiqueta: sucursal.dispositivo,
		fecha: fechaIso,
		tasa_cambio_id: spec.tasaTipo,
		tasa_aplicada: spec.tasaValor,
		costo_total_usd,
		items,
		pagos,
		total_usd,
		total_bs,
		estado: 'completada',
		estado_sync: pendiente ? 'pendiente' : 'sincronizado',
		creado_en: fechaIso,
		sincronizado_en: pendiente ? null : fechaIso,
		anulada_en: null,
		anulada_por: null,
		anulada_por_nombre: null
	};
}

function construirVentasDemo(usuarios, productos) {
	const ventas = [];
	for (const semanaOffset of [0, 1]) {
		VENTAS_SEMANA.forEach((spec, indice) => {
			ventas.push(
				crearVentaDemo({
					spec,
					productos,
					usuarios,
					semanaOffset,
					// Una venta de esta semana queda pendiente para probar el botón de sincronización.
					pendiente: semanaOffset === 0 && indice === VENTAS_SEMANA.length - 1
				})
			);
		});
	}
	return ventas;
}

export async function cargarDatosDemo() {
	if (await db.sesion_config.get('actual')) return false;

	const usuarios = await construirUsuarios();
	const sesion = construirSesion(usuarios);
	const productos = construirProductos();
	const ventas = construirVentasDemo(usuarios, productos);

	let cargado = false;
	await db.transaction('rw', db.sesion_config, db.catalogo_local, db.cola_ventas, async () => {
		if (await db.sesion_config.get('actual')) return;
		await db.sesion_config.put(sesion);
		await db.catalogo_local.bulkPut(productos);
		await db.cola_ventas.bulkPut(ventas);
		cargado = true;
	});

	return cargado;
}

export async function reiniciarDatosDemo() {
	await db.transaction('rw', db.sesion_config, db.catalogo_local, db.cola_ventas, async () => {
		await db.sesion_config.clear();
		await db.catalogo_local.clear();
		await db.cola_ventas.clear();
	});

	return cargarDatosDemo();
}
