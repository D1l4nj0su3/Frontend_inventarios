<!--
Archivo: lib/components/analitica/GraficoChart.svelte
Propósito: Envolver Chart.js preservando callbacks de ejes y tooltips, con destrucción limpia.
Importa de: chart.js
Usado por: routes/analitica/+page.svelte.
-->
<script>
	import {
		ArcElement,
		BarController,
		BarElement,
		CategoryScale,
		Chart,
		DoughnutController,
		Legend,
		LinearScale,
		Tooltip
	} from 'chart.js';

	Chart.register(
		BarController,
		BarElement,
		CategoryScale,
		LinearScale,
		DoughnutController,
		ArcElement,
		Tooltip,
		Legend
	);

	let { tipo = 'bar', datos, opciones = {}, alto = '260px' } = $props();

	let lienzo;

	function clonarDatos(origen) {
		return {
			labels: [...(origen?.labels ?? [])],
			datasets: (origen?.datasets ?? []).map((dataset) => ({
				...dataset,
				data: [...(dataset.data ?? [])],
				backgroundColor: Array.isArray(dataset.backgroundColor)
					? [...dataset.backgroundColor]
					: dataset.backgroundColor
			}))
		};
	}

	$effect(() => {
		if (!lienzo) return;
		const grafico = new Chart(lienzo, {
			type: tipo,
			data: clonarDatos(datos),
			options: opciones
		});

		return () => {
			grafico.destroy();
		};
	});
</script>

<div style="height: {alto}; position: relative; width: 100%;">
	<canvas bind:this={lienzo} aria-label="Gráfico de analítica"></canvas>
</div>
