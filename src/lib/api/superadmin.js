// Archivo: lib/api/superadmin.js
// Propósito: Operaciones del panel Superadmin contra /api/v1/superadmin/*.
// Importa de: ./cliente.js.
// Usado por: lib/estado/saas.svelte.js y routes/admin/+page.svelte.

import { apiRequest } from './cliente.js';

export async function apiSuperadminResumen() {
	return apiRequest('/api/v1/superadmin/resumen');
}

export async function apiSuperadminEmpresas({ estado_suscripcion, activa, buscar } = {}) {
	const params = new URLSearchParams();
	if (estado_suscripcion) params.set('estado_suscripcion', estado_suscripcion);
	if (activa !== undefined && activa !== null) params.set('activa', String(activa));
	if (buscar) params.set('buscar', buscar);
	const qs = params.toString();
	return apiRequest(`/api/v1/superadmin/empresas${qs ? `?${qs}` : ''}`);
}

export async function apiSuperadminDetalleEmpresa(empresaId) {
	return apiRequest(`/api/v1/superadmin/empresas/${empresaId}`);
}

export async function apiSuperadminActualizarEmpresa(empresaId, cambios) {
	return apiRequest(`/api/v1/superadmin/empresas/${empresaId}`, {
		method: 'PATCH',
		body: cambios
	});
}

export async function apiSuperadminRegistrarPago(empresaId, pago) {
	return apiRequest(`/api/v1/superadmin/empresas/${empresaId}/pagos`, {
		method: 'POST',
		body: pago
	});
}

export async function apiSuperadminEjecutarRecordatorios({ forzar = false } = {}) {
	return apiRequest(`/api/v1/superadmin/recordatorios/ejecutar?forzar=${forzar ? 'true' : 'false'}`, {
		method: 'POST'
	});
}
