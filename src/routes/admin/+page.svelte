<!--
Archivo: routes/admin/+page.svelte
Propósito: Panel Superadmin para gestionar comercios, suscripciones, pagos (+30 días), suspensiones y vista previa de recordatorios.
Importa de: $app/navigation, lucide-svelte, comunes/Modal.svelte, estado SaaS/POS y utilidades de formato.
Usado por: usuario con rol superadmin.
-->
<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import {
		AlertTriangle,
		Ban,
		Bell,
		Building2,
		CheckCircle2,
		CreditCard,
		DollarSign,
		LogOut,
		Mail,
		Search,
		Settings2,
		ShieldCheck,
		Store
	} from 'lucide-svelte';
	import Modal from '#lib/components/comunes/Modal.svelte';
	import { notificar } from '#lib/estado/pos.svelte.js';
	import {
		actualizarConfigEmpresaAdmin,
		alternarSuspensionEmpresa,
		cargarEmpresasSuperadmin,
		cerrarSesionSaas,
		diasHastaVencimiento,
		generarResumenRecordatorios,
		registrarPagoSuscripcion,
		saas
	} from '#lib/estado/saas.svelte.js';
	import { formatearUsd } from '#lib/utilidades/formato.js';

	let busqueda = $state('');
	let filtroEstado = $state('todos');

	let empresaPago = $state(null);
	let montoPago = $state('');
	let metodoPago = $state('Pago Móvil');
	let referenciaPago = $state('');
	let diasPago = $state(30);
	let notasPago = $state('');

	let empresaEditando = $state(null);
	let editPlan = $state('basico');
	let editPrecio = $state(15);
	let editMaxSedes = $state(2);
	let editVencimiento = $state('');
	let editNotas = $state('');

	let modalRecordatorios = $state(false);

	onMount(() => {
		cargarEmpresasSuperadmin();
	});

	let resumenCorreo = $derived(generarResumenRecordatorios());

	let kpis = $derived.by(() => {
		const total = saas.empresas.length;
		const activas = saas.empresas.filter(
			(e) => e.activa && (e.estado_suscripcion === 'activa' || e.estado_suscripcion === 'trial')
		).length;
		const alertas = saas.empresas.filter(
			(e) => e.activa && (e.estado_suscripcion === 'por_vencer' || e.estado_suscripcion === 'vencida')
		).length;
		const ingresoMensual = saas.empresas
			.filter((e) => e.activa && e.estado_suscripcion !== 'suspendida')
			.reduce((acc, e) => acc + Number(e.precio_mensual_usd ?? 0), 0);
		return { total, activas, alertas, ingresoMensual };
	});

	let empresasFiltradas = $derived.by(() => {
		const q = busqueda.trim().toLowerCase();
		return saas.empresas
			.filter((emp) => {
				if (filtroEstado !== 'todos' && emp.estado_suscripcion !== filtroEstado) return false;
				if (q) {
					const texto = `${emp.nombre} ${emp.rif_cedula} ${emp.email_reportes}`.toLowerCase();
					if (!texto.includes(q)) return false;
				}
				return true;
			})
			.sort((a, b) => String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)));
	});

	const BADGES = {
		activa: { texto: 'Activa', clase: 'bg-emerald-100 text-emerald-800' },
		trial: { texto: 'Prueba 30d', clase: 'bg-blue-100 text-blue-800' },
		por_vencer: { texto: 'Por vencer', clase: 'bg-amber-100 text-amber-900' },
		vencida: { texto: 'Vencida', clase: 'bg-rose-100 text-rose-800' },
		suspendida: { texto: 'Suspendida', clase: 'bg-slate-200 text-slate-800' }
	};

	function abrirPago(emp) {
		empresaPago = emp;
		montoPago = String(emp.precio_mensual_usd || 15);
		metodoPago = 'Pago Móvil';
		referenciaPago = '';
		diasPago = 30;
		notasPago = '';
	}

	async function confirmarPago(evento) {
		evento.preventDefault();
		if (!empresaPago) return;
		const res = await registrarPagoSuscripcion(empresaPago.id, {
			monto_usd: montoPago,
			metodo_pago: metodoPago,
			referencia: referenciaPago,
			dias_agregados: diasPago,
			notas: notasPago
		});
		if (res.ok) {
			notificar(`Pago registrado para ${empresaPago.nombre} (+${diasPago} días).`, 'success');
			empresaPago = null;
		} else if (res.error) {
			notificar(res.error, 'error');
		}
	}

	function abrirEdicion(emp) {
		empresaEditando = emp;
		editPlan = emp.plan;
		editPrecio = emp.precio_mensual_usd;
		editMaxSedes = emp.max_sucursales;
		editVencimiento = emp.fecha_vencimiento;
		editNotas = emp.notas_admin ?? '';
	}

	async function guardarEdicion(evento) {
		evento.preventDefault();
		if (!empresaEditando) return;
		const res = await actualizarConfigEmpresaAdmin(empresaEditando.id, {
			plan: editPlan,
			precio_mensual_usd: editPrecio,
			max_sucursales: editMaxSedes,
			fecha_vencimiento: editVencimiento,
			notas_admin: editNotas
		});
		if (res?.ok === false) {
			notificar(res.error ?? 'No se pudo actualizar la configuración.', 'error');
			return;
		}
		notificar(`Configuración actualizada para ${empresaEditando.nombre}.`, 'success');
		empresaEditando = null;
	}

	async function toggleAcceso(emp) {
		const estabaActiva = emp.activa;
		const res = await alternarSuspensionEmpresa(emp.id);
		if (res?.ok === false) {
			notificar(res.error ?? 'No se pudo actualizar el acceso.', 'error');
			return;
		}
		notificar(
			estabaActiva
				? `Acceso suspendido para ${emp.nombre}. Sus datos locales siguen intactos.`
				: `Acceso reactivado para ${emp.nombre}.`,
			estabaActiva ? 'warning' : 'success'
		);
	}

	function textoVencimiento(emp) {
		const dias = diasHastaVencimiento(emp.fecha_vencimiento);
		if (dias < 0) return `Venció hace ${Math.abs(dias)} día(s)`;
		if (dias === 0) return 'Vence hoy';
		if (dias === 1) return 'Vence mañana';
		return `Faltan ${dias} días`;
	}

	function pagosDe(empresaId) {
		return saas.pagos.filter((p) => p.empresa_id === empresaId);
	}

	async function salir() {
		cerrarSesionSaas();
		await goto('/admin/acceso');
	}
</script>

<svelte:head>
	<title>Panel Superadmin · Control SaaS</title>
</svelte:head>

<div class="min-h-dvh bg-[#f6f7f9]">
	<header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white px-4 py-3">
		<div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
			<div class="flex items-center gap-2.5">
				<div class="bg-brand shadow-brand flex h-9 w-9 items-center justify-center rounded-xl text-white">
					<ShieldCheck class="h-5 w-5" />
				</div>
				<div>
					<h1 class="text-sm font-extrabold text-slate-900 sm:text-base">
						Panel Superadmin · Control de Comercios
					</h1>
					<p class="text-[11px] font-medium text-slate-600">
						{saas.sesion?.nombre ?? 'Superadmin'} · Gestiona accesos, mensualidades y recordatorios
					</p>
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="transicion-ui pulso-tactil inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
					onclick={() => (modalRecordatorios = true)}
				>
					<Bell class="h-4 w-4" />
					<span>Correo de cobros ({resumenCorreo.totalAlertas})</span>
				</button>

				<button
					type="button"
					class="transicion-ui pulso-tactil inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
					onclick={salir}
				>
					<LogOut class="h-4 w-4" />
					<span>Cerrar sesión</span>
				</button>
			</div>
		</div>
	</header>

	<main class="mx-auto max-w-6xl space-y-4 p-4">
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
			<div class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
				<div class="flex items-center justify-between text-xs font-bold text-slate-600">
					<span>Comercios registrados</span>
					<Building2 class="text-brand h-4 w-4" />
				</div>
				<div class="mt-2 text-2xl font-extrabold text-slate-900">{kpis.total}</div>
				<p class="mt-0.5 text-[11px] text-slate-500">Tiendas en la plataforma</p>
			</div>

			<div class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
				<div class="flex items-center justify-between text-xs font-bold text-slate-600">
					<span>Al día / En prueba</span>
					<CheckCircle2 class="h-4 w-4 text-emerald-700" />
				</div>
				<div class="mt-2 text-2xl font-extrabold text-emerald-800">{kpis.activas}</div>
				<p class="mt-0.5 text-[11px] text-slate-500">Operando normalmente</p>
			</div>

			<div class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
				<div class="flex items-center justify-between text-xs font-bold text-slate-600">
					<span>Por vencer o Vencidas</span>
					<AlertTriangle class="h-4 w-4 text-amber-700" />
				</div>
				<div class="mt-2 text-2xl font-extrabold text-amber-800">{kpis.alertas}</div>
				<p class="mt-0.5 text-[11px] text-slate-500">Requieren seguimiento de cobro</p>
			</div>

			<div class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
				<div class="flex items-center justify-between text-xs font-bold text-slate-600">
					<span>Mensualidad activa est.</span>
					<DollarSign class="text-brand h-4 w-4" />
				</div>
				<div class="mt-2 text-2xl font-extrabold text-slate-900">
					{formatearUsd(kpis.ingresoMensual)}
				</div>
				<p class="mt-0.5 text-[11px] text-slate-500">Suma de planes no suspendidos</p>
			</div>
		</div>

		<section class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
			<div class="space-y-3 border-b border-slate-100 p-4">
				<div class="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
					<div class="relative flex-1 max-w-md">
						<Search
							class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
						/>
						<input
							type="search"
							class="input-base py-2 pl-10"
							placeholder="Buscar tienda por nombre, RIF o correo…"
							aria-label="Buscar comercio"
							bind:value={busqueda}
						/>
					</div>

					<div class="flex flex-wrap gap-1.5">
						{#each [['todos', 'Todos'], ['trial', 'Prueba 30d'], ['activa', 'Activas'], ['por_vencer', 'Por vencer'], ['vencida', 'Vencidas'], ['suspendida', 'Suspendidas']] as [clave, texto]}
							<button
								type="button"
								class="transicion-ui pulso-tactil rounded-xl px-3 py-1.5 text-xs font-bold {filtroEstado ===
								clave
									? 'bg-brand text-white shadow-sm'
									: 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'}"
								onclick={() => (filtroEstado = clave)}
							>
								{texto}
							</button>
						{/each}
					</div>
				</div>
			</div>

			<div class="divide-y divide-slate-100">
				{#each empresasFiltradas as emp (emp.id)}
					{@const badge = BADGES[emp.estado_suscripcion] ?? BADGES.trial}
					{@const historial = pagosDe(emp.id)}
					<div class="flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center">
						<div class="space-y-1.5">
							<div class="flex flex-wrap items-center gap-2">
								<span
									class="h-3 w-3 shrink-0 rounded-full"
									style="background-color: {emp.color_primario || '#047857'}"
								></span>
								<h2 class="text-sm font-extrabold text-slate-900">{emp.nombre}</h2>
								<span class="rounded-lg px-2 py-0.5 text-[10px] font-extrabold {badge.clase}">
									{badge.texto}
								</span>
								<span class="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
									Plan {emp.plan}
								</span>
							</div>

							<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
								<span class="font-mono font-semibold text-slate-700">
									RIF: {emp.rif_cedula || 'Sin configurar'}
								</span>
								<span>·</span>
								<span class="inline-flex items-center gap-1">
									<Store class="h-3.5 w-3.5 text-slate-500" />
									Máx. {emp.max_sucursales} sede(s)
								</span>
								<span>·</span>
								<span class="font-bold text-slate-800">
									{formatearUsd(emp.precio_mensual_usd)} / mes
								</span>
								<span>·</span>
								<span
									class="font-bold {emp.estado_suscripcion === 'vencida'
										? 'text-rose-700'
										: emp.estado_suscripcion === 'por_vencer'
											? 'text-amber-800'
											: 'text-slate-700'}"
								>
									Corte: {emp.fecha_vencimiento} ({textoVencimiento(emp)})
								</span>
							</div>

							{#if emp.notas_admin}
								<p class="text-[11px] font-medium text-slate-600">
									Nota: {emp.notas_admin}
								</p>
							{/if}

							{#if historial.length > 0}
								<p class="text-[10px] font-semibold text-slate-500">
									Último pago: {formatearUsd(historial[0].monto_usd)} ({historial[0].metodo_pago}{historial[0]
										.referencia
										? ` · Ref. ${historial[0].referencia}`
										: ''}) el {historial[0].created_at}
								</p>
							{/if}
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<button
								type="button"
								class="btn-brand shadow-brand inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
								onclick={() => abrirPago(emp)}
							>
								<CreditCard class="h-3.5 w-3.5" />
								<span>Registrar pago (+30d)</span>
							</button>

							<button
								type="button"
								class="transicion-ui pulso-tactil inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
								onclick={() => abrirEdicion(emp)}
							>
								<Settings2 class="h-3.5 w-3.5" />
								<span>Plan / Sedes</span>
							</button>

							<button
								type="button"
								class="transicion-ui pulso-tactil inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold {emp.activa
									? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
									: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'}"
								onclick={() => toggleAcceso(emp)}
							>
								{#if emp.activa}
									<Ban class="h-3.5 w-3.5" />
									<span>Suspender</span>
								{:else}
									<CheckCircle2 class="h-3.5 w-3.5" />
									<span>Reactivar</span>
								{/if}
							</button>
						</div>
					</div>
				{:else}
					<div class="p-8 text-center">
						<p class="text-xs font-bold text-slate-700">No hay comercios con ese filtro.</p>
						<button
							type="button"
							class="transicion-ui pulso-tactil mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
							onclick={() => {
								busqueda = '';
								filtroEstado = 'todos';
							}}
						>
							Ver todos los comercios
						</button>
					</div>
				{/each}
			</div>
		</section>
	</main>
</div>

<Modal
	abierto={Boolean(empresaPago)}
	titulo="Registrar pago mensual"
	subtitulo={empresaPago ? `${empresaPago.nombre} · Corte actual: ${empresaPago.fecha_vencimiento}` : ''}
	ancho="max-w-md"
	alCerrar={() => (empresaPago = null)}
>
	<form onsubmit={confirmarPago} class="space-y-3.5">
		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Monto recibido (USD)</span>
				<input
					type="number"
					min="0"
					step="0.01"
					required
					class="input-base font-extrabold"
					bind:value={montoPago}
				/>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Días a sumar</span>
				<input
					type="number"
					min="1"
					max="365"
					required
					class="input-base font-extrabold"
					bind:value={diasPago}
				/>
			</label>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Método de pago</span>
				<select class="input-base text-xs font-bold" bind:value={metodoPago}>
					<option value="Pago Móvil">Pago Móvil</option>
					<option value="Zelle">Zelle</option>
					<option value="Binance">Binance</option>
					<option value="Efectivo">Efectivo</option>
					<option value="Transferencia">Transferencia</option>
				</select>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Referencia (opcional)</span>
				<input type="text" class="input-base" placeholder="Ej. PM-482910" bind:value={referenciaPago} />
			</label>
		</div>

		<label class="block">
			<span class="mb-1 block text-xs font-bold text-slate-700">Notas</span>
			<input type="text" class="input-base" placeholder="Ej. Mes de diciembre pagado" bind:value={notasPago} />
		</label>

		<div class="flex justify-end gap-2 pt-2">
			<button
				type="button"
				class="transicion-ui pulso-tactil rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
				onclick={() => (empresaPago = null)}
			>
				Cancelar
			</button>
			<button
				type="submit"
				class="btn-brand shadow-brand rounded-xl px-4 py-2 text-xs font-extrabold"
			>
				Confirmar y extender acceso
			</button>
		</div>
	</form>
</Modal>

<Modal
	abierto={Boolean(empresaEditando)}
	titulo="Configurar plan y sedes"
	subtitulo={empresaEditando?.nombre ?? ''}
	ancho="max-w-md"
	alCerrar={() => (empresaEditando = null)}
>
	<form onsubmit={guardarEdicion} class="space-y-3.5">
		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Plan</span>
				<select class="input-base text-xs font-bold" bind:value={editPlan}>
					<option value="trial">Trial (Prueba)</option>
					<option value="basico">Básico</option>
					<option value="multisede">Multisede</option>
				</select>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Mensualidad (USD)</span>
				<input
					type="number"
					min="0"
					step="0.01"
					class="input-base font-extrabold"
					bind:value={editPrecio}
				/>
			</label>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Máximo de sedes</span>
				<input type="number" min="1" max="20" class="input-base font-extrabold" bind:value={editMaxSedes} />
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-bold text-slate-700">Fecha de vencimiento</span>
				<input type="date" class="input-base" bind:value={editVencimiento} />
			</label>
		</div>

		<label class="block">
			<span class="mb-1 block text-xs font-bold text-slate-700">Notas privadas</span>
			<textarea rows="2" class="input-base" bind:value={editNotas}></textarea>
		</label>

		<div class="flex justify-end gap-2 pt-2">
			<button
				type="button"
				class="transicion-ui pulso-tactil rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
				onclick={() => (empresaEditando = null)}
			>
				Cancelar
			</button>
			<button
				type="submit"
				class="btn-brand shadow-brand rounded-xl px-4 py-2 text-xs font-extrabold"
			>
				Guardar cambios
			</button>
		</div>
	</form>
</Modal>

<Modal
	abierto={modalRecordatorios}
	titulo="Vista previa: Correo diario de cobros"
	subtitulo="Resumen consolidado que FastAPI enviará cada mañana a tu correo (08:00 VET)"
	ancho="max-w-lg"
	alCerrar={() => (modalRecordatorios = false)}
>
	<div class="space-y-3 text-xs">
		<div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
			<div class="flex items-center gap-1.5 font-extrabold text-slate-900">
				<Mail class="text-brand h-4 w-4" />
				<span>
					Asunto: [POS SaaS] Cobros del día ({resumenCorreo.fecha}): {resumenCorreo.vencidas.length}
					vencida(s), {resumenCorreo.vencenHoy.length} vence(n) hoy, {resumenCorreo.porVencer.length}
					por vencer
				</span>
			</div>
		</div>

		{#if resumenCorreo.totalAlertas === 0}
			<div class="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center font-bold text-emerald-800">
				Todos los comercios activos están al día. Hoy no se enviaría correo.
			</div>
		{:else}
			{#if resumenCorreo.vencidas.length > 0}
				<div class="space-y-1.5">
					<h3 class="text-[11px] font-extrabold text-rose-800 uppercase">
						Vencidas (en mora · {resumenCorreo.vencidas.length})
					</h3>
					{#each resumenCorreo.vencidas as emp}
						<div class="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2">
							<div>
								<div class="font-extrabold text-slate-900">{emp.nombre}</div>
								<div class="text-[11px] text-slate-600">
									Corte {emp.fecha_vencimiento} · {emp.dias_mora} día(s) de atraso
								</div>
							</div>
							<span class="font-extrabold text-rose-800">{formatearUsd(emp.precio_mensual_usd)}</span>
						</div>
					{/each}
				</div>
			{/if}

			{#if resumenCorreo.vencenHoy.length > 0}
				<div class="space-y-1.5">
					<h3 class="text-[11px] font-extrabold text-amber-900 uppercase">
						Vencen hoy ({resumenCorreo.vencenHoy.length})
					</h3>
					{#each resumenCorreo.vencenHoy as emp}
						<div class="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
							<div class="font-extrabold text-slate-900">{emp.nombre}</div>
							<span class="font-extrabold text-amber-900">{formatearUsd(emp.precio_mensual_usd)}</span>
						</div>
					{/each}
				</div>
			{/if}

			{#if resumenCorreo.porVencer.length > 0}
				<div class="space-y-1.5">
					<h3 class="text-[11px] font-extrabold text-amber-800 uppercase">
						Próximas a vencer en 1 a 3 días ({resumenCorreo.porVencer.length})
					</h3>
					{#each resumenCorreo.porVencer as emp}
						<div class="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
							<div>
								<div class="font-extrabold text-slate-900">{emp.nombre}</div>
								<div class="text-[11px] text-slate-600">
									Corte {emp.fecha_vencimiento} · faltan {emp.dias_restantes} día(s)
								</div>
							</div>
							<span class="font-extrabold text-slate-900">{formatearUsd(emp.precio_mensual_usd)}</span>
						</div>
					{/each}
				</div>
			{/if}
		{/if}
	</div>

	{#snippet pie()}
		<div class="flex justify-end">
			<button
				type="button"
				class="btn-brand rounded-xl px-4 py-2 text-xs font-extrabold"
				onclick={() => (modalRecordatorios = false)}
			>
				Cerrar vista previa
			</button>
		</div>
	{/snippet}
</Modal>
