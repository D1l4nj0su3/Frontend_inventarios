// Archivo: routes/api/tasas/+server.js
// Propósito: Exponer las tasas BCV (scraping + respaldos) y USDT (Binance P2P) al cliente POS.
// Importa de: @sveltejs/kit y lib/server/tasasExternas.js
// Usado por: lib/estado/pos.svelte.js (actualización automática y manual de tasas).

import { json } from '@sveltejs/kit';
import { obtenerTasasExternas } from '#lib/server/tasasExternas.js';

export async function GET({ url }) {
	const forzar = url.searchParams.get('forzar') === '1';
	try {
		const resultado = await obtenerTasasExternas({ forzar });
		return json(resultado, {
			status: resultado.ok ? 200 : 503,
			headers: {
				'Cache-Control': 'no-store'
			}
		});
	} catch (error) {
		return json(
			{
				ok: false,
				bcv: null,
				usdt: null,
				error: error?.message ?? 'No se pudieron consultar las tasas externas.'
			},
			{ status: 503 }
		);
	}
}
