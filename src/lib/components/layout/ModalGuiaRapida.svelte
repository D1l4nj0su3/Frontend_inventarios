<!--
Archivo: lib/components/layout/ModalGuiaRapida.svelte
Propósito: Guía interactiva en español sencillo adaptada a la pantalla actual para usuarios no técnicos.
Importa de: $app/state, lucide-svelte, comunes/Modal.svelte y lib/estado/ui.svelte.js.
Usado por: routes/+layout.svelte.
-->
<script>
	import { page } from '$app/state';
	import {
		BarChart3,
		Boxes,
		HelpCircle,
		ReceiptText,
		Settings2,
		ShoppingCart
	} from 'lucide-svelte';
	import Modal from '#lib/components/comunes/Modal.svelte';
	import { ui } from '#lib/estado/ui.svelte.js';

	const GUIAS = {
		'/': {
			etiqueta: 'Caja',
			titulo: 'Cómo usar la Caja',
			icono: ShoppingCart,
			pasos: [
				{
					titulo: '1. Busca y agrega productos',
					detalle:
						'Escribe el nombre o código en el buscador (tolera errores de escritura). En productos por peso puedes tocar +0.5 kg o +1 kg directo.'
				},
				{
					titulo: '2. Revisa el carrito y la tasa',
					detalle:
						'A la derecha ves el total en REF y en Bolívares. Puedes elegir tasa BCV o Ref. y agregar datos del cliente si pide factura con nombre.'
				},
				{
					titulo: '3. Cobra simple o combinado',
					detalle:
						'Usa "Pago simple" si paga con un solo método o "Pago mixto" si combina efectivo, Pago Móvil y punto. Al cobrar verás el recibo listo para imprimir.'
				}
			],
			consejo:
				'Si se va el internet, sigue vendiendo normal: tus ventas se guardan en este equipo y se suben cuando regrese la señal.'
		},
		'/inventario': {
			etiqueta: 'Inventario',
			titulo: 'Cómo manejar el Inventario',
			icono: Boxes,
			pasos: [
				{
					titulo: '1. Crea o edita productos',
					detalle:
						'Usa "Nuevo producto" o "Editar" para cambiar nombre, foto, precio y existencia por sede.'
				},
				{
					titulo: '2. Calcula tu ganancia fácil',
					detalle:
						'Si eres administrador, abre la sección "Costo y ganancia", coloca cuánto te costó en dólares o bolívares y elige un % de ganancia sugerido.'
				},
				{
					titulo: '3. Repón mercancía cuando llegue pedido',
					detalle:
						'Pulsa "Reponer" en la fila del producto para sumar unidades a una sede y registrar si el proveedor subió el costo.'
				}
			],
			consejo:
				'Si compraste un producto a una tasa más alta que el BCV, activa "Protegido Ref." para que la brecha cambiaria no se coma tu ganancia.'
		},
		'/analitica': {
			etiqueta: 'Analítica',
			titulo: 'Cómo leer Analítica y Ganancias',
			icono: BarChart3,
			pasos: [
				{
					titulo: '1. Revisa el resumen de la semana',
					detalle:
						'Arriba ves ventas totales, ganancia neta estimada, cantidad de ventas y valor de tu inventario.'
				},
				{
					titulo: '2. Detecta productos lentos o sin movimiento',
					detalle:
						'En "Rentabilidad y Rotación" filtra por "Sin movimiento" o "Margen en riesgo" para ver qué conviene poner en oferta o ajustar.'
				},
				{
					titulo: '3. Equilibra tus sedes',
					detalle:
						'La pestaña "Por sede" te muestra dónde se vende más cada producto y te sugiere traslados cuando una sede se está quedando sin stock.'
				}
			],
			consejo:
				'Usa el botón "Exportar CSV" si necesitas abrir el reporte mensual en Excel o enviarlo a tu contador.'
		},
		'/ventas': {
			etiqueta: 'Ventas',
			titulo: 'Cómo consultar el Historial',
			icono: ReceiptText,
			pasos: [
				{
					titulo: '1. Filtra por sede, estado o texto',
					detalle:
						'Puedes buscar por nombre de cliente, cajero o código de recibo para encontrar una factura en segundos.'
				},
				{
					titulo: '2. Reimprime cualquier recibo',
					detalle:
						'Pulsa "Ver Recibo" en cualquier venta para revisar el detalle o volver a imprimir la Nota de Entrega.'
				},
				{
					titulo: '3. Anula una venta si hubo error',
					detalle:
						'El botón "Anular" devuelve automáticamente los productos al inventario de esa sede y corrige los totales del día.'
				}
			],
			consejo:
				'Si ves etiquetas "Pendiente", significa que esa venta se registró sin internet y está lista para sincronizar desde la barra superior.'
		},
		'/ajustes': {
			etiqueta: 'Ajustes',
			titulo: 'Cómo configurar tu negocio',
			icono: Settings2,
			pasos: [
				{
					titulo: '1. Mantén las tasas al día',
					detalle:
						'Pulsa "Actualizar automático" para traer la tasa BCV y la tasa Ref., o escríbelas manualmente y guarda.'
				},
				{
					titulo: '2. Personaliza con tu logo y color',
					detalle:
						'En "Identidad del negocio" puedes subir el logo de tu tienda y escoger el color principal del sistema.'
				},
				{
					titulo: '3. Identifica cada caja y respalda datos',
					detalle:
						'Pon un nombre claro a este equipo (por ejemplo "Caja Principal") para distinguirlo en los recibos.'
				}
			],
			consejo:
				'Las opciones de "Pruebas y mantenimiento" al final son solo para soporte técnico o reiniciar el modo demostración.'
		}
	};

	let pestanaManual = $state(null);

	$effect(() => {
		if (ui.guiaAbierta) {
			pestanaManual = null;
		}
	});

	let rutaBase = $derived(
		Object.keys(GUIAS).find((ruta) =>
			ruta === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(ruta)
		) ?? '/'
	);
	let rutaActual = $derived(pestanaManual ?? rutaBase);
	let guia = $derived(GUIAS[rutaActual]);
	let IconoGuia = $derived(guia.icono);
</script>

<Modal
	abierto={ui.guiaAbierta}
	titulo={guia.titulo}
	subtitulo="Guía rápida paso a paso para esta pantalla"
	ancho="max-w-lg"
	alCerrar={() => (ui.guiaAbierta = false)}
>
	<div class="space-y-4">
		<div class="flex flex-wrap gap-1.5">
			{#each Object.entries(GUIAS) as [ruta, item]}
				<button
					type="button"
					class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] font-bold {rutaActual ===
					ruta
						? 'bg-brand text-white'
						: 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
					onclick={() => (pestanaManual = ruta)}
				>
					{item.etiqueta}
				</button>
			{/each}
		</div>

		<div class="space-y-2.5">
			{#each guia.pasos as paso}
				<div class="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
					<h3 class="text-xs font-extrabold text-slate-900">{paso.titulo}</h3>
					<p class="mt-1 text-xs leading-relaxed text-slate-600">{paso.detalle}</p>
				</div>
			{/each}
		</div>

		<div class="bg-brand-soft border-brand-soft text-brand-dark flex items-start gap-2.5 rounded-xl border p-3 text-xs">
			<HelpCircle class="mt-0.5 h-4 w-4 shrink-0" />
			<p class="leading-relaxed">
				<strong>Consejo práctico:</strong>
				{guia.consejo}
			</p>
		</div>
	</div>

	{#snippet pie()}
		<div class="flex items-center justify-between gap-2">
			<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
				<IconoGuia class="h-3.5 w-3.5 text-brand" />
				Puedes abrir esta ayuda en cualquier momento.
			</span>
			<button
				type="button"
				class="btn-brand rounded-xl px-4 py-2 text-xs font-extrabold"
				onclick={() => (ui.guiaAbierta = false)}
			>
				Entendido
			</button>
		</div>
	{/snippet}
</Modal>
