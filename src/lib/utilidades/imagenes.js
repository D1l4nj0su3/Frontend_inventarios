// Archivo: lib/utilidades/imagenes.js
// Propósito: Comprimir fotos en el navegador a WebP/JPEG ligero para guardarlas offline.
// Importa de: Ninguna dependencia externa (Canvas API).
// Usado por: components/inventario/ModalProducto.svelte y la carga rápida de foto en Caja.

export const PESO_MAXIMO_IMAGEN = 150 * 1024;

function cargarImagen(archivo) {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(archivo);
		const imagen = new Image();

		imagen.onload = () => {
			URL.revokeObjectURL(url);
			resolve(imagen);
		};
		imagen.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('No se pudo leer la imagen seleccionada.'));
		};
		imagen.src = url;
	});
}

function pesoDataUrl(dataUrl) {
	const base64 = String(dataUrl).split(',')[1] ?? '';
	return Math.ceil((base64.length * 3) / 4);
}

function intentarComprimir(canvas, calidad) {
	for (const tipo of ['image/webp', 'image/jpeg']) {
		for (let q = calidad; q >= 0.4; q -= 0.08) {
			const dataUrl = canvas.toDataURL(tipo, Number(q.toFixed(2)));
			if (!dataUrl.startsWith(`data:${tipo}`)) continue;
			if (pesoDataUrl(dataUrl) <= PESO_MAXIMO_IMAGEN) return dataUrl;
		}
	}
	return null;
}

export async function comprimirImagenLocal(archivo, maxAncho = 480, calidad = 0.78) {
	if (!archivo) throw new Error('Selecciona una imagen.');
	if (typeof document === 'undefined') throw new Error('La compresión de imágenes requiere el navegador.');

	const imagen = await cargarImagen(archivo);
	let ancho = Math.min(Number(maxAncho) || 480, imagen.naturalWidth || imagen.width);
	let alto = Math.round(((imagen.naturalHeight || imagen.height) * ancho) / (imagen.naturalWidth || imagen.width));

	const canvas = document.createElement('canvas');
	const contexto = canvas.getContext('2d');
	if (!contexto) throw new Error('El navegador no permite procesar imágenes.');

	// Si el primer intento supera 150 KB, se reduce el lienzo y se vuelve a probar.
	for (let intento = 0; intento < 5; intento++) {
		canvas.width = Math.max(1, Math.round(ancho));
		canvas.height = Math.max(1, Math.round(alto));
		contexto.clearRect(0, 0, canvas.width, canvas.height);
		contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);

		const dataUrl = intentarComprimir(canvas, calidad);
		if (dataUrl) return dataUrl;

		ancho *= 0.82;
		alto *= 0.82;
	}

	throw new Error('La imagen sigue superando 150 KB. Prueba con una foto más pequeña.');
}

export async function leerImagenComoDataUrl(archivo) {
	return new Promise((resolve, reject) => {
		const lector = new FileReader();
		lector.onload = () => resolve(lector.result);
		lector.onerror = () => reject(new Error('No se pudo leer la imagen.'));
		lector.readAsDataURL(archivo);
	});
}
