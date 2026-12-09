-- =============================================================================
-- Centro de Control de CGOFP · 04_seed_catalogos.sql
-- Catálogos institucionales y organigrama de la CGOFP. Idempotente solo sobre una
-- base vacía: se ejecuta una vez (en producción, como migración de datos).
-- No contiene datos de personas.
-- =============================================================================
BEGIN;

INSERT INTO core.rol (clave, nombre) VALUES
  ('administrador', 'Administrador'),
  ('operadora', 'Operadora');

INSERT INTO core.permiso (rol_id, modulo, accion)
SELECT r.id, m, a
  FROM core.rol r,
       unnest(ARRAY['colaboradores', 'vacaciones', 'incidencias']) m,
       unnest(ARRAY['ver', 'capturar', 'autorizar', 'exportar']) a
 WHERE r.clave = 'administrador'
    OR (r.clave = 'operadora' AND a IN ('ver', 'capturar', 'exportar'));

INSERT INTO core.parametro (clave, valor, descripcion) VALUES
  ('portal.intentos_maximos', '5', 'Intentos fallidos antes de bloquear el acceso al portal'),
  ('portal.minutos_bloqueo', '15', 'Duración del bloqueo del portal'),
  ('portal.horas_contrasena_temporal', '72', 'Vigencia de una contraseña temporal'),
  ('vacaciones.dias_por_periodo', '5', 'Días hábiles de cada periodo (Periodo 1–4)'),
  ('archivos.tamano_maximo_mb', '25', 'Tamaño máximo de un archivo cargado');

-- Unidad y coordinación propia. Las demás coordinaciones (origen o destino de comisiones)
-- se cargan del catálogo oficial vigente; no se inventan aquí.
INSERT INTO catalogo.unidad (nombre, orden) VALUES ('Unidad de Operación de Transporte Ferroviario', 1);
INSERT INTO catalogo.coordinacion (clave, siglas, nombre, unidad_id, es_cgofp)
SELECT 'CGOFP', 'CGOFP', 'Coordinación General de Operación Ferroviaria de Pasajeros', id, true
  FROM catalogo.unidad WHERE nombre = 'Unidad de Operación de Transporte Ferroviario';

INSERT INTO catalogo.sede (nombre, orden) VALUES
  ('Cancún', 1), ('Mérida', 2), ('S.F. Campeche', 3), ('Palenque', 4), ('Chetumal', 5);

INSERT INTO catalogo.denominacion (nombre, color_hex, orden) VALUES
  ('Inspector', '#3A3FD1', 1), ('Admin', '#17161A', 2), ('SAB', '#D9DAFB', 3),
  ('CGO', '#F3E6CF', 4), ('Maquinista', '#F2B33D', 5);

INSERT INTO catalogo.nivel_salarial (clave, orden)
SELECT c, o FROM unnest(ARRAY['K22', 'M33', 'N32', 'N33', 'O33', 'P21', 'P22', 'P23', 'P31', 'P33', '9', '10', '11'])
       WITH ORDINALITY AS t(c, o);

-- Grados militares (Guardia Nacional): mismo texto para ambos géneros.
INSERT INTO catalogo.grado (ambito, grupo, abreviatura_m, abreviatura_f, nombre_m, nombre_f, nombre_neutro, orden)
SELECT 'MILITAR', g, n, n, n, n, n, o
  FROM (VALUES
    ('Generales de Guardia Nacional', 'General de División', 1), ('Generales de Guardia Nacional', 'General de Brigada', 2),
    ('Generales de Guardia Nacional', 'General Brigadier', 3),
    ('Jefes de Guardia Nacional', 'Coronel', 4), ('Jefes de Guardia Nacional', 'Teniente Coronel', 5),
    ('Jefes de Guardia Nacional', 'Mayor', 6),
    ('Oficiales de Guardia Nacional', 'Capitán Primero', 7), ('Oficiales de Guardia Nacional', 'Capitán Segundo', 8),
    ('Oficiales de Guardia Nacional', 'Teniente', 9), ('Oficiales de Guardia Nacional', 'Subteniente', 10),
    ('Tropa de Guardia Nacional', 'Sargento Primero', 11), ('Tropa de Guardia Nacional', 'Sargento Segundo', 12),
    ('Tropa de Guardia Nacional', 'Cabo', 13), ('Tropa de Guardia Nacional', 'Soldado', 14)
  ) v(g, n, o);

-- Grados académicos / tratamiento civil con forma por género.
INSERT INTO catalogo.grado (ambito, abreviatura_m, abreviatura_f, nombre_m, nombre_f, nombre_neutro, orden) VALUES
  ('ACADEMICO', 'C.',     'C.',     'Ciudadano',                     'Ciudadana',                     'Ciudadano(a)', 1),
  ('ACADEMICO', 'T.S.U.', 'T.S.U.', 'Técnico Superior Universitario', 'Técnica Superior Universitaria', 'Técnico(a) Superior Universitario(a)', 2),
  ('ACADEMICO', 'Lic.',   'Lic.',   'Licenciado',                    'Licenciada',                    'Licenciado(a)', 3),
  ('ACADEMICO', 'Ing.',   'Ing.',   'Ingeniero',                     'Ingeniera',                     'Ingeniero(a)', 4),
  ('ACADEMICO', 'Mtro.',  'Mtra.',  'Maestro',                       'Maestra',                       'Maestro(a)', 5),
  ('ACADEMICO', 'Dr.',    'Dra.',   'Doctor',                        'Doctora',                       'Doctor(a)', 6);

-- Escalones: se agregan desde el alta de personal militar (catálogo abierto).

INSERT INTO catalogo.tipo_documento (clave, nombre, orden) VALUES
  ('ACTA_NACIMIENTO', 'Acta de Nacimiento', 1),
  ('RFC', 'RFC (Constancia de Situación Fiscal)', 2),
  ('NSS', 'Número del Seguro Social (NSS)', 3),
  ('COMPROBANTE_DOMICILIO', 'Comprobante de Domicilio', 4),
  ('INE', 'Identificación oficial INE', 5);

-- Motivos de baja: lista inicial, ajustable por Recursos Humanos.
INSERT INTO catalogo.motivo_baja (clave, nombre) VALUES
  ('RENUNCIA', 'Renuncia voluntaria'),
  ('TERMINO_CONTRATO', 'Término de contrato'),
  ('RESCISION', 'Rescisión de la relación laboral'),
  ('FIN_COMISION', 'Conclusión de comisión (regreso a su coordinación)'),
  ('JUBILACION', 'Jubilación o pensión'),
  ('DEFUNCION', 'Defunción'),
  ('OTRO', 'Otro (especificar en el motivo)');

INSERT INTO catalogo.tipo_movimiento (clave, nombre) VALUES
  ('ALTA', 'Alta'),
  ('CAMBIO_DATOS', 'Actualización de datos personales'),
  ('CAMBIO_PUESTO', 'Cambio de puesto o plaza'),
  ('CAMBIO_SEDE', 'Cambio de sede'),
  ('CAMBIO_DIRECCION', 'Cambio de Dirección'),
  ('INICIO_COMISION', 'Inicio de comisión'),
  ('FIN_COMISION', 'Conclusión de comisión'),
  ('BAJA', 'Baja'),
  ('REINGRESO', 'Reingreso');

-- Incidencias: 6 tipos con las etiquetas del formulario aprobado.
INSERT INTO incidencias.tipo (clave, nombre, color_hex, usa_rango, etiqueta_folio, etiqueta_subtipo,
                              etiqueta_dato, requiere_dato, genera_cruce_vacaciones, orden) VALUES
  ('AVISO',               'Aviso de incidencia', '#C63D24', false, 'Folio del aviso',      'Motivo del aviso',          NULL,                    false, false, 1),
  ('OFICIO_COMISION',     'Oficio de comisión',  '#3A3FD1', true,  'Número de oficio',     'Tipo de comisión',          'Lugar de la comisión',  true,  false, 2),
  ('LICENCIA_ORDINARIA',  'Licencia ordinaria',  '#0F7B62', true,  'Folio de la licencia', 'Goce de sueldo',            NULL,                    false, false, 3),
  ('LICENCIA_MEDICA',     'Licencia médica',     '#1F7FA8', true,  'Folio de incapacidad', 'Institución que la expide', NULL,                    false, true,  4),
  ('AMONESTACION',        'Amonestación',        '#C27A0A', false, 'Número de oficio',     'Falta que se amonesta',     NULL,                    false, false, 5),
  ('ACTA_ADMINISTRATIVA', 'Acta administrativa', '#17161A', false, 'Número de acta',       'Motivo del acta',           'Testigos de asistencia', true, false, 6);

INSERT INTO incidencias.subtipo (tipo_id, nombre, orden)
SELECT t.id, s.nombre, s.orden
  FROM incidencias.tipo t
  JOIN (VALUES
    ('AVISO', 'Falta injustificada', 1), ('AVISO', 'Retardo', 2), ('AVISO', 'Omisión de registro', 3), ('AVISO', 'Salida anticipada', 4),
    ('OFICIO_COMISION', 'Apoyo operativo', 1), ('OFICIO_COMISION', 'Capacitación', 2), ('OFICIO_COMISION', 'Supervisión', 3),
    ('OFICIO_COMISION', 'Representación institucional', 4),
    ('LICENCIA_ORDINARIA', 'Con goce de sueldo', 1), ('LICENCIA_ORDINARIA', 'Sin goce de sueldo', 2),
    ('LICENCIA_MEDICA', 'ISSSTE', 1), ('LICENCIA_MEDICA', 'IMSS', 2), ('LICENCIA_MEDICA', 'Servicio médico militar', 3),
    ('LICENCIA_MEDICA', 'Médico particular', 4),
    ('AMONESTACION', 'Faltas reiteradas', 1), ('AMONESTACION', 'Retardos acumulados', 2),
    ('AMONESTACION', 'Incumplimiento de funciones', 3), ('AMONESTACION', 'Conducta indebida', 4),
    ('ACTA_ADMINISTRATIVA', 'Abandono de labores', 1), ('ACTA_ADMINISTRATIVA', 'Daño a equipo', 2),
    ('ACTA_ADMINISTRATIVA', 'Incumplimiento de protocolo', 3), ('ACTA_ADMINISTRATIVA', 'Altercado en servicio', 4)
  ) s(tipo, nombre, orden) ON s.tipo = t.clave;

-- Semestres y feriados LFT (art. 74) de 2026 y 2027.
-- Los inhábiles de la empresa (p. ej. jueves y viernes santo, 24 y 31 de diciembre) los
-- captura Recursos Humanos cada año con su fundamento; no se siembran aquí.
INSERT INTO vacaciones.semestre (anio, numero)
SELECT a, n FROM generate_series(2026, 2027) a, (VALUES (1), (2)) v(n);

INSERT INTO vacaciones.dia_inhabil (fecha, nombre, tipo, alcance, fundamento)
SELECT f.fecha, f.nombre, 'FERIADO_LFT', 'TODOS', 'Ley Federal del Trabajo, art. 74'
  FROM generate_series(2026, 2027) a, vacaciones.feriados_lft(a) f;

-- =============================================================================
-- ORGANIGRAMA DE LA CGOFP
-- =============================================================================
-- Áreas (tomadas de la estructura aprobada en el prototipo de Colaboradores)
INSERT INTO org.area (padre_id, tipo, clave, nombre, nombre_corto, coordinacion_id, orden)
SELECT NULL, 'COORDINACION_GENERAL', 'cg', 'Coordinación General de Operación Ferroviaria de Pasajeros', 'Coordinación General', id, 0
  FROM catalogo.coordinacion WHERE es_cgofp;
-- Los niveles se insertan en orden para que cada padre exista antes que sus hijos.
CREATE TEMP TABLE _area_seed (padre text, tipo text, clave text, numero smallint, nombre text, nombre_corto text, orden smallint) ON COMMIT DROP;
INSERT INTO _area_seed VALUES
  ('cg', 'DIRECCION', 'dgrt', 1, 'Dirección de Gestión de Recursos Técnicos Ferroviarios de Transporte de Pasajeros', 'Recursos Técnicos', 1),
  ('dgrt', 'GERENCIA', 'g11', NULL, 'Gerencia de Gestión de Equipo Ferroviario de Pasajeros', NULL, 1),
  ('g11', 'SUBGERENCIA', 's111', NULL, 'Subgerencia de Control de Equipo Ferroviario de Pasajeros', NULL, 1),
  ('g11', 'SUBGERENCIA', 's112', NULL, 'Subgerencia de Inspección y Aseguramiento Operativo del Equipo Ferroviario de Pasajeros', NULL, 2),
  ('dgrt', 'GERENCIA', 'g12', NULL, 'Gerencia de Gestión de Supervisores', NULL, 2),
  ('g12', 'SUBGERENCIA', 's121', NULL, 'Subgerencia de Control de Supervisores y Especialistas', NULL, 1),
  ('dgrt', 'GERENCIA', 'g13', NULL, 'Gerencia de Gestión de Maquinista', NULL, 3),
  ('g13', 'SUBGERENCIA', 's131', NULL, 'Subgerencia de Control de Maquinistas', NULL, 1),
  ('cg', 'DIRECCION', 'dppo', 2, 'Dirección de Planeación y Programación de Operaciones Ferroviarias de Pasajeros', 'Planeación y Programación', 2),
  ('dppo', 'GERENCIA', 'g21', NULL, 'Gerencia de Planeación de las Operaciones Ferroviarias de Pasajeros', NULL, 1),
  ('g21', 'SUBGERENCIA', 's211', NULL, 'Subgerencia de Gestión de Calidad, Análisis y Estadística de Operaciones', NULL, 1),
  ('g21', 'SUBGERENCIA', 's212', NULL, 'Subgerencia de Planificación de las Operaciones Ferroviarias de Pasajeros', NULL, 2),
  ('dppo', 'GERENCIA', 'g22', NULL, 'Gerencia de Integración y Programación de las Operaciones', NULL, 2),
  ('g22', 'SUBGERENCIA', 's221', NULL, 'Subgerencia de Integración de las Operaciones Ferroviarias de Pasajeros', NULL, 1),
  ('g22', 'SUBGERENCIA', 's222', NULL, 'Subgerencia de Programación y Control de las Operaciones Ferroviarias de Pasajeros', NULL, 2),
  ('cg', 'DIRECCION', 'dgo', 3, 'Dirección de Gestión de Operaciones Ferroviarias de Pasajeros (CGO)', 'Gestión de Operaciones (CGO)', 3),
  ('dgo', 'GERENCIA', 'g31', NULL, 'Gerencia de Coordinación y Seguimiento de las Operaciones', NULL, 1),
  ('g31', 'SUBGERENCIA', 's311', NULL, 'Subgerencia de Seguimiento de Operaciones Ferroviarias de Pasajeros', NULL, 1),
  ('g31', 'SUBGERENCIA', 's312', NULL, 'Subgerencia de Registro y Evaluación de Operaciones Ferroviarias de Pasajeros', NULL, 2),
  ('dgo', 'GERENCIA', 'g32', NULL, 'Gerencia de Control de Incidencias', NULL, 2),
  ('g32', 'SUBGERENCIA', 's321', NULL, 'Subgerencia de Incidencias de Servicios y Operacionales', NULL, 1),
  ('g32', 'SUBGERENCIA', 's322', NULL, 'Subgerencia de Comunicación y Enlace de Operación Ferroviaria de Pasajeros', NULL, 2);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['DIRECCION','GERENCIA','SUBGERENCIA'] LOOP
    INSERT INTO org.area (padre_id, tipo, clave, numero, nombre, nombre_corto, coordinacion_id, orden)
    SELECT p.id, s.tipo, s.clave, s.numero, s.nombre, s.nombre_corto, p.coordinacion_id, s.orden
      FROM _area_seed s JOIN org.area p ON p.clave = s.padre
     WHERE s.tipo = t;
  END LOOP;
END $$;

-- Puestos: titular de cada área + puestos operativos.
-- UNICA = titular único (plaza «U»); MULTIPLAZA = plazas A1, A2…
CREATE TEMP TABLE _puesto_seed (area text, clave text, nombre text, es_titular boolean, tipo_plaza text,
                                denominacion text, jefe text, requiere_jefe boolean, orden smallint) ON COMMIT DROP;
INSERT INTO _puesto_seed VALUES
  ('cg', 'cg_tit', 'Coordinador de la Operación Ferroviaria de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('dgrt', 'dgrt_tit', 'Director(a) de Gestión de Recursos Técnicos Ferroviarios de Transporte de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('g11', 'g11_tit', 'Gerente de Gestión de Equipo Ferroviario de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s111', 's111_tit', 'Subgerente de Control de Equipo Ferroviario de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s111', 'p_seg', 'Enlace Técnico de Seguimiento a la Programación de Equipo Ferroviario', false, 'UNICA', 'Inspector', NULL, false, 1),
  ('s112', 's112_tit', 'Subgerente de Inspección y Aseguramiento Operativo del Equipo Ferroviario de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s112', 'p_rev', 'Enlace Técnico de Revisión Operacional del Equipo Ferroviario', false, 'UNICA', 'Inspector', NULL, false, 1),
  ('s112', 'p_est', 'Enlace Administrativo de Estadísticas de Inspección a Equipo Ferroviario', false, 'UNICA', 'Inspector', NULL, false, 2),
  ('g12', 'g12_tit', 'Gerente de Gestión de Supervisores', true, 'UNICA', NULL, NULL, false, 0),
  ('s121', 's121_tit', 'Subgerente de Control de Supervisores y Especialistas', true, 'UNICA', NULL, NULL, false, 0),
  ('s121', 'p_atp', 'Enlace Técnico de Atención a Pasajeros', false, 'MULTIPLAZA', 'SAB', NULL, false, 1),
  ('g13', 'g13_tit', 'Gerente de Gestión de Maquinista', true, 'UNICA', NULL, NULL, false, 0),
  ('s131', 's131_tit', 'Subgerente de Control de Maquinistas', true, 'MULTIPLAZA', NULL, NULL, false, 0),
  ('s131', 'p_maq', 'Técnico Especializado de Operadores de Equipo Ferroviario de Pasajeros', false, 'MULTIPLAZA', 'Maquinista', 's131_tit', true, 1),
  ('dppo', 'dppo_tit', 'Director(a) de Planeación y Programación de Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('g21', 'g21_tit', 'Gerente de Planeación de las Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s211', 's211_tit', 'Subgerente de Gestión de Calidad, Análisis y Estadística de Operaciones', true, 'UNICA', NULL, NULL, false, 0),
  ('s211', 'p_can', 'Enlace Técnico de Control y Análisis de las Operaciones Ferroviarias', false, 'UNICA', 'Admin', NULL, false, 1),
  ('s211', 'p_esf', 'Enlace Técnico de Estadísticas Ferroviarias de Pasajeros', false, 'UNICA', 'Admin', NULL, false, 2),
  ('s211', 'p_cal', 'Enlace Técnico de Control de Calidad Operacional Ferroviaria de Pasajeros', false, 'UNICA', 'Admin', NULL, false, 3),
  ('s211', 'p_rde', 'Operativo Técnico de Registro de Datos Estadísticos Ferroviaria de Pasajeros', false, 'UNICA', 'Admin', NULL, false, 4),
  ('s212', 's212_tit', 'Subgerente de Planificación de las Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s212', 'p_epl', 'Enlace Técnico de Estructura de Planeación Operacional Ferroviario de Pasajeros', false, 'MULTIPLAZA', 'Admin', NULL, false, 1),
  ('s212', 'p_opl', 'Operativo Técnico de Estructura de Planeación Operacional Ferroviario de Pasajeros', false, 'UNICA', 'Admin', NULL, false, 2),
  ('g22', 'g22_tit', 'Gerente de Integración y Programación de las Operaciones', true, 'UNICA', NULL, NULL, false, 0),
  ('s221', 's221_tit', 'Subgerente de Integración de las Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s221', 'p_int', 'Enlace Técnico de Integración de Datos Operativos Ferroviarios de Pasajeros', false, 'UNICA', 'Admin', NULL, false, 1),
  ('s221', 'p_ana', 'Operativo Técnico de Análisis de Datos en Operaciones Ferroviarias', false, 'UNICA', 'Admin', NULL, false, 2),
  ('s222', 's222_tit', 'Subgerente de Programación y Control de las Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s222', 'p_ope', 'Enlace Técnico de las Operaciones Ferroviarias de Pasajeros', false, 'UNICA', 'CGO', NULL, false, 1),
  ('s222', 'p_log', 'Enlace Técnico de Logística de las Operaciones Ferroviarias de Pasajeros', false, 'UNICA', 'Admin', NULL, false, 2),
  ('s222', 'p_spr', 'Operativo Técnico de Seguimiento de la Programación Ferroviaria de Pasajeros', false, 'UNICA', 'CGO', NULL, false, 3),
  ('dgo', 'dgo_tit', 'Director(a) de Gestión de Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('g31', 'g31_tit', 'Gerente de Coordinación y Seguimiento de las Operaciones', true, 'UNICA', NULL, NULL, false, 0),
  ('s311', 's311_tit', 'Subgerente de Seguimiento de Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s311', 'p_mon', 'Enlace Administrativo de Monitoreo de Operaciones Ferroviarias', false, 'UNICA', 'CGO', NULL, false, 1),
  ('s312', 's312_tit', 'Subgerente de Registro y Evaluación de Operaciones Ferroviarias de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s312', 'p_rep', 'Enlace Técnico de Control de Reportes del Servicio Ferroviario', false, 'UNICA', 'CGO', NULL, false, 1),
  ('s312', 'p_eva', 'Enlace Administrativo de Evaluación del Servicio Ferroviario', false, 'UNICA', 'CGO', NULL, false, 2),
  ('g32', 'g32_tit', 'Gerente de Control de Incidencias', true, 'UNICA', NULL, NULL, false, 0),
  ('s321', 's321_tit', 'Subgerente de Incidencias de Servicios y Operacionales', true, 'UNICA', NULL, NULL, false, 0),
  ('s321', 'p_val', 'Enlace Técnico de Valoración de Incidencias Ferroviarias', false, 'UNICA', 'CGO', NULL, false, 1),
  ('s321', 'p_rin', 'Enlace Técnico de Registro de Incidencias Ferroviarias de Pasajeros', false, 'UNICA', 'CGO', NULL, false, 2),
  ('s322', 's322_tit', 'Subgerente de Comunicación y Enlace de Operación Ferroviaria de Pasajeros', true, 'UNICA', NULL, NULL, false, 0),
  ('s322', 'p_com', 'Enlace Técnico de Comunicación de las Operaciones Ferroviarias', false, 'UNICA', 'CGO', NULL, false, 1),
  ('s322', 'p_ces', 'Enlace Especializado de Comunicación Estratégica de Operaciones Ferroviarias', false, 'UNICA', 'CGO', NULL, false, 2);

INSERT INTO org.puesto (area_id, clave, nombre, es_titular, tipo_plaza, denominacion_id, orden)
SELECT a.id, s.clave, s.nombre, s.es_titular, s.tipo_plaza, d.id, s.orden
  FROM _puesto_seed s
  JOIN org.area a ON a.clave = s.area
  LEFT JOIN catalogo.denominacion d ON d.nombre = s.denominacion;

UPDATE org.puesto p SET jefe_puesto_id = j.id, requiere_jefe_plaza = true
  FROM _puesto_seed s JOIN org.puesto j ON j.clave = s.jefe
 WHERE p.clave = s.clave AND s.requiere_jefe;

-- Plazas: una «U» por cada puesto de titular único.
INSERT INTO org.plaza (puesto_id, tipo_plaza, codigo)
SELECT id, 'UNICA', 'U' FROM org.puesto WHERE tipo_plaza = 'UNICA';

-- Subgerencia de Control de Maquinistas: dos subgerentes (A1 y A2).
INSERT INTO org.plaza (puesto_id, tipo_plaza, codigo)
SELECT p.id, 'MULTIPLAZA', c FROM org.puesto p, unnest(ARRAY['A1', 'A2']) c WHERE p.clave = 's131_tit';

-- Las plazas A# de los puestos operativos multiplaza se cargan con la plantilla autorizada
-- (no se inventa su número aquí). Ejemplo:
--   INSERT INTO org.plaza (puesto_id, tipo_plaza, codigo)
--   SELECT id, 'MULTIPLAZA', 'A' || g FROM org.puesto, generate_series(1, <n>) g WHERE clave = 'p_maq';

COMMIT;
