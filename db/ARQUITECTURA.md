# Base de datos · Centro de Control de CGOFP

**Especificación técnica (propuesta para revisión).** PostgreSQL 14 o posterior. Probada en PostgreSQL 18 el 2026-12-09.

| Archivo | Contenido |
|---|---|
| [sql/01_esquema.sql](sql/01_esquema.sql) | 7 esquemas, 44 tablas, restricciones, índices y comentarios |
| [sql/02_funciones_y_triggers.sql](sql/02_funciones_y_triggers.sql) | Auditoría, reglas de negocio, días hábiles, saldo, flujo de solicitudes, cruces y API del portal |
| [sql/03_vistas.sql](sql/03_vistas.sql) | Ruta del organigrama, plantilla vigente, comisionados, saldos y cruces pendientes |
| [sql/04_seed_catalogos.sql](sql/04_seed_catalogos.sql) | Catálogos, feriados LFT 2026–2027 y organigrama de la CGOFP (sin datos de personas) |
| [sql/05_consultas.sql](sql/05_consultas.sql) | Las 4 consultas clave |
| [sql/00_roles.sql](sql/00_roles.sql) | Roles por componente y base de datos (superusuario, una sola vez) |
| [sql/06_permisos.sql](sql/06_permisos.sql) | Permisos mínimos por componente |
| [migraciones/](migraciones/README.md) | Proyecto de Alembic: revisiones `0001`–`0005` sobre estos archivos |
| [pruebas/pruebas_integridad.sql](pruebas/pruebas_integridad.sql) | 76 pruebas con datos sintéticos: 45 rechazos esperados y 31 afirmaciones |

Instalación: `00_roles.sql` como superusuario y después `alembic upgrade head` (ver [migraciones/README.md](migraciones/README.md)). Las pruebas van sobre una base desechable.

---

## 1. Convenciones

| Tema | Regla |
|---|---|
| Nombres | `snake_case`, tablas en singular, un esquema por dominio: `core`, `catalogo`, `org`, `personal`, `vacaciones`, `incidencias`, `portal` |
| Llaves primarias | `BIGINT GENERATED ALWAYS AS IDENTITY`; los catálogos usan `SMALLINT`. Lo que viaja al portal se expone por un `public_id UUID`, nunca por el id interno |
| Llaves foráneas | Siempre explícitas. Se usan FK compuestas para reglas cruzadas (ver §4) |
| Estados | Si la lista es cerrada y la usa el código: `TEXT` + `CHECK`. Si la administra el negocio: tabla catálogo. No se usan `ENUM` porque son difíciles de migrar |
| Fechas | `DATE` para fechas de calendario y `TIMESTAMPTZ` para momentos. Los rangos (`DATERANGE`) son columnas generadas, así se evitan traslapes con `EXCLUDE` |
| Auditoría | Toda tabla de negocio lleva `created_at`, `created_by`, `updated_at` y `updated_by`. Los llena `core.tg_auditoria()` a partir de `SET LOCAL app.usuario_id`. Ni el backend ni el usuario pueden falsearlos: en un `UPDATE` se restauran los valores originales de creación |
| Bitácora técnica | `core.bitacora_cambio`: guarda el antes y el después en JSONB, las columnas que cambiaron, el usuario o colaborador del portal y el origen. Solo crece, y nunca guarda hashes de contraseñas |
| Bitácora de negocio | `personal.movimiento` (altas, cambios, comisiones, bajas) y `vacaciones.solicitud_evento` (flujo de firmas). También solo crecen |
| Archivos | El binario no se guarda en la base. `core.archivo` guarda `storage_key`, nombre original, MIME, tamaño (≤ 25 MB) y SHA-256 |

**Terminología de vacaciones.** El brief habla de "Periodo 1/2 semestral". El esquema usa la terminología acordada el 2026-12-08:

- **Semestre 1** es enero–junio y **Semestre 2** es julio–diciembre.
- **Periodo 1–4** son los cuatro bloques de 5 días hábiles: los Periodos 1 y 2 caen en el Semestre 1, y los Periodos 3 y 4 en el Semestre 2.

Así se evita que "Periodo 1" signifique dos cosas distintas.

---

## 2. Diagrama entidad-relación

```mermaid
erDiagram
    unidad ||--o{ coordinacion : agrupa
    coordinacion ||--o{ area : "CGOFP"
    area ||--o{ area : "padre"
    area ||--o{ puesto : contiene
    puesto ||--o{ plaza : "U | A1..An"
    puesto ||--o{ puesto : "jefe_puesto"
    coordinacion ||--o{ colaborador : pertenencia
    colaborador ||--o{ asignacion : historial
    plaza ||--o{ asignacion : ocupa
    plaza ||--o{ asignacion : "jefe A1/A2"
    sede ||--o{ asignacion : ""
    colaborador ||--o{ documento_expediente : expediente
    colaborador ||--o{ comision : "RECIBIDA | ENVIADA"
    coordinacion ||--o{ comision : contraparte
    colaborador ||--o{ movimiento : bitacora
    colaborador ||--o{ periodo : vacaciones
    semestre ||--o{ periodo : ""
    periodo ||--o| periodo : sustituye
    colaborador ||--o{ solicitud_cambio : solicita
    periodo ||--o{ solicitud_cambio : ""
    solicitud_cambio ||--o{ solicitud_evento : historial
    colaborador ||--o{ incidencia : ""
    tipo_incidencia ||--o{ incidencia : ""
    incidencia ||--o{ aviso_cruce : "licencia médica"
    periodo ||--o{ aviso_cruce : ""
    aviso_cruce }o--o| solicitud_cambio : reprograma
    colaborador ||--o| credencial : portal
    colaborador ||--o{ sesion_portal : ""
    archivo ||--o{ incidencia : "PDF"
```

### 2.1 Tablas por esquema

**`core`: infraestructura (9 tablas)**

| Tabla | Propósito | Claves y reglas |
|---|---|---|
| `rol`, `permiso` | Roles del sistema de escritorio (`administrador`, `operadora`) y sus acciones por módulo | PK compuesta en `permiso` |
| `usuario` | Personal que opera el sistema | `correo` único y en minúsculas; hash argon2id (lo calcula el backend); bloqueo por intentos |
| `sesion`, `evento_acceso` | Sesiones de escritorio y accesos | `token_hash` SHA-256 único |
| `parametro` | Parámetros ajustables | — |
| `archivo` | Metadatos de archivos | `storage_key` único; MIME en lista blanca; tamaño ≤ 25 MB; `sha256` |
| `folio_contador` | Consecutivos por serie y año (`SV-2026-0131`, `MOV-2026-0007`) | Seguro ante concurrencia con `UPSERT` |
| `bitacora_cambio` | Auditoría técnica | Solo admite `INSERT` (trigger) |

**`catalogo`: catálogos (10 tablas)**

| Tabla | Contenido |
|---|---|
| `unidad`, `coordinacion` | Las coordinaciones se agrupan por Unidad. Exactamente una tiene `es_cgofp = true` (índice único parcial). Las demás son contraparte de comisiones |
| `sede` | Cancún, Mérida, S.F. Campeche, Palenque, Chetumal |
| `denominacion` | Inspector, Admin, SAB, CGO, Maquinista, con su color del sistema de diseño |
| `nivel_salarial` | K22, M33, N32, N33, O33, P21, P22, P23, P31, P33, 9, 10, 11 |
| `grado` | `ambito` MILITAR (14 grados de la Guardia Nacional, en 4 grupos) o ACADEMICO (C., T.S.U., Lic., Ing., Mtro./Mtra., Dr./Dra.). Guarda la forma masculina y femenina |
| `escalon` | Escalón o generación militar. Es un catálogo abierto: se alimenta desde el alta |
| `tipo_documento` | Acta de Nacimiento, RFC, NSS, Comprobante de Domicilio, INE |
| `motivo_baja`, `tipo_movimiento` | Listas de la bitácora de personal |

**`org`: estructura (3 tablas)**

| Tabla | Propósito | Reglas |
|---|---|---|
| `area` | Árbol Coordinación General → Dirección → Gerencia → Subgerencia | Un trigger valida que cada nivel cuelgue del inmediato superior y herede la coordinación. Solo la raíz no tiene padre. El número de Dirección (1, 2, 3) es único |
| `puesto` | Puestos de cada área | `tipo_plaza` UNICA o MULTIPLAZA. Hay un solo titular por área. `jefe_puesto_id` + `requiere_jefe_plaza` modelan a los maquinistas ligados a A1/A2 |
| `plaza` | Plazas reales | FK compuesta `(puesto_id, tipo_plaza)`: una plaza UNICA solo puede tener el código `U` (máximo una por puesto) y una MULTIPLAZA solo `A1…A99`. Un puesto con plazas A# no puede volverse de titular único |

**`personal`: colaboradores (5 tablas)**

| Tabla | Propósito | Reglas principales |
|---|---|---|
| `colaborador` | Ficha | `numero_empleado` único y solo dígitos. `curp CHAR(18)` y `rfc CHAR(13)` con regex y únicos. La matrícula y el escalón existen solo si es MILITAR. El grado debe ser del ámbito correcto (FK compuesta con columna generada). `puesto_origen_texto` solo si es EXTERNO. PROPIO pertenece a CGOFP y EXTERNO a otra coordinación (trigger). BAJA implica `fecha_baja`. Se exigen 18 años al ingresar. `version` permite bloqueo optimista |
| `asignacion` | Historial de adscripción (plaza, área, sede, nivel, jefe A1/A2) | Dos `EXCLUDE`: una persona no tiene dos adscripciones a la vez y una plaza no la ocupan dos personas a la vez. La plaza debe pertenecer al área. El personal propio siempre ocupa una plaza; el externo puede usar `puesto_libre_texto` |
| `documento_expediente` | Documentos del alta | Estatus PENDIENTE, CARGADO, VALIDADO, RECHAZADO o NO_APLICA. CARGADO o VALIDADO exigen archivo. Solo un documento vigente por tipo |
| `comision` | Comisiones con `sentido` RECIBIDA o ENVIADA | Las RECIBIDAS solo aplican a EXTERNOS desde su propia coordinación, y las ENVIADAS solo a PROPIOS. La contraparte nunca puede ser CGOFP (FK compuesta). No hay comisiones empalmadas. El estatus COMISIONADO se deriva por trigger. Cada sentido tiene su vista, y no se mezclan |
| `movimiento` | Bitácora de negocio | Folio `MOV-AAAA-####`, tipo, fecha efectiva, motivo, JSONB antes/después y ligas a asignaciones o comisión. Solo crece |

**`vacaciones` (9 tablas)**

| Tabla | Propósito | Reglas principales |
|---|---|---|
| `dia_inhabil` + `dia_inhabil_filtro` | Feriados LFT e inhábiles de la empresa | `alcance` TODOS o FILTRADO. Cada renglón del filtro combina sede, Dirección, tipo de personal y denominación (AND dentro del renglón, OR entre renglones). No descuentan días: alargan el periodo |
| `semestre` | Semestres 1 y 2 de cada año | Fechas generadas; estado ABIERTO o CERRADO |
| `derecho_semestral` | Ajustes manuales del derecho | Si no hay renglón, aplica la regla de `vacaciones.derecho()` |
| `periodo` | Periodos programados | Uno solo, o dos seguidos del mismo semestre (1+2 o 3+4; 2+3 nunca), de 5 o 10 días. Las fechas deben caer en el semestre del periodo, iniciar y terminar en día hábil y contener exactamente los días hábiles declarados. Dos `EXCLUDE` impiden traslapes de fechas y de número. El saldo se valida al COMMIT |
| `carga_masiva` + `carga_renglon` | Archivo N.º / Nombre / Periodo 1–4 | Cada renglón guarda las celdas tal como venían, el resultado y los mensajes. Un renglón con ERROR no se puede incluir |
| `solicitud_cambio` | Solicitud de cambio de fechas | Guarda folio `SV-AAAA-####`, periodo, nuevas fechas, días, saldo actual y proyectado, motivo y canal. Flujo PENDIENTE → PENDIENTE_FIRMA → FIRMADA, o RECHAZADA/CANCELADA, con un CHECK de coherencia por estado. Solo una solicitud abierta por periodo. `idempotency_key` evita duplicados desde Apps Script |
| `solicitud_evento` | Historial del flujo | Lo escribe un trigger; solo crece |

**`incidencias` (4 tablas)**

| Tabla | Propósito | Reglas |
|---|---|---|
| `tipo`, `subtipo` | Los 6 tipos (Aviso, Oficio de comisión, Licencia ordinaria, Licencia médica, Amonestación, Acta administrativa) con las etiquetas del formulario aprobado | `usa_rango`, `requiere_dato` (Oficio: lugar; Acta: testigos), `genera_cruce_vacaciones` (solo la Licencia médica) |
| `incidencia` | Registro | El PDF es obligatorio (`archivo_id NOT NULL` + trigger de MIME). Folio único por tipo. Las observaciones tienen al menos 10 caracteres. Los tipos sin rango igualan la fecha de término a la de inicio. El subtipo debe ser del mismo tipo (FK compuesta) |
| `aviso_cruce` | Licencia médica que se empalma con vacaciones | Guarda el rango del cruce y los días hábiles afectados. Estados ENVIADO, LEIDO, REPROGRAMACION_SOLICITADA, REPROGRAMADO o DESCARTADO. Solo un aviso por (licencia, periodo) |

**`portal`: Google Apps Script (4 tablas)**

| Tabla | Propósito |
|---|---|
| `credencial` | Hash bcrypt (costo 12, vía pgcrypto). Contraseña temporal con vencimiento, intentos, bloqueo, fecha de cambio y revocación |
| `sesion` | Hash SHA-256 del token (el token solo lo tiene el cliente). Expiración deslizante de 30 min con un máximo de 8 h. `alcance` CAMBIO_CONTRASENA mientras la contraseña sea temporal |
| `evento_acceso` | Todo intento de acceso y su resultado |
| `cliente_api` | Llaves HMAC de la pasarela (se guarda solo el hash; se rotan cada 90 días) |

---

## 3. Reglas de negocio en la base

### Estructura y plazas

- **Titular único o multiplaza.** La FK compuesta `plaza(puesto_id, tipo_plaza) → puesto(id, tipo_plaza)` y el CHECK de código impiden crear una plaza `A1` en un puesto de titular único o una segunda plaza `U`.
- **Control de Maquinistas.** El puesto `s131_tit` (Subgerente) es MULTIPLAZA con las plazas A1 y A2. El puesto `p_maq` tiene `jefe_puesto_id = s131_tit` y `requiere_jefe_plaza`. Toda asignación a `p_maq` debe indicar `jefe_plaza_id`, y esa plaza debe ser A1 o A2 del Subgerente. Ningún otro puesto acepta jefe de plaza.

### Vacaciones

**Derecho (`vacaciones.derecho`)**

- Corresponden 10 días por semestre si los 6 meses de antigüedad se cumplen a más tardar el último día del semestre. Esto cubre la regla del último mes.
- Los días se pueden usar desde la fecha en que se cumplen los 6 meses.
- Con un año de antigüedad el resultado es 10 + 10.
- Los días no se acumulan: al cerrar el semestre vencen.
- Un ajuste en `derecho_semestral` tiene prioridad sobre la regla.

**Saldo**

- Saldo = derecho − días de los periodos en PROGRAMADO o DISFRUTADO.
- REPROGRAMACION_LICENCIA no descuenta, y SUSTITUIDO y CANCELADO tampoco.
- La validación del saldo es un constraint trigger diferido, para poder sustituir un periodo por otro en la misma transacción.

**Días hábiles**

- `dias_habiles()` y `fecha_fin_por_dias()` descuentan fines de semana, feriados LFT e inhábiles de empresa.
- Los inhábiles filtrados solo cuentan si le aplican al colaborador según su sede o Dirección en esa fecha.
- Los feriados LFT se generan con `vacaciones.feriados_lft(año)`, que calcula los lunes móviles y el 1 de octubre sexenal.

**Reprogramación por licencia médica**

- Al registrar, editar o cancelar una licencia, o al mover un periodo, `incidencias.sincronizar_cruces()` recalcula los cruces del colaborador:
  - Crea el aviso y pone el periodo en REPROGRAMACION_LICENCIA.
  - Descarta los avisos que ya no se empalman.
  - Regresa el periodo a PROGRAMADO si ya no quedan avisos abiertos.

### Solicitudes de cambio (dos niveles)

1. `vacaciones.crear_solicitud()` valida:
   - que el periodo sea del colaborador;
   - que la fecha sea futura y hábil;
   - que no se empalme con otro periodo;
   - que quede dentro del semestre;
   - que el saldo proyectado no sea negativo.

   Después calcula la fecha de término y asigna como Director al titular vigente de la Dirección del colaborador. Si existe un aviso de cruce, este pasa a REPROGRAMACION_SOLICITADA.
2. `resolver_director()`: solo el Director asignado aprueba (el estado pasa a PENDIENTE_FIRMA) o rechaza con motivo de al menos 10 caracteres.
3. `firmar_solicitud()`: solo el titular de la Coordinación General firma. Al firmar, en una sola transacción:
   - el periodo original pasa a SUSTITUIDO;
   - se crea el nuevo periodo con `sustituye_a_id`;
   - el aviso pasa a REPROGRAMADO.

### Baja

- `personal.dar_de_baja()` hace en una sola operación:
  - cierra la adscripción, con lo que la plaza queda libre;
  - concluye las comisiones;
  - cancela las vacaciones futuras;
  - revoca el acceso al portal;
  - registra el movimiento con motivo, fecha efectiva y la foto de antes y después.

---

## 4. Índices

Hay 142 índices en total:

- **Llaves foráneas.** Todas tienen índice.
- **Búsquedas:**
  - `colaborador(estatus)`, `(vinculo, estatus)` y apellidos en minúsculas;
  - `asignacion(area_id)`, `(sede_id)` y vigente (`fecha_fin IS NULL`);
  - `periodo(colaborador_id, anio)`, `(fecha_inicio)`, `(estado)` y GiST sobre `rango`;
  - `incidencia(colaborador_id, fecha_inicio DESC)`, `(tipo_id, fecha_inicio)` y GiST sobre `rango`;
  - `solicitud_cambio(estado)` y bandeja del Director;
  - `bitacora_cambio(esquema, tabla, registro_id)` y `(ocurrido_at)`.
- **Número de empleado, CURP, RFC, NSS y matrícula.** Son UNIQUE, así que ya tienen índice.
- **Índices parciales:** una sola CGOFP, una plaza U por puesto, un titular por área, un documento vigente por tipo y una solicitud abierta por periodo.
- **Restricciones EXCLUDE (GiST + btree_gist):** asignaciones por persona y por plaza, comisiones, y periodos por fechas y por número.

---

## 5. Consultas clave ([sql/05_consultas.sql](sql/05_consultas.sql))

1. **Plantilla vigente a una fecha.** Sale del historial de asignaciones, así que sirve para cualquier fecha pasada. Incluye resumen por Dirección × sede (con subtotales) y plazas vacantes.
2. **Comisionados recibidos vs enviados.** Por coordinación contraparte, cada sentido en su propia columna y con el próximo vencimiento. Incluye la alerta de los que vencen en 30 días.
3. **Saldo vacacional por semestre.** Muestra derecho, fecha desde la que se puede usar, días comprometidos, saldo, días por reprogramar y el detalle de los periodos.
4. **Cruce licencia médica × vacaciones.** Detección directa (no depende de los avisos ya generados), con los días hábiles afectados y el estado del aviso y de la solicitud.

Se ejecutan con parámetros:

```powershell
psql -d scc -v fecha=2027-01-05 -v anio=2027 -v semestre=1 -f db/sql/05_consultas.sql
```

---

## 6. Recomendaciones

### 6.1 Migraciones (Alembic)

Implementadas en [migraciones/](migraciones/README.md). Se probó el ciclo completo en PostgreSQL 18: `upgrade head`, `downgrade base` y otra vez `upgrade head`, con las 76 pruebas aprobadas al final.

- Usa SQL explícito. Cada revisión ejecuta uno de los archivos de `sql/`, porque los triggers, `EXCLUDE`, columnas generadas y funciones no se autogeneran bien desde los modelos.
- Hay una revisión por bloque: `0001` esquema, `0002` funciones, `0003` vistas, `0004` seed y `0005` permisos. Cada una tiene su `downgrade`. La de `0004` se niega si ya hay usuarios o colaboradores.
- Los roles y la base los crea `00_roles.sql` como superusuario, fuera de Alembic. Las migraciones corren como `scc_migrador` con `SET ROLE scc_owner`, así todo pertenece a `scc_owner`.
- Cada cambio posterior es una revisión nueva. Los archivos `01`–`06` no se editan después de aplicarse en el servidor.
- Cuando exista el backend, los modelos SQLAlchemy se declaran *sobre* este esquema:
  - las columnas generadas se marcan `Computed(...)`;
  - `created_*`/`updated_*` se tratan como `server_default` de solo lectura.
- Es una línea base nueva: la base anterior del repositorio (migraciones `0001_nucleo` y `0002_personal`) se retiró al reiniciar el proyecto.

### 6.2 Seeds

- `04_seed_catalogos.sql` se ejecuta una sola vez, dentro de una transacción. En producción va como migración de datos.
- **Organigrama:**
  - Viene del prototipo aprobado: 3 Direcciones, 7 Gerencias, 12 Subgerencias y 46 puestos.
  - Los nombres de los puestos titulares ("Director(a) de…", "Gerente de…", "Subgerente de…") se generaron a partir del nombre del área. Hay que confirmarlos con la estructura oficial.
- **Lo que no se siembra a propósito, porque requiere la fuente oficial:**
  - las otras 14 coordinaciones y sus Unidades;
  - el número de plazas A# de cada puesto multiplaza (solo se crean A1 y A2 del Subgerente de Maquinistas, que pide el requerimiento);
  - los escalones;
  - los inhábiles de la empresa de cada año.
- **Feriados LFT:** sembrar cada diciembre el año siguiente con `vacaciones.feriados_lft(año)`, abrir el semestre nuevo y cerrar el anterior.
- El padrón real se importa con el importador del backend, que valida renglón por renglón. Los datos de personas nunca van en un archivo de seed.

### 6.3 Conexión segura del backend (FastAPI de escritorio)

- **Credenciales y red.** El backend se conecta como `scc_app` con `sslmode=verify-full`, y la contraseña vive en `.env` o en el almacén de credenciales de Windows, nunca en el repositorio. En `pg_hba.conf` se permite solo `hostssl … scram-sha-256` desde los equipos de la LAN de CGOFP.
- **Contexto por transacción.** En cada transacción se fija el contexto que usan la auditoría y la bitácora:

  ```python
  @event.listens_for(SessionLocal, "after_begin")
  def _contexto(session, transaction, connection):
      usuario = contexto_usuario.get()          # contextvar llenado por la dependencia de auth
      connection.exec_driver_sql("SELECT set_config('app.usuario_id', %s, true), set_config('app.origen', 'SISTEMA', true)",
                                 (str(usuario.id) if usuario else "",))
  ```

- **Permisos de `scc_app`.** No tiene `DELETE` sobre tablas de negocio: las bajas son lógicas. No ve los hashes del portal. Emite contraseñas temporales solo mediante `portal.emitir_contrasena_temporal()`, que devuelve el valor una sola vez para entregarlo al colaborador.

### 6.4 Conexión segura de Google Apps Script

**Recomendación: no exponer PostgreSQL a Internet.** `Jdbc` de Apps Script obliga a abrir el puerto 5432 a los rangos de IP de Google, que son amplios y cambian.

```
Apps Script ──HTTPS + HMAC──▶ Pasarela (FastAPI mínima, detrás de proxy TLS o túnel) ──TLS──▶ PostgreSQL (rol scc_portal)
```

**La pasarela**

- Expone solo los endpoints del portal y, por cada uno, llama una función `portal.*`.
- Se conecta como `scc_portal`. Ese rol no ve ninguna tabla: solo tiene `EXECUTE` sobre 9 funciones `SECURITY DEFINER`. Aunque la pasarela se vea comprometida, no hay forma de leer la base fuera de esas funciones.

**Firma de cada petición**

- Cada petición lleva los encabezados `X-Clave` (el `clave_id`), `X-Fecha` y `X-Firma`, donde `X-Firma = HMAC-SHA256(secreto, método + ruta + fecha + cuerpo)`.
- La pasarela rechaza:
  - relojes desfasados más de 5 minutos;
  - firmas repetidas (nonce en caché);
  - llaves vencidas.
- El secreto vive en *Script Properties*, nunca en el código del script.

**Sesión del colaborador**

- `portal.autenticar(numero_empleado, contraseña)` devuelve un token aleatorio de 256 bits. En la base solo se guarda su SHA-256.
- Apps Script lo guarda en `CacheService.getUserCache()` (no en la URL ni en propiedades compartidas) y lo envía en cada llamada.
- La sesión dura 30 minutos con renovación deslizante y un máximo de 8 horas.

**Contraseñas**

- La temporal la emite RH desde el sistema de escritorio, vence en 72 horas y obliga a cambiarla en el primer acceso. Mientras tanto, la sesión solo permite `cambiar_contrasena`.
- Reglas de la nueva contraseña: al menos 10 caracteres, letras y números, y no puede contener el número de empleado.
- 5 intentos fallidos bloquean el acceso 15 minutos.
- Con un número inexistente o una contraseña equivocada, la respuesta es la misma y cuesta el mismo cómputo bcrypt, así que no revela si el número existe. Los casos de cuenta bloqueada y temporal vencida sí tienen mensaje propio, para que el colaborador sepa qué hacer.

**Rotación y bajas**

- Las llaves HMAC se rotan cada 90 días (dos llaves pueden convivir durante la rotación).
- Una baja revoca automáticamente la credencial y las sesiones.

**Por qué bcrypt y no argon2 en el portal:** la verificación vive dentro de la base (pgcrypto ofrece bcrypt, no argon2). Así la regla de bloqueo y la sesión son atómicas y funcionan igual sea cual sea el cliente. El personal del sistema de escritorio sigue con argon2id en el backend.

**Alternativa si no se puede publicar la pasarela:** cola de sincronización. Apps Script escribe las solicitudes en una Hoja protegida, y el backend las lee periódicamente con una cuenta de servicio y las inserta con `crear_solicitud(…, p_idempotency_key)`. Se pierde la respuesta inmediata (saldo y folio en línea), por eso es la segunda opción.

### 6.5 Operación

- **Respaldos:**
  - `pg_dump -Fc` diario con 30 días de retención;
  - archivado WAL si se necesita recuperar a un punto en el tiempo;
  - prueba de restauración mensual.
  - El almacenamiento de archivos (PDF) se respalda junto con la base, y el `sha256` permite verificar su integridad.
- **Mantenimiento:**
  - `portal.purgar_sesiones()` cada noche;
  - al cerrar un semestre, `UPDATE vacaciones.semestre SET estado = 'CERRADO', cerrado_at = now()` y pasar a DISFRUTADO los periodos ya transcurridos.
- **Límites de tiempo:** `statement_timeout` de 30 s para `scc_app` y de 10 s para `scc_portal`.

---

## 7. Pendientes de confirmar

1. Nombres oficiales de los puestos titulares, catálogo completo de coordinaciones y número de plazas por puesto multiplaza.
2. Lista oficial de motivos de baja (la sembrada es inicial).
3. ¿Quién firma cuando el titular de la Coordinación está ausente? Hoy solo firma el titular vigente; podría agregarse una tabla de suplencias.
4. ¿Los periodos de una carga masiva entran como PROGRAMADO directamente o requieren aprobación? Hoy entran como PROGRAMADO.
