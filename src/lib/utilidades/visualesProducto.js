// Archivo: lib/utilidades/visualesProducto.js
// Propósito: Resolver el diseño SVG y paleta pastel de cada producto cuando no tiene foto subida.
// Importa de: Ninguna dependencia externa.
// Usado por: components/comunes/VisualProducto.svelte.

const VISUALES_POR_CLAVE = {
	p1: { tipo: 'dog_food', bgA: '#ecfdf5', bgB: '#d1fae5', acento: '#059669' },
	'ALI-001': { tipo: 'dog_food', bgA: '#ecfdf5', bgB: '#d1fae5', acento: '#059669' },

	p2: { tipo: 'cat_food', bgA: '#fef3c7', bgB: '#fde68a', acento: '#d97706' },
	'ALI-002': { tipo: 'cat_food', bgA: '#fef3c7', bgB: '#fde68a', acento: '#d97706' },

	p3: { tipo: 'puppy_food', bgA: '#ffedd5', bgB: '#fed7aa', acento: '#ea580c' },
	'ALI-003': { tipo: 'puppy_food', bgA: '#ffedd5', bgB: '#fed7aa', acento: '#ea580c' },

	p4: { tipo: 'cat_food', bgA: '#f3e8ff', bgB: '#e9d5ff', acento: '#7c3aed' },
	'ALI-004': { tipo: 'cat_food', bgA: '#f3e8ff', bgB: '#e9d5ff', acento: '#7c3aed' },

	p5: { tipo: 'collar', bgA: '#eff6ff', bgB: '#dbeafe', acento: '#2563eb' },
	'ACC-001': { tipo: 'collar', bgA: '#eff6ff', bgB: '#dbeafe', acento: '#2563eb' },

	p6: { tipo: 'leash', bgA: '#eef2ff', bgB: '#e0e7ff', acento: '#4f46e5' },
	'ACC-002': { tipo: 'leash', bgA: '#eef2ff', bgB: '#e0e7ff', acento: '#4f46e5' },

	p7: { tipo: 'bed', bgA: '#fdf2f8', bgB: '#fce7f3', acento: '#db2777' },
	'ACC-003': { tipo: 'bed', bgA: '#fdf2f8', bgB: '#fce7f3', acento: '#db2777' },

	p8: { tipo: 'bottle', bgA: '#ecfeff', bgB: '#cffafe', acento: '#0284c7' },
	'ACC-004': { tipo: 'bottle', bgA: '#ecfeff', bgB: '#cffafe', acento: '#0284c7' },

	p9: { tipo: 'bag', bgA: '#e0e7ff', bgB: '#c7d2fe', acento: '#4338ca' },
	'ACC-005': { tipo: 'bag', bgA: '#e0e7ff', bgB: '#c7d2fe', acento: '#4338ca' },

	p10: { tipo: 'shampoo', bgA: '#ecfeff', bgB: '#cffafe', acento: '#0891b2' },
	'HIG-001': { tipo: 'shampoo', bgA: '#ecfeff', bgB: '#cffafe', acento: '#0891b2' },

	p11: { tipo: 'litter', bgA: '#f1f5f9', bgB: '#e2e8f0', acento: '#475569' },
	'HIG-002': { tipo: 'litter', bgA: '#f1f5f9', bgB: '#e2e8f0', acento: '#475569' },

	p12: { tipo: 'brush', bgA: '#f0fdf4', bgB: '#dcfce7', acento: '#16a34a' },
	'HIG-003': { tipo: 'brush', bgA: '#f0fdf4', bgB: '#dcfce7', acento: '#16a34a' },

	p13: { tipo: 'nails', bgA: '#fef3c7', bgB: '#fde68a', acento: '#b45309' },
	'SRV-001': { tipo: 'nails', bgA: '#fef3c7', bgB: '#fde68a', acento: '#b45309' },

	p14: { tipo: 'paw_wash', bgA: '#f5f3ff', bgB: '#ede9fe', acento: '#7c3aed' },
	'SRV-002': { tipo: 'paw_wash', bgA: '#f5f3ff', bgB: '#ede9fe', acento: '#7c3aed' }
};

export function resolverVisualProducto(producto, colorMarca = '#059669') {
	const id = producto?.producto_id ?? producto?.id ?? '';
	const sku = String(producto?.sku ?? '').toUpperCase();

	if (VISUALES_POR_CLAVE[id]) return VISUALES_POR_CLAVE[id];
	if (VISUALES_POR_CLAVE[sku]) return VISUALES_POR_CLAVE[sku];

	const tipoProducto = producto?.tipo_producto ?? '';
	const categoria = String(producto?.categoria ?? '').toLowerCase();

	let tipo = 'bag';
	if (tipoProducto === 'servicio' || categoria.includes('serv')) tipo = 'grooming';
	else if (categoria.includes('aliment')) tipo = 'dog_food';
	else if (categoria.includes('higien')) tipo = 'shampoo';

	return {
		tipo,
		bgA: '#f1f5f9',
		bgB: '#e2e8f0',
		acento: colorMarca || '#059669'
	};
}
