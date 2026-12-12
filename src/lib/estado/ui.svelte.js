// Archivo: lib/estado/ui.svelte.js
// Propósito: Estado de paneles móviles (menú lateral, carrito y modal de tasas).
// Importa de: Ninguna dependencia externa.
// Usado por: routes/+layout.svelte, layout/BarraLateral.svelte, layout/BarraSuperior.svelte y caja/PanelCarrito.svelte.

export const ui = $state({
	menuAbierto: false,
	carritoAbierto: false,
	modalTasas: false,
	guiaAbierta: false,
	filtroInventario: null
});

export function cerrarPaneles() {
	ui.menuAbierto = false;
	ui.carritoAbierto = false;
	ui.guiaAbierta = false;
}
