// Archivo: lib/db/dispositivo.js
// Propósito: Identificar y renombrar la caja o dispositivo actual en localStorage.
// Importa de: ../utilidades/formato.js (generarId).
// Usado por: lib/db/operaciones.js y futuras vistas de configuración del POS.

import { generarId } from '../utilidades/formato.js';

const CLAVE = 'pos_identidad_dispositivo';

function crearIdentidad() {
	const id = generarId();
	return { id, etiqueta: `Caja-${id.slice(0, 4).toUpperCase()}` };
}

export function obtenerIdentidadDispositivo() {
	if (typeof window === 'undefined') return null;

	try {
		const guardado = window.localStorage.getItem(CLAVE);
		if (guardado) {
			const identidad = JSON.parse(guardado);
			if (identidad?.id && identidad?.etiqueta) return identidad;
		}
	} catch {
		// Si localStorage está corrupto o bloqueado, se regenera la identidad.
	}

	const identidad = crearIdentidad();
	try {
		window.localStorage.setItem(CLAVE, JSON.stringify(identidad));
	} catch {
		// Sin persistencia disponible se usa la identidad temporal.
	}
	return identidad;
}

export function renombrarDispositivo(nuevaEtiqueta) {
	if (typeof window === 'undefined') return null;
	const identidad = obtenerIdentidadDispositivo();
	const etiqueta = String(nuevaEtiqueta ?? '').trim() || identidad.etiqueta;
	const actualizada = { ...identidad, etiqueta };
	window.localStorage.setItem(CLAVE, JSON.stringify(actualizada));
	return actualizada;
}
