<!--
Archivo: lib/components/comunes/VisualProducto.svelte
Propósito: Mostrar la foto real del producto o su ilustración SVG limpia (sin {@html}).
Importa de: lib/utilidades/visualesProducto.js y lib/estado/pos.svelte.js
Usado por: CatalogoCaja, PanelCarrito, TablaInventario y ModalProducto.
-->
<script>
	import { pos } from '#lib/estado/pos.svelte.js';
	import { resolverVisualProducto } from '#lib/utilidades/visualesProducto.js';

	let { producto = null, imagen = undefined, alt = '', clase = 'h-full w-full' } = $props();

	const idUnico = $props.id();

	let srcImagen = $derived(imagen !== undefined ? imagen : (producto?.imagen_data ?? null));
	let colorMarca = $derived(pos.sesion?.empresa?.color_primario ?? '#059669');
	let visual = $derived(resolverVisualProducto(producto, colorMarca));
	let gradId = $derived(`grad-${visual.tipo}-${idUnico}`);
</script>

{#if srcImagen}
	<img src={srcImagen} alt={alt || producto?.nombre || ''} class="{clase} object-cover" loading="lazy" />
{:else}
	<svg
		viewBox="0 0 200 132"
		preserveAspectRatio="xMidYMid slice"
		class="{clase} block"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
	>
		<defs>
			<linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
				<stop offset="0%" stop-color={visual.bgA} />
				<stop offset="100%" stop-color={visual.bgB} />
			</linearGradient>
		</defs>

		<rect width="200" height="132" fill="url(#{gradId})" />
		<circle cx="28" cy="24" r="24" fill="#ffffff" opacity="0.35" />
		<circle cx="176" cy="110" r="28" fill="#ffffff" opacity="0.28" />

		{#if visual.tipo === 'dog_food'}
			<rect x="64" y="28" width="72" height="86" rx="14" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<path d="M72 28 L78 16 H122 L128 28 Z" fill={visual.acento} />
			<circle cx="100" cy="64" r="18" fill={visual.bgA} />
			<circle cx="94" cy="59" r="3.2" fill={visual.acento} />
			<circle cx="106" cy="59" r="3.2" fill={visual.acento} />
			<circle cx="89" cy="66" r="2.8" fill={visual.acento} />
			<circle cx="111" cy="66" r="2.8" fill={visual.acento} />
			<ellipse cx="100" cy="70" rx="6.5" ry="5" fill={visual.acento} />
			<rect x="78" y="92" width="44" height="8" rx="4" fill={visual.acento} opacity="0.22" />
		{:else if visual.tipo === 'cat_food'}
			<rect x="64" y="28" width="72" height="86" rx="14" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<path d="M72 28 L76 16 H124 L128 28 Z" fill={visual.acento} />
			<path
				d="M84 56 L88 45 L95 52 H105 L112 45 L116 56 C118 67 110 77 100 77 C90 77 82 67 84 56 Z"
				fill={visual.bgA}
				stroke={visual.acento}
				stroke-width="2.5"
			/>
			<circle cx="95" cy="63" r="2" fill={visual.acento} />
			<circle cx="105" cy="63" r="2" fill={visual.acento} />
			<rect x="78" y="92" width="44" height="8" rx="4" fill={visual.acento} opacity="0.22" />
		{:else if visual.tipo === 'puppy_food'}
			<rect x="66" y="30" width="68" height="84" rx="14" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<path d="M74 30 L80 18 H120 L126 30 Z" fill={visual.acento} />
			<path d="M82 68 H118 L113 84 H87 Z" fill={visual.acento} opacity="0.85" />
			<circle cx="91" cy="60" r="5" fill={visual.acento} opacity="0.45" />
			<circle cx="100" cy="56" r="5.5" fill={visual.acento} opacity="0.7" />
			<circle cx="109" cy="60" r="5" fill={visual.acento} opacity="0.45" />
		{:else if visual.tipo === 'collar'}
			<ellipse cx="100" cy="68" rx="42" ry="23" fill="none" stroke={visual.acento} stroke-width="11" />
			<ellipse
				cx="100"
				cy="68"
				rx="42"
				ry="23"
				fill="none"
				stroke="#fff"
				stroke-width="2.5"
				stroke-dasharray="6 6"
			/>
			<rect x="91" y="84" width="18" height="14" rx="4" fill="#f59e0b" stroke="#fff" stroke-width="2" />
			<circle cx="100" cy="103" r="7.5" fill="#fbbf24" stroke="#fff" stroke-width="2" />
		{:else if visual.tipo === 'leash'}
			<rect x="52" y="42" width="56" height="44" rx="16" fill={visual.acento} />
			<rect x="64" y="54" width="22" height="20" rx="8" fill="#fff" />
			<path
				d="M108 64 C132 64 134 94 148 92"
				fill="none"
				stroke="#334155"
				stroke-width="4"
				stroke-linecap="round"
			/>
			<circle cx="150" cy="92" r="6" fill="#f59e0b" />
		{:else if visual.tipo === 'bed'}
			<ellipse cx="100" cy="78" rx="54" ry="28" fill={visual.acento} opacity="0.24" />
			<path
				d="M46 72 C46 50 70 42 100 42 C130 42 154 50 154 72 C154 90 132 100 100 100 C68 100 46 90 46 72 Z"
				fill={visual.acento}
			/>
			<ellipse cx="100" cy="73" rx="38" ry="17" fill="#fff" opacity="0.92" />
			<ellipse cx="100" cy="75" rx="28" ry="11" fill={visual.bgA} />
		{:else if visual.tipo === 'bottle'}
			<rect x="82" y="34" width="36" height="78" rx="12" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<rect x="88" y="20" width="24" height="14" rx="4" fill={visual.acento} />
			<path d="M84 74 Q100 66 116 74 V100 Q100 108 84 100 Z" fill={visual.acento} opacity="0.28" />
		{:else if visual.tipo === 'bag'}
			<path
				d="M68 44 H132 L138 110 H62 Z"
				fill="#fff"
				stroke={visual.acento}
				stroke-width="3"
				stroke-linejoin="round"
			/>
			<path
				d="M84 44 V34 C84 25 116 25 116 34 V44"
				fill="none"
				stroke={visual.acento}
				stroke-width="4"
				stroke-linecap="round"
			/>
			<circle cx="100" cy="76" r="14" fill={visual.bgA} />
			<circle cx="95" cy="73" r="2.5" fill={visual.acento} />
			<circle cx="105" cy="73" r="2.5" fill={visual.acento} />
			<ellipse cx="100" cy="80" rx="5" ry="3.8" fill={visual.acento} />
		{:else if visual.tipo === 'shampoo'}
			<rect x="76" y="38" width="48" height="74" rx="14" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<rect x="88" y="22" width="24" height="16" rx="4" fill={visual.acento} />
			<path
				d="M100 22 V15 H118"
				stroke={visual.acento}
				stroke-width="4"
				fill="none"
				stroke-linecap="round"
			/>
			<path
				d="M100 60 C107 69 109 74 109 79 C109 84 105 88 100 88 C95 88 91 84 91 79 C91 74 93 69 100 60 Z"
				fill={visual.acento}
			/>
		{:else if visual.tipo === 'litter'}
			<rect x="62" y="30" width="76" height="84" rx="12" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<rect x="74" y="20" width="52" height="12" rx="4" fill={visual.acento} />
			<circle cx="88" cy="64" r="4" fill={visual.acento} opacity="0.5" />
			<circle cx="102" cy="58" r="5" fill={visual.acento} opacity="0.75" />
			<circle cx="114" cy="68" r="4" fill={visual.acento} opacity="0.5" />
			<circle cx="96" cy="77" r="4.5" fill={visual.acento} opacity="0.4" />
		{:else if visual.tipo === 'brush'}
			<ellipse cx="96" cy="52" rx="30" ry="20" fill={visual.acento} />
			<ellipse cx="96" cy="52" rx="22" ry="13" fill="#fff" opacity="0.92" />
			<line
				x1="84"
				y1="48"
				x2="108"
				y2="48"
				stroke={visual.acento}
				stroke-width="2.5"
				stroke-dasharray="3 4"
			/>
			<line
				x1="82"
				y1="54"
				x2="110"
				y2="54"
				stroke={visual.acento}
				stroke-width="2.5"
				stroke-dasharray="3 4"
			/>
			<rect x="90" y="70" width="12" height="40" rx="6" fill="#334155" />
		{:else if visual.tipo === 'nails'}
			<circle cx="100" cy="66" r="36" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<path
				d="M84 52 L116 82 M116 52 L84 82"
				stroke={visual.acento}
				stroke-width="4.5"
				stroke-linecap="round"
			/>
			<circle cx="84" cy="52" r="7" fill={visual.bgA} stroke={visual.acento} stroke-width="2.5" />
			<circle cx="116" cy="52" r="7" fill={visual.bgA} stroke={visual.acento} stroke-width="2.5" />
		{:else if visual.tipo === 'paw_wash'}
			<circle cx="100" cy="68" r="36" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<circle cx="90" cy="60" r="5" fill={visual.acento} />
			<circle cx="100" cy="55" r="5.5" fill={visual.acento} />
			<circle cx="110" cy="60" r="5" fill={visual.acento} />
			<ellipse cx="100" cy="75" rx="11" ry="8.5" fill={visual.acento} />
			<circle cx="136" cy="40" r="6" fill={visual.acento} opacity="0.4" />
			<circle cx="64" cy="92" r="5" fill={visual.acento} opacity="0.4" />
		{:else}
			<circle cx="100" cy="66" r="36" fill="#fff" stroke={visual.acento} stroke-width="3" />
			<path
				d="M88 56 L114 84 M112 56 L86 84"
				stroke={visual.acento}
				stroke-width="3.5"
				stroke-linecap="round"
			/>
			<circle cx="86" cy="54" r="7" fill={visual.bgA} stroke={visual.acento} stroke-width="2.5" />
			<circle cx="114" cy="54" r="7" fill={visual.bgA} stroke={visual.acento} stroke-width="2.5" />
			<circle cx="138" cy="36" r="5" fill={visual.acento} opacity="0.4" />
		{/if}
	</svg>
{/if}
