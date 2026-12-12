// Archivo: lib/api/auth.js
// Propósito: Endpoints de autenticación, registro trial, Google OAuth y onboarding contra FastAPI.
// Importa de: ./cliente.js y ../db/dispositivo.js.
// Usado por: lib/estado/saas.svelte.js y rutas /login, /registro, /onboarding, /admin/acceso.

import { apiRequest, guardarTokensApi, limpiarTokensApi } from './cliente.js';
import { obtenerIdentidadDispositivo } from '../db/dispositivo.js';

function dispositivoUuidOpcional() {
	const id = obtenerIdentidadDispositivo()?.id ?? '';
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}

export async function apiRegistro({ nombreDueno, email, password, nombreEmpresa }) {
	const data = await apiRequest('/api/v1/auth/registro', {
		method: 'POST',
		auth: false,
		body: {
			nombre_dueno: nombreDueno,
			email,
			password,
			nombre_empresa: nombreEmpresa,
			dispositivo_id: dispositivoUuidOpcional()
		}
	});
	guardarTokensApi(data);
	return data;
}

export async function apiLogin(email, password) {
	const data = await apiRequest('/api/v1/auth/login', {
		method: 'POST',
		auth: false,
		body: {
			email,
			password,
			dispositivo_id: dispositivoUuidOpcional()
		}
	});
	guardarTokensApi(data);
	return data;
}

export async function apiLoginGoogle(idToken) {
	const data = await apiRequest('/api/v1/auth/google', {
		method: 'POST',
		auth: false,
		body: {
			id_token: idToken,
			dispositivo_id: dispositivoUuidOpcional()
		}
	});
	guardarTokensApi(data);
	return data;
}

export async function apiSuperadminLogin(email, password) {
	const data = await apiRequest('/api/v1/admin/auth/login', {
		method: 'POST',
		auth: false,
		body: { email, password }
	});
	guardarTokensApi(data);
	return data;
}

export async function apiSuperadminGoogle(idToken) {
	const data = await apiRequest('/api/v1/admin/auth/google', {
		method: 'POST',
		auth: false,
		body: { id_token: idToken }
	});
	guardarTokensApi(data);
	return data;
}

export async function apiMe() {
	return apiRequest('/api/v1/auth/me');
}

export async function apiLogout() {
	try {
		await apiRequest('/api/v1/auth/logout', { method: 'POST', reintento: false });
	} catch {
		// cierre local garantizado aunque no haya red
	} finally {
		limpiarTokensApi();
	}
}

export async function apiCompletarOnboarding({
	nombre,
	rif_cedula,
	email_reportes,
	color_primario,
	logo_url,
	sedes,
	pinAdmin,
	cajero
}) {
	const cajeros =
		cajero?.nombre && String(cajero.nombre).trim()
			? [
					{
						nombre: String(cajero.nombre).trim(),
						email: cajero.email || null,
						pin: String(cajero.pin || '1111'),
						sucursal_nombre:
							sedes.find((s) => s.id === cajero.sucursal_id)?.nombre ?? sedes[0]?.nombre ?? null
					}
				]
			: [];

	return apiRequest('/api/v1/onboarding/completar', {
		method: 'POST',
		body: {
			nombre,
			rif_cedula,
			email_reportes: email_reportes || null,
			color_primario,
			logo_url: logo_url || null,
			sedes: (sedes ?? []).map((s) => ({
				id: /^[0-9a-f-]{36}$/i.test(String(s.id ?? '')) ? s.id : null,
				nombre: s.nombre
			})),
			pin_admin: String(pinAdmin || '0000'),
			cajeros
		}
	});
}

export async function apiSubirLogo(archivo) {
	const form = new FormData();
	form.append('archivo', archivo);
	return apiRequest('/api/v1/onboarding/logo', { method: 'POST', body: form });
}
