<!--
Archivo: routes/+page.svelte
Propósito: Vista Caja POS con catálogo en tarjeta y carrito fijo (cajón en móvil).
Importa de: componentes de caja, estado del POS y utilidades de búsqueda.
Usado por: navegación principal del POS.
-->
<script>
	import CatalogoCaja from '#lib/components/caja/CatalogoCaja.svelte';
	import ModalTicket from '#lib/components/caja/ModalTicket.svelte';
	import PanelCarrito from '#lib/components/caja/PanelCarrito.svelte';
	import {
		agregarAlCarrito,
		esAdmin,
		pos,
		tasaActual,
		tasaRefActual
	} from '#lib/estado/pos.svelte.js';
	import { filtrarProductos } from '#lib/utilidades/busquedaDifusa.js';

	let categoria = $state('Todos');
	let busqueda = $state('');
	let vista = $state('tarjetas');
	let ticket = $state(null);

	let tasa = $derived(tasaActual());
	let resultado = $derived(filtrarProductos(pos.catalogo, busqueda));
	let categorias = $derived([
		'Todos',
		...new Set(pos.catalogo.map((producto) => producto.categoria).filter(Boolean))
	]);

	$effect(() => {
		if (!categorias.includes(categoria)) categoria = 'Todos';
	});
</script>

<div class="flex h-full min-h-0 w-full overflow-hidden">
	<div class="flex min-w-0 flex-1 flex-col overflow-hidden p-3 sm:p-4">
		<div
			class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
		>
			<CatalogoCaja
				bind:busqueda
				bind:categoria
				bind:vista
				productos={resultado.productos}
				{categorias}
				corrigio={resultado.corrigio}
				esAdmin={esAdmin()}
				tasa={tasa.valor}
				tasaRef={tasaRefActual()}
				alAgregar={agregarAlCarrito}
			/>
		</div>
	</div>

	<PanelCarrito alCobrar={(detalle) => (ticket = detalle)} />
</div>

<ModalTicket
	abierto={Boolean(ticket)}
	venta={ticket?.venta ?? null}
	cambio={ticket?.cambio ?? 0}
	cambioUsd={ticket?.cambioUsd ?? 0}
	cambioBs={ticket?.cambioBs ?? 0}
	recibido={ticket?.recibido ?? null}
	moneda={ticket?.moneda ?? 'USD'}
	alCerrar={() => (ticket = null)}
/>
