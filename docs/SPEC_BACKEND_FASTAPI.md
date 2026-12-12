# Especificacion Tecnica del Backend -- Mini-SaaS POS Multisede (FastAPI + PostgreSQL)

- **Version del contrato:** V3.4 (Mini-SaaS / Opcion B)
- **Esquema de base de datos:** [arquitectura_db.dbml](./arquitectura_db.dbml) (8 tablas PostgreSQL + 3 Object Stores IndexedDB en el frontend SvelteKit).
- **Objetivo:** servir como contrato unico para construir el backend FastAPI que soporte multiples comercios (tenants), registro con prueba gratis, asistente de configuracion inicial (onboarding), panel **Superadmin** para control de pagos/acceso, recordatorios diarios al correo del administrador y sincronizacion offline-first con el frontend POS ya construido.

---

## 1. Reglas de Negocio Definidas

1. **Registro de nuevos comercios (auto-alta con prueba gratis):**
   - Cualquier negocio puede registrarse en `/registro` con nombre del dueno, correo, contrasena y nombre inicial del comercio.
   - Al registrarse entra en estado `estado_suscripcion = 'trial'`, `plan = 'trial'`, `activa = true`, `max_sucursales = 2`, `onboarding_completado = false` y `fecha_vencimiento = hoy + TRIAL_DIAS_DEFAULT` (por defecto **30 dias**, configurable en `.env`, pensado para pruebas gratuitas iniciales antes de pasar al VPS definitivo).
   - El sistema envia un correo inmediato a `SUPERADMIN_EMAIL` avisando que se registro un comercio nuevo.
2. **Asistente de configuracion inicial (`/onboarding`):**
   - Mientras `onboarding_completado == false`, el dueno (`rol = 'admin'`) debe completar la configuracion basica antes de operar la caja:
     - Datos del comercio: `nombre`, `rif_cedula`, `email_reportes`.
     - Marca blanca: `color_primario` (WCAG AA) y `logo_url` (subida WebP opcional).
     - Sedes habilitadas (entre 1 y `max_sucursales`, ej. `Sede Centro`, `Sede Norte`).
     - PIN de turno del administrador (`pin_turno_hash`) y opcionalmente primeros cajeros con su sede fija y PIN.
   - Al completarse, `onboarding_completado` pasa a `true` y el frontend hidrata IndexedDB y entra a Caja (`/`).
3. **Control de cobros y suspension manual por Superadmin (`/admin`):**
   - El **Superadmin** (`rol = 'superadmin'`, `empresa_id IS NULL`) tiene acceso global a todas las empresas.
   - El vencimiento **no corta la caja automaticamente** mientras el cliente atiende; en su lugar, el scheduler diario envia un correo resumen al Superadmin (3 dias antes, el dia del corte y en mora) y marca el estado como `por_vencer` o `vencida`.
   - Desde `/admin`, el Superadmin puede con 1 clic:
     - **Suspender acceso (`activa = false`, `estado_suscripcion = 'suspendida'`)**: bloquea login y sincronizacion con `HTTP 403` (`code: "SUSCRIPCION_SUSPENDIDA"`), **sin borrar** ningun dato ni las ventas pendientes locales del cliente.
     - **Registrar pago / Renovar**: crea registro en `pagos_suscripcion`, suma `dias_agregados` (por defecto 30) a `fecha_vencimiento` (tomando `max(hoy, fecha_vencimiento)`), restaura `activa = true` y `estado_suscripcion = 'activa'`.
     - **Ajustar limites**: cambiar `plan`, `precio_mensual_usd`, `max_sucursales` y `notas_admin`.
4. **Regla de facturacion Venezuela (VE):**
   - En endpoints orientados a recibos o etiquetas de mostrador nunca exponer `USDT` ni `USD` al cliente final; usar **`REF`** y **`Bs`**. (En columnas internas de BD y reportes de administrador se conservan `total_usd`, `costo_usd`, etc. segun el DBML.)
5. **Seguridad por rol y multi-tenant estricto:**
   - `empresa_id` se extrae **siempre** del JWT verificado, nunca del body enviado por el cliente (salvo rutas `/superadmin/*`).
   - Para `rol = 'cajero'`: el backend **nunca** devuelve `costo_usd`, `costo_bs`, `costo_moneda`, `tasa_compra_tipo`, `tasa_compra_valor`, `margen_objetivo_pct`, `historial_costos`, `costo_total_usd` ni `costo_unit_usd_snapshot`; ademas solo puede leer/anular ventas y reponer stock de su `sucursal_id` asignada.
   - `password_hash` jamas se serializa en ninguna respuesta HTTP.

---

## 2. Stack Tecnico y Estructura del Proyecto (`backend/`)

- **Runtime:** Python 3.12+
- **Framework:** FastAPI + Uvicorn (produccion con Gunicorn + Uvicorn workers detras de Nginx).
- **Base de datos:** PostgreSQL 16 + SQLAlchemy 2.0 (`async`) + `asyncpg` + Alembic (migraciones).
- **Validacion:** Pydantic v2 + `pydantic-settings`.
- **Seguridad:** `pwdlib[argon2]` para `password_hash`, `PyJWT` para Access Token (60 min) + Refresh Token (30 dias) con `sesion_activa_id`, `hashlib.sha256` compatible con el formato `sal:hash` de `pin_turno_hash` del POS.
- **Scheduler y Correos:** `APScheduler` (o cron del sistema llamando a un CLI interno) + `httpx` para Resend API o `aiosmtplib` para SMTP.
- **Tasas externas e imagenes:** `httpx` + `beautifulsoup4` (scraping BCV + Binance P2P con cache de 15 min) y `Pillow` (redimensionado/compresion WebP <= 150 KB para logos y fotos de productos).

```text
backend/
  alembic/
    versions/
  app/
    main.py                 # App FastAPI, CORS, lifespan (scheduler)
    config.py               # Settings desde .env (Pydantic)
    database.py             # Engine async, SessionLocal, Base
    models/                 # 8 modelos SQLAlchemy 2.0 (1:1 con arquitectura_db.dbml)
      empresa.py            # empresas + pagos_suscripcion
      usuario.py            # sucursales + usuarios
      tasa.py               # tasas_cambio
      producto.py           # productos + inventario_sucursal
      venta.py              # ventas
    schemas/                # DTOs Pydantic v2 (separando vista admin vs cajero)
    core/
      security.py           # Argon2, JWT, dependencias get_current_user / require_admin / require_superadmin
      tenant.py             # Validacion de empresa activa, suscripcion y onboarding
      sanitizador.py        # Filtrado estricto de costos/historial para cajeros
    services/
      auth_service.py       # Registro trial, login, refresh, validacion de PIN
      onboarding_service.py # Configuracion inicial atomica en 1 transaccion
      sync_service.py       # Bootstrap, delta sync y recepcion idempotente de ventas
      tasas_service.py      # BCV (DolarAPI/scraping) + Ref. (Binance P2P) + cache 15m
      email_service.py      # Plantillas HTML/texto (alta comercio, recordatorios, CSV)
      billing_job.py        # Cron diario 08:00 America/Caracas (alertas de vencimiento)
      reportes_service.py   # Generacion CSV mensual + envio programado
    routers/
      auth.py               # /api/v1/auth/*
      onboarding.py         # /api/v1/onboarding/*
      superadmin.py         # /api/v1/superadmin/*
      sync.py               # /api/v1/sync/*
      productos.py          # /api/v1/productos/*
      tasas.py              # /api/v1/tasas/*
      usuarios.py           # /api/v1/usuarios/* (gestion de cajeros y PINs por el admin)
      reportes.py           # /api/v1/reportes/*
  scripts/
    seed_superadmin.py      # Crea o actualiza el superadmin inicial desde .env
  tests/                    # pytest + httpx.AsyncClient + PostgreSQL de pruebas
  Dockerfile
  docker-compose.yml
  .env.example
```

---

## 3. Contrato de Endpoints REST (`/api/v1`)

### 3.1 Autenticacion y Registro (`/api/v1/auth`)
| Metodo | Ruta | Acceso | Proposito y respuesta clave |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/registro` | Publico | Crea `empresa` (`trial`, `fecha_vencimiento = hoy + TRIAL_DIAS_DEFAULT`, `onboarding_completado = false`) + usuario `admin`. Notifica a `SUPERADMIN_EMAIL`. Retorna `{ access_token, refresh_token, usuario, empresa }`. |
| `POST` | `/auth/login` | Publico (solo comercios) | Valida `email` (o `username`) + `password` para `rol != 'superadmin'`, rota `sesion_activa_id`, registra `dispositivo_id`. Si `empresa.activa == false` o `estado_suscripcion == 'suspendida'`, responde `403 SUSCRIPCION_SUSPENDIDA`. |
| `POST` | `/auth/google` | Publico (opcional comercios) | Valida `id_token` con `google-auth` (`verify_oauth2_token` + `email_verified == True`). Si el comercio existe, inicia sesion; si no existe, crea trial de 30 dias y redirige a `/onboarding`. Rechaza `rol == 'superadmin'`. |
| `POST` | `/admin/auth/google` | Privado (`/admin/acceso`) | Puerta exclusiva de Superadmin (sin enlace en `/login`). Valida `id_token` de Google + coincidencia exacta `email == SUPERADMIN_EMAIL` + `rol == 'superadmin'`. Cualquier otra cuenta recibe `403`. |
| `POST` | `/auth/refresh` | Refresh JWT | Valida `sesion_activa_id` vigente y emite nuevo `access_token`. Si otro equipo inicio sesion, responde `401 SESION_REEMPLAZADA`. |
| `POST` | `/auth/logout` | Autenticado | Limpia `sesion_activa_id` en el servidor. |
| `GET` | `/auth/me` | Autenticado | Devuelve estado actual de usuario, empresa, suscripcion y `onboarding_completado`. |

### 3.2 Asistente de Configuracion Inicial (`/api/v1/onboarding`)
| Metodo | Ruta | Acceso | Proposito |
| :--- | :--- | :--- | :--- |
| `POST` | `/onboarding/completar` | `admin` | Transaccion atomica: actualiza `empresa` (`nombre`, `rif_cedula`, `email_reportes`, `color_primario`, `logo_url`), crea/actualiza entre `1` y `max_sucursales` sedes en `sucursales`, guarda `pin_turno_hash` del admin, crea cajeros iniciales opcionales y marca `onboarding_completado = true`. |
| `POST` | `/onboarding/logo` | `admin` | Recibe imagen (`multipart/form-data`), la comprime a WebP (<= 240 px, <= 150 KB), guarda en disco/storage y devuelve `{ logo_url }`. |

### 3.3 Panel Superadmin -- Control de Comercios y Pagos (`/api/v1/superadmin`)
*Requiere `rol == 'superadmin'`.*
| Metodo | Ruta | Proposito |
| :--- | :--- | :--- |
| `GET` | `/superadmin/resumen` | KPIs globales: total comercios, activos, en trial, por vencer (<= 3 dias), vencidos, suspendidos e ingreso mensual estimado (`sum(precio_mensual_usd)`). |
| `GET` | `/superadmin/empresas` | Lista paginada con filtros `estado_suscripcion`, `activa`, `buscar` (nombre o RIF) y orden por `fecha_vencimiento ASC`. |
| `GET` | `/superadmin/empresas/{empresa_id}` | Detalle del comercio: datos, conteo de sedes/usuarios/ventas del mes y lista de `pagos_suscripcion`. |
| `PATCH` | `/superadmin/empresas/{empresa_id}` | Modifica `activa` (suspender/reactivar con 1 clic), `estado_suscripcion`, `plan`, `precio_mensual_usd`, `max_sucursales`, `fecha_vencimiento` o `notas_admin`. |
| `POST` | `/superadmin/empresas/{empresa_id}/pagos` | Registra un pago en `pagos_suscripcion`, extiende `fecha_vencimiento` (`+dias_agregados`, default 30), activa el comercio (`activa = true`, `estado_suscripcion = 'activa'`) y envia recibo opcional al comercio. |
| `POST` | `/superadmin/recordatorios/ejecutar` | Dispara manualmente el job de alertas de vencimiento hacia `SUPERADMIN_EMAIL` (util para pruebas). |

### 3.4 Motor de Sincronizacion Offline-First (`/api/v1/sync`)
*Requiere usuario de comercio (`admin` o `cajero`) con empresa activa.*
| Metodo | Ruta | Proposito |
| :--- | :--- | :--- |
| `GET` | `/sync/bootstrap` | Entrega el paquete completo para inicializar/hidratar los 3 Object Stores de IndexedDB: `{ sesion_config, catalogo_local, cola_ventas_30d }` ya sanitizado segun `rol`. |
| `GET` | `/sync/delta?desde=ISO8601` | Devuelve solo productos modificados (`updated_at > desde`), inventario actualizado, tasas vigentes y cambios de empresa/usuarios. |
| `POST` | `/sync/ventas` | Recibe `{ ventas: [...] }` desde `cola_ventas` (`estado_sync = 'pendiente'`). Procesa cada UUID de forma **idempotente**: si el UUID no existe, inserta y descuenta `inventario_sucursal` con `SELECT ... FOR UPDATE`; si el UUID ya existe y llega con `estado = 'anulada'` mientras en BD esta `completada`, aplica la anulacion y devuelve el stock. Retorna `{ aceptadas: [uuid], duplicadas: [uuid], errores: [{ id, motivo }] }`. |

### 3.5 Operacion Diaria del Comercio (`/api/v1/*`)
| Metodo | Ruta | Acceso | Proposito |
| :--- | :--- | :--- | :--- |
| `GET` | `/tasas` | Autenticado | Devuelve tasa oficial BCV + tasa Ref. (Binance P2P) con cache de 15 min (`?forzar=1` fuerza consulta). |
| `PUT` | `/tasas` | `admin` | Guarda tasas manuales o automaticas en `tasas_cambio` (desactiva la anterior e inserta nueva fila trazable). |
| `GET/POST/PUT` | `/productos` y `/productos/{id}` | `admin` (lectura todos) | CRUD de catalogo V3.3 (soporta `referencia_tasa`, costos USD/Bs, tasa congelada, `margen_objetivo_pct` y append a `historial_costos` max 30). |
| `POST` | `/productos/{id}/reponer` | `admin` / `cajero` (su sede) | Suma stock en `inventario_sucursal` y, si es `admin` con factura, registra entrada cruda en `historial_costos`. |
| `POST` | `/productos/{id}/imagen` | `admin` | Sube y optimiza foto WebP (<= 480 px, <= 150 KB). |
| `GET/POST/PATCH` | `/usuarios` | `admin` | Permite al dueno crear/desactivar cajeros, asignar `sucursal_id` y cambiar PINs de turno (`pin_turno_hash`). |
| `PATCH` | `/empresa/configuracion` | `admin` | Actualiza marca blanca (`color_primario`, `logo_url`), `email_reportes` y nombres de sedes (respetando `max_sucursales`). |
| `GET` | `/reportes/mensual?mes=YYYY-MM` | `admin` / `cajero` | Descarga CSV mensual (sin columnas de costo para cajeros). |

---

## 4. Recordatorios de Mensualidad al Correo del Superadmin (Job Diario)

- **Horario:** todos los dias a las `08:00` (`TIMEZONE=America/Caracas`).
- **Logica exacta:**
  1. Consultar todas las empresas con `activa = true` y `estado_suscripcion <> 'suspendida'`.
  2. Clasificar respecto a `hoy = date.today()` (en `America/Caracas`):
     - **Por vencer (faltan 1 a 3 dias):** `0 < (fecha_vencimiento - hoy).days <= 3` -> actualizar `estado_suscripcion = 'por_vencer'`.
     - **Vencen hoy:** `fecha_vencimiento == hoy` -> mantener/marcar `por_vencer`.
     - **Vencidas (en mora):** `fecha_vencimiento < hoy` -> actualizar `estado_suscripcion = 'vencida'` (sin poner `activa = false`; la suspension queda a decision del Superadmin en `/admin`).
  3. Filtrar las empresas que requieran aviso hoy (ej. faltan 3 dias, vence hoy, o en mora cada `MORA_RECORDATORIO_CADA_DIAS=2` dias, validando `ultimo_recordatorio_enviado_en::date < hoy`).
  4. Si hay al menos 1 tienda en esos grupos, enviar **un solo correo consolidado** a `SUPERADMIN_EMAIL` con:
     - Asunto: `[POS SaaS] Cobros del dia: X vencidas, Y vencen hoy, Z por vencer`
     - Tabla clara por bloque: Nombre del comercio, RIF, Plan, Monto mensual USD, Fecha de vencimiento, Dias restantes/mora y enlace directo al panel `{FRONTEND_URL}/admin`.
  5. Actualizar `ultimo_recordatorio_enviado_en = now()` en las empresas incluidas.

---

## 5. Variables de Entorno (`.env.example`)

```env
APP_ENV=development
TIMEZONE=America/Caracas
FRONTEND_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173

DATABASE_URL=postgresql+asyncpg://pos_user:pos_pass@localhost:5432/pos_saas

JWT_SECRET=cambiar_por_secreto_largo_64_caracteres
JWT_ACCESS_MINUTOS=60
JWT_REFRESH_DIAS=30

TRIAL_DIAS_DEFAULT=30
RECORDATORIO_DIAS_ANTES=3
MORA_RECORDATORIO_CADA_DIAS=2

SUPERADMIN_EMAIL=tu-correo@ejemplo.com
SUPERADMIN_NOMBRE=Dilan
SUPERADMIN_PASSWORD=cambiar_password_inicial
GOOGLE_CLIENT_ID=xxxxxxxxxxxx.apps.googleusercontent.com

# Proveedor de correo (elegir resend o smtp)
MAIL_PROVIDER=resend
RESEND_API_KEY=re_xxxxxxxxx
MAIL_FROM=alertas@tudominio.com
# Alternativa SMTP:
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=587
# SMTP_USER=
# SMTP_PASSWORD=
```

---

## 6. Comando / Prompt Listo para Crear el Backend FastAPI (Fase 4)

Copia y envia este bloque cuando vayas a construir el repositorio o carpeta `backend/`:

> Construye el backend del proyecto **POS Multisede Mini-SaaS** en Python 3.12 + FastAPI + PostgreSQL 16 + SQLAlchemy 2.0 async + Alembic siguiendo estrictamente:
> 1. El esquema de 8 tablas PostgreSQL de `docs/arquitectura_db.dbml` (V3.4).
> 2. Todos los endpoints, reglas de negocio, seguridad multi-tenant, sanitizacion por rol (`admin` vs `cajero`), flujo `registro -> trial (30 dias) -> onboarding -> POS`, panel `/superadmin` con pagos/suspension manual y job diario de recordatorios al correo `SUPERADMIN_EMAIL` descritos en `docs/SPEC_BACKEND_FASTAPI.md`.
> 3. Entrega paso a paso: (a) estructura + modelos + migracion inicial Alembic + `seed_superadmin.py`, (b) autenticacion JWT + registro + onboarding, (c) panel superadmin + `pagos_suscripcion` + job de correos con pruebas unitarias, (d) motor `/sync/bootstrap`, `/sync/delta` y `/sync/ventas` idempotente + `/tasas` + `/productos` + `/reportes`, con suite `pytest` verificando aislamiento multi-tenant, ocultamiento de costos para cajeros e idempotencia de ventas.
