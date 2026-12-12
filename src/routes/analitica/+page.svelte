<!--
Archivo: routes/analitica/+page.svelte
Propósito: Analítica y viabilidad semanal con 4 KPIs, tres gráficos Chart.js y reporte CSV mensual.
Importa de: $app/navigation, lucide-svelte, componentes de analítica, estado POS/UI y utilidades.
Usado por: navegación principal del POS.
-->
<script>
	import { goto } from '$app/navigation';
	import {
		AlertTriangle,
		FileSpreadsheet,
		Lock,
		MailCheck,
		PackageCheck,
		PiggyBank,
		Receipt,
		TrendingUp
	} from 'lucide-svelte';
	import GraficoChart from '#lib/components/analitica/GraficoChart.svelte';
	import PanelRentabilidadRotacion from '#lib/components/analitica/PanelRentabilidadRotacion.svelte';
	import TarjetaKpi from '#lib/components/analitica/TarjetaKpi.svelte';
	import { esAdmin, pos } from '#lib/estado/pos.svelte.js';
	import { ui } from '#lib/estado/ui.svelte.js';
	import {
		calcularKpisSemanales,
		construirContextoIA,
		distribucionPagosSemana,
		serieVentaSemanal,
		topProductosSemana
	} from '#lib/utilidades/analitica.js';
	import {
		formatearBs,
		formatearCantidad,
		formatearFecha,
		formatearNumero,
		formatearUsd
	} from '#lib/utilidades/formato.js';
	import { descargarCsv, generarCsvMensual } from '#lib/utilidades/reportes.js';

	let sucursalFiltro = $state('todas');
	let metricaSemana = $state('usd');
	let metricaTop = $state('usd');
	let diasSinMovimiento = $state(5);

	let rol = $derived(pos.sesion?.usuario?.rol ?? 'cajero');
	let sede = $derived(
		esAdmin()
			? sucursalFiltro === 'todas'
				? null
				: sucursalFiltro
			: (pos.sesion?.sucursal_activa_id ?? null)
	);
	let colorMarca = $derived(pos.sesion?.empresa?.color_primario ?? '#059669');

	let kpis = $derived(
		calcularKpisSemanales(pos.ventas, pos.catalogo, { sucursalId: sede, rol })
	);
	let contextoIA = $derived(
		construirContextoIA({
			ventas: pos.ventas,
			productos: pos.catalogo,
			sucursalId: sede,
			rol,
			diasSinMovimiento,
			tasaBcv: pos.sesion?.tasas?.global?.valor ?? 0,
			tasaRef: pos.sesion?.tasas?.paralela?.valor ?? 0
		})
	);
	let serie = $derived(serieVentaSemanal(pos.ventas, { sucursalId: sede, metrica: metricaSemana }));
	let top = $derived(
		topProductosSemana(pos.ventas, { sucursalId: sede, metrica: metricaTop, limite: 5 })
	);
	let pagos = $derived(distribucionPagosSemana(pos.ventas, { sucursalId: sede }));

	let rangoSemana = $derived.by(() => {
		const inicio = kpis.semana.inicio;
		const fin = new Date(kpis.semana.fin.getTime() - 86400000);
		return `${formatearFecha(inicio)} al ${formatearFecha(fin)}`;
	});

	let datasetsSemana = $derived.by(() => {
		const sets = [];
		if (!sede || sede === 'suc-centro') {
			sets.push({
				label: 'Sede Centro',
				data: serie.centro,
				backgroundColor: colorMarca,
				borderRadius: 8,
				maxBarThickness: 28
			});
		}
		if (!sede || sede === 'suc-norte') {
			sets.push({
				label: 'Sede Norte',
				data: serie.norte,
				backgroundColor: sede === 'suc-norte' ? colorMarca : '#94a3b8',
				borderRadius: 8,
				maxBarThickness: 28
			});
		}
		return sets;
	});

	let datosSemana = $derived({ labels: serie.labels, datasets: datasetsSemana });

	let opcionesSemana = $derived({
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: {
				position: 'bottom',
				labels: {
					boxWidth: 10,
					usePointStyle: true,
					font: { family: 'Inter', size: 11, weight: '600' }
				}
			},
			tooltip: {
				callbacks: {
					label: (ctx) =>
						metricaSemana === 'usd'
							? ` ${ctx.dataset.label}: ${formatearUsd(ctx.parsed.y)}`
							: ` ${ctx.dataset.label}: ${ctx.parsed.y} venta(s)`
				}
			}
		},
		scales: {
			x: {
				grid: { display: false },
				ticks: { font: { family: 'Inter', size: 11, weight: '600' } }
			},
			y: {
				beginAtZero: true,
				grid: { color: '#f1f5f9' },
				ticks: {
					font: { family: 'Inter', size: 11 },
					precision: metricaSemana === 'count' ? 0 : undefined,
					callback: (v) => (metricaSemana === 'usd' ? `$${v}` : v)
				}
			}
		}
	});

	let datosTop = $derived({
		labels: top.map((item) => (item.nombre.length > 26 ? `${item.nombre.slice(0, 26)}…` : item.nombre)),
		datasets: [
			{
				label: metricaTop === 'vol' ? 'Volumen vendido' : 'Ingresos (USD)',
				data: top.map((item) => (metricaTop === 'vol' ? item.volumen : item.ingresos_usd)),
				backgroundColor: [
					colorMarca,
					`${colorMarca}cc`,
					`${colorMarca}a6`,
					`${colorMarca}80`,
					`${colorMarca}59`
				],
				borderRadius: 8,
				barThickness: 22
			}
		]
	});

	let opcionesTop = $derived({
		indexAxis: 'y',
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: { display: false },
			tooltip: {
				callbacks: {
					label: (ctx) => {
						const fila = top[ctx.dataIndex];
						if (!fila) return '';
						return metricaTop === 'usd'
							? ` Ingresos: ${formatearUsd(fila.ingresos_usd)} (${formatearCantidad(fila.volumen, fila.unidad)})`
							: ` Volumen: ${formatearCantidad(fila.volumen, fila.unidad)} (${formatearUsd(fila.ingresos_usd)})`;
					}
				}
			}
		},
		scales: {
			x: {
				beginAtZero: true,
				grid: { color: '#f1f5f9' },
				ticks: {
					font: { family: 'Inter', size: 11 },
					callback: (v) => (metricaTop === 'usd' ? `$${v}` : v)
				}
			},
			y: {
				grid: { display: false },
				ticks: { font: { family: 'Inter', size: 11, weight: '600' } }
			}
		}
	});

	let datosPagos = $derived({
		labels: pagos.map((item) => item.label),
		datasets: [
			{
				data: pagos.map((item) => item.equiv_usd),
				backgroundColor: pagos.map((item) => item.color),
				borderWidth: 2,
				borderColor: '#ffffff',
				hoverOffset: 6
			}
		]
	});

	let opcionesPagos = $derived({
		responsive: true,
		maintainAspectRatio: false,
		cutout: '66%',
		plugins: {
			legend: { display: false },
			tooltip: {
				callbacks: {
					label: (ctx) => ` ${ctx.label}: ${formatearUsd(ctx.parsed)} equiv.`
				}
			}
		}
	});

	function irAStockBajo() {
		ui.filtroInventario = {
			soloBajo: true,
			sucursal: esAdmin() ? sucursalFiltro : (pos.sesion?.sucursal_activa_id ?? 'todas')
		};
		goto('/inventario');
	}

	function exportar() {
		const ventasExportables = esAdmin()
			? pos.ventas
			: pos.ventas.filter((venta) => venta.sucursal_id === pos.sesion?.sucursal_activa_id);
		const contenido = generarCsvMensual({
			ventas: ventasExportables,
			productos: pos.catalogo,
			empresa: pos.sesion?.empresa ?? {},
			rol,
			fecha: new Date()
		});
		descargarCsv(`reporte-${new Date().toISOString().slice(0, 7)}.csv`, contenido);
	}
</script>

<div class="space-y-4 p-3 sm:p-5">
	<div
		class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm md:flex-row md:items-center"
	>
		<div>
			<h1 class="text-base font-extrabold text-slate-900 sm:text-lg">
				Analítica y Viabilidad Semanal
			</h1>
			<p class="text-xs text-slate-500">
				Rendimiento en tiempo real ({rangoSemana}, Lunes a Domingo). Cada venta cobrada en Caja
				actualiza estos indicadores al instante.
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2">
			{#if esAdmin()}
				<div class="inline-flex rounded-xl border border-slate-200/70 bg-slate-100 p-1">
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-3 py-1.5 text-xs {sucursalFiltro === 'todas'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (sucursalFiltro = 'todas')}
					>
						Consolidado (Ambas Sedes)
					</button>
					{#each pos.sesion?.sucursales ?? [] as sucursal}
						<button
							type="button"
							class="transicion-ui pulso-tactil rounded-lg px-3 py-1.5 text-xs {sucursalFiltro === sucursal.id
								? 'bg-white font-bold text-slate-900 shadow-sm'
								: 'font-semibold text-slate-600 hover:text-slate-900'}"
							onclick={() => (sucursalFiltro = sucursal.id)}
						>
							{sucursal.nombre}
						</button>
					{/each}
				</div>
			{:else}
				<span
					class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-extrabold text-slate-600"
				>
					{pos.sesion?.sucursales?.find((item) => item.id === sede)?.nombre ?? 'Mi sede'}
				</span>
			{/if}

			<button
				type="button"
				class="btn-brand shadow-brand inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
				onclick={exportar}
			>
				<FileSpreadsheet class="h-4 w-4" />
				<span>Descargar Excel Mensual (.csv)</span>
			</button>
		</div>
	</div>

	<div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
		<TarjetaKpi
			titulo="Venta Bruta Semanal"
			valor={formatearUsd(kpis.bruta_usd)}
			detalle={formatearBs(kpis.bruta_bs)}
			detalleClase="text-xs font-semibold text-slate-500 mt-0.5"
			variacion={kpis.variacion.bruta_usd}
			icono={TrendingUp}
			tono="brand"
		/>

		{#if esAdmin()}
			<TarjetaKpi
				titulo="Margen Bruto Estimado"
				valor={formatearUsd(kpis.margen_usd ?? 0)}
				insignia="{kpis.margen_pct}%"
				detalle="Costo reposición: {formatearUsd(kpis.costo_usd ?? 0)}"
				variacion={kpis.variacion.margen_usd}
				icono={PiggyBank}
				tono="emerald"
			/>
		{:else}
			<div
				class="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center"
			>
				<div class="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-200/80 text-slate-500">
					<Lock class="h-4 w-4" />
				</div>
				<div class="text-xs font-extrabold text-slate-700">Margen Bruto Estimado</div>
				<p class="text-[11px] text-slate-500">Solo visible para Administrador</p>
			</div>
		{/if}

		<TarjetaKpi
			titulo="Ventas y Ticket Promedio"
			valor={String(kpis.ventas_count)}
			sufijo="facturas"
			detalle="Ticket promedio: {formatearUsd(kpis.ticket_promedio_usd)}"
			detalleClase="text-xs font-bold text-brand mt-0.5"
			variacion={kpis.variacion.ventas_count}
			icono={Receipt}
			tono="blue"
		/>

		<TarjetaKpi
			titulo={esAdmin() ? 'Capital en Inventario' : 'Existencias Totales'}
			valor={esAdmin()
				? formatearUsd(kpis.capital_usd ?? 0)
				: `${formatearNumero(kpis.unidades, 1)} und/kg`}
			detalle={esAdmin()
				? `Valorado al costo (${formatearNumero(kpis.unidades, 1)} und/kg)`
				: 'Stock físico acumulado'}
			icono={PackageCheck}
			tono="amber"
		>
			{#snippet pie()}
				<button
					type="button"
					class="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-extrabold text-amber-900 transition-colors hover:bg-amber-200/80"
					onclick={irAStockBajo}
				>
					<AlertTriangle class="h-3 w-3" />
					<span>{kpis.alertas} producto(s) en stock bajo → Ver</span>
				</button>
			{/snippet}
		</TarjetaKpi>
	</div>

	<div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
		<section
			class="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 xl:col-span-7"
		>
			<div class="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
				<div>
					<h2 class="text-sm font-extrabold text-slate-900">Venta Bruta Semanal (Lun a Dom)</h2>
					<p class="text-[11px] text-slate-600">Comparativa diaria por sucursal</p>
				</div>
				<div
					class="inline-flex self-start rounded-xl border border-slate-200/60 bg-slate-100 p-1 sm:self-auto"
				>
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {metricaSemana === 'usd'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (metricaSemana = 'usd')}
					>
						Venta Bruta (USD)
					</button>
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {metricaSemana === 'count'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (metricaSemana = 'count')}
					>
						Cantidad de Ventas
					</button>
				</div>
			</div>
			<GraficoChart tipo="bar" datos={datosSemana} opciones={opcionesSemana} alto="270px" />
		</section>

		<section
			class="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 xl:col-span-5"
		>
			<div class="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
				<div>
					<h2 class="text-sm font-extrabold text-slate-900">Top 5 Productos Más Vendidos</h2>
					<p class="text-[11px] text-slate-500">Líderes de rotación e ingresos de la semana</p>
				</div>
				<div
					class="inline-flex self-start rounded-xl border border-slate-200/60 bg-slate-100 p-1 sm:self-auto"
				>
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {metricaTop === 'usd'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (metricaTop = 'usd')}
					>
						Por Ingresos (USD)
					</button>
					<button
						type="button"
						class="transicion-ui pulso-tactil rounded-lg px-2.5 py-1 text-[11px] {metricaTop === 'vol'
							? 'bg-white font-bold text-slate-900 shadow-sm'
							: 'font-semibold text-slate-600 hover:text-slate-900'}"
						onclick={() => (metricaTop = 'vol')}
					>
						Por Volumen (Und / Kg)
					</button>
				</div>
			</div>
			{#if top.length === 0}
				<div class="flex h-[270px] items-center justify-center text-xs font-bold text-slate-500">
					Sin ventas esta semana
				</div>
			{:else}
				<GraficoChart tipo="bar" datos={datosTop} opciones={opcionesTop} alto="270px" />
			{/if}
		</section>
	</div>

	<section class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
		<div class="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
			<div>
				<h2 class="text-sm font-extrabold text-slate-900">Distribución por Método de Pago</h2>
				<p class="text-[11px] text-slate-500">
					Composición de caja semanal convertida a USD equivalente + montos originales recibidos
				</p>
			</div>
			<div
				class="bg-brand-soft text-brand-dark inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold"
			>
				<MailCheck class="h-3.5 w-3.5" />
				<span>Cierre mensual automático a {pos.sesion?.empresa?.email_reportes || 'sin correo'}</span>
			</div>
		</div>

		<div class="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
			<div class="flex h-[230px] items-center justify-center lg:col-span-5">
				{#if pagos.length === 0}
					<div class="text-xs font-bold text-slate-500">Sin pagos registrados</div>
				{:else}
					<div class="h-full w-full">
						<GraficoChart tipo="doughnut" datos={datosPagos} opciones={opcionesPagos} alto="230px" />
					</div>
				{/if}
			</div>

			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-7">
				{#each pagos as pago}
					<div
						class="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3"
					>
						<div class="flex min-w-0 items-center gap-2.5">
							<span
								class="h-3 w-3 shrink-0 rounded-full"
								style="background-color: {pago.color}"
							></span>
							<div class="min-w-0">
								<div class="truncate text-xs font-bold text-slate-900">{pago.label}</div>
								<div class="text-[10px] text-slate-500">
									{pago.count} pago(s) · {pago.porcentaje}%
								</div>
							</div>
						</div>
						<div class="text-right whitespace-nowrap">
							<div class="text-xs font-extrabold text-slate-900">
								{pago.moneda === 'USD'
									? formatearUsd(pago.monto_nativo)
									: formatearBs(pago.monto_nativo)}
							</div>
							<div class="text-[10px] font-semibold text-slate-500">
								≈ {formatearUsd(pago.equiv_usd)}
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<PanelRentabilidadRotacion
		contexto={contextoIA}
		esAdmin={esAdmin()}
		bind:diasSinMovimiento
	/>
</div>
