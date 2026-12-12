// Archivo: lib/db/conexion.js
// Propósito: Abrir IndexedDB `pos_local_db` y migrar hasta V3.3 sin borrar ventas pendientes.
// Importa de: dexie
// Usado por: lib/db/seguridad.js, lib/db/datosDemo.js, lib/db/operaciones.js y vistas POS.

import Dexie from 'dexie';

export const db = new Dexie('pos_local_db');

db.version(1).stores({
	sesion_config: 'id',
	catalogo_local: 'id, sku, categoria, activo, updated_at',
	cola_ventas: 'id, sucursal_id, usuario_id, fecha, estado_sync'
});

// V3: mismos 3 almacenes; solo se completan campos nuevos en registros existentes.
db.version(2)
	.stores({
		sesion_config: 'id',
		catalogo_local: 'id, sku, categoria, activo, updated_at',
		cola_ventas: 'id, sucursal_id, usuario_id, fecha, estado_sync'
	})
	.upgrade(async (transaccion) => {
		await transaccion
			.table('sesion_config')
			.toCollection()
			.modify((sesion) => {
				sesion.empresa = {
					...sesion.empresa,
					color_primario: sesion.empresa?.color_primario ?? '#059669',
					logo_url: sesion.empresa?.logo_url ?? null,
					email_reportes: sesion.empresa?.email_reportes ?? ''
				};
			});

		await transaccion
			.table('catalogo_local')
			.toCollection()
			.modify((producto) => {
				producto.moneda_precio = producto.moneda_precio ?? 'USD';
				producto.precio_bs_fijo = producto.precio_bs_fijo ?? null;
				producto.imagen_data = producto.imagen_data ?? null;
				if (producto.precio_usd === undefined) producto.precio_usd = null;
			});

		await transaccion
			.table('cola_ventas')
			.toCollection()
			.modify((venta) => {
				const items = (venta.items ?? []).map((item) => {
					const cantidad = Number(item.cantidad ?? 0);
					const subtotalUsd = Number(item.subtotal_usd ?? 0);
					const subtotalBs = Number(item.subtotal_bs ?? 0);
					return {
						...item,
						moneda_precio_snapshot: item.moneda_precio_snapshot ?? 'USD',
						costo_unit_usd_snapshot: Number(item.costo_unit_usd_snapshot ?? 0),
						precio_unit_usd: Number(
							item.precio_unit_usd ?? item.precio_usd ?? (cantidad > 0 ? subtotalUsd / cantidad : 0)
						),
						precio_unit_bs: Number(
							item.precio_unit_bs ?? (cantidad > 0 ? subtotalBs / cantidad : 0)
						),
						subtotal_usd: subtotalUsd,
						subtotal_bs: subtotalBs
					};
				});

				venta.items = items;
				if (venta.costo_total_usd === undefined) {
					venta.costo_total_usd = items.reduce(
						(total, item) => total + Number(item.costo_unit_usd_snapshot ?? 0) * Number(item.cantidad ?? 0),
						0
					);
				}
			});
	});

function normalizarTasaV33(tasa) {
	if (!tasa) return tasa;
	const metadata = { ...(tasa.metadata ?? {}) };
	for (const clave of ['valor_exacto', 'origen', 'fecha_referencia', 'muestras']) {
		if (tasa[clave] !== undefined && tasa[clave] !== null && metadata[clave] === undefined) {
			metadata[clave] = tasa[clave];
		}
	}
	const limpia = {
		valor: Number(tasa.valor ?? 0),
		fuente: tasa.fuente ?? 'BCV',
		actualizada_en: tasa.actualizada_en ?? new Date().toISOString()
	};
	if (Object.keys(metadata).length > 0) limpia.metadata = metadata;
	return limpia;
}

function normalizarHistorialV33(historial) {
	if (!Array.isArray(historial)) return [];
	return historial.slice(0, 30).map((reg) => ({
		fecha: reg?.fecha ?? new Date().toISOString(),
		motivo: reg?.motivo ?? 'edicion',
		moneda_factura: reg?.moneda_factura === 'BS' ? 'BS' : 'USD',
		costo_usd: Number(reg?.costo_usd ?? reg?.costo_usd_real ?? 0),
		costo_bs: Number(reg?.costo_bs ?? 0),
		tasa_compra_tipo: ['bcv', 'ref', 'manual'].includes(reg?.tasa_compra_tipo)
			? reg.tasa_compra_tipo
			: 'bcv',
		tasa_compra_valor: Number(reg?.tasa_compra_valor ?? 0),
		cantidad_comprada:
			reg?.cantidad_comprada !== undefined && reg?.cantidad_comprada !== null
				? Number(reg.cantidad_comprada)
				: null
	}));
}

// V3.3 (Opción B): `activo` pasa a boolean (fuera de índices Dexie), backfill de `created_at`,
// `historial_costos` en formato crudo, `rif_cedula` unificado y `tasas.*.metadata`.
db.version(3)
	.stores({
		sesion_config: 'id',
		catalogo_local: 'id, sku, categoria, updated_at',
		cola_ventas: 'id, sucursal_id, usuario_id, fecha, estado_sync'
	})
	.upgrade(async (transaccion) => {
		const ahora = new Date().toISOString();

		await transaccion
			.table('sesion_config')
			.toCollection()
			.modify((sesion) => {
				const emp = { ...(sesion.empresa ?? {}) };
				const colorActual = emp.color_primario ?? '#047857';
				emp.color_primario =
					colorActual === '#059669'
						? '#047857'
						: colorActual === '#f97316'
							? '#c2410c'
							: colorActual;
				emp.rif_cedula = emp.rif_cedula ?? emp.rif ?? '';
				delete emp.rif;
				sesion.empresa = emp;

				if (Array.isArray(sesion.sucursales)) {
					sesion.sucursales = sesion.sucursales.map((sucursal) => ({
						...sucursal,
						activa: sucursal.activa ?? true
					}));
				}

				if (sesion.tasas) {
					sesion.tasas = {
						global: normalizarTasaV33(sesion.tasas.global),
						paralela: normalizarTasaV33(sesion.tasas.paralela)
					};
				}
			});

		await transaccion
			.table('catalogo_local')
			.toCollection()
			.modify((producto) => {
				producto.activo = producto.activo === undefined ? true : Boolean(producto.activo);
				producto.created_at = producto.created_at ?? producto.updated_at ?? ahora;
				producto.updated_at = producto.updated_at ?? producto.created_at;
				producto.referencia_tasa = producto.referencia_tasa === 'ref' ? 'ref' : 'bcv';
				producto.costo_moneda = producto.costo_moneda === 'BS' ? 'BS' : 'USD';
				producto.tasa_compra_tipo = ['bcv', 'ref', 'manual'].includes(producto.tasa_compra_tipo)
					? producto.tasa_compra_tipo
					: 'bcv';
				if (producto.costo_bs === undefined) producto.costo_bs = null;
				if (producto.tasa_compra_valor === undefined) producto.tasa_compra_valor = null;
				if (producto.margen_objetivo_pct === undefined) producto.margen_objetivo_pct = null;
				producto.historial_costos = normalizarHistorialV33(producto.historial_costos);
			});

		await transaccion
			.table('cola_ventas')
			.toCollection()
			.modify((venta) => {
				venta.cliente_nombre = venta.cliente_nombre || 'Consumidor Final';
				venta.cliente_doc = venta.cliente_doc ?? '';
				if (venta.anulada_por === undefined) venta.anulada_por = null;
				if (venta.anulada_por_nombre === undefined) venta.anulada_por_nombre = null;
				venta.items = (venta.items ?? []).map((item) => ({
					...item,
					referencia_tasa_snapshot: item.referencia_tasa_snapshot === 'ref' ? 'ref' : 'bcv',
					tasa_item_aplicada: Number(item.tasa_item_aplicada ?? venta.tasa_aplicada ?? 0)
				}));
			});
	});

// V3.4 (Mini-SaaS): mismos 3 almacenes e índices; agrega campos de suscripción (trial 30d)
// y onboarding en sesion_config.empresa y email en sesion_config.usuario sin borrar datos.
db.version(4)
	.stores({
		sesion_config: 'id',
		catalogo_local: 'id, sku, categoria, updated_at',
		cola_ventas: 'id, sucursal_id, usuario_id, fecha, estado_sync'
	})
	.upgrade(async (transaccion) => {
		const vencimientoDefault = new Date();
		vencimientoDefault.setDate(vencimientoDefault.getDate() + 30);
		const fechaCorte = vencimientoDefault.toISOString().slice(0, 10);

		await transaccion
			.table('sesion_config')
			.toCollection()
			.modify((sesion) => {
				const emp = { ...(sesion.empresa ?? {}) };
				emp.plan = emp.plan ?? 'trial';
				emp.estado_suscripcion = emp.estado_suscripcion ?? 'trial';
				emp.fecha_vencimiento = emp.fecha_vencimiento ?? fechaCorte;
				emp.onboarding_completado = emp.onboarding_completado ?? true;
				emp.max_sucursales = Number(emp.max_sucursales ?? 2) || 2;
				sesion.empresa = emp;

				if (sesion.usuario && sesion.usuario.email === undefined) {
					sesion.usuario = {
						...sesion.usuario,
						email:
							sesion.usuario.rol === 'admin'
								? 'maria@mascotasycia.com'
								: `${String(sesion.usuario.id ?? 'usuario')}@mascotasycia.com`
					};
				}
			});
	});
