// Archivo: lib/db/pestanaUnica.js
// Propósito: Evitar dos pestañas operativas del POS a la vez con BroadcastChannel.
// Importa de: ../utilidades/formato.js (generarId).
// Usado por: routes/+layout.svelte para bloquear una segunda pestaña del POS.

import { generarId } from '../utilidades/formato.js';

const CANAL = 'pos_candado_pestana_unica';

export function iniciarCandadoPestana(alDetectarConflicto, alTomarControl) {
	if (typeof window === 'undefined') {
		return { tomarControl: () => {}, destruir: () => {} };
	}

	if (typeof BroadcastChannel === 'undefined') {
		alTomarControl?.();
		return { tomarControl: () => {}, destruir: () => {} };
	}

	const idPestana = generarId();
	const canal = new BroadcastChannel(CANAL);
	let activa = false;
	let bloqueada = false;
	let destruido = false;
	let temporizador = null;

	const cederControl = () => {
		if (bloqueada) return;
		bloqueada = true;
		activa = false;
		alDetectarConflicto?.();
	};

	const activar = () => {
		if (destruido || activa || bloqueada) return;
		activa = true;
		alTomarControl?.();
	};

	canal.onmessage = (evento) => {
		const mensaje = evento.data;
		if (!mensaje || mensaje.origen === idPestana) return;

		if (mensaje.tipo === 'consulta' && activa) {
			canal.postMessage({ tipo: 'ocupado', origen: idPestana, destino: mensaje.origen });
		}

		if (mensaje.tipo === 'ocupado' && mensaje.destino === idPestana) {
			clearTimeout(temporizador);
			cederControl();
		}

		if (mensaje.tipo === 'tomar_control') {
			cederControl();
		}

		if (mensaje.tipo === 'liberar' && bloqueada) {
			tomarControl();
		}
	};

	const reintentar = () => {
		if (!bloqueada || destruido) return;
		canal.postMessage({ tipo: 'consulta', origen: idPestana });
		clearTimeout(temporizador);
		temporizador = setTimeout(() => {
			if (bloqueada) tomarControl();
		}, 300);
	};
	window.addEventListener('focus', reintentar);

	// Pregunta si otra pestaña está activa; si nadie responde, toma el control.
	canal.postMessage({ tipo: 'consulta', origen: idPestana });
	temporizador = setTimeout(activar, 300);

	const tomarControl = () => {
		if (destruido) return;
		clearTimeout(temporizador);
		bloqueada = false;
		canal.postMessage({ tipo: 'tomar_control', origen: idPestana });
		activar();
	};

	const destruir = () => {
		if (destruido) return;
		destruido = true;
		clearTimeout(temporizador);
		window.removeEventListener('focus', reintentar);
		if (activa) canal.postMessage({ tipo: 'liberar', origen: idPestana });
		canal.close();
	};

	return { tomarControl, destruir };
}
