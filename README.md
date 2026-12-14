# ATRIL v5.0 — Mercado Controlado de Talento Artístico y Cultural (FundaOboeHJK & USB)

Plataforma educativa de mercado musical tutelado desarrollada por el **Equipo 2** (Sistemas de Información I, PS-1115 — Universidad Simón Bolívar) para la **Fundación Venezolana del Oboe (FundaOboeHJK / Fundaoboe)**.

---

## 1. Flujo Operativo del MVP (v5.0 — Rama `feature/auth-y-reserva-modular`)

1. **Bienvenida y Acceso Unificado (`SplashScreen` → `AuthLandingScreen`):**
   - Registro e inicio de sesión unificado para **Estudiante Mayor de Edad**, **Estudiante Menor de Edad con Representante Legal** (cumplimiento estricto **LOPNNA**) y **Profesor / Maestro** (con selección de cátedra oficial).
   - Incluye vista pública **Profesores** y **¿Quiénes Somos?** sin exponer datos privados (correo, teléfono ni cédula), así como aceptación de Términos de Uso y Política de Privacidad de Fundaoboe.
2. **Acreditación y Entrevista Externa por Correo (`PendingVerificationScreen`):**
   - Toda cuenta nueva inicia en estado `pendiente`. El sistema bloquea el acceso al directorio completo y al chat e instruye al postulante a enviar sus recaudos y coordinar su entrevista por correo (`acreditacion@fundaoboe.org.ve`).
3. **Consola Superadmin Fundaoboe (`AdminDashboardScreen`):**
   - Permite filtrar usuarios por estado (`pendiente | verificado | suspendido | todos`), rol (`docente | estudiante`) y búsqueda por nombre/correo/cédula, ejecutando `aprobarUsuario` (`verificado`) o `suspenderUsuario` (`suspendido` con modal de confirmación).
4. **Directorio Certificado, Chat Interno y Reseñas (`StudentTeachersScreen` → `TeacherDetailScreen` → `ChatRoomScreen`):**
   - Los estudiantes verificados exploran las 8 cátedras certificadas en modalidad **100 % online**, abren una sala de chat directa con el docente verificado y publican reseñas y valoraciones post-actividad (US-06, 1 a 5 estrellas y comentario).

---

## 2. Cómo Instalar y Ejecutar las Pruebas (Guía de Reproducibilidad — Laboratorio 6)

> **Requisitos:** Node.js `>= 22.0.0` y `npm`. No requiere credenciales reales ni conexión externa para correr la suite automatizada (utiliza datos 100% sintéticos y motor relacional de pruebas con limpieza automática).

### Paso 1: Clonar e instalar
```bash
git clone -b feature/auth-y-reserva-modular https://github.com/Nadhe15/Atril-.git
cd Atril-
cp .env.example .env
```

### Paso 2: Ejecutar toda la suite (Unitarias + Integración + E2E)
```bash
npm test
```

### Paso 3: Generar el reporte de cobertura (Meta Lab 6: >= 70% en lógica de negocio)
```bash
npm run test:coverage
```

### Paso 4: Comprobar estabilidad E2E (3 ejecuciones consecutivas sin fallos)
```bash
npm run test:e2e:3x
```

### Paso 5: Levantar la aplicación interactiva (Expo Web / Móvil)
```bash
npm install
npm run web
```

---

## 3. Estructura de Pruebas y Pipeline CI/CD

- `tests/atril.test.ts`:
  - **13 Pruebas Unitarias (`CU-001` a `CU-013`)**: Normalización de roles/estados, validación de registro (adulto, menor LOPNNA, docente), homologación y filtrado de las 8 cátedras certificadas, caché administrativa y validaciones de mensajería.
  - **7 Pruebas de Integración (`CI-001` a `CI-007`)**: Persistencia en Auth + `public.usuarios`, login válido/inválido, aprobación/suspensión admin, privacidad de catálogo y persistencia/unicidad de conversaciones y mensajes (`beforeEach`/`afterEach` limpia la BD automáticamente).
  - **2 Pruebas E2E (`E2E-001` y `E2E-002`)**: Los 2 flujos críticos del MVP de punta a punta.
- `tests/observability.test.ts`:
  - **Pruebas de Observabilidad, LOPNNA y DoD Operativa (`CU-014` a `CU-016`, `CI-008` a `CI-010`)**: Logs estructurados JSON con `correlationId` y redacción anti-PII, endpoints `/health`, `/ready` y `/metrics`, prueba de campo con diagnóstico de error HTTP 500, aviso legal LOPNNA y migraciones reversibles.
- `load-tests/k6-baseline.js`: Script de prueba de carga de línea base (50 a 100 usuarios concurrentes vs. RNF-01 `p95 < 500 ms`).
- `.github/workflows/ci-cd.yml`: Pipeline de Integración y Despliegue Continuo (typecheck estricto, pruebas + cobertura `>= 70%`, SAST, auditoría de dependencias, verificación de artefactos DoD, build web y smoke test `/health` + `/ready`).

---

## 4. Definition of Done (DoD), Observabilidad y Operación (Laboratorio 7)

- **Plantilla de Pull Request con Checklist DoD y Declaración de IA (`N0`–`N3`):** [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md)
- **Runbook Operativo v0 (Una Página):** [`RUNBOOK.md`](RUNBOOK.md) — verificación de salud, diagnóstico por `correlationId`, reinicio, rollback, reversión de migraciones y rotación de secretos.
- **Migraciones Versionadas y Reversibles:** [`supabase/migrations/`](supabase/migrations/README.md) (`20261118`, `20261122`, `20261123`, `20261204` y `20261205`, todas con archivo `.down.sql`).
- **Decisiones de Arquitectura (ADRs):** [`docs/adr/ADR-001`](docs/adr/ADR-001-verificacion-externa-fundaoboe-v5.md) y [`docs/adr/ADR-002`](docs/adr/ADR-002-observabilidad-minima-health-ready-logs.md).
- **Servidor de Staging y Endpoints Operativos:**
  ```bash
  npm run build:web
  npm run start:staging
  # Verificar salud y preparación operativa:
  curl http://localhost:8081/health
  curl http://localhost:8081/ready
  curl http://localhost:8081/metrics
  # Escaneo SAST multiplataforma de secretos:
  npm run audit:sast
  ```
- **Despliegue Automático en Netlify (`netlify.toml` + `.nvmrc`):**
  - `netlify.toml` configura `NODE_VERSION=22`, `npm run build:web`, publicación de `dist`, cabeceras de seguridad HTTP (`CSP`, `HSTS`, `X-Frame-Options`, `nosniff`) y fallback SPA. Nota operativa: `netlify/functions` permanece deshabilitado temporalmente (`functions = "netlify/functions-disabled"`); los probes `/health`, `/ready` y `/metrics` operan sobre `server/stagingServer.mjs`.
  - Solo se deben configurar en **Netlify → Environment variables**: `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`.


