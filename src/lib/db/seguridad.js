// Archivo: lib/db/seguridad.js
// Propósito: Hashear PINs, verificar turnos y ocultar costos según el rol.
// Importa de: ../utilidades/formato.js (redondearMoneda) y Web Crypto API.
// Usado por: db/datosDemo.js, db/operaciones.js y vistas POS.

import { redondearMoneda } from '../utilidades/formato.js';

export { redondearMoneda };

const ALGORITMO = 'SHA-256';

function bytesAHex(buffer) {
	return Array.from(new Uint8Array(buffer))
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');
}

function hashSimple(texto) {
	// Aviso: solo para HTTP local sin crypto.subtle; no es criptográfico.
	let resultado = '';
	for (let ronda = 0; ronda < 8; ronda++) {
		let hash = 0x811c9dc5 ^ ronda;
		for (let i = 0; i < texto.length; i++) {
			hash ^= texto.charCodeAt(i);
			hash = Math.imul(hash, 0x01000193);
		}
		resultado += (hash >>> 0).toString(16).padStart(8, '0');
	}
	return resultado;
}

export async function hashearPin(pin, sal) {
	const texto = `${sal}:${String(pin ?? '')}`;
	if (globalThis.crypto?.subtle) {
		const datos = new TextEncoder().encode(texto);
		const buffer = await globalThis.crypto.subtle.digest(ALGORITMO, datos);
		return bytesAHex(buffer);
	}
	return hashSimple(texto);
}

export async function verificarPin(pinIngresado, sal, hashGuardado) {
	if (!hashGuardado) return false;
	const hash = await hashearPin(pinIngresado, sal);
	if (hash === hashGuardado) return true;
	// Permite validar un hash creado antes en un contexto sin crypto.subtle.
	return hashSimple(`${sal}:${String(pinIngresado ?? '')}`) === hashGuardado;
}

export function sanitizarProductoPorRol(producto, rol) {
	if (!producto) return null;
	if (rol === 'admin') return { ...producto };
	const {
		costo_usd,
		costo_bs,
		costo_moneda,
		tasa_compra_tipo,
		tasa_compra_valor,
		margen_objetivo_pct,
		historial_costos,
		...productoSinCosto
	} = producto;
	return productoSinCosto;
}

export function sanitizarVentaPorRol(venta, rol) {
	if (!venta) return null;
	if (rol === 'admin') return { ...venta };
	const { costo_total_usd, ...ventaSinCosto } = venta;
	return {
		...ventaSinCosto,
		items: (venta.items ?? []).map(({ costo_unit_usd_snapshot, ...item }) => item)
	};
}

export function redondearCantidad(valor) {
	return Math.round((Number(valor) || 0) * 1000) / 1000;
}

export function esCantidadEntera(valor) {
	return Number.isInteger(Number(valor));
}
