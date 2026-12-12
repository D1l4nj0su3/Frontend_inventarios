// Archivo: lib/utilidades/busquedaDifusa.js
// Propósito: Buscar productos sin acentos/mayúsculas y tolerando errores de escritura.
// Importa de: Ninguna dependencia externa.
// Usado por: components/caja/CatalogoCaja.svelte y components/inventario/TablaInventario.svelte.

export function normalizarTexto(texto) {
	return String(texto ?? '')
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9\s-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

export function distanciaLevenshtein(a, b) {
	if (a === b) return 0;
	if (!a.length) return b.length;
	if (!b.length) return a.length;

	const matriz = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
	for (let i = 0; i <= a.length; i++) matriz[i][0] = i;
	for (let j = 0; j <= b.length; j++) matriz[0][j] = j;

	for (let i = 1; i <= a.length; i++) {
		for (let j = 1; j <= b.length; j++) {
			const costo = a[i - 1] === b[j - 1] ? 0 : 1;
			matriz[i][j] = Math.min(
				matriz[i - 1][j] + 1,
				matriz[i][j - 1] + 1,
				matriz[i - 1][j - 1] + costo
			);
		}
	}

	return matriz[a.length][b.length];
}

export function esSubsecuencia(aguja, pajar) {
	let i = 0;
	for (let j = 0; j < pajar.length && i < aguja.length; j++) {
		if (aguja[i] === pajar[j]) i++;
	}
	return i === aguja.length;
}

export function coincideProducto(producto, consulta) {
	const q = normalizarTexto(consulta);
	if (!q) return { coincide: true, difusa: false };

	const objetivo = normalizarTexto(
		`${producto?.nombre ?? ''} ${producto?.sku ?? ''} ${producto?.categoria ?? ''} ${producto?.unidad_venta ?? ''}`
	);
	if (objetivo.includes(q)) return { coincide: true, difusa: false };

	const tokens = q.split(' ').filter(Boolean);
	const palabras = objetivo.split(/[\s-]+/).filter(Boolean);
	let usoDifuso = false;

	const coincideTodo = tokens.every((token) => {
		if (objetivo.includes(token)) return true;

		const distanciaMaxima = token.length <= 6 ? 1 : 2;
		return palabras.some((palabra) => {
			const prefijo = palabra.slice(0, Math.min(palabra.length, token.length + 1));
			const distanciaPalabra = distanciaLevenshtein(token, palabra);
			const distanciaPrefijo = distanciaLevenshtein(token, prefijo);
			const porSubsecuencia =
				token.length >= 4 && esSubsecuencia(token, palabra) && palabra.length - token.length <= 3;

			if (Math.min(distanciaPalabra, distanciaPrefijo) <= distanciaMaxima || porSubsecuencia) {
				usoDifuso = true;
				return true;
			}
			return false;
		});
	});

	return { coincide: coincideTodo, difusa: coincideTodo && usoDifuso };
}

export function filtrarProductos(productos, consulta) {
	let corrigio = false;
	const filtrados = (productos ?? []).filter((producto) => {
		const resultado = coincideProducto(producto, consulta);
		if (resultado.difusa) corrigio = true;
		return resultado.coincide;
	});

	return { productos: filtrados, corrigio };
}
