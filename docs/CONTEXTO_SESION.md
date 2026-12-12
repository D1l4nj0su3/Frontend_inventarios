# CONTEXTO DE SESIÓN — POS Mascotas & Cía (V3.4 Mini-SaaS)

> Leer completo antes de tocar código. Actualizado: 2026-12-12. **Frontend POS + Mini-SaaS V3.4 (Opción B) completado y verificado:** esquema DBML en `docs/arquitectura_db.dbml`, especificación FastAPI en `docs/SPEC_BACKEND_FASTAPI.md`, Dexie `version(4)` (trial 30 días), vistas `/login`, `/registro`, `/onboarding` (3 pasos), puerta privada `/admin/acceso` (Google OAuth prep) y panel Superadmin `/admin`.

## 1. Proyecto y arquitectura

POS + inventario multi-empresa y multi-sucursal para Venezuela. Bimoneda USD/BS, operación continua ante cortes de red/energía, 2 sedes con inventario separado, venta a granel en kg y servicios.

- **Fase actual (maqueta):** 100% navegador, sin VPS ni backend. IndexedDB vía Dexie con **3 stores planos** para evitar JOINs y dar respuesta instantánea en caja.
- **Fase futura:** frontend contra VPS FastAPI + PostgreSQL, 7 tablas relacionales multi-tenant, aislamiento por `empresa_id` + RLS, respaldos diarios y reportes Excel por correo.
- **Reglas derivadas:** `catalogo_local` es caché de lectura; `cola_ventas` es outbox inmutable con UUID de cliente (sync idempotente); las ventas cerradas no se editan, se anulan y devuelven stock; el cajero queda amarrado a su sede; el cambio de turno por PIN nunca borra `cola_ventas`; una sola pestaña operativa por navegador.
- **Decisión vigente de tasas:** **BCV global por defecto y paralela opcional por venta en Caja**. No usar tasas diferenciadas por sede, aunque el DBML V3 reserve `sucursal_id`/`por_sucursal` para ese caso.

### Referencias V3.4 vigentes
- `docs/arquitectura_db.dbml` — esquema dual definitivo **V3.4 (Mini-SaaS / Opción B)** para dbdiagram.io (PostgreSQL 8 tablas + IndexedDB/Dexie 3 Object Stores).
- `docs/SPEC_BACKEND_FASTAPI.md` — especificación completa y comando/prompt ejecutable para el backend FastAPI (registro con trial de 30 días, onboarding, panel Superadmin de pagos/suspensión manual, job diario de recordatorios al correo y motor `/sync` offline-first).
- `docs/mascotas_c_a_pos_multisede_interactivo.html` — prototipo visual/funcional de referencia.
- `docs/Diagrama de DB de sistema de facturacion.pdf` — referencia histórica V3 inicial.

## 2. Stack y reglas activas

- **Stack:** SvelteKit 3.4 + Svelte 5 (runas `$state`, `$derived`, `$effect`), **JavaScript puro** (sin TypeScript), Vite 8, Tailwind CSS 4, `lucide-svelte`, `dexie` 4, `chart.js` 4.6, **pnpm**.
- **Trato:** dirigirse siempre a **Dilan**. Pedir autorización explícita antes de crear/modificar archivos, instalar dependencias o ejecutar comandos de creación.
- **Seguridad IndexedDB:** nunca guardar `password_hash`; los PINs solo se almacenan hasheados; `sanitizarProductoPorRol` oculta para `rol !== 'admin'` todos los campos de costo/margen (`costo_usd`, `costo_bs`, `costo_moneda`, `tasa_compra_tipo`, `tasa_compra_valor`, `margen_objetivo_pct`, `historial_costos`); `sanitizarVentaPorRol` oculta `costo_total_usd` y `costo_unit_usd_snapshot`; `limpiarDatosLocalesSeguros()` bloquea el borrado si hay ventas `pendiente`.
- **Trazabilidad:** todo `.js` nuevo dentro de `src/` inicia con 4 líneas: `Archivo:`, `Propósito:`, `Importa de:`, `Usado por:`.
- **Estilo:** lógica de negocio en `.js`, nombres sencillos en español, código lineal y comentarios breves. La UI usa runas de Svelte 5.
- **Shell:** PowerShell bloquea `pnpm.ps1`; usar **`pnpm.cmd`**. En CMD se puede usar `pnpm` directamente.

## 3. Mapa exacto de archivos y firmas actuales

### `src/lib/db/conexion.js`
Exporta `db`: `Dexie('pos_local_db')`.
- `version(1)` y `version(2)`: historial inicial V3.
- `version(3)` (**V3.3 Opción B**, no destructiva): quita `activo` de los índices de `catalogo_local` (`id, sku, categoria, updated_at`) para usar `boolean` puro 1:1 con PostgreSQL sin `DataError` en IndexedDB; convierte `activo` a `boolean`, hace backfill de `created_at`, normaliza `historial_costos` al formato crudo (`costo_usd_real` -> `costo_usd`), unifica `empresa.rif_cedula` (elimina alias `rif`), actualiza colores legacy (`#059669` -> `#047857`, `#f97316` -> `#c2410c`), agrega `sucursales[].activa = true`, agrupa metadatos de `tasas` bajo `metadata` y completa campos de `cola_ventas` sin borrar ventas `pendiente`.
- `version(4)` (**V3.4 Mini-SaaS**, no destructiva): mantiene los mismos 3 stores e índices; agrega en `sesion_config.empresa` los campos `plan`, `estado_suscripcion`, `fecha_vencimiento` (30 días), `onboarding_completado` y `max_sucursales`, y `email` en `sesion_config.usuario`.

### `src/lib/db/seguridad.js`
- `hashearPin(pin, sal)` / `verificarPin(pinIngresado, sal, hashGuardado)` — SHA-256; nunca guarda el PIN en claro.
- `sanitizarProductoPorRol(producto, rol)` / `sanitizarVentaPorRol(venta, rol)` — eliminan costos, historial de costos, margen objetivo y tasas de compra para `rol !== 'admin'`.
- `redondearCantidad(valor)`, `esCantidadEntera(valor)`.

### `src/lib/db/dispositivo.js`
- `obtenerIdentidadDispositivo()`, `renombrarDispositivo(nuevaEtiqueta)` — etiqueta local de la caja en `localStorage`; el ID usa `generarId()` de `formato.js`.

### `src/lib/db/pestanaUnica.js`
- `iniciarCandadoPestana(alDetectarConflicto, alTomarControl) → { tomarControl(), destruir() }` — `BroadcastChannel`; la pestaña bloqueada reintenta al recibir `liberar` o al recuperar foco. El ID de pestaña usa `generarId()`.

### `src/lib/db/datosDemo.js`
- `cargarDatosDemo() → Promise<boolean>` — siembra 14 productos y 30 ventas (2 semanas, 2 sedes) solo si no hay sesión.
- `reiniciarDatosDemo() → Promise<boolean>` — limpia los 3 stores y vuelve a sembrar.

### `src/lib/db/operaciones.js`
- `obtenerSesionActual()`, `obtenerTasaEfectiva(sesion, tipoTasa = 'bcv')`.
- `actualizarTasa(valor, fuente = 'BCV')`, `actualizarTasaParalela(valor, fuente = 'USDT (Manual)')`, `aplicarTasasAutomaticas({ bcv, usdt })`.
- `actualizarTemaEmpresa({ color_primario, logo_url })` — solo admin; `actualizarCorreoReportes(correo)` — solo admin para el correo.
- `alternarModoOfflineSimulado(activo)`, `cambiarUsuarioTurno(usuarioId, pinIngresado)`, `cambiarSucursalActiva(sucursalId)`.
- `obtenerCatalogoConStock(sucursalId)` — agrega `stock_sede`, `stock_minimo_sede`, `stock_global` y sanitiza por rol.
- `ajustarStockLocal(productoId, sucursalId, deltaCantidad, compraCosto = null)` — opcionalmente registra factura de compra (`moneda_factura`, `costo_ingresado`, `tasa_compra_tipo`, `tasa_compra_valor`, `recalcular_precio`) en `historial_costos[]` (máx. 30 entradas).
- `crearProducto(datosProducto)`, `editarProducto(productoId, cambios)`, `actualizarImagenProducto(productoId, imagenData)` — admin; soportan `referencia_tasa`, costo USD/Bs, tasa de compra congelada, `margen_objetivo_pct` y registro automático en `historial_costos[]`.
- `actualizarPrecioProducto(productoId, nuevoPrecioUsd)`.
- `registrarVenta({ items, pagos, tipoTasa = 'bcv', cliente_nombre = '', cliente_doc = '' })` — resuelve precio BCV / Protegido Ref. / Bs Fijo, guarda snapshots V3 (`referencia_tasa_snapshot`, `tasa_item_aplicada`, `cliente_nombre`, `cliente_doc`), descuenta stock y marca sync.
- `anularVenta(ventaId)` — admin o cajero de la misma sede; devuelve stock, guarda `anulada_por` / `anulada_por_nombre` y marca sync pendiente.
- `purgarVentasAntiguas(dias = 30)`, `sincronizarColaSimulada()`, `obtenerVentas(filtros)`, `limpiarDatosLocalesSeguros()`.

### `src/lib/server/` y API interna
- `src/lib/server/tasasExternas.js` + `src/routes/api/tasas/+server.js` — `GET /api/tasas?forzar=1`: obtiene BCV (`ve.dolarapi.com` -> scraping `bcv.org.ve` -> `open.er-api.com`) y Ref./USDT (mediana Binance P2P de 10 anuncios verificados -> DolarAPI), con caché servidor de 15 min.

### `src/lib/utilidades/`
- `formato.js`: `redondearMoneda`, `formatearUsd`, `formatearRef` (`REF X`), `formatearBs`, `formatearCantidad`, `formatearFecha/Hora/FechaHora`, `obtenerIniciales`, `resolverPrecioProducto(producto, tasa, tasaRef)`, `enriquecerHistorialCostos(historial, tasaBcvActual)` (calcula al vuelo `brecha_pct`, `costo_usd_bcv`, `variacion_usd_pct` y `variacion_bs_pct`), `generarId()`.
- `marca.js`: `TEMAS_MARCA` (5 tonos, Esmeralda `#047857` y Coral `#c2410c` WCAG AA con alias retrocompatibles), `aplicarTemaMarca(color)` sobre variables CSS.
- `visualesProducto.js`: 14 ilustraciones SVG declarativas por producto/categoría sin `{@html}`.
- `animaciones.js`: `transicionModal`, `transicionToast`, `transicionItem`, `prefiereMovimientoReducido`.
- `busquedaDifusa.js`: `normalizarTexto`, `distanciaLevenshtein`, `esSubsecuencia`, `coincideProducto`, `filtrarProductos(productos, consulta)`.
- `imagenes.js`: `comprimirImagenLocal(archivo, maxAncho = 480, calidad = 0.78)` → WebP ≤150 KB; `PESO_MAXIMO_IMAGEN`.
- `analitica.js`: `calcularKpisSemanales`, `serieVentaSemanal`, `topProductosSemana`, `distribucionPagosSemana`, `analizarProductos`, `construirContextoIA`, `variacionPorcentual`, `obtenerSemana/Anterior`.
- `reportes.js`: `generarCsvMensual({ ventas, productos, empresa, rol, fecha })`, `descargarCsv(nombre, contenido)`.

### `src/lib/pos/`
- `caja.js`: `calcularLinea(item, tasa, tasaRef)`, `agregarProducto(carrito, producto, tasa, cantidadPersonalizada, tasaRef)`, `cambiarCantidad(carrito, productoId, cantidad, tasa, tasaRef)`, `quitarProducto`, `recalcularCarrito`, `calcularTotales(carrito, tasa, tasaRef)`, `validarCarrito`.
- `pagos.js`: `convertirMonto`, `calcularResumenPagos`, `validarPagos`, `normalizarPagos`, `agregarLineaPago`, `editarLineaPago`, `quitarLineaPago`, `completarLineaPago`.

### `src/lib/estado/pos.svelte.js`
Estado reactivo compartido `pos` (`sesion`, `catalogo`, `ventas`, `carrito`, `tipoTasa`, `busqueda`, `categoria`, `vistaCatalogo`, `actualizandoTasas`, `toasts`, `cargando`, `error`) y acciones: `iniciarPos`, `recargarTodo`, `sincronizarTasasExternas`, `agregarAlCarrito`, `cambiarCantidadCarrito`, `quitarDelCarrito`, `vaciarCarrito`, `cambiarTipoTasa`, `cambiarSucursal`, `cambiarUsuario`, `guardarTasasDelDia`, `guardarTasaGlobal/Paralela`, `alternarOffline`, `sincronizarCola`, `guardarMarca`, `guardarCorreoReportes`, `reiniciarDemo`, `limpiarAntiguas`, `borrarTodoLocal`, `notificar`.

### `src/lib/estado/saas.svelte.js`
Estado local del Mini-SaaS (`saas`: `listo`, `sesion`, `empresas`, `cuentas`, `pagos`, `TRIAL_DIAS_DEFAULT = 30`) con contraseñas hasheadas en SHA-256 en `localStorage` (`pos_saas_plataforma_v1` / `pos_saas_sesion_v1`): `iniciarSaas`, `iniciarSesionSaas`, `registrarComercioSaas`, `completarOnboardingSaas`, `cerrarSesionSaas`, `alternarSuspensionEmpresa`, `registrarPagoSuscripcion`, `actualizarConfigEmpresaAdmin`, `generarResumenRecordatorios`.

### `src/lib/estado/ui.svelte.js`
Estado de paneles e interfaz `ui` (`menuAbierto`, `carritoAbierto`, `modalTasas`, `guiaAbierta`, `filtroInventario`) y `cerrarPaneles()`.

### `src/lib/components/`
- `comunes/`: `Modal.svelte`, `VisualProducto.svelte`.
- `layout/`: `BarraLateral.svelte`, `BarraSuperior.svelte`, `ModalTasas.svelte`, `ModalTurno.svelte`, `ModalGuiaRapida.svelte`, `BloqueoPestana.svelte`.
- `caja/`: `CatalogoCaja.svelte`, `PanelCarrito.svelte`, `ModalTicket.svelte`.
- `inventario/`: `TablaInventario.svelte`, `ModalProducto.svelte`, `ModalReponer.svelte`.
- `analitica/`: `GraficoChart.svelte`, `TarjetaKpi.svelte`, `PanelRentabilidadRotacion.svelte`.

### `src/routes/`
- `+layout.svelte` — arranque, guardas Mini-SaaS (`/login`, `/registro`, `/onboarding`, `/admin`), pantalla de suspensión, candado de pestaña, toasts, shell y cajones móviles.
- `login/+page.svelte` — inicio de sesión exclusivo para comercios (sin acceso ni enlaces al Superadmin).
- `registro/+page.svelte` — registro de nuevos comercios con prueba gratis de 30 días.
- `onboarding/+page.svelte` — asistente guiado de 3 pasos (empresa/RIF, color/logo WebP, sedes habilitadas y PIN).
- `admin/acceso/+page.svelte` — puerta privada y separada para el Superadmin con botón `Continuar con Google` (preparado para Google Identity Services + `POST /api/v1/admin/auth/google`) y respaldo local.
- `admin/+page.svelte` — panel Superadmin (KPIs, filtros, registro de pagos `+30 días`, suspender/reactivar acceso en 1 clic, ajustar plan/`max_sucursales` y vista previa del correo diario de cobros).
- `+page.svelte` — Caja POS (catálogo en tarjeta + carrito fijo/cajón móvil + ticket).
- `inventario/+page.svelte` — tarjeta con filtros (sede, modo de precio, stock bajo) y tabla multisede.
- `ventas/+page.svelte` — tarjeta con filtros y facturas en tarjetas, ticket y anulación con devolución.
- `analitica/+page.svelte` — KPIs, 3 gráficos, métodos de pago y CSV mensual.
- `ajustes/+page.svelte` — tasas, marca, dispositivo, conectividad y datos.

## 4. Modelo V3.3 (Opción B) — PostgreSQL/VPS (fuente de verdad en `docs/arquitectura_db.dbml`)

7 tablas con relaciones físicas. Campos principales:

- **`empresas`:** `id`, `nombre`, `rif_cedula`, `moneda_base`, `color_primario` (default `#047857` WCAG AA), `logo_url`, `max_sucursales`, `email_reportes`, `activa`, `updated_at`.
- **`sucursales`:** `id`, `empresa_id`, `nombre`, `activa`; único `(empresa_id, nombre)`.
- **`usuarios`:** `id`, `empresa_id`, `sucursal_id` (NULL admin), `nombre`, `username`, `password_hash`, `pin_turno_hash`, `rol` (`superadmin|admin|cajero`), `sesion_activa_id`, `ultimo_dispositivo_id`, `activo`. `password_hash` jamás se sincroniza al navegador.
- **`tasas_cambio`:** `id`, `empresa_id`, `sucursal_id`, `moneda_origen`, `moneda_destino`, `valor`, `fuente`, `metadata` JSONB (`{ valor_exacto, origen, fecha_referencia, muestras }`), `activa`, `created_at`.
- **`productos`:** `id`, `empresa_id`, `sku`, `nombre`, `categoria`, `tipo_producto` (`unidad|paquete|granel|servicio`), `unidad_venta`, `moneda_precio` (`USD|BS`), `referencia_tasa` (`bcv|ref`), `costo_usd`, `costo_bs`, `costo_moneda` (`USD|BS`), `tasa_compra_tipo` (`bcv|ref|manual`), `tasa_compra_valor`, `margen_objetivo_pct`, `historial_costos` JSONB (máx. 30 entradas crudas), `precio_usd`, `precio_bs_fijo`, `imagen_url`, `activo`, `created_at`, `updated_at`. SKU único por empresa.
- **`inventario_sucursal`:** `id`, `empresa_id`, `sucursal_id`, `producto_id`, `stock_actual`, `stock_minimo`, `updated_at`; único `(sucursal_id, producto_id)`.
- **`ventas`:** `id` UUID de cliente, `empresa_id`, `sucursal_id`, `usuario_id`, `cajero_nombre_snapshot`, `cliente_nombre`, `cliente_doc`, `dispositivo_id`, `dispositivo_etiqueta`, `tasa_cambio_id`, `fecha`, `tasa_aplicada`, `costo_total_usd`, `total_usd`, `total_bs`, `items` JSONB, `pagos` JSONB, `estado`, `sincronizado_en`, `anulada_en`, `anulada_por`, `anulada_por_nombre`.

Relaciones: todas apuntan a `empresas`; sucursales/usuarios/productos/inventario/ventas se vinculan por UUID. `ventas.tasa_cambio_id → tasas_cambio.id` y `ventas.anulada_por → usuarios.id`.

## 5. Modelo V3.3 (Opción B) — IndexedDB implementado (`pos_local_db`, Dexie `version(3)`)

Los **3 Object Stores planos** y sus índices exactos en Dexie `version(3)`:
- `sesion_config`: `'id'`
- `catalogo_local`: `'id, sku, categoria, updated_at'` (`activo` es `boolean` puro 1:1 con PostgreSQL y **NO se indexa** en Dexie; se filtra en memoria para evitar `DataError` de IndexedDB con llaves booleanas).
- `cola_ventas`: `'id, sucursal_id, usuario_id, fecha, estado_sync'`

### `sesion_config`
Un registro `id: 'actual'` con:
- `empresa { id, nombre, rif_cedula, moneda_base, color_primario, logo_url, email_reportes }` (unificado sin alias `rif`).
- `usuario { id, nombre, rol, sucursal_id }` y `usuarios[]` con `pin_sal` + `pin_hash` (nunca PIN en claro).
- `sucursal_activa_id`, `sucursales[]` (`{ id, nombre, direccion?, dispositivo?, activa }`).
- `tasas { global, paralela }` — cada objeto con `{ valor, fuente, metadata?, actualizada_en }`, donde `metadata` agrupa `{ valor_exacto?, origen?, fecha_referencia?, muestras? }`.
- `modo_offline_simulado`, `ultima_sync`, `creado_en`.

### `catalogo_local`
- Campos base: `id`, `sku`, `nombre`, `categoria`, `tipo_producto` (`granel|unidad|paquete|servicio`), `unidad_venta`, `moneda_precio` (`USD` anclado | `BS` fijo), `referencia_tasa` (`'bcv' | 'ref'`), `precio_usd` (nullable), `precio_bs_fijo` (nullable), `imagen_data` DataURL/WebP ≤150 KB, `activo` (`boolean`), `inventario { [sucursalId]: { stock, stock_minimo } }`, `created_at`, `updated_at`.
- **Campos de costo/margen/historial (ocultos a `rol !== 'admin'` vía `sanitizarProductoPorRol`):**
  - `costo_usd`, `costo_bs`, `costo_moneda` (`'USD' | 'BS'`), `tasa_compra_tipo` (`'bcv' | 'ref' | 'manual'`), `tasa_compra_valor`, `margen_objetivo_pct`.
  - `historial_costos[]`: máx. 30 entradas **crudas** `{ fecha, motivo, moneda_factura, costo_usd, costo_bs, tasa_compra_tipo, tasa_compra_valor, cantidad_comprada }`. Los derivados (`brecha_pct`, `costo_usd_bcv`, `variacion_usd_pct`, `variacion_bs_pct`) se calculan al vuelo mediante `enriquecerHistorialCostos()` en `formato.js` (usado por `ModalProducto.svelte`, `TablaInventario.svelte` y `analitica.js`).

### `cola_ventas`
- Cabecera de venta: `id`, `sucursal_id`, `usuario_id`, `cajero_nombre_snapshot`, `cliente_nombre` (`'Consumidor Final'` por defecto), `cliente_doc`, `dispositivo_id`, `dispositivo_etiqueta`, `tasa_cambio_id`, `fecha`, `tasa_aplicada`, `costo_total_usd`, `items[]`, `pagos[]`, `total_usd`, `total_bs`, `estado` (`'completada' | 'anulada'`), `estado_sync` (`'pendiente' | 'sincronizado'`), `creado_en`, `sincronizado_en`, `anulada_en`, `anulada_por`, `anulada_por_nombre`.
- Cada ítem en `items[]`: `producto_id`, `sku`, `nombre_snapshot`, `tipo_producto`, `unidad_venta`, `moneda_precio_snapshot`, `referencia_tasa_snapshot` (`'bcv' | 'ref'`), `tasa_item_aplicada`, `cantidad`, `costo_unit_usd_snapshot`, `precio_unit_usd`, `precio_unit_bs`, `subtotal_usd`, `subtotal_bs`.
- Cada pago en `pagos[]`: `{ metodo, moneda ('USD'|'BS'), monto, referencia }`.
- Retención local: **30 días** para ventas sincronizadas; las `pendiente` nunca se purgan.
- **`localStorage`:** `pos_device_identity` (`dispositivo.js`) y `pos_guia_bienvenida_vista = '1'` (`+layout.svelte`).

### Regla bimoneda y brecha cambiaria (V3.3)
- `moneda_precio = 'USD'` con `referencia_tasa = 'bcv'`: precio base en REF; Bs = REF × tasa de factura (`BCV` o `Ref.` elegida en Caja).
- `moneda_precio = 'USD'` con `referencia_tasa = 'ref'` (**Protegido Ref.**): Bs = `precio_usd` × tasa `Ref.` (protege contra la brecha cambiaria aunque la factura se cobre a BCV); `precio_unit_usd` equiv. en factura = `Bs ÷ tasa_factura`.
- `moneda_precio = 'BS'` (**Bs Fijo**): Bs exacto e inmune a cambios de tasa; `precio_unit_usd` equiv. = `Bs ÷ tasa_factura`.
- En **facturación / Caja / recibos** al público está prohibido mostrar `USDT` o `USD`: todo se expresa en **`REF`** y **`Bs`** (ej. `Efectivo Divisa (REF)`).

## 6. Estado de la migración y paridad con Backend/VPS (V3.3)

- **IndexedDB actual (`Dexie v3`):** paridad 1:1 con el contrato `docs/arquitectura_db.dbml`. La migración `version(3)` es 100% no destructiva (conserva ventas `pendiente` e historial previo, normaliza `historial_costos`, convierte `activo` a `boolean`, unifica `rif_cedula`, agrupa `tasas.*.metadata` y completa `created_at`).
- **Roles:** `rol !== 'admin'` queda amarrado a su sede, no ve costos, `historial_costos`, `margen_objetivo_pct` ni tasas de compra, no edita tasas globales, no crea/edita productos/fotos y solo anula ventas de su sede.
- **Seguridad UI:** PINs SHA-256, `BroadcastChannel` de pestaña única y prohibido `{@html}` con datos de usuario.

## 7. Referencia visual/funcional HTML

`docs/mascotas_c_a_pos_multisede_interactivo.html` define:

- Fuente **Inter**, fondo `#f6f7f9`, tarjetas blancas redondeadas y variables CSS `--brand*` con 5 temas: esmeralda, coral, índigo, rosa y grafito.
- Sidebar de módulos + cabecera compacta con sede, BCV, paralela, conectividad y sincronización.
- Vistas: **Caja**, **Analítica y Viabilidad**, **Inventario**, **Historial de Ventas**.
- Caja: tarjetas/tabla, búsqueda fuzzy sin acentos, categorías, imágenes, carrito con cliente, tasa por venta, pagos simple/mixto y recibo imprimible.
- Inventario: crear/editar producto, USD/Bs fijo, foto, costo admin y reposición por sede.
- Analítica: KPIs semanales, gráficos con Chart.js, top productos, métodos de pago y CSV mensual.
- Historial: filtros por sede/cajero/sync y anulación con devolución de stock.
- El HTML usa CDN y JS inline **solo como referencia**; en SvelteKit se conservará la separación de lógica en `.js`.

## 8. Datos demo actuales

- Empresa `Mascotas & Cía` (RIF `J-50123456-7`, base USD), sedes `suc-centro` y `suc-norte`, color esmeralda y correo `reportes@mascotasycia.com`.
- Usuarios/PIN: admin `María Pérez` **0000**; cajeros `Ana Gómez` **1111** (Centro), `Luis Rojas` **2222** (Norte), `Carla Díaz` **3333** (Centro).
- Tasas: BCV **55.00** y paralela **62.00**.
- 14 productos: 4 alimentos a granel, 5 accesorios, 3 higiene, 2 servicios de peluquería. Precios BS fijos: `p9` Bs 45, `p13` Bs 110 y `p14` Bs 250.
- Stock bajo: Centro `p3` (4/8) y `p7` (2/4); Norte `p2` (6.5/8), `p6` (3/4) y `p11` (4/5).
- 30 ventas semilla: 15 de la semana actual (lun–dom, incluye días futuros) y 15 de la anterior, repartidas entre ambas sedes; la última del domingo en Norte queda `pendiente` para probar la sincronización.
- Las ventas semilla no descuentan stock: el stock inicial ya refleja el histórico.

## 9. Estado actual y siguientes pasos (2026-12-12)

- **Completado y verificado en navegador (`pnpm.cmd run dev`, 0 errores de consola):**
  - **POS Multisede completo:** Caja (`REF`/`Bs`, búsqueda fuzzy, granel `+0.5 kg`/`+1 kg`, pagos simple/mixto, Nota de Entrega sin `USD`/`USDT`), Inventario (SVGs declarativos, costos USD/Bs con tasa congelada, `% ganancia`, modo `Protegido Ref.`, historial de costos crudo con derivados al vuelo), Analítica (KPIs, Chart.js, rentabilidad/rotación, demanda Centro vs. Norte, CSV mensual), Historial de Ventas (filtros, recibo, anulación con devolución de stock) y Ajustes.
  - **Capa Mini-SaaS en Frontend:** `/login` exclusivo para comercios, `/registro` (prueba gratis de **30 días** con copy honesto `Respaldo de caja offline`), `/onboarding` en 3 pasos (empresa/RIF, color/logo WebP, sedes y PIN), puerta privada `/admin/acceso` (sin enlaces desde `/login`, lista para Google Sign-In) y panel Superadmin `/admin` (pagos `+30 días`, suspensión manual en 1 clic, límites `max_sucursales` y vista previa del correo diario de cobros).
  - **Base de datos y contratos listos:** IndexedDB `pos_local_db` en **Dexie `version(4)`** (3 stores planos, `activo` booleano sin índice, paridad 1:1 con PostgreSQL), esquema definitivo en `docs/arquitectura_db.dbml` (8 tablas PostgreSQL + 3 stores IndexedDB) y contrato completo en `docs/SPEC_BACKEND_FASTAPI.md`.
  - **Calidad visual y UX:** auditoría completa (`anti-slop/audit-001-2026-12-04.md`), contraste WCAG AA >= 4.5:1, animaciones GPU entrada/salida (`animaciones.js`), base móvil (`100dvh`, `16px` coarse inputs) y guía interactiva (`ModalGuiaRapida.svelte`).
- **Pendiente / Hoja de ruta ordenada:**
  1. **Respaldo en GitHub:** configurar `git` local (`user.name`, `user.email`, `credential.helper manager`), crear repo privado vacío y hacer primer commit + `push` en rama `main`.
  2. **PWA + Service Worker (`src/service-worker.js` + `static/manifest.webmanifest`):** cachear estáticos locales para que F5 o cerrar el navegador sin internet siga abriendo la caja al instante durante la fase de pruebas gratuitas.
  3. **Backend FastAPI + Supabase/Render (Fase 4 — COMPLETADO 2026-12-12, sin Docker):** `backend/` creado con `requirements.txt` + `pyproject.toml`, los 8 modelos SQLAlchemy 2.0 async (1:1 con `docs/arquitectura_db.dbml`, `logo_url`/`imagen_url` en `Text`), normalización automática de `DATABASE_URL` para Supabase Transaction Pooler (`:6543`, `ssl="require"`, `statement_cache_size=0`, `NullPool`), migración Alembic `0001_initial_v34.py`, `scripts/seed_superadmin.py`, imágenes vía Supabase Storage o DataURL WebP `<=150 KB` (sin disco efímero en Render), `CORS_ORIGIN_REGEX` para Vercel, auth JWT + Google OAuth, onboarding atómico, `/superadmin/*`, `/sync/*` idempotente, `/tasas`, `/productos`, `/usuarios`, `/reportes/mensual`, endpoint externo `POST /api/v1/cron/recordatorios` (`X-Cron-Secret`) y suite `pytest` verificada (6/6 verde).
  4. **Puente Frontend -> FastAPI (Fase 3 — COMPLETADO 2026-12-12):** `src/lib/api/` (`cliente.js`, `auth.js`, `superadmin.js`, `sync.js`, `index.js`) conectado a `saas.svelte.js`, `pos.svelte.js`, `operaciones.js` (`hidratarDesdeBootstrap`, `aplicarDeltaSync`) y `/admin`. Si `VITE_API_URL` no está definido, opera 100% local/demo en IndexedDB sin regresiones.
  5. **Despliegue de prueba (trial 30 días) y luego VPS + `.exe`:** publicar en hosting gratuito para validar con comercios piloto durante 30 días; luego migrar a VPS definitivo y empaquetar este mismo frontend SvelteKit en un ejecutable Windows (`.exe` con Tauri v2) para estáticos locales e impresión térmica directa.
- **Límites conocidos actuales (modo local sin backend):** en un mismo navegador, cambiar de comercio en modo demo sincroniza `sesion_config` y sedes, pero comparte los productos/ventas demo en IndexedDB hasta conectar `/sync/bootstrap` por `empresa_id`. El botón de Google en `/admin/acceso` y el correo de cobros en `/admin` son simulaciones locales hasta levantar FastAPI.
- **Arranque local:** `cd /d "C:\Sistema de facturacion e inventario"` y `pnpm run dev` en CMD (o `pnpm.cmd run dev` en PowerShell). Preferencia de Dilan: usar **`pnpm run dev` únicamente**.

## 10. Alineación visual con el mockup (2026-12-02)

- El shell replica el mockup: min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row, sidebar fijo de 248 px que se convierte en cajón (fixed, -translate-x-full) con fondo oscuro en móvil, y sin barra inferior de navegación.
- Cabecera: hamburguesa, selector de sede con candado para cajeros, píldoras BCV/paralela que abren ModalTasas, conectividad con "Simular corte/Reconectar", sincronización solo si hay pendientes y botón de carrito móvil solo en Caja.
- Caja: catálogo dentro de tarjeta blanca con búsqueda difusa, chips, tarjetas/tabla y carrito fijo de 355 px o cajón derecho en móvil; granel agrega 0.5 kg.
- Inventario y Ventas: tarjeta única con cabecera de filtros y cuerpo desplazable; ventas pasan de tabla a facturas en tarjetas (incluye distintivo Bs Fijo).
- Analítica: 4 KPIs, fila de 12 columnas (7/5), métodos de pago 5/7, alturas 270 px, borderRadius 8, maxBarThickness 28 y doughnut al 66 %.
- El fondo global es #f6f7f9, shadow-brand es 0 8px 20px -6px y se ocultaron los spinners de los inputs numéricos.
- Verificación: pnpm.cmd run build termina con 0 errores; no se arrancó el servicio de desarrollo.

## 11. Corrección de bugs y pulido (2026-12-02, tarde)

- `.input-base` vive ahora dentro de `@layer components` en `layout.css`; las utilidades de Tailwind (`pl-10`, `w-auto`, `py-2`) vuelven a ganar. Se corrigió el ícono de búsqueda encimado y los filtros apilados en Inventario y Ventas (fila compacta de 96–158 px).
- Pago simple en efectivo: "Recibido (opcional)" vacío cobra el monto exacto (sin bloqueo ni línea de vuelto); si se escribe un monto, se calcula vuelto o faltante como antes. Al ticket solo se pasa `recibido` cuando el cajero escribió un valor.
- El selector de color de marca salió del sidebar; la única ubicación para tema/logo es Ajustes → Marca blanca. `actualizarTemaEmpresa` valida `rol === 'admin'` en la capa DB.
- `formato.js` expone `generarId()` (crypto.randomUUID con respaldo) y reemplaza las llamadas directas en `operaciones.js`, `datosDemo.js`, `dispositivo.js` y `pestanaUnica.js`, para que la app funcione servida por HTTP en LAN.
- `ModalTicket` tolera ventas sin `tasa_cambio_id` (muestra BCV por defecto).
- Verificado en navegador: venta completa con "Recibido" vacío → ticket USD 7.80 / Bs 429.00, stock de Arena 14 → 13 paquetes, badge de Ventas 30 → 31, sin errores de consola. `pnpm.cmd run build` → 0 errores.

## 12. Alineación SVG, Tasas Automáticas, Costos/Brecha y Facturación REF/Bs (2026-12-04)

- **SVGs declarativos sin `{@html}`:** `src/lib/utilidades/visualesProducto.js` y `src/lib/components/comunes/VisualProducto.svelte` reemplazan placeholders por 14 ilustraciones SVG limpias con IDs únicos (`$props.id()`).
- **Layout de Caja optimizado:** la barra lateral izquierda (`BarraLateral.svelte`) pasa a cajón oculto por defecto también en escritorio (botón `Menú` siempre visible) para ampliar el área del catálogo y el carrito derecho (`lg:w-[390px] xl:w-[415px]`). En productos a granel (`CatalogoCaja.svelte`) se agregan botones rápidos `+0.5 kg` y `+1 kg` con toasts informativos al añadir.
- **Tasas BCV y Ref. (USDT Binance P2P) automáticas:** `src/lib/server/tasasExternas.js` y `src/routes/api/tasas/+server.js` obtienen BCV oficial (`ve.dolarapi.com` -> scraping `bcv.org.ve` -> `open.er-api.com`) y tasa de referencia mediante mediana de los 10 mejores anuncios verificados en Binance P2P (respaldo DolarAPI), con caché de 15 min.
- **Costos en USD/Bs, tasa congelada y protección de brecha:** `ModalProducto.svelte`, `ModalReponer.svelte`, `operaciones.js`, `formato.js` y `caja.js` permiten cargar facturas de compra en **USD o Bs**, congelar la tasa de compra (`BCV`, `Ref.` o manual), calcular precios con `% de ganancia sugerido` sobre el costo (`Costo * (1 + %/100)`), activar modo **Protegido Ref.** cuando hay brecha cambiaria, y registrar `historial_costos[]` con variación % USD y Bs.
- **Regulación de facturación VE (REF y Bs):** en Caja (`CatalogoCaja`, `PanelCarrito`) y en `ModalTicket.svelte` (Nota de Entrega) queda prohibido mostrar `USDT` o `USD`; se muestran únicamente **`REF`** y **`Bs`**.
- **Analítica de rentabilidad, rotación y sedes:** `analizarProductos()` y `construirContextoIA()` en `src/lib/utilidades/analitica.js` junto a `PanelRentabilidadRotacion.svelte` muestran ganancia neta (USD y Bs), productos de alto tráfico vs. sin movimiento, demanda Centro vs. Norte con sugerencias de traslado, alertas de `Margen en riesgo` por brecha cambiaria y sugerencia de promoción del día.

## 13. Auditoría Visual, Accesibilidad WCAG, Animaciones, Móvil y Guía No Técnica (2026-12-04)

- **Registro de auditoría:** guardado en `anti-slop/audit-001-2026-12-04.md` (Modo 2 -- DESPUES, dials confirmados `ENERGY 2 / RHYTHM 2 / MOTION 2`, 10/10 puntos aprobados por Dilan).
- **Contraste WCAG AA (>= 4.5:1):** eliminadas todas las ocurrencias de `text-slate-400` en texto legible de `.svelte` (reemplazadas por `text-slate-500`/`text-slate-600`, 4.76:1 a 6.92:1). Temas de marca ajustados en `src/lib/utilidades/marca.js`: Esmeralda `#047857` (5.48:1) y Coral `#c2410c` (5.18:1) con alias retrocompatibles para sesiones previas (`#059669`, `#f97316`).
- **Accesibilidad de teclado y cursor:** `@layer base` en `src/routes/layout.css` agrega `cursor: pointer`, `touch-action: manipulation`, `user-select: none` en botones y anillo global `:focus-visible` con `--brand`; cero `outline-none` huérfanos; etiquetas `aria-label` completas.
- **Experiencia móvil nativa:** `src/app.html` incorpora `viewport-fit=cover`, `interactive-widget=resizes-content` y `theme-color`; `layout.css` aplica `-webkit-tap-highlight-color: transparent`, `overscroll-behavior`, `.safe-bottom`, `@media (pointer: coarse)` con `font-size: 16px` en inputs (evita auto-zoom en iOS) y `.accion-hover-escritorio` (visible en táctil, hover/focus en escritorio). Shell y modales migrados de `100vh` a `100dvh` y objetivos táctiles ampliados.
- **Animaciones físicas y rendimiento:** eliminados los 34 usos de `transition-all`, los `backdrop-blur` costosos y los `animate-pulse` perpetuos; introducidas transiciones GPU en `src/lib/utilidades/animaciones.js` (`transicionModal`, `transicionToast`, `transicionItem` + `fade`/`slide`/`animate:flip` en modales, toasts, banner, carrito y cambio de rutas) junto a curvas `--ease-out` / `--ease-drawer` (`280ms` transicionando `translate` además de `transform`), feedback táctil `.pulso-tactil` y `prefers-reduced-motion` que mantiene desvanecidos suaves de opacidad.
- **Simplicidad UX y guía para usuarios no técnicos:**
  - Eliminados iconos genéricos `Sparkles`, badge `Listo para IA` y guiones largos/medios (`—`/`–`) en texto de UI/reportes.
  - Retirado `Simular corte` de `BarraSuperior.svelte` (queda centralizado en `Ajustes > Conexión y prueba sin internet`) para evitar cortes accidentales por cajeros.
  - Jerga técnica suavizada (`Código del producto`, `Identidad del negocio`, `Pendientes por subir`), bloque de costos en `ModalProducto.svelte` con divulgación progresiva (`<details>`), y estados vacíos con botones de acción directa en Caja, Inventario y Ventas.
  - Añadido `src/lib/components/layout/ModalGuiaRapida.svelte` (botón `? Ayuda` en cabecera, acceso en menú lateral y banner descartable de primera visita en `+layout.svelte` con `localStorage`).
- **Preferencia de comando de Dilan:** usar **`pnpm run dev` únicamente** (no ejecutar `pnpm run build` salvo solicitud explícita).

## 14. Paridad V3.3/V3.4, Mini-SaaS, Seguridad Superadmin y Estrategia Offline (2026-12-05 a 2026-12-12)

- **Esquema dual definitivo V3.4:** guardado en `docs/arquitectura_db.dbml` (8 tablas PostgreSQL: `empresas`, `pagos_suscripcion`, `sucursales`, `usuarios` con `google_sub` y `empresa_id` nullable para superadmin, `tasas_cambio`, `productos`, `inventario_sucursal`, `ventas`; más los 3 Object Stores planos de IndexedDB).
- **Migraciones Dexie `version(3)` y `version(4)` (no destructivas):**
  - `version(3)`: quita `activo` de los índices de `catalogo_local` (`id, sku, categoria, updated_at`) para usar `boolean` puro 1:1 con PostgreSQL sin `DataError`, hace backfill de `created_at`, normaliza `historial_costos` a formato crudo V3.3, unifica `empresa.rif_cedula` y agrupa metadatos de tasas en `tasas.*.metadata`. Los campos derivados (`brecha_pct`, `costo_usd_bcv`, `variacion_usd_pct`, `variacion_bs_pct`) se calculan al vuelo con `enriquecerHistorialCostos()` en `src/lib/utilidades/formato.js` (verificado con asserts Node.js y navegador: 0 `NaN`, 0 `undefined`).
  - `version(4)`: agrega campos de suscripción (`plan`, `estado_suscripcion`, `fecha_vencimiento` a 30 días, `onboarding_completado`, `max_sucursales`) en `sesion_config.empresa` y `email` en `sesion_config.usuario`.
- **Especificación Backend FastAPI:** creada en `docs/SPEC_BACKEND_FASTAPI.md` con reglas de negocio cerradas (prueba gratis **30 días**, suspensión manual en 1 clic sin borrar datos locales, Google OAuth para `/admin/acceso` y opcional para comercios, endpoints `/api/v1/*`, cron diario 08:00 VET de recordatorios consolidados a `SUPERADMIN_EMAIL` y prompt listo para construir `backend/`).
- **Pantallas Mini-SaaS y aislamiento de seguridad:**
  - Creadas `src/lib/estado/saas.svelte.js`, `/login` (solo comercios, rechaza credenciales de superadmin sin filtrar existencia), `/registro` (30 días gratis, copy corregido a `Respaldo de caja offline`), `/onboarding` (3 pasos + `aplicarOnboardingLocal`), puerta privada `/admin/acceso` (aislada del login público, botón Google Sign-In + respaldo local) y `/admin` (KPIs, filtros, pagos `+30d`, suspender/reactivar, plan/sedes y vista previa de correo de cobros).
  - Corregido el cambio de comercio en un mismo equipo (`sincronizarTenantSesionLocal`) y `step="0.01"` en `% Ganancia sobre costo` en `ModalProducto.svelte`.
  - Verificados todos los flujos end-to-end en navegador (`http://localhost:5173`) con **0 errores de consola**.
- **Estrategia acordada para estáticos offline y despliegue:**
  - Etapa 1 (pruebas gratuitas 30 días en hosting gratuito): agregar **PWA con Service Worker** para resistir F5 y reinicios sin red.
  - Etapa 2 (producción en VPS real): empaquetar el mismo frontend SvelteKit en un ejecutable de Windows (`.exe` con **Tauri v2**) para tener estáticos instalados en disco e impresión térmica directa.
