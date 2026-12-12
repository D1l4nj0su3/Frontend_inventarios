// Archivo: lib/estado/saas.svelte.js
// Propósito: Estado local del Mini-SaaS (login, registro con 30 días gratis, onboarding y panel Superadmin).
// Importa de: ../db/seguridad.js, ../db/operaciones.js, ../utilidades/formato.js y ../utilidades/marca.js.
// Usado por: routes/+layout.svelte, /login, /registro, /onboarding, /admin y layout/BarraLateral.svelte.

import {
	aplicarOnboardingLocal,
	hidratarDesdeBootstrap,
	sincronizarTenantSesionLocal
} from '../db/operaciones.js';
import {
	apiCompletarOnboarding,
	apiLogin,
	apiLogout,
	apiMe,
	apiRegistro,
	apiSuperadminActualizarEmpresa,
	apiSuperadminEjecutarRecordatorios,
	apiSuperadminEmpresas,
	apiSuperadminGoogle,
	apiSuperadminLogin,
	apiSuperadminRegistrarPago,
	apiSyncBootstrap,
	esBackendActivo,
	haySesionApi,
	limpiarTokensApi
} from '../api/index.js';
import { hashearPin, verificarPin } from '../db/seguridad.js';
import { generarId } from '../utilidades/formato.js';
import { aplicarTemaMarca } from '../utilidades/marca.js';

export const TRIAL_DIAS_DEFAULT = 30;
const CLAVE_SAAS = 'pos_saas_plataforma_v1';
const CLAVE_SESION_SAAS = 'pos_saas_sesion_v1';

export const saas = $state({
	listo: false,
	sesion: null,
	empresas: [],
	cuentas: [],
	pagos: []
});

function sumarDias(fechaBase, dias) {
	const base = fechaBase ? new Date(`${fechaBase}T12:00:00`) : new Date();
	if (Number.isNaN(base.getTime())) return new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
	base.setDate(base.getDate() + Number(dias || 0));
	return base.toISOString().slice(0, 10);
}

export function diasHastaVencimiento(fechaIso) {
	if (!fechaIso) return 0;
	const hoy = new Date();
	hoy.setHours(0, 0, 0, 0);
	const corte = new Date(`${fechaIso}T00:00:00`);
	return Math.round((corte.getTime() - hoy.getTime()) / 86400000);
}

export function calcularEstadoSuscripcion(empresa) {
	if (!empresa) return 'trial';
	if (!empresa.activa || empresa.estado_suscripcion === 'suspendida') return 'suspendida';
	const dias = diasHastaVencimiento(empresa.fecha_vencimiento);
	if (dias < 0) return 'vencida';
	if (dias <= 3) return 'por_vencer';
	return empresa.plan === 'trial' ? 'trial' : 'activa';
}

function guardarPersistencia() {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(
			CLAVE_SAAS,
			JSON.stringify({
				empresas: saas.empresas,
				cuentas: saas.cuentas,
				pagos: saas.pagos
			})
		);
		if (saas.sesion) {
			localStorage.setItem(CLAVE_SESION_SAAS, JSON.stringify(saas.sesion));
		} else {
			localStorage.removeItem(CLAVE_SESION_SAAS);
		}
	} catch {
		// almacenamiento bloqueado
	}
}

async function sembrarPlataformaDemo() {
	const hoy = new Date().toISOString().slice(0, 10);
	const ahora = new Date().toISOString();

	const superSal = 'sal-superadmin';
	const demoSal = 'sal-mascotas';
	const panSal = 'sal-panaderia';
	const ferreSal = 'sal-ferreteria';

	const [superHash, demoHash, panHash, ferreHash] = await Promise.all([
		hashearPin('admin1234', superSal),
		hashearPin('demo1234', demoSal),
		hashearPin('demo1234', panSal),
		hashearPin('demo1234', ferreSal)
	]);

	const empresas = [
		{
			id: 'emp-mascotas',
			nombre: 'Mascotas & Cía',
			rif_cedula: 'J-50123456-7',
			color_primario: '#047857',
			logo_url: null,
			email_reportes: 'reportes@mascotasycia.com',
			plan: 'multisede',
			precio_mensual_usd: 25,
			estado_suscripcion: 'activa',
			fecha_vencimiento: sumarDias(hoy, 22),
			max_sucursales: 2,
			sedes: ['Sede Centro', 'Sede Norte'],
			onboarding_completado: true,
			activa: true,
			notas_admin: 'Cliente piloto activo con 2 sedes.',
			created_at: sumarDias(hoy, -38)
		},
		{
			id: 'emp-panaderia',
			nombre: 'Panadería La Espiga',
			rif_cedula: 'J-40987654-1',
			color_primario: '#c2410c',
			logo_url: null,
			email_reportes: 'caja@laespiga.com',
			plan: 'trial',
			precio_mensual_usd: 15,
			estado_suscripcion: 'por_vencer',
			fecha_vencimiento: sumarDias(hoy, 2),
			max_sucursales: 2,
			sedes: ['Sede Principal'],
			onboarding_completado: true,
			activa: true,
			notas_admin: 'Prueba gratis por vencer en 2 días. Contactar por WhatsApp.',
			created_at: sumarDias(hoy, -28)
		},
		{
			id: 'emp-ferreteria',
			nombre: 'Ferretería El Clavo C.A.',
			rif_cedula: 'J-31223344-8',
			color_primario: '#4f46e5',
			logo_url: null,
			email_reportes: 'admin@elclavo.com',
			plan: 'basico',
			precio_mensual_usd: 18,
			estado_suscripcion: 'vencida',
			fecha_vencimiento: sumarDias(hoy, -3),
			max_sucursales: 1,
			sedes: ['Tienda Central'],
			onboarding_completado: true,
			activa: true,
			notas_admin: '3 días de atraso. Prometió Pago Móvil esta semana.',
			created_at: sumarDias(hoy, -63)
		}
	];

	const cuentas = [
		{
			id: 'usr-superadmin',
			empresa_id: null,
			nombre: 'Dilan (Superadmin)',
			email: 'admin@pos.com',
			rol: 'superadmin',
			password_sal: superSal,
			password_hash: superHash,
			activo: true,
			created_at: ahora
		},
		{
			id: 'usr-admin',
			empresa_id: 'emp-mascotas',
			nombre: 'María Pérez',
			email: 'maria@mascotasycia.com',
			rol: 'admin',
			password_sal: demoSal,
			password_hash: demoHash,
			activo: true,
			created_at: ahora
		},
		{
			id: 'usr-pan',
			empresa_id: 'emp-panaderia',
			nombre: 'Carlos Rojas',
			email: 'carlos@laespiga.com',
			rol: 'admin',
			password_sal: panSal,
			password_hash: panHash,
			activo: true,
			created_at: ahora
		},
		{
			id: 'usr-ferre',
			empresa_id: 'emp-ferreteria',
			nombre: 'Pedro Medina',
			email: 'pedro@elclavo.com',
			rol: 'admin',
			password_sal: ferreSal,
			password_hash: ferreHash,
			activo: true,
			created_at: ahora
		}
	];

	const pagos = [
		{
			id: 'pag-demo-1',
			empresa_id: 'emp-mascotas',
			registrado_por: 'usr-superadmin',
			monto_usd: 25,
			metodo_pago: 'Pago Móvil',
			referencia: 'PM-448210',
			dias_agregados: 30,
			periodo_desde: sumarDias(hoy, -8),
			periodo_hasta: sumarDias(hoy, 22),
			notas: 'Mensualidad al día.',
			created_at: sumarDias(hoy, -8)
		}
	];

	saas.empresas = empresas;
	saas.cuentas = cuentas;
	saas.pagos = pagos;
	guardarPersistencia();
}

function actualizarEmpresaEnLista(empresa) {
	if (!empresa?.id) return;
	const normalizada = {
		...empresa,
		estado_suscripcion: calcularEstadoSuscripcion(empresa)
	};
	const existe = saas.empresas.some((e) => e.id === normalizada.id);
	saas.empresas = existe
		? saas.empresas.map((e) => (e.id === normalizada.id ? normalizada : e))
		: [normalizada, ...saas.empresas];
}

export async function cargarEmpresasSuperadmin(filtros = {}) {
	if (!esBackendActivo() || !haySesionApi()) return { ok: true, local: true };
	try {
		const res = await apiSuperadminEmpresas(filtros);
		if (Array.isArray(res?.empresas)) {
			saas.empresas = res.empresas.map((emp) => ({
				...emp,
				estado_suscripcion: calcularEstadoSuscripcion(emp)
			}));
		}
		if (Array.isArray(res?.pagos)) {
			saas.pagos = res.pagos;
		}
		guardarPersistencia();
		return { ok: true };
	} catch (error) {
		return { ok: false, error: error?.message ?? 'No se pudieron cargar los comercios.' };
	}
}

export async function iniciarSaas() {
	if (saas.listo) return;
	if (typeof localStorage !== 'undefined') {
		try {
			const crudo = localStorage.getItem(CLAVE_SAAS);
			if (crudo) {
				const datos = JSON.parse(crudo);
				if (Array.isArray(datos.empresas) && Array.isArray(datos.cuentas) && datos.cuentas.length > 0) {
					saas.empresas = datos.empresas.map((emp) => ({
						...emp,
						estado_suscripcion: calcularEstadoSuscripcion(emp)
					}));
					saas.cuentas = datos.cuentas;
					saas.pagos = Array.isArray(datos.pagos) ? datos.pagos : [];
				}
			}
			const sesionCruda = localStorage.getItem(CLAVE_SESION_SAAS);
			if (sesionCruda) {
				saas.sesion = JSON.parse(sesionCruda);
			}
		} catch {
			// reinicia semilla si hay JSON dañado
		}
	}

	if (esBackendActivo() && haySesionApi()) {
		try {
			const me = await apiMe();
			if (me?.usuario) {
				saas.sesion = {
					usuario_id: me.usuario.id,
					empresa_id: me.usuario.empresa_id,
					nombre: me.usuario.nombre,
					email: me.usuario.email,
					rol: me.usuario.rol,
					iniciada_en: saas.sesion?.iniciada_en ?? new Date().toISOString()
				};
				if (me.empresa) {
					actualizarEmpresaEnLista(me.empresa);
					aplicarTemaMarca(me.empresa.color_primario);
				}
				if (me.usuario.rol === 'superadmin') {
					await cargarEmpresasSuperadmin();
				}
				guardarPersistencia();
			}
		} catch (error) {
			if (!error?.sinRed && error?.status === 401) {
				limpiarTokensApi();
				saas.sesion = null;
				guardarPersistencia();
			}
		}
	} else if (saas.cuentas.length === 0) {
		await sembrarPlataformaDemo();
	}

	saas.listo = true;
}

export function empresaActivaSaas() {
	if (!saas.sesion?.empresa_id) return null;
	return saas.empresas.find((emp) => emp.id === saas.sesion.empresa_id) ?? null;
}

export function esSuperadmin() {
	return saas.sesion?.rol === 'superadmin';
}

export async function iniciarSesionSaas(correo, clave) {
	await iniciarSaas();
	if (esBackendActivo()) {
		try {
			const data = await apiLogin(String(correo ?? '').trim().toLowerCase(), String(clave ?? ''));
			const { usuario, empresa } = data;
			actualizarEmpresaEnLista(empresa);
			aplicarTemaMarca(empresa?.color_primario);
			saas.sesion = {
				usuario_id: usuario.id,
				empresa_id: usuario.empresa_id,
				nombre: usuario.nombre,
				email: usuario.email,
				rol: usuario.rol,
				iniciada_en: new Date().toISOString()
			};
			guardarPersistencia();
			if (empresa?.onboarding_completado) {
				const boot = await apiSyncBootstrap().catch(() => null);
				if (boot) await hidratarDesdeBootstrap(boot);
			}
			return {
				ok: true,
				rol: usuario.rol,
				onboarding_completado: Boolean(empresa?.onboarding_completado)
			};
		} catch (error) {
			return {
				ok: false,
				codigo: error?.codigo,
				error: error?.message ?? 'No se pudo iniciar sesión.'
			};
		}
	}

	const emailLimpio = String(correo ?? '').trim().toLowerCase();
	const cuenta = saas.cuentas.find(
		(item) => item.email.toLowerCase() === emailLimpio && item.rol !== 'superadmin'
	);
	if (!cuenta) {
		return { ok: false, error: 'Correo o contraseña incorrectos.' };
	}

	const valida = await verificarPin(String(clave ?? ''), cuenta.password_sal, cuenta.password_hash);
	if (!valida) {
		return { ok: false, error: 'Correo o contraseña incorrectos.' };
	}

	if (!cuenta.activo) {
		return { ok: false, error: 'Esta cuenta se encuentra desactivada.' };
	}

	const empresa = saas.empresas.find((emp) => emp.id === cuenta.empresa_id);
	if (!empresa || !empresa.activa || empresa.estado_suscripcion === 'suspendida') {
		return {
			ok: false,
			codigo: 'SUSCRIPCION_SUSPENDIDA',
			error:
				'El acceso de este comercio está suspendido temporalmente por mensualidad. Tus datos y ventas locales siguen intactos; contacta al administrador para reactivarlo.'
		};
	}
	if (empresa.onboarding_completado) {
		await sincronizarTenantSesionLocal(empresa, cuenta);
	}
	aplicarTemaMarca(empresa.color_primario);

	saas.sesion = {
		usuario_id: cuenta.id,
		empresa_id: cuenta.empresa_id,
		nombre: cuenta.nombre,
		email: cuenta.email,
		rol: cuenta.rol,
		iniciada_en: new Date().toISOString()
	};
	guardarPersistencia();

	return {
		ok: true,
		rol: cuenta.rol,
		onboarding_completado: Boolean(empresa?.onboarding_completado)
	};
}

export async function iniciarSesionSuperadmin(correo, clave) {
	await iniciarSaas();
	if (esBackendActivo()) {
		try {
			const data = await apiSuperadminLogin(
				String(correo ?? '').trim().toLowerCase(),
				String(clave ?? '')
			);
			saas.sesion = {
				usuario_id: data.usuario.id,
				empresa_id: null,
				nombre: data.usuario.nombre,
				email: data.usuario.email,
				rol: 'superadmin',
				proveedor: 'api',
				iniciada_en: new Date().toISOString()
			};
			guardarPersistencia();
			await cargarEmpresasSuperadmin();
			return { ok: true };
		} catch (error) {
			return {
				ok: false,
				error: error?.message ?? 'Acceso denegado. Credenciales de administrador no válidas.'
			};
		}
	}

	const emailLimpio = String(correo ?? '').trim().toLowerCase();
	const cuenta = saas.cuentas.find(
		(item) => item.email.toLowerCase() === emailLimpio && item.rol === 'superadmin'
	);
	if (!cuenta || !cuenta.activo) {
		return { ok: false, error: 'Acceso denegado. Credenciales de administrador no válidas.' };
	}
	const valida = await verificarPin(String(clave ?? ''), cuenta.password_sal, cuenta.password_hash);
	if (!valida) {
		return { ok: false, error: 'Acceso denegado. Credenciales de administrador no válidas.' };
	}

	saas.sesion = {
		usuario_id: cuenta.id,
		empresa_id: null,
		nombre: cuenta.nombre,
		email: cuenta.email,
		rol: 'superadmin',
		proveedor: 'local',
		iniciada_en: new Date().toISOString()
	};
	guardarPersistencia();
	return { ok: true };
}

// Modo local: simula validación de correo autorizado hasta conectar POST /api/v1/admin/auth/google en FastAPI.
export async function iniciarSesionSuperadminGoogle(correoOIdToken = 'admin@pos.com') {
	await iniciarSaas();
	if (esBackendActivo()) {
		try {
			const data = await apiSuperadminGoogle(String(correoOIdToken ?? ''));
			saas.sesion = {
				usuario_id: data.usuario.id,
				empresa_id: null,
				nombre: data.usuario.nombre,
				email: data.usuario.email,
				rol: 'superadmin',
				proveedor: 'google',
				iniciada_en: new Date().toISOString()
			};
			guardarPersistencia();
			await cargarEmpresasSuperadmin();
			return { ok: true };
		} catch (error) {
			return {
				ok: false,
				error: error?.message ?? 'Esta cuenta de Google no está autorizada como Superadmin (403).'
			};
		}
	}

	const emailLimpio = String(correoOIdToken ?? '').trim().toLowerCase();
	const cuenta = saas.cuentas.find(
		(item) => item.email.toLowerCase() === emailLimpio && item.rol === 'superadmin' && item.activo
	);
	if (!cuenta) {
		return {
			ok: false,
			error: 'Esta cuenta de Google no está autorizada como Superadmin (403).'
		};
	}

	saas.sesion = {
		usuario_id: cuenta.id,
		empresa_id: null,
		nombre: cuenta.nombre,
		email: cuenta.email,
		rol: 'superadmin',
		proveedor: 'google',
		iniciada_en: new Date().toISOString()
	};
	guardarPersistencia();
	return { ok: true };
}

export async function registrarComercioSaas({ nombreDueno, email, password, nombreEmpresa }) {
	await iniciarSaas();
	const emailLimpio = String(email ?? '').trim().toLowerCase();
	const duenoLimpio = String(nombreDueno ?? '').trim();
	const empresaLimpia = String(nombreEmpresa ?? '').trim();

	if (!duenoLimpio || !emailLimpio || !empresaLimpia) {
		return { ok: false, error: 'Completa tu nombre, correo y nombre del comercio.' };
	}
	if (String(password ?? '').length < 6) {
		return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
	}

	if (esBackendActivo()) {
		try {
			const data = await apiRegistro({
				nombreDueno: duenoLimpio,
				email: emailLimpio,
				password: String(password),
				nombreEmpresa: empresaLimpia
			});
			actualizarEmpresaEnLista(data.empresa);
			saas.sesion = {
				usuario_id: data.usuario.id,
				empresa_id: data.usuario.empresa_id,
				nombre: data.usuario.nombre,
				email: data.usuario.email,
				rol: data.usuario.rol,
				iniciada_en: new Date().toISOString()
			};
			guardarPersistencia();
			return { ok: true, empresa: data.empresa };
		} catch (error) {
			return { ok: false, error: error?.message ?? 'No se pudo completar el registro.' };
		}
	}

	if (saas.cuentas.some((item) => item.email.toLowerCase() === emailLimpio)) {
		return { ok: false, error: 'Ya existe una cuenta registrada con ese correo.' };
	}

	const hoy = new Date().toISOString().slice(0, 10);
	const ahora = new Date().toISOString();
	const empresaId = generarId();
	const usuarioId = generarId();
	const sal = generarId();
	const hash = await hashearPin(String(password), sal);

	const nuevaEmpresa = {
		id: empresaId,
		nombre: empresaLimpia,
		rif_cedula: '',
		color_primario: '#047857',
		logo_url: null,
		email_reportes: emailLimpio,
		plan: 'trial',
		precio_mensual_usd: 15,
		estado_suscripcion: 'trial',
		fecha_vencimiento: sumarDias(hoy, TRIAL_DIAS_DEFAULT),
		max_sucursales: 2,
		sedes: ['Sede Principal'],
		onboarding_completado: false,
		activa: true,
		notas_admin: `Prueba gratis de ${TRIAL_DIAS_DEFAULT} días iniciada el ${hoy}.`,
		created_at: hoy
	};

	const nuevaCuenta = {
		id: usuarioId,
		empresa_id: empresaId,
		nombre: duenoLimpio,
		email: emailLimpio,
		rol: 'admin',
		password_sal: sal,
		password_hash: hash,
		activo: true,
		created_at: ahora
	};

	saas.empresas = [nuevaEmpresa, ...saas.empresas];
	saas.cuentas = [nuevaCuenta, ...saas.cuentas];
	saas.sesion = {
		usuario_id: usuarioId,
		empresa_id: empresaId,
		nombre: duenoLimpio,
		email: emailLimpio,
		rol: 'admin',
		iniciada_en: ahora
	};
	guardarPersistencia();
	return { ok: true, empresa: nuevaEmpresa };
}

export async function completarOnboardingSaas({
	nombre,
	rif_cedula,
	email_reportes,
	color_primario,
	logo_url,
	sedes,
	pinAdmin,
	cajero
}) {
	const empresa = empresaActivaSaas();
	if (!empresa || !saas.sesion) {
		return { ok: false, error: 'No hay una sesión de comercio activa.' };
	}

	const actualizada = {
		...empresa,
		nombre: String(nombre ?? empresa.nombre).trim() || empresa.nombre,
		rif_cedula: String(rif_cedula ?? '').trim().toUpperCase(),
		email_reportes: String(email_reportes ?? saas.sesion.email).trim(),
		color_primario: color_primario || '#047857',
		logo_url: logo_url || null,
		sedes: sedes.map((item) => item.nombre),
		onboarding_completado: true
	};

	if (esBackendActivo() && haySesionApi()) {
		try {
			const res = await apiCompletarOnboarding({
				nombre: actualizada.nombre,
				rif_cedula: actualizada.rif_cedula,
				email_reportes: actualizada.email_reportes,
				color_primario: actualizada.color_primario,
				logo_url: actualizada.logo_url,
				sedes,
				pinAdmin,
				cajero
			});
			actualizarEmpresaEnLista(res.empresa);
			aplicarTemaMarca(res.empresa.color_primario);
			const boot = await apiSyncBootstrap().catch(() => null);
			if (boot) {
				await hidratarDesdeBootstrap(boot);
			} else {
				await aplicarOnboardingLocal({
					empresa: { ...res.empresa, admin_id: saas.sesion.usuario_id },
					adminNombre: saas.sesion.nombre,
					adminEmail: saas.sesion.email,
					pinAdmin,
					sedes,
					cajero
				});
			}
			guardarPersistencia();
			return { ok: true, empresa: res.empresa };
		} catch (error) {
			return { ok: false, error: error?.message ?? 'No se pudo guardar la configuración inicial.' };
		}
	}

	await aplicarOnboardingLocal({
		empresa: { ...actualizada, admin_id: saas.sesion.usuario_id },
		adminNombre: saas.sesion.nombre,
		adminEmail: saas.sesion.email,
		pinAdmin,
		sedes,
		cajero
	});

	saas.empresas = saas.empresas.map((item) => (item.id === empresa.id ? actualizada : item));
	aplicarTemaMarca(actualizada.color_primario);
	guardarPersistencia();
	return { ok: true, empresa: actualizada };
}

export function cerrarSesionSaas() {
	if (esBackendActivo() && haySesionApi()) {
		apiLogout();
	} else {
		limpiarTokensApi();
	}
	saas.sesion = null;
	guardarPersistencia();
}

export async function alternarSuspensionEmpresa(empresaId) {
	const actual = saas.empresas.find((e) => e.id === empresaId);
	if (!actual) return { ok: false };

	if (esBackendActivo() && haySesionApi()) {
		try {
			const res = await apiSuperadminActualizarEmpresa(empresaId, { activa: !actual.activa });
			actualizarEmpresaEnLista(res.empresa);
			guardarPersistencia();
			return { ok: true, empresa: res.empresa };
		} catch (error) {
			return { ok: false, error: error?.message ?? 'No se pudo actualizar el acceso.' };
		}
	}

	saas.empresas = saas.empresas.map((emp) => {
		if (emp.id !== empresaId) return emp;
		const activa = !emp.activa;
		const actualizada = {
			...emp,
			activa,
			estado_suscripcion: activa ? calcularEstadoSuscripcion({ ...emp, activa: true, estado_suscripcion: 'activa' }) : 'suspendida'
		};
		return actualizada;
	});
	guardarPersistencia();
	return { ok: true };
}

export async function registrarPagoSuscripcion(
	empresaId,
	{ monto_usd, metodo_pago = 'Pago Móvil', referencia = '', dias_agregados = 30, notas = '' } = {}
) {
	const empresa = saas.empresas.find((emp) => emp.id === empresaId);
	if (!empresa) return { ok: false, error: 'Comercio no encontrado.' };

	if (esBackendActivo() && haySesionApi()) {
		try {
			const res = await apiSuperadminRegistrarPago(empresaId, {
				monto_usd: Number(monto_usd) || Number(empresa.precio_mensual_usd) || 0,
				metodo_pago,
				referencia: String(referencia ?? '').trim(),
				dias_agregados: Math.max(1, Number(dias_agregados) || 30),
				notas: String(notas ?? '').trim()
			});
			saas.pagos = [res.pago, ...saas.pagos];
			actualizarEmpresaEnLista(res.empresa);
			guardarPersistencia();
			return { ok: true, pago: res.pago };
		} catch (error) {
			return { ok: false, error: error?.message ?? 'No se pudo registrar el pago.' };
		}
	}

	const hoy = new Date().toISOString().slice(0, 10);
	const base =
		empresa.fecha_vencimiento && empresa.fecha_vencimiento > hoy ? empresa.fecha_vencimiento : hoy;
	const dias = Math.max(1, Number(dias_agregados) || 30);
	const nuevoCorte = sumarDias(base, dias);

	const pago = {
		id: generarId(),
		empresa_id: empresaId,
		registrado_por: saas.sesion?.usuario_id ?? 'usr-superadmin',
		monto_usd: Number(monto_usd) || Number(empresa.precio_mensual_usd) || 0,
		metodo_pago,
		referencia: String(referencia ?? '').trim(),
		dias_agregados: dias,
		periodo_desde: base,
		periodo_hasta: nuevoCorte,
		notas: String(notas ?? '').trim(),
		created_at: hoy
	};

	saas.pagos = [pago, ...saas.pagos];
	saas.empresas = saas.empresas.map((emp) => {
		if (emp.id !== empresaId) return emp;
		const siguiente = {
			...emp,
			activa: true,
			plan: emp.plan === 'trial' ? 'basico' : emp.plan,
			fecha_vencimiento: nuevoCorte,
			estado_suscripcion: 'activa'
		};
		siguiente.estado_suscripcion = calcularEstadoSuscripcion(siguiente);
		return siguiente;
	});
	guardarPersistencia();
	return { ok: true, pago };
}

export async function actualizarConfigEmpresaAdmin(empresaId, cambios = {}) {
	if (esBackendActivo() && haySesionApi()) {
		try {
			const res = await apiSuperadminActualizarEmpresa(empresaId, {
				plan: cambios.plan,
				precio_mensual_usd:
					cambios.precio_mensual_usd !== undefined
						? Math.max(0, Number(cambios.precio_mensual_usd) || 0)
						: undefined,
				max_sucursales:
					cambios.max_sucursales !== undefined
						? Math.max(1, Math.min(20, Number(cambios.max_sucursales) || 1))
						: undefined,
				fecha_vencimiento: cambios.fecha_vencimiento || undefined,
				notas_admin: cambios.notas_admin !== undefined ? String(cambios.notas_admin) : undefined
			});
			actualizarEmpresaEnLista(res.empresa);
			guardarPersistencia();
			return { ok: true, empresa: res.empresa };
		} catch (error) {
			return { ok: false, error: error?.message ?? 'No se pudo actualizar la configuración.' };
		}
	}

	saas.empresas = saas.empresas.map((emp) => {
		if (emp.id !== empresaId) return emp;
		const siguiente = {
			...emp,
			plan: cambios.plan ?? emp.plan,
			precio_mensual_usd:
				cambios.precio_mensual_usd !== undefined
					? Math.max(0, Number(cambios.precio_mensual_usd) || 0)
					: emp.precio_mensual_usd,
			max_sucursales:
				cambios.max_sucursales !== undefined
					? Math.max(1, Math.min(20, Number(cambios.max_sucursales) || 1))
					: emp.max_sucursales,
			fecha_vencimiento: cambios.fecha_vencimiento || emp.fecha_vencimiento,
			notas_admin: cambios.notas_admin !== undefined ? String(cambios.notas_admin) : emp.notas_admin
		};
		siguiente.estado_suscripcion = calcularEstadoSuscripcion(siguiente);
		return siguiente;
	});
	guardarPersistencia();
	return { ok: true };
}

export async function ejecutarRecordatoriosSuperadmin({ forzar = false } = {}) {
	if (!esBackendActivo() || !haySesionApi()) {
		return { ok: true, local: true, resumen: generarResumenRecordatorios() };
	}
	try {
		const res = await apiSuperadminEjecutarRecordatorios({ forzar });
		return { ok: true, resultado: res };
	} catch (error) {
		return { ok: false, error: error?.message ?? 'No se pudo ejecutar el envío de recordatorios.' };
	}
}

export function generarResumenRecordatorios() {
	const activas = saas.empresas.filter((emp) => emp.activa && emp.estado_suscripcion !== 'suspendida');
	const vencidas = [];
	const vencenHoy = [];
	const porVencer = [];

	for (const emp of activas) {
		const dias = diasHastaVencimiento(emp.fecha_vencimiento);
		if (dias < 0) vencidas.push({ ...emp, dias_mora: Math.abs(dias) });
		else if (dias === 0) vencenHoy.push(emp);
		else if (dias <= 3) porVencer.push({ ...emp, dias_restantes: dias });
	}

	return {
		fecha: new Date().toISOString().slice(0, 10),
		vencidas,
		vencenHoy,
		porVencer,
		totalAlertas: vencidas.length + vencenHoy.length + porVencer.length
	};
}
