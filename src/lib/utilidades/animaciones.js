// Archivo: lib/utilidades/animaciones.js
// Propósito: Transiciones GPU suaves (entrada y salida) para modales, toasts y paneles respetando reduced-motion.
// Importa de: svelte/easing.
// Usado por: comunes/Modal.svelte, caja/ModalTicket.svelte, caja/PanelCarrito.svelte y routes/+layout.svelte.

import { cubicOut } from 'svelte/easing';

export function prefiereMovimientoReducido() {
	if (typeof window === 'undefined' || !window.matchMedia) return false;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function transicionModal(nodo, { duracion = 240, desplazamiento = 10 } = {}) {
	const reducido = prefiereMovimientoReducido();
	return {
		duration: reducido ? 130 : duracion,
		easing: cubicOut,
		css: (t) => {
			if (reducido) return `opacity: ${t};`;
			const y = (1 - t) * desplazamiento;
			const escala = 0.96 + 0.04 * t;
			return `opacity: ${t}; transform: translate3d(0, ${y}px, 0) scale(${escala});`;
		}
	};
}

export function transicionToast(nodo, { duracion = 240, desplazamiento = 14 } = {}) {
	const reducido = prefiereMovimientoReducido();
	return {
		duration: reducido ? 120 : duracion,
		easing: cubicOut,
		css: (t) => {
			if (reducido) return `opacity: ${t};`;
			const y = (1 - t) * desplazamiento;
			const escala = 0.96 + 0.04 * t;
			return `opacity: ${t}; transform: translate3d(0, ${y}px, 0) scale(${escala});`;
		}
	};
}

export function transicionItem(nodo, { duracion = 200, desplazamiento = -6 } = {}) {
	const reducido = prefiereMovimientoReducido();
	return {
		duration: reducido ? 110 : duracion,
		easing: cubicOut,
		css: (t) => {
			if (reducido) return `opacity: ${t};`;
			const y = (1 - t) * desplazamiento;
			return `opacity: ${t}; transform: translate3d(0, ${y}px, 0);`;
		}
	};
}
