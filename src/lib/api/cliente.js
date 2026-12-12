// Archivo: lib/api/cliente.js
// Propósito: Cliente HTTP centralizado para FastAPI con JWT, refresh automático y manejo offline-first.
// Importa de: variables de entorno Vite (VITE_API_URL) y localStorage.
// Usado por: lib/api/auth.js, lib/api/superadmin.js, lib/api/sync.js y estado SaaS/POS.

const CLAVE_TOKENS = 'pos_api_tokens_v1';

let promesaRefresh = null;

export function obtenerUrlApi() {
	const raw =
		(typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) ||
		(typeof globalThis !== 'undefined' && globalThis.__POS_API_URL__) ||
		'';
	return String(raw).trim().replace(/\/+$/, '');
}

export function esBackendActivo() {
	return Boolean(obtenerUrlApi());
}

export function obtenerTokensApi() {
	if (typeof localStorage === 'undefined') return null;
	try {
		const raw = localStorage.getItem(CLAVE_TOKENS);
		if (!raw) return null;
		const parsed = JSON.parse(raw);
		return parsed?.access_token ? parsed : null;
	} catch {
		return null;
	}
}

export function haySesionApi() {
	return Boolean(esBackendActivo() && obtenerTokensApi()?.access_token);
}

export function guardarTokensApi({ access_token, refresh_token } = {}) {
	if (typeof localStorage === 'undefined' || !access_token) return;
	try {
		localStorage.setItem(
			CLAVE_TOKENS,
			JSON.stringify({ access_token, refresh_token: refresh_token ?? null })
		);
	} catch {
		// almacenamiento bloqueado
	}
}

export function limpiarTokensApi() {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.removeItem(CLAVE_TOKENS);
	} catch {
		// almacenamiento bloqueado
	}
}

export class ErrorApi extends Error {
	constructor(mensaje, { status = 0, codigo = 'ERROR_API', sinRed = false, detalle = null } = {}) {
		super(mensaje);
		this.name = 'ErrorApi';
		this.status = status;
		this.codigo = codigo;
		this.sinRed = sinRed;
		this.detalle = detalle;
	}
}

function extraerError(payload, status) {
	const detail = payload?.detail ?? payload;
	if (detail && typeof detail === 'object') {
		return {
			codigo: detail.code || `HTTP_${status}`,
			mensaje: detail.message || detail.detail || `Error del servidor (${status}).`,
			detalle: detail
		};
	}
	return {
		codigo: `HTTP_${status}`,
		mensaje: typeof detail === 'string' && detail ? detail : `Error del servidor (${status}).`,
		detalle: detail ?? null
	};
}

async function intentarRefreshToken() {
	const tokens = obtenerTokensApi();
	if (!tokens?.refresh_token) return false;
	if (promesaRefresh) return promesaRefresh;

	promesaRefresh = (async () => {
		try {
			const res = await fetch(`${obtenerUrlApi()}/api/v1/auth/refresh`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ refresh_token: tokens.refresh_token })
			});
			if (!res.ok) {
				limpiarTokensApi();
				return false;
			}
			const data = await res.json();
			if (data?.access_token) {
				guardarTokensApi(data);
				return true;
			}
			return false;
		} catch {
			return false;
		} finally {
			promesaRefresh = null;
		}
	})();

	return promesaRefresh;
}

export async function apiRequest(
	ruta,
	{ method = 'GET', body = undefined, headers = {}, auth = true, reintento = true } = {}
) {
	const base = obtenerUrlApi();
	if (!base) {
		throw new ErrorApi('Backend no configurado (modo local activo).', {
			codigo: 'BACKEND_INACTIVO',
			sinRed: true
		});
	}

	const url = `${base}${ruta.startsWith('/') ? ruta : `/${ruta}`}`;
	const cabeceras = { ...headers };
	const esFormData = typeof FormData !== 'undefined' && body instanceof FormData;

	if (body !== undefined && !esFormData && !cabeceras['Content-Type']) {
		cabeceras['Content-Type'] = 'application/json';
	}
	if (auth) {
		const tokens = obtenerTokensApi();
		if (tokens?.access_token) {
			cabeceras.Authorization = `Bearer ${tokens.access_token}`;
		}
	}

	let respuesta;
	try {
		respuesta = await fetch(url, {
			method,
			headers: cabeceras,
			body: body === undefined ? undefined : esFormData ? body : JSON.stringify(body),
			cache: 'no-store'
		});
	} catch (error) {
		throw new ErrorApi('Sin conexión con el servidor. Operando en modo local.', {
			codigo: 'SIN_CONEXION',
			sinRed: true,
			detalle: error?.message ?? null
		});
	}

	const tipoContenido = respuesta.headers.get('content-type') || '';
	const payload = tipoContenido.includes('application/json')
		? await respuesta.json().catch(() => null)
		: await respuesta.text().catch(() => '');

	if (respuesta.status === 401 && auth && reintento) {
		const info = extraerError(payload, 401);
		if (info.codigo !== 'SESION_REEMPLAZADA' && (await intentarRefreshToken())) {
			return apiRequest(ruta, { method, body, headers, auth, reintento: false });
		}
	}

	if (!respuesta.ok) {
		const info = extraerError(payload, respuesta.status);
		throw new ErrorApi(info.mensaje, {
			status: respuesta.status,
			codigo: info.codigo,
			detalle: info.detalle
		});
	}

	return payload;
}
