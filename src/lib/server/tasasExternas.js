// Archivo: lib/server/tasasExternas.js
// Propósito: Obtener la tasa oficial BCV (scraping + respaldos) y la tasa USDT (Binance P2P + respaldo).
// Importa de: node:https (nativo de Node.js, sin dependencias externas).
// Usado por: routes/api/tasas/+server.js.

import https from 'node:https';

const TTL_CACHE_MS = 15 * 60 * 1000;
const TIMEOUT_MS = 9000;
const USER_AGENT =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let cacheTasas = null;
let cacheExpiraEn = 0;

function redondear(valor, decimales = 2) {
	const factor = 10 ** decimales;
	return Math.round((Number(valor) || 0) * factor) / factor;
}

function parsearNumeroLatino(texto) {
	const limpio = String(texto ?? '').trim().replace(/\s+/g, '');
	if (!limpio) return NaN;
	// Si tiene coma y punto, el punto es separador de miles (ej. 1.234,56).
	if (limpio.includes(',') && limpio.includes('.')) {
		return Number(limpio.replace(/\./g, '').replace(',', '.'));
	}
	if (limpio.includes(',')) {
		return Number(limpio.replace(',', '.'));
	}
	return Number(limpio);
}

function calcularMediana(valores) {
	const ordenados = valores.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
	if (ordenados.length === 0) return NaN;
	const mitad = Math.floor(ordenados.length / 2);
	return ordenados.length % 2 === 1
		? ordenados[mitad]
		: (ordenados[mitad - 1] + ordenados[mitad]) / 2;
}

function peticionHttps(url, { metodo = 'GET', headers = {}, cuerpo = null, permitirSslBcv = false } = {}) {
	return new Promise((resolve, reject) => {
		const opciones = {
			method: metodo,
			timeout: TIMEOUT_MS,
			headers: {
				'User-Agent': USER_AGENT,
				Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
				'Accept-Language': 'es-VE,es;q=0.9,en;q=0.8',
				...headers
			}
		};

		// El portal del BCV suele emitir una cadena de certificados no reconocida por Node.js.
		if (permitirSslBcv) {
			opciones.rejectUnauthorized = false;
		}

		const req = https.request(url, opciones, (res) => {
			if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
				const destino = new URL(res.headers.location, url).toString();
				res.resume();
				peticionHttps(destino, { metodo, headers, cuerpo, permitirSslBcv }).then(resolve, reject);
				return;
			}

			let datos = '';
			res.setEncoding('utf8');
			res.on('data', (trozo) => {
				datos += trozo;
			});
			res.on('end', () => {
				resolve({ status: res.statusCode ?? 0, body: datos });
			});
		});

		req.on('timeout', () => {
			req.destroy();
			reject(new Error(`Tiempo agotado consultando ${url}`));
		});
		req.on('error', reject);

		if (cuerpo) req.write(cuerpo);
		req.end();
	});
}

async function scrapearBcvOficial() {
	const respuesta = await peticionHttps('https://www.bcv.org.ve/', { permitirSslBcv: true });
	if (respuesta.status < 200 || respuesta.status >= 300) {
		throw new Error(`BCV respondió HTTP ${respuesta.status}`);
	}

	const coincidenciaDolar = respuesta.body.match(
		/id=["']dolar["'][\s\S]{0,1200}?<strong>\s*([\d.,]+)\s*<\/strong>/i
	);
	if (!coincidenciaDolar) {
		throw new Error('No se encontró el bloque #dolar en bcv.org.ve');
	}

	const exacto = parsearNumeroLatino(coincidenciaDolar[1]);
	if (!Number.isFinite(exacto) || exacto <= 0) {
		throw new Error('Valor BCV inválido al parsear HTML');
	}

	const coincidenciaFecha = respuesta.body.match(
		/date-display-single[^>]*?(?:content=["']([^"']+)["'])?[^>]*>([^<]+)</i
	);
	const fechaReferencia = coincidenciaFecha?.[2]?.trim() || coincidenciaFecha?.[1]?.trim() || null;

	return {
		valor: redondear(exacto, 2),
		valor_exacto: redondear(exacto, 4),
		fuente: 'BCV (Scraping oficial)',
		origen: 'bcv.org.ve',
		fecha_referencia: fechaReferencia
	};
}

async function consultarBcvDolarApi() {
	const respuesta = await peticionHttps('https://ve.dolarapi.com/v1/dolares/oficial');
	if (respuesta.status < 200 || respuesta.status >= 300) {
		throw new Error(`DolarAPI oficial respondió HTTP ${respuesta.status}`);
	}

	const json = JSON.parse(respuesta.body);
	const exacto = Number(json?.promedio ?? json?.precio);
	if (!Number.isFinite(exacto) || exacto <= 0) {
		throw new Error('Respuesta sin tasa oficial en DolarAPI');
	}

	return {
		valor: redondear(exacto, 2),
		valor_exacto: redondear(exacto, 4),
		fuente: 'BCV (DolarAPI)',
		origen: 've.dolarapi.com',
		fecha_referencia: json?.fechaActualizacion ?? null
	};
}

async function consultarBcvExchangeRate() {
	const respuesta = await peticionHttps('https://open.er-api.com/v6/latest/USD');
	if (respuesta.status < 200 || respuesta.status >= 300) {
		throw new Error(`ExchangeRate respondió HTTP ${respuesta.status}`);
	}

	const json = JSON.parse(respuesta.body);
	const exacto = Number(json?.rates?.VES);
	if (!Number.isFinite(exacto) || exacto <= 0) {
		throw new Error('Sin tasa VES en open.er-api.com');
	}

	return {
		valor: redondear(exacto, 2),
		valor_exacto: redondear(exacto, 4),
		fuente: 'BCV (Respaldo ER-API)',
		origen: 'open.er-api.com',
		fecha_referencia: json?.time_last_update_utc ?? null
	};
}

async function obtenerTasaBcv() {
	const errores = [];
	const intentos = [consultarBcvDolarApi, scrapearBcvOficial, consultarBcvExchangeRate];

	for (const intento of intentos) {
		try {
			const dato = await intento();
			return { dato, errores };
		} catch (error) {
			errores.push(error?.message ?? 'Error al consultar BCV');
		}
	}

	return { dato: null, errores };
}

async function consultarUsdtBinanceP2P(soloComerciantes = true) {
	const payload = JSON.stringify({
		fiat: 'VES',
		page: 1,
		rows: 10,
		tradeType: 'BUY',
		asset: 'USDT',
		countries: [],
		proMerchantAds: false,
		shieldMerchantAds: false,
		publisherType: soloComerciantes ? 'merchant' : null,
		payTypes: []
	});

	const respuesta = await peticionHttps(
		'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search',
		{
			metodo: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Content-Length': Buffer.byteLength(payload)
			},
			cuerpo: payload
		}
	);

	if (respuesta.status < 200 || respuesta.status >= 300) {
		throw new Error(`Binance P2P respondió HTTP ${respuesta.status}`);
	}

	const json = JSON.parse(respuesta.body);
	const precios = (json?.data ?? [])
		.map((anuncio) => Number(anuncio?.adv?.price))
		.filter((precio) => Number.isFinite(precio) && precio > 0);

	if (precios.length === 0) {
		throw new Error('Binance P2P no devolvió anuncios USDT/VES');
	}

	const mediana = calcularMediana(precios);
	return {
		valor: redondear(mediana, 2),
		valor_exacto: redondear(mediana, 4),
		fuente: 'USDT (Binance P2P)',
		origen: 'p2p.binance.com',
		muestras: precios.length
	};
}

async function consultarUsdtDolarApi() {
	const respuesta = await peticionHttps('https://ve.dolarapi.com/v1/dolares/paralelo');
	if (respuesta.status < 200 || respuesta.status >= 300) {
		throw new Error(`DolarAPI paralelo respondió HTTP ${respuesta.status}`);
	}

	const json = JSON.parse(respuesta.body);
	const exacto = Number(json?.promedio ?? json?.precio);
	if (!Number.isFinite(exacto) || exacto <= 0) {
		throw new Error('Respuesta sin tasa paralelo/USDT en DolarAPI');
	}

	return {
		valor: redondear(exacto, 2),
		valor_exacto: redondear(exacto, 4),
		fuente: 'USDT (Respaldo DolarAPI)',
		origen: 've.dolarapi.com',
		fecha_referencia: json?.fechaActualizacion ?? null
	};
}

async function obtenerTasaUsdt() {
	const errores = [];
	const intentos = [
		() => consultarUsdtBinanceP2P(true),
		() => consultarUsdtBinanceP2P(false),
		consultarUsdtDolarApi
	];

	for (const intento of intentos) {
		try {
			const dato = await intento();
			return { dato, errores };
		} catch (error) {
			errores.push(error?.message ?? 'Error al consultar USDT');
		}
	}

	return { dato: null, errores };
}

export async function obtenerTasasExternas({ forzar = false } = {}) {
	const ahora = Date.now();
	if (!forzar && cacheTasas && ahora < cacheExpiraEn) {
		return { ...cacheTasas, desde_cache: true };
	}

	const [resBcv, resUsdt] = await Promise.all([obtenerTasaBcv(), obtenerTasaUsdt()]);
	const resultado = {
		ok: Boolean(resBcv.dato || resUsdt.dato),
		bcv: resBcv.dato,
		usdt: resUsdt.dato,
		consultado_en: new Date().toISOString(),
		desde_cache: false,
		errores: {
			bcv: resBcv.errores,
			usdt: resUsdt.errores
		}
	};

	if (resultado.ok) {
		cacheTasas = resultado;
		cacheExpiraEn = ahora + TTL_CACHE_MS;
	}

	return resultado;
}
