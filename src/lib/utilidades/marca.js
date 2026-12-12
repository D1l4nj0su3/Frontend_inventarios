// Archivo: lib/utilidades/marca.js
// Propósito: Definir los 5 temas de marca blanca y aplicar sus variables CSS.
// Importa de: Ninguna dependencia externa.
// Usado por: routes/+layout.svelte, layout/BarraLateral.svelte y analitica/+page.svelte.

export const TEMAS_MARCA = [
	{
		id: 'esmeralda',
		nombre: 'Esmeralda',
		color: '#047857',
		hover: '#065f46',
		soft: '#ecfdf5',
		borde: '#a7f3d0',
		texto: '#065f46',
		sombra: 'rgba(4, 120, 87, 0.24)'
	},
	{
		id: 'coral',
		nombre: 'Naranja Coral',
		color: '#c2410c',
		hover: '#9a3412',
		soft: '#fff7ed',
		borde: '#fed7aa',
		texto: '#9a3412',
		sombra: 'rgba(194, 65, 12, 0.24)'
	},
	{
		id: 'indigo',
		nombre: 'Índigo',
		color: '#4f46e5',
		hover: '#4338ca',
		soft: '#eef2ff',
		borde: '#c7d2fe',
		texto: '#3730a3',
		sombra: 'rgba(79, 70, 229, 0.24)'
	},
	{
		id: 'rosa',
		nombre: 'Rosa',
		color: '#e11d48',
		hover: '#be123c',
		soft: '#fff1f2',
		borde: '#fecdd3',
		texto: '#9f1239',
		sombra: 'rgba(225, 29, 72, 0.24)'
	},
	{
		id: 'grafito',
		nombre: 'Grafito',
		color: '#334155',
		hover: '#1e293b',
		soft: '#f1f5f9',
		borde: '#cbd5e1',
		texto: '#1e293b',
		sombra: 'rgba(51, 65, 85, 0.24)'
	}
];

const ALIAS_LEGACY = {
	'#059669': '#047857',
	'#f97316': '#c2410c'
};

export const TEMA_POR_DEFECTO = TEMAS_MARCA[0];

export function temaPorColor(color) {
	const normalizado = ALIAS_LEGACY[color] ?? color;
	return TEMAS_MARCA.find((tema) => tema.color === normalizado) ?? TEMA_POR_DEFECTO;
}

export function aplicarTemaMarca(color, objetivo = globalThis?.document?.documentElement) {
	const tema = temaPorColor(color);
	if (!objetivo?.style) return tema;

	objetivo.style.setProperty('--brand', tema.color);
	objetivo.style.setProperty('--brand-hover', tema.hover);
	objetivo.style.setProperty('--brand-soft', tema.soft);
	objetivo.style.setProperty('--brand-border', tema.borde);
	objetivo.style.setProperty('--brand-text', tema.texto);
	objetivo.style.setProperty('--brand-shadow', tema.sombra);
	return tema;
}
