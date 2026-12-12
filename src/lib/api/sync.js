// Archivo: lib/api/sync.js
// Propósito: Sincronización offline-first (/sync/*), tasas, productos, usuarios y reportes con FastAPI.
// Importa de: ./cliente.js.
// Usado por: lib/estado/pos.svelte.js, lib/estado/saas.svelte.js y vistas de operación.

import { apiRequest, obtenerTokensApi, obtenerUrlApi } from './cliente.js';

export async function apiSyncBootstrap() {
	return apiRequest('/api/v1/sync/bootstrap');
}

export async function apiSyncDelta(desde = null) {
	const qs = desde ? `?desde=${encodeURIComponent(desde)}` : '';
	return apiRequest(`/api/v1/sync/delta${qs}`);
}

export async function apiSyncVentas(ventas) {
	return apiRequest('/api/v1/sync/ventas', {
		method: 'POST',
		body: { ventas }
	});
}

export async function apiObtenerTasas({ forzar = false } = {}) {
	return apiRequest(`/api/v1/tasas${forzar ? '?forzar=true' : ''}`);
}

export async function apiGuardarTasas(payload) {
	return apiRequest('/api/v1/tasas', {
		method: 'PUT',
		body: payload
	});
}

export async function apiListarProductos() {
	return apiRequest('/api/v1/productos');
}

export async function apiCrearProducto(producto) {
	return apiRequest('/api/v1/productos', {
		method: 'POST',
		body: producto
	});
}

export async function apiEditarProducto(productoId, producto) {
	return apiRequest(`/api/v1/productos/${productoId}`, {
		method: 'PUT',
		body: producto
	});
}

export async function apiReponerProducto(productoId, payload) {
	return apiRequest(`/api/v1/productos/${productoId}/reponer`, {
		method: 'POST',
		body: payload
	});
}

export async function apiSubirImagenProducto(productoId, archivo) {
	const form = new FormData();
	form.append('archivo', archivo);
	return apiRequest(`/api/v1/productos/${productoId}/imagen`, {
		method: 'POST',
		body: form
	});
}

export async function apiActualizarConfigEmpresa(cambios) {
	return apiRequest('/api/v1/empresa/configuracion', {
		method: 'PATCH',
		body: cambios
	});
}

export async function apiListarUsuarios() {
	return apiRequest('/api/v1/usuarios');
}

export async function apiCrearUsuario(usuario) {
	return apiRequest('/api/v1/usuarios', {
		method: 'POST',
		body: usuario
	});
}

export async function apiActualizarUsuario(usuarioId, cambios) {
	return apiRequest(`/api/v1/usuarios/${usuarioId}`, {
		method: 'PATCH',
		body: cambios
	});
}

export async function apiDescargarReporteMensual(mes) {
	const base = obtenerUrlApi();
	const tokens = obtenerTokensApi();
	const qs = mes ? `?mes=${encodeURIComponent(mes)}` : '';
	const res = await fetch(`${base}/api/v1/reportes/mensual${qs}`, {
		headers: tokens?.access_token ? { Authorization: `Bearer ${tokens.access_token}` } : {}
	});
	if (!res.ok) throw new Error('No se pudo descargar el reporte mensual.');
	return res.text();
}
