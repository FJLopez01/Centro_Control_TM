# Migraciones de la base · Centro de Control de CGOFP

Proyecto de Alembic independiente. Ejecuta los archivos aprobados de [`../sql`](../sql) en orden, cada uno en su propia transacción. Cuando exista el backend, puede usar esta misma carpeta o copiarla.

| Revisión | Archivo | Reversión (`downgrade`) |
|---|---|---|
| `0001` | `01_esquema.sql` | Elimina los 7 esquemas (las extensiones se conservan) |
| `0002` | `02_funciones_y_triggers.sql` | Elimina funciones y triggers |
| `0003` | `03_vistas.sql` | Elimina las vistas |
| `0004` | `04_seed_catalogos.sql` | Vacía los catálogos. **Se niega** si ya hay usuarios o colaboradores |
| `0005` | `06_permisos.sql` | Retira los permisos de `scc_app`, `scc_portal` y `scc_lectura` |

`00_roles.sql` (roles y base) y `05_consultas.sql` (consultas) **no** son migraciones.

## 1. Preparar el servidor (una sola vez, como superusuario)

```powershell
psql -U postgres -v base=scc -f db/sql/00_roles.sql
```

Después asigna contraseñas a los roles con login. No se guardan en el repositorio:

```powershell
psql -U postgres -c "\password scc_migrador"
```

Repite con `scc_app` y `scc_portal`. En `pg_hba.conf` permite solo `hostssl … scram-sha-256` desde los equipos autorizados.

## 2. Instalar Alembic

```powershell
python -m venv .venv
```

```powershell
.venv\Scripts\pip install -r db/migraciones/requirements.txt
```

## 3. Migrar

```powershell
$env:SCC_DATABASE_URL = "postgresql+psycopg://scc_migrador@servidor:5432/scc?sslmode=verify-full"
```

```powershell
$env:PGPASSWORD = "<contraseña de scc_migrador>"
```

```powershell
.venv\Scripts\alembic -c db/migraciones/alembic.ini upgrade head
```

Las migraciones corren con `SET ROLE scc_owner`, así que todo lo que crean pertenece a ese rol y no a la persona que migra. En una base local sin roles, define `$env:SCC_ROL_PROPIETARIO = ""` y omite la revisión `0005` (`upgrade 0004`).

Comandos útiles:

```powershell
.venv\Scripts\alembic -c db/migraciones/alembic.ini current
```

```powershell
.venv\Scripts\alembic -c db/migraciones/alembic.ini history
```

## 4. Cambios futuros

1. Crea una revisión nueva con `alembic -c db/migraciones/alembic.ini revision -m "descripción"`.
2. Escribe el SQL con `ejecutar_sql("""…""")`, o en un archivo nuevo de `db/sql` si es largo.
3. Escribe también su `downgrade`.
4. **No edites** los archivos `01`–`06` después de aplicarlos en el servidor. Una base ya migrada no vuelve a ejecutarlos; los cambios siempre van en una revisión nueva.
5. Las funciones se reemplazan con `CREATE OR REPLACE`. Para quitar un valor de un `CHECK`, primero migra los datos y después cambia la restricción.

## 5. Verificar

En una base **desechable** migrada hasta `0004` o `0005`:

```powershell
psql -d scc_prueba -v ON_ERROR_STOP=1 -f db/pruebas/pruebas_integridad.sql
```

Debe terminar con `TODAS LAS PRUEBAS PASARON` (76 comprobaciones con datos sintéticos).
