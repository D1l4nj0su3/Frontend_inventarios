// Archivo: lib/pos/pagos.js
// Propósito: Calcular, editar y validar cobros simples o mixtos en USD y BS.
// Importa de: ../db/seguridad.js
// Usado por: routes/+page.svelte y lib/db/operaciones.js al registrar ventas.

import { redondearMoneda } from '../db/seguridad.js';

const TOLERANCIA_USD = 0.01;

export function convertirMonto(monto, monedaOrigen, monedaDestino, tasa) {
	const valor = Number(monto);
	const valorTasa = Number(tasa);
	if (!Number.isFinite(valor) || !Number.isFinite(valorTasa) || valorTasa <= 0) return 0;
	if (monedaOrigen === monedaDestino) return redondearMoneda(valor);
	return redondearMoneda(monedaOrigen === 'USD' ? valor * valorTasa : valor / valorTasa);
}

export function calcularResumenPagos(pagos, totalUsd, tasa) {
	const valorTasa = Number(tasa) || 0;
	const pagadoUsd = redondearMoneda(
		(pagos ?? []).reduce((total, pago) => {
			const monto = Number(pago.monto);
			if (!Number.isFinite(monto)) return total;
			return total + (pago.moneda === 'BS' ? (valorTasa > 0 ? monto / valorTasa : 0) : monto);
		}, 0)
	);
	const restanteUsd = redondearMoneda(Number(totalUsd) - pagadoUsd);

	return {
		pagado_usd: pagadoUsd,
		pagado_bs: redondearMoneda(pagadoUsd * valorTasa),
		restante_usd: restanteUsd,
		restante_bs: redondearMoneda(restanteUsd * valorTasa)
	};
}

export function validarPagos(pagos, totalUsd, tasa) {
	if (!Number.isFinite(Number(tasa)) || Number(tasa) <= 0) return 'La tasa de cambio no es válida.';
	if (!Array.isArray(pagos) || pagos.length === 0) return 'Agrega al menos un pago.';

	for (const pago of pagos) {
		if (!String(pago.metodo ?? '').trim()) return 'Todos los pagos necesitan un método.';
		if (!['USD', 'BS'].includes(pago.moneda)) return 'Hay un pago con moneda inválida.';
		if (!Number.isFinite(Number(pago.monto)) || Number(pago.monto) <= 0) {
			return 'Cada pago debe tener un monto mayor que cero.';
		}
	}

	const restante = calcularResumenPagos(pagos, totalUsd, tasa).restante_usd;
	if (restante > TOLERANCIA_USD) return `Faltan ${restante.toFixed(2)} USD por cubrir.`;
	if (restante < -TOLERANCIA_USD) {
		return `Los pagos exceden el total por ${Math.abs(restante).toFixed(2)} USD.`;
	}
	return null;
}

export function normalizarPagos(pagos) {
	return (Array.isArray(pagos) ? pagos : []).map((pago) => ({
		metodo: String(pago.metodo ?? '').trim(),
		moneda: pago.moneda,
		monto: redondearMoneda(pago.monto),
		referencia: String(pago.referencia ?? '').trim()
	}));
}

export function agregarLineaPago(pagos, opcion, totalUsd, tasa) {
	const resumen = calcularResumenPagos(pagos, totalUsd, tasa);
	const restante = opcion.moneda === 'BS' ? resumen.restante_bs : resumen.restante_usd;
	return [
		...pagos,
		{
			opcion_id: opcion.id,
			metodo: opcion.metodo,
			moneda: opcion.moneda,
			monto: Math.max(0, restante),
			referencia: ''
		}
	];
}

export function editarLineaPago(pagos, indice, cambios, tasa) {
	return pagos.map((pago, actual) => {
		if (actual !== indice) return pago;
		const editado = { ...pago, ...cambios };
		if (cambios.moneda && cambios.moneda !== pago.moneda) {
			editado.monto = convertirMonto(pago.monto, pago.moneda, cambios.moneda, tasa);
		}
		if ('monto' in cambios) {
			const monto = Number(cambios.monto);
			editado.monto = Number.isFinite(monto) ? monto : 0;
		}
		return editado;
	});
}

export function quitarLineaPago(pagos, indice) {
	return pagos.filter((pago, actual) => actual !== indice);
}

export function completarLineaPago(pagos, indice, totalUsd, tasa) {
	const resumen = calcularResumenPagos(pagos, totalUsd, tasa);
	return pagos.map((pago, actual) => {
		if (actual !== indice) return pago;
		const ajuste = pago.moneda === 'BS' ? resumen.restante_bs : resumen.restante_usd;
		return { ...pago, monto: redondearMoneda(Math.max(0, Number(pago.monto) + ajuste)) };
	});
}
