-- =============================================================================
-- Centro de Control de CGOFP · Esquema de base de datos (PostgreSQL ≥ 14)
-- 01_esquema.sql — esquemas, tablas, restricciones, índices y comentarios
--
-- Instalación: 00_roles (superusuario) y después Alembic (db/migraciones), que aplica
--              01_esquema → 02_funciones_y_triggers → 03_vistas → 04_seed_catalogos → 06_permisos
-- Convenciones:
--   · snake_case; tablas en singular; un esquema por dominio.
--   · PK: BIGINT GENERATED ALWAYS AS IDENTITY (catálogos: SMALLINT).
--     UUID solo como identificador público (public_id) en lo que viaja al portal.
--   · Estados de dominio cerrados: TEXT + CHECK (fácil de migrar).
--     Listas que el negocio administra: tablas catálogo.
--   · Auditoría en cada tabla de negocio: created_at, created_by, updated_at,
--     updated_by (los llenan los triggers de 02 a partir de SET LOCAL app.usuario_id).
--   · Fechas de calendario: DATE. Momentos: TIMESTAMPTZ.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;   -- EXCLUDE con igualdad + rangos
CREATE EXTENSION IF NOT EXISTS pgcrypto;     -- gen_random_uuid(), crypt()/gen_salt() del portal

CREATE SCHEMA IF NOT EXISTS core;        -- usuarios del sistema, archivos, bitácora técnica, folios
CREATE SCHEMA IF NOT EXISTS catalogo;    -- catálogos institucionales
CREATE SCHEMA IF NOT EXISTS org;         -- estructura orgánica, puestos y plazas
CREATE SCHEMA IF NOT EXISTS personal;    -- colaboradores, adscripción, expediente, comisiones, movimientos
CREATE SCHEMA IF NOT EXISTS vacaciones;  -- calendario, derechos, periodos, cargas y solicitudes
CREATE SCHEMA IF NOT EXISTS incidencias; -- incidencias con PDF y avisos de cruce
CREATE SCHEMA IF NOT EXISTS portal;      -- acceso de colaboradores desde Google Apps Script

-- =============================================================================
-- CORE
-- =============================================================================

CREATE TABLE core.rol (
    id          SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave       VARCHAR(40)  NOT NULL UNIQUE,
    nombre      VARCHAR(80)  NOT NULL
);
COMMENT ON TABLE core.rol IS 'Roles de los usuarios del sistema de escritorio (administrador, operadora…).';

CREATE TABLE core.permiso (
    rol_id  SMALLINT    NOT NULL REFERENCES core.rol (id) ON DELETE CASCADE,
    modulo  VARCHAR(40) NOT NULL,
    accion  VARCHAR(40) NOT NULL CHECK (accion IN ('ver', 'capturar', 'autorizar', 'exportar')),
    PRIMARY KEY (rol_id, modulo, accion)
);

CREATE TABLE core.usuario (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    correo             VARCHAR(254) NOT NULL UNIQUE CHECK (correo = lower(correo)),
    nombre             VARCHAR(160) NOT NULL,
    hash_contrasena    VARCHAR(255) NOT NULL,           -- argon2id, lo calcula el backend
    rol_id             SMALLINT     NOT NULL REFERENCES core.rol (id),
    colaborador_id     BIGINT,                          -- FK diferida más abajo (personal.colaborador)
    activo             BOOLEAN      NOT NULL DEFAULT true,
    intentos_fallidos  SMALLINT     NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
    bloqueado_hasta    TIMESTAMPTZ,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
COMMENT ON TABLE core.usuario IS 'Usuarios del sistema de escritorio. El login conserva argon2 + sesiones (decisión 2026-12-02). No hay un rol de PostgreSQL por persona.';
COMMENT ON COLUMN core.usuario.colaborador_id IS 'Opcional: liga al usuario con su ficha de colaborador (p. ej. un Director que autoriza).';

CREATE TABLE core.sesion (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token_hash        CHAR(64)    NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    usuario_id        BIGINT      NOT NULL REFERENCES core.usuario (id) ON DELETE CASCADE,
    recordar          BOOLEAN     NOT NULL DEFAULT false,
    creada_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    ultima_actividad  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expira_at         TIMESTAMPTZ NOT NULL,
    revocada_at       TIMESTAMPTZ,
    equipo            VARCHAR(120),
    CHECK (expira_at > creada_at)
);
CREATE INDEX ix_sesion_usuario ON core.sesion (usuario_id);

CREATE TABLE core.evento_acceso (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo         VARCHAR(40)  NOT NULL,                -- login_ok, login_fallido, bloqueo, logout…
    correo       VARCHAR(254) NOT NULL,
    usuario_id   BIGINT       REFERENCES core.usuario (id) ON DELETE SET NULL,
    equipo       VARCHAR(120),
    ocurrido_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_evento_acceso_fecha ON core.evento_acceso (ocurrido_at);

CREATE TABLE core.parametro (
    clave  VARCHAR(60) PRIMARY KEY,
    valor  TEXT        NOT NULL,
    descripcion TEXT
);

-- Metadatos de todo archivo guardado (PDF de incidencias, documentos del expediente,
-- oficios, cargas masivas). El binario vive fuera de la base (disco del servidor u
-- objeto); aquí solo la ruta lógica y la huella SHA-256 para verificar integridad.
CREATE TABLE core.archivo (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    storage_key      TEXT        NOT NULL UNIQUE,          -- p. ej. incidencias/2026/12/<uuid>.pdf
    nombre_original  VARCHAR(255) NOT NULL,
    mime_type        VARCHAR(100) NOT NULL CHECK (mime_type IN (
                         'application/pdf', 'image/jpeg', 'image/png',
                         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                         'text/csv')),
    tamano_bytes     BIGINT      NOT NULL CHECK (tamano_bytes > 0 AND tamano_bytes <= 26214400), -- ≤ 25 MB
    sha256           CHAR(64)    NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    paginas          SMALLINT    CHECK (paginas > 0),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by       BIGINT      REFERENCES core.usuario (id)
);
CREATE INDEX ix_archivo_sha256 ON core.archivo (sha256);
COMMENT ON TABLE core.archivo IS 'Metadatos de archivos. El contenido no se guarda en la base: storage_key apunta al almacenamiento.';

-- Contadores de folios por serie y año (SV-2026-0131, MOV-2026-0007…).
CREATE TABLE core.folio_contador (
    serie   VARCHAR(10) NOT NULL,
    anio    SMALLINT    NOT NULL CHECK (anio BETWEEN 2020 AND 2100),
    ultimo  INTEGER     NOT NULL DEFAULT 0 CHECK (ultimo >= 0),
    PRIMARY KEY (serie, anio)
);

-- Bitácora técnica de cambios (la llenan triggers genéricos, ver 02).
CREATE TABLE core.bitacora_cambio (
    id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    esquema                NAME        NOT NULL,
    tabla                  NAME        NOT NULL,
    registro_id            TEXT        NOT NULL,
    operacion              CHAR(1)     NOT NULL CHECK (operacion IN ('I', 'U', 'D')),
    antes                  JSONB,
    despues                JSONB,
    columnas_cambiadas     TEXT[],
    usuario_id             BIGINT,     -- sin FK: la bitácora sobrevive a la baja de usuarios
    colaborador_portal_id  BIGINT,     -- cuando el cambio viene del portal (Apps Script)
    origen                 VARCHAR(20) NOT NULL DEFAULT 'SISTEMA',
    transaccion            BIGINT      NOT NULL DEFAULT txid_current(),
    ocurrido_at            TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ix_bitacora_registro ON core.bitacora_cambio (esquema, tabla, registro_id);
CREATE INDEX ix_bitacora_fecha    ON core.bitacora_cambio (ocurrido_at);
CREATE INDEX ix_bitacora_usuario  ON core.bitacora_cambio (usuario_id) WHERE usuario_id IS NOT NULL;
COMMENT ON TABLE core.bitacora_cambio IS 'Auditoría técnica: quién cambió qué y cuándo, con el antes y el después en JSONB. Solo crece.';

-- =============================================================================
-- CATÁLOGOS
-- =============================================================================

CREATE TABLE catalogo.unidad (
    id      SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(120) NOT NULL UNIQUE,
    orden   SMALLINT     NOT NULL DEFAULT 0,
    activo  BOOLEAN      NOT NULL DEFAULT true
);
COMMENT ON TABLE catalogo.unidad IS 'Unidades de la empresa que agrupan coordinaciones (p. ej. Unidad de Operación de Transporte Ferroviario).';

CREATE TABLE catalogo.coordinacion (
    id         SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave      VARCHAR(20)  NOT NULL UNIQUE,              -- CGOFP, CGRH, CGJC-CONS…
    siglas     VARCHAR(30)  NOT NULL,                     -- texto que se muestra: «CGJC (Consultiva)»
    nombre     VARCHAR(200) NOT NULL,
    unidad_id  SMALLINT     NOT NULL REFERENCES catalogo.unidad (id),
    es_cgofp   BOOLEAN      NOT NULL DEFAULT false,
    activo     BOOLEAN      NOT NULL DEFAULT true,
    UNIQUE (id, es_cgofp)
);
CREATE UNIQUE INDEX ux_coordinacion_una_cgofp ON catalogo.coordinacion (es_cgofp) WHERE es_cgofp;
COMMENT ON TABLE catalogo.coordinacion IS 'Coordinaciones Generales. Exactamente una es CGOFP; las demás son origen o destino de comisiones.';

CREATE TABLE catalogo.sede (
    id      SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(60) NOT NULL UNIQUE,
    orden   SMALLINT    NOT NULL DEFAULT 0,
    activo  BOOLEAN     NOT NULL DEFAULT true
);

CREATE TABLE catalogo.denominacion (
    id         SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre     VARCHAR(40) NOT NULL UNIQUE,                -- Inspector, Admin, SAB, CGO, Maquinista
    color_hex  CHAR(7)     CHECK (color_hex ~ '^#[0-9A-F]{6}$'),
    orden      SMALLINT    NOT NULL DEFAULT 0,
    activo     BOOLEAN     NOT NULL DEFAULT true
);

CREATE TABLE catalogo.nivel_salarial (
    id      SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave   VARCHAR(10) NOT NULL UNIQUE,                   -- K22, M33 … P33, 9, 10, 11
    orden   SMALLINT    NOT NULL DEFAULT 0,
    activo  BOOLEAN     NOT NULL DEFAULT true
);

-- Grados militares (Guardia Nacional) y académicos/civiles en una sola tabla,
-- con su forma por género para mostrar «Lic. · Licenciada» / «Licenciado».
CREATE TABLE catalogo.grado (
    id                  SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ambito              VARCHAR(10) NOT NULL CHECK (ambito IN ('MILITAR', 'ACADEMICO')),
    grupo               VARCHAR(60),                       -- Generales / Jefes / Oficiales / Tropa
    abreviatura_m       VARCHAR(20) NOT NULL,              -- Lic. / Mtro. / Dr. / (militar: igual al nombre)
    abreviatura_f       VARCHAR(20) NOT NULL,              -- Lic. / Mtra. / Dra.
    nombre_m            VARCHAR(80) NOT NULL,              -- Licenciado / Maestro / General de División
    nombre_f            VARCHAR(80) NOT NULL,              -- Licenciada / Maestra
    nombre_neutro       VARCHAR(80) NOT NULL,              -- Licenciado(a)
    orden               SMALLINT    NOT NULL DEFAULT 0,
    activo              BOOLEAN     NOT NULL DEFAULT true,
    UNIQUE (ambito, nombre_m),
    UNIQUE (id, ambito)                                    -- destino de la FK compuesta de colaborador
);

CREATE TABLE catalogo.escalon (
    id      SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave   VARCHAR(40) NOT NULL UNIQUE,                   -- «1/O. ELN. 2024»
    activo  BOOLEAN     NOT NULL DEFAULT true
);
COMMENT ON TABLE catalogo.escalon IS 'Escalón o generación del personal militar. El alta sugiere los existentes y permite agregar uno nuevo.';

CREATE TABLE catalogo.tipo_documento (
    id                SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave             VARCHAR(30)  NOT NULL UNIQUE,        -- ACTA_NACIMIENTO, RFC, NSS, COMPROBANTE_DOMICILIO, INE
    nombre            VARCHAR(120) NOT NULL,
    obligatorio_alta  BOOLEAN      NOT NULL DEFAULT false,
    orden             SMALLINT     NOT NULL DEFAULT 0,
    activo            BOOLEAN      NOT NULL DEFAULT true
);

CREATE TABLE catalogo.motivo_baja (
    id      SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave   VARCHAR(30)  NOT NULL UNIQUE,
    nombre  VARCHAR(120) NOT NULL,
    activo  BOOLEAN      NOT NULL DEFAULT true
);

CREATE TABLE catalogo.tipo_movimiento (
    id      SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave   VARCHAR(40)  NOT NULL UNIQUE,
    nombre  VARCHAR(120) NOT NULL,
    activo  BOOLEAN      NOT NULL DEFAULT true
);

-- =============================================================================
-- ESTRUCTURA ORGÁNICA
-- =============================================================================

-- Árbol: Coordinación General → Dirección → Gerencia → Subgerencia.
CREATE TABLE org.area (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    padre_id         BIGINT       REFERENCES org.area (id),
    tipo             VARCHAR(25)  NOT NULL CHECK (tipo IN ('COORDINACION_GENERAL', 'DIRECCION', 'GERENCIA', 'SUBGERENCIA')),
    clave            VARCHAR(20)  NOT NULL UNIQUE,         -- cg, dgrt, g11, s131…
    numero           SMALLINT,                             -- número de Dirección: 1, 2, 3
    nombre           VARCHAR(200) NOT NULL,
    nombre_corto     VARCHAR(80),
    coordinacion_id  SMALLINT     NOT NULL REFERENCES catalogo.coordinacion (id),
    orden            SMALLINT     NOT NULL DEFAULT 0,
    activo           BOOLEAN      NOT NULL DEFAULT true,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by       BIGINT       REFERENCES core.usuario (id),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_by       BIGINT       REFERENCES core.usuario (id),
    CHECK ((tipo = 'COORDINACION_GENERAL') = (padre_id IS NULL)),
    CHECK (numero IS NULL OR tipo = 'DIRECCION'),
    CHECK (padre_id IS NULL OR padre_id <> id),
    UNIQUE (padre_id, nombre)
);
CREATE INDEX ix_area_padre ON org.area (padre_id);
CREATE UNIQUE INDEX ux_area_numero_direccion ON org.area (numero) WHERE tipo = 'DIRECCION' AND activo;
COMMENT ON TABLE org.area IS 'Unidades de la CGOFP en árbol. El trigger de 02 valida que cada nivel cuelgue del nivel inmediato superior.';

CREATE TABLE org.puesto (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    area_id              BIGINT       NOT NULL REFERENCES org.area (id),
    clave                VARCHAR(30)  NOT NULL UNIQUE,
    nombre               VARCHAR(200) NOT NULL,
    es_titular           BOOLEAN      NOT NULL DEFAULT false,      -- Coordinador, Director, Gerente o Subgerente del área
    tipo_plaza           VARCHAR(10)  NOT NULL CHECK (tipo_plaza IN ('UNICA', 'MULTIPLAZA')),
    denominacion_id      SMALLINT     REFERENCES catalogo.denominacion (id),  -- sugerida al dar de alta
    jefe_puesto_id       BIGINT       REFERENCES org.puesto (id),  -- puesto jefe cuando la plaza debe ligarse a uno de sus titulares
    requiere_jefe_plaza  BOOLEAN      NOT NULL DEFAULT false,
    orden                SMALLINT     NOT NULL DEFAULT 0,
    activo               BOOLEAN      NOT NULL DEFAULT true,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by           BIGINT       REFERENCES core.usuario (id),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_by           BIGINT       REFERENCES core.usuario (id),
    UNIQUE (id, tipo_plaza),
    UNIQUE (area_id, nombre),
    CHECK (NOT requiere_jefe_plaza OR jefe_puesto_id IS NOT NULL),
    CHECK (jefe_puesto_id IS NULL OR jefe_puesto_id <> id)
);
CREATE INDEX ix_puesto_area ON org.puesto (area_id);
CREATE UNIQUE INDEX ux_puesto_un_titular_por_area ON org.puesto (area_id) WHERE es_titular AND activo;
COMMENT ON COLUMN org.puesto.requiere_jefe_plaza IS 'Caso Maquinistas: cada Técnico Especializado de Operadores se liga a la plaza A1 o A2 del Subgerente de Control de Maquinistas.';

CREATE TABLE org.plaza (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    puesto_id          BIGINT      NOT NULL,
    tipo_plaza         VARCHAR(10) NOT NULL,
    codigo             VARCHAR(6)  NOT NULL,                       -- 'U' (titular único) o A1, A2, A3…
    nivel_salarial_id  SMALLINT    REFERENCES catalogo.nivel_salarial (id),
    activa             BOOLEAN     NOT NULL DEFAULT true,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by         BIGINT      REFERENCES core.usuario (id),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by         BIGINT      REFERENCES core.usuario (id),
    FOREIGN KEY (puesto_id, tipo_plaza) REFERENCES org.puesto (id, tipo_plaza) ON UPDATE CASCADE,
    UNIQUE (puesto_id, codigo),
    CHECK ((tipo_plaza = 'UNICA' AND codigo = 'U') OR (tipo_plaza = 'MULTIPLAZA' AND codigo ~ '^A[1-9][0-9]?$'))
);
CREATE UNIQUE INDEX ux_plaza_unica_por_puesto ON org.plaza (puesto_id) WHERE tipo_plaza = 'UNICA';
COMMENT ON TABLE org.plaza IS 'Plazas de cada puesto. Titular único: una plaza «U». Multiplaza: A1, A2, A3… Un puesto no puede volverse único mientras tenga plazas A#.';

-- =============================================================================
-- PERSONAL
-- =============================================================================

CREATE TABLE personal.colaborador (
    id                       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero_empleado          VARCHAR(10)  NOT NULL UNIQUE CHECK (numero_empleado ~ '^[0-9]{4,10}$'),
    nombre                   VARCHAR(80)  NOT NULL CHECK (btrim(nombre) <> ''),
    apellido_paterno         VARCHAR(60)  NOT NULL CHECK (btrim(apellido_paterno) <> ''),
    apellido_materno         VARCHAR(60),
    sexo                     CHAR(1)      NOT NULL CHECK (sexo IN ('H', 'M', 'X')),
    curp                     CHAR(18)     UNIQUE CHECK (curp ~ '^[A-Z][AEIOUX][A-Z]{2}[0-9]{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9][0-9]$'),
    rfc                      CHAR(13)     UNIQUE CHECK (rfc ~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$'),
    nss                      CHAR(11)     UNIQUE CHECK (nss ~ '^[0-9]{11}$'),
    fecha_nacimiento         DATE         CHECK (fecha_nacimiento >= DATE '1940-01-01'),
    fecha_ingreso            DATE         NOT NULL CHECK (fecha_ingreso >= DATE '2019-01-01'),   -- ingreso a Tren Maya
    tipo_personal            VARCHAR(8)   NOT NULL CHECK (tipo_personal IN ('MILITAR', 'CIVIL')),
    tipo_contrato            VARCHAR(12)  NOT NULL CHECK (tipo_contrato IN ('ESTRUCTURAL', 'EVENTUAL')),
    grado_id                 SMALLINT,
    grado_ambito             VARCHAR(10)  GENERATED ALWAYS AS (CASE tipo_personal WHEN 'MILITAR' THEN 'MILITAR' ELSE 'ACADEMICO' END) STORED,
    matricula_militar        VARCHAR(20)  UNIQUE,
    escalon_id               SMALLINT     REFERENCES catalogo.escalon (id),
    vinculo                  VARCHAR(8)   NOT NULL CHECK (vinculo IN ('PROPIO', 'EXTERNO')),
    coordinacion_origen_id   SMALLINT     NOT NULL REFERENCES catalogo.coordinacion (id),
    puesto_origen_texto      VARCHAR(200),
    denominacion_id          SMALLINT     REFERENCES catalogo.denominacion (id),
    estatus                  VARCHAR(12)  NOT NULL DEFAULT 'ACTIVO' CHECK (estatus IN ('ACTIVO', 'COMISIONADO', 'BAJA')),
    fecha_baja               DATE,
    motivo_baja_id           SMALLINT     REFERENCES catalogo.motivo_baja (id),
    correo_institucional     VARCHAR(254) CHECK (correo_institucional = lower(correo_institucional)),
    telefono                 VARCHAR(20),
    foto_archivo_id          BIGINT       REFERENCES core.archivo (id),
    version                  INTEGER      NOT NULL DEFAULT 1,     -- bloqueo optimista desde el backend
    created_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by               BIGINT       REFERENCES core.usuario (id),
    updated_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_by               BIGINT       REFERENCES core.usuario (id),
    FOREIGN KEY (grado_id, grado_ambito) REFERENCES catalogo.grado (id, ambito),
    -- Matrícula y escalón: obligatorios para militares y prohibidos para civiles
    CHECK ((tipo_personal = 'MILITAR') = (matricula_militar IS NOT NULL)),
    CHECK ((tipo_personal = 'MILITAR') = (escalon_id IS NOT NULL)),
    -- Puesto de origen en texto libre: solo personal externo
    CHECK (vinculo = 'EXTERNO' OR puesto_origen_texto IS NULL),
    -- Baja coherente
    CHECK ((estatus = 'BAJA') = (fecha_baja IS NOT NULL)),
    CHECK (motivo_baja_id IS NULL OR estatus = 'BAJA'),
    CHECK (fecha_baja IS NULL OR fecha_baja >= fecha_ingreso),
    CHECK (fecha_nacimiento IS NULL OR fecha_ingreso >= fecha_nacimiento + 6570)   -- ≥ 18 años al ingresar (6570 días)
);
CREATE INDEX ix_colaborador_estatus     ON personal.colaborador (estatus);
CREATE INDEX ix_colaborador_vinculo     ON personal.colaborador (vinculo, estatus);
CREATE INDEX ix_colaborador_coord       ON personal.colaborador (coordinacion_origen_id);
CREATE INDEX ix_colaborador_denominacion ON personal.colaborador (denominacion_id);
CREATE INDEX ix_colaborador_apellidos   ON personal.colaborador (lower(apellido_paterno), lower(apellido_materno), lower(nombre));
COMMENT ON TABLE personal.colaborador IS 'Ficha del colaborador. Personal propio (CGOFP) y externo (comisionado recibido de otra coordinación).';
COMMENT ON COLUMN personal.colaborador.grado_ambito IS 'Columna calculada: obliga a que un militar tenga grado MILITAR y un civil grado ACADEMICO (FK compuesta).';
COMMENT ON COLUMN personal.colaborador.vinculo IS 'PROPIO = pertenece a CGOFP. EXTERNO = pertenece a otra coordinación (comisionado recibido). El trigger de 02 valida la coordinación.';
COMMENT ON COLUMN personal.colaborador.estatus IS 'ACTIVO, COMISIONADO (enviado a otra coordinación o recibido en CGOFP) o BAJA.';

ALTER TABLE core.usuario
    ADD CONSTRAINT fk_usuario_colaborador FOREIGN KEY (colaborador_id) REFERENCES personal.colaborador (id);

-- Adscripción: plaza, área, sede y jefe. Historial completo; una sola vigente por persona.
CREATE TABLE personal.asignacion (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    colaborador_id       BIGINT      NOT NULL REFERENCES personal.colaborador (id),
    plaza_id             BIGINT      REFERENCES org.plaza (id),
    area_id              BIGINT      NOT NULL REFERENCES org.area (id),
    sede_id              SMALLINT    NOT NULL REFERENCES catalogo.sede (id),
    nivel_salarial_id    SMALLINT    REFERENCES catalogo.nivel_salarial (id),
    jefe_plaza_id        BIGINT      REFERENCES org.plaza (id),      -- A1 / A2 del Subgerente de Control de Maquinistas
    puesto_libre_texto   VARCHAR(200),                               -- externos sin plaza de CGOFP
    fecha_inicio         DATE        NOT NULL,
    fecha_fin            DATE,
    vigencia             DATERANGE   GENERATED ALWAYS AS (daterange(fecha_inicio, fecha_fin, '[]')) STORED,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by           BIGINT      REFERENCES core.usuario (id),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by           BIGINT      REFERENCES core.usuario (id),
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    CHECK (plaza_id IS NOT NULL OR puesto_libre_texto IS NOT NULL),
    CHECK (jefe_plaza_id IS NULL OR plaza_id IS NOT NULL),
    -- Una persona no tiene dos adscripciones al mismo tiempo
    CONSTRAINT ex_asignacion_colaborador EXCLUDE USING gist (colaborador_id WITH =, vigencia WITH &&),
    -- Una plaza no la ocupan dos personas al mismo tiempo
    CONSTRAINT ex_asignacion_plaza EXCLUDE USING gist (plaza_id WITH =, vigencia WITH &&) WHERE (plaza_id IS NOT NULL)
);
CREATE INDEX ix_asignacion_colaborador ON personal.asignacion (colaborador_id);
CREATE INDEX ix_asignacion_plaza       ON personal.asignacion (plaza_id);
CREATE INDEX ix_asignacion_area        ON personal.asignacion (area_id);
CREATE INDEX ix_asignacion_sede        ON personal.asignacion (sede_id);
CREATE INDEX ix_asignacion_jefe        ON personal.asignacion (jefe_plaza_id) WHERE jefe_plaza_id IS NOT NULL;
CREATE INDEX ix_asignacion_vigente     ON personal.asignacion (colaborador_id) WHERE fecha_fin IS NULL;
COMMENT ON TABLE personal.asignacion IS 'Historial de adscripción. La vigente es la de fecha_fin NULL (o la que contiene la fecha consultada).';

CREATE TABLE personal.documento_expediente (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    colaborador_id     BIGINT      NOT NULL REFERENCES personal.colaborador (id),
    tipo_documento_id  SMALLINT    NOT NULL REFERENCES catalogo.tipo_documento (id),
    estatus            VARCHAR(10) NOT NULL DEFAULT 'PENDIENTE' CHECK (estatus IN ('PENDIENTE', 'CARGADO', 'VALIDADO', 'RECHAZADO', 'NO_APLICA')),
    archivo_id         BIGINT      REFERENCES core.archivo (id),
    observaciones      TEXT,
    validado_por       BIGINT      REFERENCES core.usuario (id),
    validado_at        TIMESTAMPTZ,
    vigente            BOOLEAN     NOT NULL DEFAULT true,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by         BIGINT      REFERENCES core.usuario (id),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by         BIGINT      REFERENCES core.usuario (id),
    CHECK (estatus NOT IN ('CARGADO', 'VALIDADO') OR archivo_id IS NOT NULL),
    CHECK ((estatus = 'VALIDADO') = (validado_at IS NOT NULL))
);
CREATE UNIQUE INDEX ux_documento_vigente ON personal.documento_expediente (colaborador_id, tipo_documento_id) WHERE vigente;
COMMENT ON TABLE personal.documento_expediente IS 'Documentos opcionales del alta (Acta, RFC, NSS, Domicilio, INE). Al reemplazar uno, el anterior queda vigente = false.';

CREATE TABLE personal.comision (
    id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    colaborador_id         BIGINT       NOT NULL REFERENCES personal.colaborador (id),
    sentido                VARCHAR(8)   NOT NULL CHECK (sentido IN ('RECIBIDA', 'ENVIADA')),
    coordinacion_id        SMALLINT     NOT NULL,          -- origen si es RECIBIDA; destino si es ENVIADA
    coordinacion_es_cgofp  BOOLEAN      NOT NULL DEFAULT false CHECK (NOT coordinacion_es_cgofp),
    fecha_inicio           DATE         NOT NULL,
    fecha_fin_prevista     DATE,
    fecha_conclusion       DATE,
    estatus                VARCHAR(10)  NOT NULL DEFAULT 'VIGENTE' CHECK (estatus IN ('VIGENTE', 'CONCLUIDA', 'CANCELADA')),
    oficio_folio           VARCHAR(60),
    oficio_archivo_id      BIGINT       REFERENCES core.archivo (id),
    funciones              TEXT,
    observaciones          TEXT,
    periodo                DATERANGE    GENERATED ALWAYS AS (daterange(fecha_inicio, COALESCE(fecha_conclusion, fecha_fin_prevista), '[]')) STORED,
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by             BIGINT       REFERENCES core.usuario (id),
    updated_at             TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_by             BIGINT       REFERENCES core.usuario (id),
    FOREIGN KEY (coordinacion_id, coordinacion_es_cgofp) REFERENCES catalogo.coordinacion (id, es_cgofp),
    CHECK (fecha_fin_prevista IS NULL OR fecha_fin_prevista >= fecha_inicio),
    CHECK (fecha_conclusion IS NULL OR fecha_conclusion >= fecha_inicio),
    CHECK ((estatus = 'CONCLUIDA') = (fecha_conclusion IS NOT NULL)),
    CONSTRAINT ex_comision_sin_traslape EXCLUDE USING gist (colaborador_id WITH =, periodo WITH &&) WHERE (estatus <> 'CANCELADA')
);
CREATE INDEX ix_comision_colaborador ON personal.comision (colaborador_id);
CREATE INDEX ix_comision_sentido     ON personal.comision (sentido, estatus);
CREATE INDEX ix_comision_fin         ON personal.comision (fecha_fin_prevista) WHERE estatus = 'VIGENTE';
COMMENT ON TABLE personal.comision IS 'Comisiones RECIBIDAS (de otra coordinación hacia CGOFP) y ENVIADAS (de CGOFP hacia otra). Nunca se mezclan en pantalla: ver vistas v_comisionado_recibido / v_comisionado_enviado.';
COMMENT ON COLUMN personal.comision.coordinacion_es_cgofp IS 'Siempre false: con la FK compuesta impide registrar a CGOFP como contraparte.';

CREATE TABLE personal.movimiento (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    folio                   VARCHAR(20)  NOT NULL UNIQUE,      -- MOV-2026-0001
    colaborador_id          BIGINT       NOT NULL REFERENCES personal.colaborador (id),
    tipo_movimiento_id      SMALLINT     NOT NULL REFERENCES catalogo.tipo_movimiento (id),
    fecha_efectiva          DATE         NOT NULL,
    motivo_baja_id          SMALLINT     REFERENCES catalogo.motivo_baja (id),
    motivo                  TEXT,
    datos_antes             JSONB,
    datos_despues           JSONB,
    asignacion_anterior_id  BIGINT       REFERENCES personal.asignacion (id),
    asignacion_nueva_id     BIGINT       REFERENCES personal.asignacion (id),
    comision_id             BIGINT       REFERENCES personal.comision (id),
    archivo_id              BIGINT       REFERENCES core.archivo (id),
    estado                  VARCHAR(10)  NOT NULL DEFAULT 'APLICADO' CHECK (estado IN ('APLICADO', 'REVERTIDO')),
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by              BIGINT       REFERENCES core.usuario (id),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_by              BIGINT       REFERENCES core.usuario (id),
    CHECK (datos_antes IS NULL OR jsonb_typeof(datos_antes) = 'object'),
    CHECK (datos_despues IS NULL OR jsonb_typeof(datos_despues) = 'object')
);
CREATE INDEX ix_movimiento_colaborador ON personal.movimiento (colaborador_id, fecha_efectiva DESC);
CREATE INDEX ix_movimiento_tipo_fecha  ON personal.movimiento (tipo_movimiento_id, fecha_efectiva);
COMMENT ON TABLE personal.movimiento IS 'Bitácora de negocio: alta, cambios de datos, de puesto/plaza/sede, comisiones, bajas y reingresos, con motivo y fecha efectiva.';

-- =============================================================================
-- VACACIONES
-- Terminología vigente (decisión 2026-12-08):
--   Semestre 1 = enero–junio (Periodos 1 y 2) · Semestre 2 = julio–diciembre (Periodos 3 y 4).
--   Cada periodo = 5 días hábiles. Se pueden unir 1+2 o 3+4 (10 días). 2+3 nunca.
-- =============================================================================

CREATE TABLE vacaciones.dia_inhabil (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fecha       DATE         NOT NULL,
    nombre      VARCHAR(120) NOT NULL,
    tipo        VARCHAR(16)  NOT NULL CHECK (tipo IN ('FERIADO_LFT', 'INHABIL_EMPRESA')),
    alcance     VARCHAR(10)  NOT NULL DEFAULT 'TODOS' CHECK (alcance IN ('TODOS', 'FILTRADO')),
    fundamento  TEXT,
    activo      BOOLEAN      NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by  BIGINT       REFERENCES core.usuario (id),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_by  BIGINT       REFERENCES core.usuario (id),
    UNIQUE (fecha, nombre)
);
CREATE INDEX ix_dia_inhabil_fecha ON vacaciones.dia_inhabil (fecha) WHERE activo;
COMMENT ON TABLE vacaciones.dia_inhabil IS 'Feriados de la LFT (art. 74) e inhábiles de la empresa. No descuentan días: alargan el periodo.';

CREATE TABLE vacaciones.dia_inhabil_filtro (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    dia_inhabil_id   BIGINT      NOT NULL REFERENCES vacaciones.dia_inhabil (id) ON DELETE CASCADE,
    sede_id          SMALLINT    REFERENCES catalogo.sede (id),
    direccion_id     BIGINT      REFERENCES org.area (id),
    tipo_personal    VARCHAR(8)  CHECK (tipo_personal IN ('MILITAR', 'CIVIL')),
    denominacion_id  SMALLINT    REFERENCES catalogo.denominacion (id),
    CHECK (num_nonnulls(sede_id, direccion_id, tipo_personal, denominacion_id) >= 1)
);
CREATE INDEX ix_dia_inhabil_filtro_dia ON vacaciones.dia_inhabil_filtro (dia_inhabil_id);
COMMENT ON TABLE vacaciones.dia_inhabil_filtro IS 'Para alcance FILTRADO: cada renglón es un criterio (AND entre columnas no nulas; OR entre renglones).';

CREATE TABLE vacaciones.semestre (
    anio          SMALLINT    NOT NULL CHECK (anio BETWEEN 2020 AND 2100),
    numero        SMALLINT    NOT NULL CHECK (numero IN (1, 2)),
    fecha_inicio  DATE        GENERATED ALWAYS AS (make_date(anio, CASE numero WHEN 1 THEN 1 ELSE 7 END, 1)) STORED,
    fecha_fin     DATE        GENERATED ALWAYS AS (make_date(anio, CASE numero WHEN 1 THEN 6 ELSE 12 END, CASE numero WHEN 1 THEN 30 ELSE 31 END)) STORED,
    estado        VARCHAR(8)  NOT NULL DEFAULT 'ABIERTO' CHECK (estado IN ('ABIERTO', 'CERRADO')),
    cerrado_at    TIMESTAMPTZ,
    PRIMARY KEY (anio, numero),
    CHECK ((estado = 'CERRADO') = (cerrado_at IS NOT NULL))
);
COMMENT ON TABLE vacaciones.semestre IS 'Semestre 1 (ene–jun) y 2 (jul–dic). Al cerrarse, los días no usados vencen: no son acumulables.';

-- Derecho calculado por semestre (foto auditable). Si no existe renglón, se usa la regla (ver 02).
CREATE TABLE vacaciones.derecho_semestral (
    colaborador_id    BIGINT      NOT NULL REFERENCES personal.colaborador (id),
    anio              SMALLINT    NOT NULL,
    semestre          SMALLINT    NOT NULL,
    dias_derecho      SMALLINT    NOT NULL CHECK (dias_derecho IN (0, 5, 10)),
    disponible_desde  DATE,
    regla             TEXT        NOT NULL,          -- texto que explica el cálculo o el ajuste manual
    es_ajuste_manual  BOOLEAN     NOT NULL DEFAULT false,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by        BIGINT      REFERENCES core.usuario (id),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by        BIGINT      REFERENCES core.usuario (id),
    PRIMARY KEY (colaborador_id, anio, semestre),
    FOREIGN KEY (anio, semestre) REFERENCES vacaciones.semestre (anio, numero),
    CHECK ((dias_derecho = 0) = (disponible_desde IS NULL))
);

CREATE TABLE vacaciones.carga_masiva (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    anio              SMALLINT    NOT NULL CHECK (anio BETWEEN 2020 AND 2100),
    archivo_id        BIGINT      NOT NULL REFERENCES core.archivo (id),
    estado            VARCHAR(12) NOT NULL DEFAULT 'VALIDADA' CHECK (estado IN ('VALIDADA', 'IMPORTADA', 'DESCARTADA')),
    total_renglones   INTEGER     NOT NULL DEFAULT 0 CHECK (total_renglones >= 0),
    renglones_validos INTEGER     NOT NULL DEFAULT 0 CHECK (renglones_validos >= 0),
    periodos_creados  INTEGER     NOT NULL DEFAULT 0 CHECK (periodos_creados >= 0),
    importada_at      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by        BIGINT      REFERENCES core.usuario (id),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by        BIGINT      REFERENCES core.usuario (id),
    CHECK ((estado = 'IMPORTADA') = (importada_at IS NOT NULL))
);

-- Un renglón del archivo = un colaborador con sus celdas Periodo 1…4 tal como venían.
CREATE TABLE vacaciones.carga_renglon (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    carga_id         BIGINT      NOT NULL REFERENCES vacaciones.carga_masiva (id) ON DELETE CASCADE,
    numero_fila      INTEGER     NOT NULL CHECK (numero_fila > 0),
    numero_empleado  VARCHAR(20),
    nombre_archivo   VARCHAR(200),
    celda_periodo_1  VARCHAR(80),
    celda_periodo_2  VARCHAR(80),
    celda_periodo_3  VARCHAR(80),
    celda_periodo_4  VARCHAR(80),
    colaborador_id   BIGINT      REFERENCES personal.colaborador (id),
    resultado        VARCHAR(12) NOT NULL CHECK (resultado IN ('VALIDO', 'ADVERTENCIA', 'ERROR')),
    mensajes         JSONB       NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(mensajes) = 'array'),
    incluido         BOOLEAN     NOT NULL DEFAULT true,
    UNIQUE (carga_id, numero_fila),
    CHECK (resultado <> 'ERROR' OR NOT incluido)
);
CREATE INDEX ix_carga_renglon_colaborador ON vacaciones.carga_renglon (colaborador_id);

CREATE TABLE vacaciones.periodo (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    colaborador_id     BIGINT      NOT NULL REFERENCES personal.colaborador (id),
    anio               SMALLINT    NOT NULL,
    numero_desde       SMALLINT    NOT NULL CHECK (numero_desde BETWEEN 1 AND 4),
    numero_hasta       SMALLINT    NOT NULL CHECK (numero_hasta BETWEEN 1 AND 4),
    semestre           SMALLINT    GENERATED ALWAYS AS (CASE WHEN numero_desde <= 2 THEN 1 ELSE 2 END) STORED,
    dias_habiles       SMALLINT    NOT NULL,
    fecha_inicio       DATE        NOT NULL,
    fecha_fin          DATE        NOT NULL,
    estado             VARCHAR(24) NOT NULL DEFAULT 'PROGRAMADO' CHECK (estado IN (
                           'PROGRAMADO',                -- cargado o capturado, cuenta en el saldo
                           'REPROGRAMACION_LICENCIA',   -- coincide con licencia médica: no descuenta
                           'DISFRUTADO',                -- ya transcurrió
                           'SUSTITUIDO',                -- lo reemplazó una solicitud de cambio firmada
                           'CANCELADO')),
    origen             VARCHAR(18) NOT NULL CHECK (origen IN ('CARGA_MASIVA', 'CAPTURA', 'SOLICITUD_CAMBIO')),
    carga_renglon_id   BIGINT      REFERENCES vacaciones.carga_renglon (id),
    sustituye_a_id     BIGINT      REFERENCES vacaciones.periodo (id),
    motivo_cancelacion TEXT,
    rango              DATERANGE   GENERATED ALWAYS AS (daterange(fecha_inicio, fecha_fin, '[]')) STORED,
    numeros            INT4RANGE   GENERATED ALWAYS AS (int4range(numero_desde, numero_hasta, '[]')) STORED,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by         BIGINT      REFERENCES core.usuario (id),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by         BIGINT      REFERENCES core.usuario (id),
    FOREIGN KEY (anio, semestre) REFERENCES vacaciones.semestre (anio, numero),
    -- Un periodo solo, o dos seguidos del mismo semestre (1+2 o 3+4)
    CHECK (numero_hasta = numero_desde OR (numero_hasta = numero_desde + 1 AND numero_desde IN (1, 3))),
    CHECK (dias_habiles = 5 * (numero_hasta - numero_desde + 1)),
    CHECK (fecha_fin >= fecha_inicio),
    -- Las fechas caen dentro del año y del semestre del periodo
    CHECK (extract(year FROM fecha_inicio) = anio AND extract(year FROM fecha_fin) = anio),
    CHECK ((extract(month FROM fecha_inicio) <= 6) = (numero_desde <= 2)),
    CHECK ((extract(month FROM fecha_fin) <= 6) = (numero_desde <= 2)),
    CHECK ((origen = 'CARGA_MASIVA') = (carga_renglon_id IS NOT NULL)),
    CHECK ((origen = 'SOLICITUD_CAMBIO') = (sustituye_a_id IS NOT NULL)),
    CHECK (estado <> 'CANCELADO' OR motivo_cancelacion IS NOT NULL),
    -- Sin traslapes de fechas ni de número de periodo entre los vigentes de una persona
    CONSTRAINT ex_periodo_fechas  EXCLUDE USING gist (colaborador_id WITH =, rango WITH &&)
        WHERE (estado NOT IN ('SUSTITUIDO', 'CANCELADO')),
    CONSTRAINT ex_periodo_numeros EXCLUDE USING gist (colaborador_id WITH =, anio WITH =, numeros WITH &&)
        WHERE (estado NOT IN ('SUSTITUIDO', 'CANCELADO'))
);
CREATE INDEX ix_periodo_colaborador ON vacaciones.periodo (colaborador_id, anio);
CREATE INDEX ix_periodo_rango       ON vacaciones.periodo USING gist (rango);
CREATE INDEX ix_periodo_inicio      ON vacaciones.periodo (fecha_inicio);
CREATE INDEX ix_periodo_estado      ON vacaciones.periodo (estado);
COMMENT ON TABLE vacaciones.periodo IS 'Periodos vacacionales programados (4 al año). fecha_fin ya incluye la extensión por fines de semana e inhábiles.';
COMMENT ON COLUMN vacaciones.periodo.numero_desde IS 'Periodo 1…4. Si numero_hasta = numero_desde + 1, son dos periodos unidos (10 días).';

CREATE TABLE vacaciones.solicitud_cambio (
    id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id                   UUID        NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    folio                       VARCHAR(20) NOT NULL UNIQUE,                 -- SV-2026-0131
    colaborador_id              BIGINT      NOT NULL REFERENCES personal.colaborador (id),
    periodo_id                  BIGINT      NOT NULL REFERENCES vacaciones.periodo (id),
    fecha_inicio_solicitada     DATE        NOT NULL,
    fecha_fin_calculada         DATE        NOT NULL,
    dias_habiles                SMALLINT    NOT NULL CHECK (dias_habiles IN (5, 10)),
    saldo_actual                SMALLINT    NOT NULL CHECK (saldo_actual BETWEEN 0 AND 10),
    saldo_proyectado            SMALLINT    NOT NULL CHECK (saldo_proyectado BETWEEN 0 AND 10),
    motivo                      TEXT        NOT NULL CHECK (char_length(btrim(motivo)) >= 10),
    canal                       VARCHAR(10) NOT NULL CHECK (canal IN ('PORTAL_GAS', 'SISTEMA')),
    estado                      VARCHAR(16) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'PENDIENTE_FIRMA', 'FIRMADA', 'RECHAZADA', 'CANCELADA')),
    -- Nivel 1: Director de la Dirección
    director_colaborador_id     BIGINT      REFERENCES personal.colaborador (id),
    director_decision           VARCHAR(9)  CHECK (director_decision IN ('APROBADA', 'RECHAZADA')),
    director_resuelto_at        TIMESTAMPTZ,
    director_comentario         TEXT,
    -- Nivel 2: Coordinación de CGOFP
    firmante_colaborador_id     BIGINT      REFERENCES personal.colaborador (id),
    firma_decision              VARCHAR(9)  CHECK (firma_decision IN ('FIRMADA', 'RECHAZADA')),
    firmada_at                  TIMESTAMPTZ,
    firma_comentario            TEXT,
    motivo_rechazo              TEXT,
    periodo_resultante_id       BIGINT      REFERENCES vacaciones.periodo (id),
    idempotency_key             VARCHAR(64) UNIQUE,                         -- lo manda Apps Script para no duplicar
    creado_por_colaborador_id   BIGINT      REFERENCES personal.colaborador (id),
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  BIGINT      REFERENCES core.usuario (id),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by                  BIGINT      REFERENCES core.usuario (id),
    CHECK (fecha_fin_calculada >= fecha_inicio_solicitada),
    CHECK ((director_decision IS NULL) = (director_resuelto_at IS NULL)),
    CHECK ((firma_decision IS NULL) = (firmada_at IS NULL)),
    CHECK (firma_decision IS NULL OR director_decision = 'APROBADA'),
    -- Coherencia del flujo en dos niveles
    CHECK (CASE estado
        WHEN 'PENDIENTE'       THEN director_decision IS NULL AND firma_decision IS NULL
        WHEN 'PENDIENTE_FIRMA' THEN director_decision = 'APROBADA' AND firma_decision IS NULL
        WHEN 'FIRMADA'         THEN director_decision = 'APROBADA' AND firma_decision = 'FIRMADA' AND periodo_resultante_id IS NOT NULL
        WHEN 'RECHAZADA'       THEN (director_decision = 'RECHAZADA' OR firma_decision = 'RECHAZADA') AND motivo_rechazo IS NOT NULL
        ELSE true END)
);
CREATE UNIQUE INDEX ux_solicitud_abierta_por_periodo ON vacaciones.solicitud_cambio (periodo_id) WHERE estado IN ('PENDIENTE', 'PENDIENTE_FIRMA');
CREATE INDEX ix_solicitud_colaborador ON vacaciones.solicitud_cambio (colaborador_id, created_at DESC);
CREATE INDEX ix_solicitud_estado      ON vacaciones.solicitud_cambio (estado);
CREATE INDEX ix_solicitud_director    ON vacaciones.solicitud_cambio (director_colaborador_id) WHERE estado = 'PENDIENTE';
COMMENT ON TABLE vacaciones.solicitud_cambio IS 'Solicitud de cambio de un periodo. Flujo: PENDIENTE → (Director) PENDIENTE_FIRMA | RECHAZADA → (Coordinación) FIRMADA | RECHAZADA. CANCELADA mientras esté abierta.';

CREATE TABLE vacaciones.solicitud_evento (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    solicitud_id          BIGINT      NOT NULL REFERENCES vacaciones.solicitud_cambio (id),
    evento                VARCHAR(24) NOT NULL CHECK (evento IN ('CREADA', 'APROBADA_DIRECTOR', 'RECHAZADA_DIRECTOR', 'FIRMADA', 'RECHAZADA_COORDINACION', 'CANCELADA')),
    estado_anterior       VARCHAR(16),
    estado_nuevo          VARCHAR(16) NOT NULL,
    actor_usuario_id      BIGINT      REFERENCES core.usuario (id),
    actor_colaborador_id  BIGINT      REFERENCES personal.colaborador (id),
    comentario            TEXT,
    origen                VARCHAR(10) NOT NULL DEFAULT 'SISTEMA' CHECK (origen IN ('SISTEMA', 'PORTAL')),
    ocurrido_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_solicitud_evento_solicitud ON vacaciones.solicitud_evento (solicitud_id, ocurrido_at);
COMMENT ON TABLE vacaciones.solicitud_evento IS 'Historial del flujo de cada solicitud (lo escribe un trigger al cambiar el estado). Solo crece.';

-- =============================================================================
-- INCIDENCIAS
-- =============================================================================

CREATE TABLE incidencias.tipo (
    id                       SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave                    VARCHAR(30)  NOT NULL UNIQUE,
    nombre                   VARCHAR(80)  NOT NULL UNIQUE,
    color_hex                CHAR(7)      NOT NULL CHECK (color_hex ~ '^#[0-9A-F]{6}$'),
    usa_rango                BOOLEAN      NOT NULL,            -- true: inicio y término; false: una sola fecha
    etiqueta_folio           VARCHAR(60)  NOT NULL,            -- «Número de oficio», «Folio de incapacidad»…
    etiqueta_subtipo         VARCHAR(60),
    etiqueta_dato            VARCHAR(60),
    requiere_dato            BOOLEAN      NOT NULL DEFAULT false,
    genera_cruce_vacaciones  BOOLEAN      NOT NULL DEFAULT false,  -- solo Licencia médica
    orden                    SMALLINT     NOT NULL DEFAULT 0,
    activo                   BOOLEAN      NOT NULL DEFAULT true
);

CREATE TABLE incidencias.subtipo (
    id       SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo_id  SMALLINT     NOT NULL REFERENCES incidencias.tipo (id),
    nombre   VARCHAR(120) NOT NULL,
    orden    SMALLINT     NOT NULL DEFAULT 0,
    activo   BOOLEAN      NOT NULL DEFAULT true,
    UNIQUE (tipo_id, nombre),
    UNIQUE (id, tipo_id)
);

CREATE TABLE incidencias.incidencia (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id           UUID         NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    tipo_id             SMALLINT     NOT NULL REFERENCES incidencias.tipo (id),
    subtipo_id          SMALLINT,
    colaborador_id      BIGINT       NOT NULL REFERENCES personal.colaborador (id),
    folio               VARCHAR(60)  NOT NULL CHECK (char_length(btrim(folio)) >= 4),
    fecha_registro      DATE         NOT NULL,
    fecha_inicio        DATE         NOT NULL,
    fecha_fin           DATE         NOT NULL,
    dato_especifico     TEXT,
    observaciones       TEXT         NOT NULL CHECK (char_length(btrim(observaciones)) >= 10),
    referencia          TEXT,
    archivo_id          BIGINT       NOT NULL REFERENCES core.archivo (id),
    estatus             VARCHAR(10)  NOT NULL DEFAULT 'VIGENTE' CHECK (estatus IN ('VIGENTE', 'CANCELADA')),
    motivo_cancelacion  TEXT,
    rango               DATERANGE    GENERATED ALWAYS AS (daterange(fecha_inicio, fecha_fin, '[]')) STORED,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by          BIGINT       REFERENCES core.usuario (id),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_by          BIGINT       REFERENCES core.usuario (id),
    FOREIGN KEY (subtipo_id, tipo_id) REFERENCES incidencias.subtipo (id, tipo_id),
    UNIQUE (tipo_id, folio),
    CHECK (fecha_fin >= fecha_inicio),
    CHECK ((estatus = 'CANCELADA') = (motivo_cancelacion IS NOT NULL))
);
CREATE INDEX ix_incidencia_colaborador ON incidencias.incidencia (colaborador_id, fecha_inicio DESC);
CREATE INDEX ix_incidencia_tipo_fecha  ON incidencias.incidencia (tipo_id, fecha_inicio);
CREATE INDEX ix_incidencia_registro    ON incidencias.incidencia (fecha_registro);
CREATE INDEX ix_incidencia_rango       ON incidencias.incidencia USING gist (rango);
COMMENT ON TABLE incidencias.incidencia IS 'Los 6 tipos de incidencia. Todo registro se respalda con su PDF (archivo_id).';

CREATE TABLE incidencias.aviso_cruce (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    incidencia_id           BIGINT      NOT NULL REFERENCES incidencias.incidencia (id),
    periodo_id              BIGINT      NOT NULL REFERENCES vacaciones.periodo (id),
    colaborador_id          BIGINT      NOT NULL REFERENCES personal.colaborador (id),
    rango_cruce             DATERANGE   NOT NULL,
    dias_habiles_afectados  SMALLINT    NOT NULL CHECK (dias_habiles_afectados >= 0),
    estado                  VARCHAR(26) NOT NULL DEFAULT 'ENVIADO' CHECK (estado IN ('ENVIADO', 'LEIDO', 'REPROGRAMACION_SOLICITADA', 'REPROGRAMADO', 'DESCARTADO')),
    mensaje                 TEXT        NOT NULL,
    notificado_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    leido_at                TIMESTAMPTZ,
    solicitud_cambio_id     BIGINT      REFERENCES vacaciones.solicitud_cambio (id),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              BIGINT      REFERENCES core.usuario (id),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by              BIGINT      REFERENCES core.usuario (id),
    UNIQUE (incidencia_id, periodo_id),
    CHECK (NOT isempty(rango_cruce)),
    CHECK (estado NOT IN ('REPROGRAMACION_SOLICITADA', 'REPROGRAMADO') OR solicitud_cambio_id IS NOT NULL)
);
CREATE INDEX ix_aviso_colaborador ON incidencias.aviso_cruce (colaborador_id, estado);
CREATE INDEX ix_aviso_periodo     ON incidencias.aviso_cruce (periodo_id);
COMMENT ON TABLE incidencias.aviso_cruce IS 'Licencia médica que se empalma con vacaciones programadas: aviso al colaborador para reprogramar. Lo genera incidencias.detectar_cruces().';

-- =============================================================================
-- PORTAL (Google Apps Script)
-- =============================================================================

CREATE TABLE portal.credencial (
    colaborador_id      BIGINT      PRIMARY KEY REFERENCES personal.colaborador (id),
    hash_contrasena     TEXT        NOT NULL CHECK (hash_contrasena ~ '^\$2[aby]\$'),   -- bcrypt (pgcrypto)
    es_temporal         BOOLEAN     NOT NULL DEFAULT true,
    temporal_expira_at  TIMESTAMPTZ,
    intentos_fallidos   SMALLINT    NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
    bloqueado_hasta     TIMESTAMPTZ,
    cambiada_at         TIMESTAMPTZ,
    ultimo_acceso_at    TIMESTAMPTZ,
    revocada_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          BIGINT      REFERENCES core.usuario (id),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by          BIGINT      REFERENCES core.usuario (id),
    CHECK (NOT es_temporal OR temporal_expira_at IS NOT NULL)
);
COMMENT ON TABLE portal.credencial IS 'Contraseña del colaborador para el portal. Nunca en claro: bcrypt con costo 12. La temporal vence y obliga a cambiarla en el primer acceso.';

CREATE TABLE portal.sesion (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token_hash      CHAR(64)    NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),   -- SHA-256 del token; el token solo lo conoce el cliente
    colaborador_id  BIGINT      NOT NULL REFERENCES personal.colaborador (id),
    creada_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    expira_at       TIMESTAMPTZ NOT NULL,
    revocada_at     TIMESTAMPTZ,
    alcance         VARCHAR(18) NOT NULL DEFAULT 'COMPLETO' CHECK (alcance IN ('COMPLETO', 'CAMBIO_CONTRASENA')),
    origen          VARCHAR(20) NOT NULL DEFAULT 'GAS',
    CHECK (expira_at > creada_at)
);
CREATE INDEX ix_portal_sesion_colaborador ON portal.sesion (colaborador_id);

CREATE TABLE portal.evento_acceso (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero_empleado    VARCHAR(20) NOT NULL,
    colaborador_id     BIGINT      REFERENCES personal.colaborador (id),
    resultado          VARCHAR(16) NOT NULL CHECK (resultado IN ('OK', 'FALLIDO', 'BLOQUEADO', 'EXPIRADA', 'DESCONOCIDO', 'REVOCADA')),
    ocurrido_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_portal_evento_fecha ON portal.evento_acceso (ocurrido_at);
CREATE INDEX ix_portal_evento_num   ON portal.evento_acceso (numero_empleado, ocurrido_at);

-- Llaves de servicio para que Apps Script firme sus llamadas a la API (HMAC).
CREATE TABLE portal.cliente_api (
    id            SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre        VARCHAR(80) NOT NULL UNIQUE,
    clave_id      VARCHAR(32) NOT NULL UNIQUE,              -- identificador público de la llave
    secreto_hash  CHAR(64)    NOT NULL,                     -- SHA-256 del secreto; el secreto vive en las Script Properties
    activo        BOOLEAN     NOT NULL DEFAULT true,
    expira_at     TIMESTAMPTZ NOT NULL,
    rotada_at     TIMESTAMPTZ,
    ultimo_uso_at TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by    BIGINT      REFERENCES core.usuario (id)
);
COMMENT ON TABLE portal.cliente_api IS 'Llaves de servicio del portal. Se rotan cada 90 días; dos llaves pueden convivir durante la rotación.';
