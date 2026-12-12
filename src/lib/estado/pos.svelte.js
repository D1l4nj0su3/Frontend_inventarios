// Archivo: lib/estado/pos.svelte.js
// Propósito: Estado reactivo compartido del POS (sesión, catálogo, carrito, ventas y avisos).
// Importa de: ../db/*, ../pos/caja.js y ../utilidades/marca.js
// Usado por: routes/+layout.svelte y las 5 vistas del POS.

import { cargarDatosDemo, reiniciarDatosDemo } from '../db/datosDemo.js';
import {
	actualizarCorreoReportes,
	actualizarTasa,
	actualizarTasaParalela,
	actualizarTemaEmpresa,
	alternarModoOfflineSimulado,
	aplicarDeltaSync,
	aplicarTasasAutomaticas,
	cambiarSucursalActiva,
	cambiarUsuarioTurno,
	limpiarDatosLocalesSeguros,
	marcarVentasSincronizadas,
	obtenerCatalogoConStock,
	obtenerSesionActual,
	obtenerTasaEfectiva,
	obtenerVentas,
	obtenerVentasPendientes,
	purgarVentasAntiguas,
	sincronizarColaSimulada
} from '../db/operaciones.js';
import {
	apiActualizarConfigEmpresa,
	apiGuardarTasas,
	apiObtenerTasas,
	apiSyncDelta,
	apiSyncVentas,
	esBackendActivo,
	haySesionApi
} from '../api/index.js';
import {
	agregarProducto,
	cambiarCantidad,
	quitarProducto,
	recalcularCarrito
} from '../pos/caja.js';
import {
	formatearBs,
	formatearCantidad,
	formatearUsd,
	redondearMoneda
} from '../utilidades/formato.js';
import { aplicarTemaMarca } from '../utilidades/marca.js';

export const pos = $state({
	cargando: true,
	error: null,
	sesion: null,
	catalogo: [],
	ventas: [],
	carrito: [],
	tipoTasa: 'bcv',
	busqueda: '',
	categoria: 'Todos',
	vistaCatalogo: 'tarjetas',
	actualizandoTasas: false,
	toasts: []
});

export function tasaActual() {
	return obtenerTasaEfectiva(pos.sesion, pos.tipoTasa) ?? {
		valor: 0,
		fuente: 'Sin tasa',
		origen: pos.tipoTasa
	};
}

export function tasaRefActual() {
	return (
		Number(pos.sesion?.tasas?.paralela?.valor ?? pos.sesion?.tasas?.global?.valor ?? 0) || 0
	);
}

export function esAdmin() {
	return pos.sesion?.usuario?.rol === 'admin';
}

export function sucursalActiva() {
	return pos.sesion?.sucursales?.find((sucursal) => sucursal.id === pos.sesion.sucursal_activa_id) ?? null;
}

export async function recargarTodo() {
	pos.sesion = await obtenerSesionActual();
	if (!pos.sesion) return;
	aplicarTemaMarca(pos.sesion.empresa?.color_primario);
	pos.catalogo = await obtenerCatalogoConStock(pos.sesion.sucursal_activa_id);
	pos.ventas = await obtenerVentas({});
	pos.carrito = recalcularCarrito(pos.carrito, tasaActual().valor, tasaRefActual());
}

export async function iniciarPos() {
	pos.error = null;
	try {
		await cargarDatosDemo();
		await recargarTodo();
		await purgarVentasAntiguas();
		// Refresca BCV y USDT en segundo plano sin bloquear el arranque offline-first.
		sincronizarTasasExternas({ forzar: false, silencioso: true });
	} catch (error) {
		pos.error = error?.message ?? 'No se pudo abrir la base local.';
	} finally {
		pos.cargando = false;
	}
}

export function notificar(mensaje, tipo = 'info', duracion = 3200) {
	const id = globalThis.crypto?.randomUUID?.() ?? String(Math.random());
	if (pos.toasts.length >= 3) {
		pos.toasts = pos.toasts.slice(-(3 - 1));
	}
	pos.toasts.push({ id, mensaje, tipo });
	setTimeout(() => {
		pos.toasts = pos.toasts.filter((toast) => toast.id !== id);
	}, duracion);
}

export function agregarAlCarrito(producto, cantidad = null) {
	const paso =
		Number(cantidad) > 0
			? redondearMoneda(cantidad)
			: producto.tipo_producto === 'granel'
				? 0.5
				: 1;
	const existente = pos.carrito.find((item) => item.producto_id === producto.id);
	const siguiente = redondearMoneda((existente?.cantidad ?? 0) + paso);

	if (producto.tipo_producto !== 'servicio') {
		const disponible = Number(producto.stock_sede ?? 0);
		if (siguiente > disponible) {
			notificar(
				`Stock insuficiente en ${sucursalActiva()?.nombre ?? 'esta sede'} (disponible: ${formatearCantidad(disponible, producto.unidad_venta)}).`,
				'warning',
				3000
			);
			return;
		}
	}

	pos.carrito = agregarProducto(pos.carrito, producto, tasaActual().valor, paso, tasaRefActual());
	const linea = pos.carrito.find((item) => item.producto_id === producto.id);
	if (!linea) return;

	const agregadoTxt = formatearCantidad(paso, producto.unidad_venta);
	const acumulado = linea.cantidad > paso;
	const etiquetaRef = linea.usa_ref ? ' · Ref.' : '';
	const totalLinea =
		linea.moneda_precio === 'BS'
			? `${formatearBs(linea.subtotal_bs)} · Bs Fijo`
			: acumulado
				? `${formatearBs(linea.subtotal_bs)}${etiquetaRef}`
				: `${formatearBs(linea.subtotal_bs)} (REF ${formatearCantidad(linea.subtotal_usd)}${etiquetaRef})`;

	const mensaje = acumulado
		? `+${agregadoTxt} · ${producto.nombre} (en caja: ${formatearCantidad(linea.cantidad, producto.unidad_venta)} · ${totalLinea})`
		: `Agregado: ${agregadoTxt} · ${producto.nombre} (${totalLinea})`;

	notificar(mensaje, 'success', 2600);
}

export function cambiarCantidadCarrito(productoId, cantidad) {
	pos.carrito = cambiarCantidad(
		pos.carrito,
		productoId,
		cantidad,
		tasaActual().valor,
		tasaRefActual()
	);
}

export function quitarDelCarrito(productoId) {
	pos.carrito = quitarProducto(pos.carrito, productoId);
}

export function vaciarCarrito() {
	pos.carrito = [];
}

export function cambiarTipoTasa(tipo) {
	pos.tipoTasa = tipo === 'paralela' ? 'paralela' : 'bcv';
	pos.carrito = recalcularCarrito(pos.carrito, tasaActual().valor, tasaRefActual());
}

export async function cambiarSucursal(sucursalId) {
	try {
		await cambiarSucursalActiva(sucursalId);
		vaciarCarrito();
		await recargarTodo();
		notificar('Sucursal activa actualizada.', 'success');
	} catch (error) {
		notificar(error.message, 'error');
	}
}

export async function cambiarUsuario(usuarioId, pin) {
	try {
		await cambiarUsuarioTurno(usuarioId, pin);
		vaciarCarrito();
		await recargarTodo();
		notificar('Turno actualizado.', 'success');
		return true;
	} catch (error) {
		notificar(error.message, 'error');
		return false;
	}
}

export async function guardarTasaGlobal(valor) {
	try {
		await actualizarTasa(valor);
		pos.sesion = await obtenerSesionActual();
		pos.carrito = recalcularCarrito(pos.carrito, tasaActual().valor, tasaRefActual());
		notificar('Tasa BCV actualizada.', 'success');
		return true;
	} catch (error) {
		notificar(error.message, 'error');
		return false;
	}
}

export async function guardarTasaParalela(valor) {
	try {
		await actualizarTasaParalela(valor);
		pos.sesion = await obtenerSesionActual();
		pos.carrito = recalcularCarrito(pos.carrito, tasaActual().valor, tasaRefActual());
		notificar('Tasa Ref. actualizada.', 'success');
		return true;
	} catch (error) {
		notificar(error.message, 'error');
		return false;
	}
}

export async function guardarTasasDelDia(valorBcv, valorParalela) {
	try {
		await actualizarTasa(valorBcv, 'BCV (Manual)');
		await actualizarTasaParalela(valorParalela, 'Ref. (Manual)');
		if (esBackendActivo() && haySesionApi() && !pos.sesion?.modo_offline_simulado) {
			apiGuardarTasas({
				bcv: Number(valorBcv),
				bcv_fuente: 'BCV (Manual)',
				paralela: Number(valorParalela),
				paralela_fuente: 'Ref. (Manual)'
			}).catch(() => {});
		}
		pos.sesion = await obtenerSesionActual();
		pos.carrito = recalcularCarrito(pos.carrito, tasaActual().valor, tasaRefActual());
		notificar('Tasas actualizadas. Los precios en Bs Fijo quedaron congelados.', 'success');
		return true;
	} catch (error) {
		notificar(error.message, 'error');
		return false;
	}
}

export async function sincronizarTasasExternas({ forzar = false, silencioso = false } = {}) {
	if (pos.actualizandoTasas) return { ok: false };
	if (pos.sesion?.modo_offline_simulado) {
		if (!silencioso) {
			notificar('Modo offline activo: reconecta para consultar BCV y Ref.', 'warning');
		}
		return { ok: false };
	}

	pos.actualizandoTasas = true;
	try {
		let datos = null;
		if (esBackendActivo() && haySesionApi()) {
			datos = await apiObtenerTasas({ forzar }).catch(() => null);
		}
		if (!datos) {
			const respuesta = await fetch(`/api/tasas${forzar ? '?forzar=1' : ''}`, {
				cache: 'no-store'
			});
			datos = await respuesta.json();
		}
		if (!datos?.ok) {
			if (!silencioso) {
				notificar('No se pudieron obtener las tasas en línea. Se conservan las locales.', 'warning');
			}
			return { ok: false, datos };
		}

		await aplicarTasasAutomaticas({ bcv: datos.bcv, usdt: datos.usdt });
		pos.sesion = await obtenerSesionActual();
		pos.carrito = recalcularCarrito(pos.carrito, tasaActual().valor, tasaRefActual());

		if (!silencioso) {
			const partes = [];
			if (datos.bcv?.valor) partes.push(`BCV ${formatearBs(datos.bcv.valor)}`);
			if (datos.usdt?.valor) partes.push(`Ref. ${formatearBs(datos.usdt.valor)}`);
			notificar(`Tasas actualizadas: ${partes.join(' · ')}`, 'success');
		}
		return { ok: true, datos };
	} catch {
		if (!silencioso) {
			notificar('Sin conexión para consultar BCV/Ref. Se mantienen las tasas guardadas.', 'warning');
		}
		return { ok: false };
	} finally {
		pos.actualizandoTasas = false;
	}
}

export async function alternarOffline() {
	try {
		await alternarModoOfflineSimulado(!pos.sesion?.modo_offline_simulado);
		pos.sesion = await obtenerSesionActual();
		notificar(
			pos.sesion?.modo_offline_simulado ? 'Modo offline activado.' : 'Modo online activado.',
			'info'
		);
	} catch (error) {
		notificar(error.message, 'error');
	}
}

export async function sincronizarCola() {
	try {
		if (esBackendActivo() && haySesionApi()) {
			if (pos.sesion?.modo_offline_simulado) {
				notificar('Modo offline activo: reconecta para sincronizar con el servidor.', 'warning');
				return;
			}
			const pendientes = await obtenerVentasPendientes();
			let sincronizadas = 0;

			if (pendientes.length > 0) {
				const res = await apiSyncVentas(pendientes);
				const confirmadas = [...(res.aceptadas ?? []), ...(res.duplicadas ?? [])];
				if (confirmadas.length > 0) {
					sincronizadas = await marcarVentasSincronizadas(confirmadas);
				}
				if ((res.errores ?? []).length > 0) {
					notificar(`${res.errores.length} venta(s) con error de sincronización.`, 'warning');
				}
			}

			const delta = await apiSyncDelta(pos.sesion?.ultima_sync).catch(() => null);
			if (delta) {
				await aplicarDeltaSync(delta);
			}

			await recargarTodo();
			notificar(
				sincronizadas > 0
					? `${sincronizadas} venta(s) sincronizada(s) con el servidor.`
					: 'Catálogo e inventario sincronizados.',
				'success'
			);
			return;
		}

		const pendientes = await sincronizarColaSimulada();
		await recargarTodo();
		notificar(
			pendientes > 0 ? `${pendientes} venta(s) sincronizada(s).` : 'No había ventas pendientes.',
			'success'
		);
	} catch (error) {
		notificar(error.message, 'error');
	}
}

export async function guardarMarca({ color_primario, logo_url }) {
	try {
		await actualizarTemaEmpresa({ color_primario, logo_url });
		if (esBackendActivo() && haySesionApi() && !pos.sesion?.modo_offline_simulado) {
			apiActualizarConfigEmpresa({ color_primario, logo_url }).catch(() => {});
		}
		pos.sesion = await obtenerSesionActual();
		aplicarTemaMarca(pos.sesion?.empresa?.color_primario);
		notificar('Marca actualizada.', 'success');
	} catch (error) {
		notificar(error.message, 'error');
	}
}

export async function guardarCorreoReportes(correo) {
	try {
		await actualizarCorreoReportes(correo);
		if (esBackendActivo() && haySesionApi() && !pos.sesion?.modo_offline_simulado) {
			apiActualizarConfigEmpresa({ email_reportes: correo }).catch(() => {});
		}
		pos.sesion = await obtenerSesionActual();
		notificar('Correo de reportes actualizado.', 'success');
		return true;
	} catch (error) {
		notificar(error.message, 'error');
		return false;
	}
}

export async function reiniciarDemo() {
	try {
		await reiniciarDatosDemo();
		vaciarCarrito();
		await recargarTodo();
		notificar('Datos demo restaurados.', 'success');
	} catch (error) {
		notificar(error.message, 'error');
	}
}

export async function limpiarAntiguas() {
	try {
		const eliminadas = await purgarVentasAntiguas();
		await recargarTodo();
		notificar(
			eliminadas > 0 ? `${eliminadas} venta(s) antiguas eliminadas.` : 'No hay ventas de más de 30 días.',
			'success'
		);
	} catch (error) {
		notificar(error.message, 'error');
	}
}

export async function borrarTodoLocal() {
	try {
		const resultado = await limpiarDatosLocalesSeguros();
		notificar(resultado.mensaje, resultado.ok ? 'success' : 'warning');
		if (resultado.ok) {
			vaciarCarrito();
			pos.sesion = null;
			pos.catalogo = [];
			pos.ventas = [];
			await iniciarPos();
		}
	} catch (error) {
		notificar(error.message, 'error');
	}
}
