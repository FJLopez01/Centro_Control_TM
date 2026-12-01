# Sistema de Control de CGOFP

App de escritorio modular para la CGOFP (Tren Maya): **Colaboradores**, **Vacaciones** y, más adelante, **Incidencias**.
Cada equipo ejecuta la app (ventana nativa con WebView2 + API local) y se conecta al PostgreSQL central de la red.

```
backend/    Python 3.13 · FastAPI · SQLAlchemy · Alembic · Argon2id · pywebview
  scc/core/      núcleo: usuarios, roles y permisos, sesiones, bitácora de accesos, parámetros
  scc/modulos/   colaboradores · vacaciones · incidencias (dependen del núcleo, nunca al revés)
  migrations/    esquemas core, personal, vacaciones, incidencias
frontend/   React · TypeScript · Vite · Tailwind (tokens del Design System) · TanStack Query · RHF + Zod · lucide
scripts/    utilidades de desarrollo
```

> La carpeta `Base de Datos/` contiene datos reales de personal y está excluida del repositorio.

## Primera vez (desarrollo)

1. **Base de datos**: crea el rol `scc_app`, las bases `scc_dev` y `scc_test`, y `backend\.env`.
   `psql` te pedirá la contraseña del usuario `postgres`; el script no la guarda.

   ```powershell
   .\scripts\crear-bd-dev.ps1
   ```

2. **Migraciones**:

   ```powershell
   cd backend; .\.venv\Scripts\alembic upgrade head
   ```

3. **Tu usuario administrador** (pide la contraseña sin mostrarla, mínimo 10 caracteres):

   ```powershell
   cd backend; .\.venv\Scripts\python -m scc.cli crear-usuario --correo tu.correo@trenmaya.gob.mx --nombre "Tu Nombre" --rol administrador
   ```

   Para tus compañeras usa `--rol operadora`. Para restablecer una contraseña o desbloquear: `python -m scc.cli restablecer --correo ...`.

## Ejecutar

- **App de escritorio** (usa el build de `frontend/dist`):

  ```powershell
  cd frontend; npm run build; cd ..\backend; .\.venv\Scripts\python -m scc.escritorio
  ```

- **Desarrollo con recarga en vivo**: API en una terminal y Vite en otra (http://localhost:5173).

  ```powershell
  cd backend; .\.venv\Scripts\uvicorn scc.main:app --reload --port 8000
  ```

  ```powershell
  cd frontend; npm run dev
  ```

## Pruebas

```powershell
cd backend; .\.venv\Scripts\python -m pytest
```

```powershell
cd frontend; npm test
```

## Decisiones de seguridad

- Contraseñas con Argon2id; sesión en cookie `HttpOnly` + `SameSite=Strict`, guardada como hash en `core.sesion`.
- Mensaje genérico ante credenciales incorrectas; bloqueo de 15 min tras 5 intentos (`SCC_MAX_INTENTOS`, `SCC_BLOQUEO_MINUTOS`).
- Permisos por rol × módulo × acción en `core.permiso`; módulos visibles según `core.parametro.modulos_activos`.
- Versión mínima en `core.parametro.version_minima`: una app desactualizada se bloquea y pide actualizar.
- Todos los accesos quedan en `core.evento_acceso` (base del módulo de Auditoría).
- Pendiente para producción: rol de BD con permisos mínimos (no dueño), `pg_hba.conf` limitado a las IP de los equipos,
  SSL en PostgreSQL y credencial en el Administrador de credenciales de Windows en lugar de `.env`.
