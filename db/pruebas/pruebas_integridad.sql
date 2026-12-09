-- =============================================================================
-- Centro de Control de CGOFP · Pruebas de integridad y flujos
-- DATOS DE PRUEBA SINTÉTICOS: nombres, CURP, RFC y números de empleado inventados.
-- Ejecutar SOLO en una base desechable, después de 01–04:
--   psql -d scc_prueba -v ON_ERROR_STOP=1 -f db/pruebas/pruebas_integridad.sql
-- Fechas pensadas para correr antes de 2027-01-11 (los periodos de prueba son de 2027).
-- =============================================================================
\set ON_ERROR_STOP 1
SET client_min_messages = notice;

-- Afirmación: la sentencia DEBE fallar. Corre en una subtransacción, sin efectos.
CREATE FUNCTION pg_temp.debe_fallar(p_caso text, p_sql text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_msg text;
BEGIN
    BEGIN
        SET CONSTRAINTS ALL IMMEDIATE;
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        v_msg := SQLERRM;
    END;
    IF v_msg IS NULL THEN
        RAISE EXCEPTION 'FALLA DE PRUEBA — se esperaba un rechazo: %', p_caso;
    END IF;
    RAISE NOTICE '✔ rechazado · % → %', p_caso, v_msg;
END $$;

CREATE FUNCTION pg_temp.afirmar(p_caso text, p_ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN
        RAISE EXCEPTION 'FALLA DE PRUEBA: %', p_caso;
    END IF;
    RAISE NOTICE '✔ %', p_caso;
END $$;

CREATE FUNCTION pg_temp.col(p_num text) RETURNS bigint LANGUAGE sql AS
$$ SELECT id FROM personal.colaborador WHERE numero_empleado = p_num $$;
CREATE FUNCTION pg_temp.plaza(p_puesto text, p_codigo text) RETURNS bigint LANGUAGE sql AS
$$ SELECT pl.id FROM org.plaza pl JOIN org.puesto pu ON pu.id = pl.puesto_id WHERE pu.clave = p_puesto AND pl.codigo = p_codigo $$;
CREATE FUNCTION pg_temp.area(p_clave text) RETURNS bigint LANGUAGE sql AS
$$ SELECT id FROM org.area WHERE clave = p_clave $$;
CREATE FUNCTION pg_temp.sede(p_nombre text) RETURNS smallint LANGUAGE sql AS
$$ SELECT id FROM catalogo.sede WHERE nombre = p_nombre $$;

-- ---------------------------------------------------------------------------
-- Preparación
-- ---------------------------------------------------------------------------
INSERT INTO core.usuario (correo, nombre, hash_contrasena, rol_id)
SELECT 'admin.prueba@ejemplo.test', 'Administrador de prueba', '$argon2id$prueba', id FROM core.rol WHERE clave = 'administrador';
SELECT set_config('app.usuario_id', (SELECT id::text FROM core.usuario WHERE correo = 'admin.prueba@ejemplo.test'), false);

INSERT INTO catalogo.unidad (nombre) VALUES ('Unidad de Prueba');
INSERT INTO catalogo.coordinacion (clave, siglas, nombre, unidad_id)
SELECT 'CGPRUEBA', 'CGPRUEBA', 'Coordinación General de Prueba', id FROM catalogo.unidad WHERE nombre = 'Unidad de Prueba';
INSERT INTO catalogo.escalon (clave) VALUES ('ESCALÓN DE PRUEBA');

-- Plazas A1–A3 del puesto de maquinistas (en producción vienen de la plantilla autorizada)
INSERT INTO org.plaza (puesto_id, tipo_plaza, codigo)
SELECT id, 'MULTIPLAZA', 'A' || g FROM org.puesto, generate_series(1, 3) g WHERE clave = 'p_maq';

INSERT INTO core.archivo (storage_key, nombre_original, mime_type, tamano_bytes, sha256) VALUES
  ('pruebas/oficio.pdf', 'oficio.pdf', 'application/pdf', 1024, repeat('a', 64)),
  ('pruebas/licencia.pdf', 'licencia.pdf', 'application/pdf', 2048, repeat('b', 64)),
  ('pruebas/foto.jpg', 'foto.jpg', 'image/jpeg', 512, repeat('c', 64)),
  ('pruebas/carga.xlsx', 'carga.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 4096, repeat('d', 64));

-- Colaboradores sintéticos
INSERT INTO personal.colaborador (numero_empleado, nombre, apellido_paterno, apellido_materno, sexo, curp, rfc,
       fecha_nacimiento, fecha_ingreso, tipo_personal, tipo_contrato, grado_id, matricula_militar, escalon_id,
       vinculo, coordinacion_origen_id, puesto_origen_texto, denominacion_id)
SELECT v.num, v.nom, v.ap, v.am, v.sexo, v.curp, v.rfc, v.nac::date, v.ing::date, v.tp, 'ESTRUCTURAL',
       (SELECT id FROM catalogo.grado WHERE nombre_m = v.grado), v.mat,
       CASE WHEN v.tp = 'MILITAR' THEN (SELECT id FROM catalogo.escalon LIMIT 1) END,
       v.vin, (SELECT id FROM catalogo.coordinacion WHERE clave = v.coord), v.porig,
       (SELECT id FROM catalogo.denominacion WHERE nombre = v.den)
  FROM (VALUES
    ('90001', 'Ana',    'Prueba', 'Coordinadora', 'M', 'PUCA800101MYNRRN01', 'PUCA800101AB1', '1980-01-01', '2023-01-02', 'CIVIL',   'Maestro',  NULL,      'PROPIO',  'CGOFP',    NULL,                  'Admin'),
    ('90002', 'Beto',   'Prueba', 'Director',     'H', 'PUDB820202HYNRRT02', 'PUDB820202AB2', '1982-02-02', '2023-01-02', 'CIVIL',   'Ingeniero', NULL,     'PROPIO',  'CGOFP',    NULL,                  'Admin'),
    ('90003', 'Carla',  'Prueba', 'Subgerente',   'M', 'PUSC850303MYNRBR03', 'PUSC850303AB3', '1985-03-03', '2023-06-01', 'CIVIL',   'Licenciado', NULL,    'PROPIO',  'CGOFP',    NULL,                  'Maquinista'),
    ('90004', 'Diego',  'Prueba', 'Maquinista',   'H', 'PUMD900404HYNRQG04', 'PUMD900404AB4', '1990-04-04', '2024-03-01', 'MILITAR', 'Teniente', 'MAT-PRB-1', 'PROPIO', 'CGOFP',   NULL,                  'Maquinista'),
    ('90005', 'Elena',  'Prueba', 'Externa',      'M', 'PUEE910505MYNRXL05', 'PUEE910505AB5', '1991-05-05', '2022-09-01', 'CIVIL',   'Licenciado', NULL,    'EXTERNO', 'CGPRUEBA', 'Analista de origen',  'Admin'),
    ('90006', 'Fabián', 'Prueba', 'Enviado',      'H', 'PUEF920606HYNRNB06', 'PUEF920606AB6', '1992-06-06', '2023-02-01', 'CIVIL',   'Ciudadano', NULL,     'PROPIO',  'CGOFP',    NULL,                  'CGO'),
    ('90007', 'Gaby',   'Prueba', 'Nueva',        'M', 'PUNG000707MYNRVB07', 'PUNG000707AB7', '2000-07-07', '2026-08-15', 'CIVIL',   'Licenciado', NULL,    'PROPIO',  'CGOFP',    NULL,                  'CGO')
  ) v(num, nom, ap, am, sexo, curp, rfc, nac, ing, tp, grado, mat, vin, coord, porig, den);

INSERT INTO personal.asignacion (colaborador_id, plaza_id, area_id, sede_id, jefe_plaza_id, puesto_libre_texto, fecha_inicio)
VALUES
  (pg_temp.col('90001'), pg_temp.plaza('cg_tit', 'U'),     pg_temp.area('cg'),   pg_temp.sede('Mérida'), NULL, NULL, '2023-01-02'),
  (pg_temp.col('90002'), pg_temp.plaza('dgrt_tit', 'U'),   pg_temp.area('dgrt'), pg_temp.sede('Mérida'), NULL, NULL, '2023-01-02'),
  (pg_temp.col('90003'), pg_temp.plaza('s131_tit', 'A1'),  pg_temp.area('s131'), pg_temp.sede('Cancún'), NULL, NULL, '2023-06-01'),
  (pg_temp.col('90004'), pg_temp.plaza('p_maq', 'A1'),     pg_temp.area('s131'), pg_temp.sede('Cancún'), pg_temp.plaza('s131_tit', 'A1'), NULL, '2024-03-01'),
  (pg_temp.col('90005'), NULL,                             pg_temp.area('s222'), pg_temp.sede('Mérida'), NULL, 'Apoyo de programación', '2026-01-15'),
  (pg_temp.col('90006'), pg_temp.plaza('p_ope', 'U'),      pg_temp.area('s222'), pg_temp.sede('Mérida'), NULL, NULL, '2023-02-01'),
  (pg_temp.col('90007'), pg_temp.plaza('p_mon', 'U'),      pg_temp.area('s311'), pg_temp.sede('Chetumal'), NULL, NULL, '2026-08-15');

INSERT INTO personal.comision (colaborador_id, sentido, coordinacion_id, fecha_inicio, fecha_fin_prevista, oficio_folio, oficio_archivo_id)
VALUES
  (pg_temp.col('90005'), 'RECIBIDA', (SELECT id FROM catalogo.coordinacion WHERE clave = 'CGPRUEBA'), '2026-01-15', '2026-12-31', 'OF-PRB-1', 1),
  (pg_temp.col('90006'), 'ENVIADA',  (SELECT id FROM catalogo.coordinacion WHERE clave = 'CGPRUEBA'), '2026-10-01', '2027-03-31', 'OF-PRB-2', 1);

SELECT pg_temp.afirmar('Comisionados quedan con estatus COMISIONADO',
    (SELECT bool_and(estatus = 'COMISIONADO') FROM personal.colaborador WHERE numero_empleado IN ('90005', '90006')));
SELECT pg_temp.afirmar('Titular de la Dirección 1 = 90002', org.titular_de(pg_temp.area('dgrt')) = pg_temp.col('90002'));

-- ---------------------------------------------------------------------------
-- Restricciones de COLABORADORES y ESTRUCTURA
-- ---------------------------------------------------------------------------
SELECT pg_temp.debe_fallar('CURP con formato inválido',
  $q$UPDATE personal.colaborador SET curp = 'ABC123' WHERE numero_empleado = '90001'$q$);
SELECT pg_temp.debe_fallar('RFC de 12 caracteres',
  $q$UPDATE personal.colaborador SET rfc = 'PUCA800101AB' WHERE numero_empleado = '90001'$q$);
SELECT pg_temp.debe_fallar('CURP duplicada',
  $q$UPDATE personal.colaborador SET curp = 'PUCA800101MYNRRN01' WHERE numero_empleado = '90002'$q$);
SELECT pg_temp.debe_fallar('Número de empleado con letras',
  $q$UPDATE personal.colaborador SET numero_empleado = 'A9001' WHERE numero_empleado = '90001'$q$);
SELECT pg_temp.debe_fallar('Militar sin matrícula',
  $q$UPDATE personal.colaborador SET matricula_militar = NULL WHERE numero_empleado = '90004'$q$);
SELECT pg_temp.debe_fallar('Civil con matrícula militar',
  $q$UPDATE personal.colaborador SET matricula_militar = 'X1' WHERE numero_empleado = '90001'$q$);
SELECT pg_temp.debe_fallar('Civil con grado militar',
  $q$UPDATE personal.colaborador SET grado_id = (SELECT id FROM catalogo.grado WHERE nombre_m = 'Coronel') WHERE numero_empleado = '90001'$q$);
SELECT pg_temp.debe_fallar('Externo con coordinación CGOFP',
  $q$UPDATE personal.colaborador SET coordinacion_origen_id = (SELECT id FROM catalogo.coordinacion WHERE es_cgofp) WHERE numero_empleado = '90005'$q$);
SELECT pg_temp.debe_fallar('Puesto de origen en texto para personal propio',
  $q$UPDATE personal.colaborador SET puesto_origen_texto = 'X' WHERE numero_empleado = '90001'$q$);
SELECT pg_temp.debe_fallar('BAJA sin fecha de baja',
  $q$UPDATE personal.colaborador SET estatus = 'BAJA' WHERE numero_empleado = '90001'$q$);
SELECT pg_temp.debe_fallar('Gerencia colgada directo de la Coordinación General',
  $q$INSERT INTO org.area (padre_id, tipo, clave, nombre, coordinacion_id)
     SELECT id, 'GERENCIA', 'gx', 'Gerencia X', coordinacion_id FROM org.area WHERE clave = 'cg'$q$);
SELECT pg_temp.debe_fallar('Segunda plaza «U» en un puesto de titular único',
  $q$INSERT INTO org.plaza (puesto_id, tipo_plaza, codigo) SELECT id, 'UNICA', 'U' FROM org.puesto WHERE clave = 'p_ope'$q$);
SELECT pg_temp.debe_fallar('Plaza A1 en un puesto de titular único',
  $q$INSERT INTO org.plaza (puesto_id, tipo_plaza, codigo) SELECT id, 'UNICA', 'A1' FROM org.puesto WHERE clave = 'p_ope'$q$);
SELECT pg_temp.debe_fallar('Puesto de maquinistas convertido a titular único',
  $q$UPDATE org.puesto SET tipo_plaza = 'UNICA' WHERE clave = 'p_maq'$q$);
SELECT pg_temp.debe_fallar('Subgerencia de Maquinistas convertida a titular único',
  $q$UPDATE org.puesto SET tipo_plaza = 'UNICA' WHERE clave = 's131_tit'$q$);
SELECT pg_temp.debe_fallar('Maquinista sin subgerente A1/A2',
  $q$UPDATE personal.asignacion SET jefe_plaza_id = NULL WHERE colaborador_id = pg_temp.col('90004')$q$);
SELECT pg_temp.debe_fallar('Maquinista ligado a una plaza que no es de la Subgerencia',
  $q$UPDATE personal.asignacion SET jefe_plaza_id = pg_temp.plaza('dgrt_tit', 'U') WHERE colaborador_id = pg_temp.col('90004')$q$);
SELECT pg_temp.debe_fallar('Dos personas en la misma plaza al mismo tiempo',
  $q$INSERT INTO personal.asignacion (colaborador_id, plaza_id, area_id, sede_id, fecha_inicio, fecha_fin)
     VALUES (pg_temp.col('90007'), pg_temp.plaza('p_ope', 'U'), pg_temp.area('s222'), pg_temp.sede('Mérida'), '2026-01-01', '2026-03-01')$q$);
SELECT pg_temp.debe_fallar('Dos adscripciones vigentes para la misma persona',
  $q$INSERT INTO personal.asignacion (colaborador_id, plaza_id, area_id, sede_id, fecha_inicio)
     VALUES (pg_temp.col('90001'), pg_temp.plaza('p_can', 'U'), pg_temp.area('s211'), pg_temp.sede('Mérida'), '2026-12-01')$q$);
SELECT pg_temp.debe_fallar('Personal propio sin plaza',
  $q$UPDATE personal.asignacion SET plaza_id = NULL, puesto_libre_texto = 'X' WHERE colaborador_id = pg_temp.col('90001')$q$);
SELECT pg_temp.debe_fallar('Comisión RECIBIDA para personal propio',
  $q$INSERT INTO personal.comision (colaborador_id, sentido, coordinacion_id, fecha_inicio)
     VALUES (pg_temp.col('90001'), 'RECIBIDA', (SELECT id FROM catalogo.coordinacion WHERE clave = 'CGPRUEBA'), '2026-12-01')$q$);
SELECT pg_temp.debe_fallar('Comisión ENVIADA hacia la propia CGOFP',
  $q$INSERT INTO personal.comision (colaborador_id, sentido, coordinacion_id, fecha_inicio)
     VALUES (pg_temp.col('90001'), 'ENVIADA', (SELECT id FROM catalogo.coordinacion WHERE es_cgofp), '2026-12-01')$q$);
SELECT pg_temp.debe_fallar('Comisiones empalmadas',
  $q$INSERT INTO personal.comision (colaborador_id, sentido, coordinacion_id, fecha_inicio, fecha_fin_prevista)
     VALUES (pg_temp.col('90006'), 'ENVIADA', (SELECT id FROM catalogo.coordinacion WHERE clave = 'CGPRUEBA'), '2027-01-01', '2027-02-01')$q$);

-- ---------------------------------------------------------------------------
-- VACACIONES
-- ---------------------------------------------------------------------------
SELECT pg_temp.afirmar('Derecho 2026-S2 de la persona que ingresó el 15/08/2026 = 0',
    (vacaciones.derecho(pg_temp.col('90007'), 2026, 2)).dias = 0);
SELECT pg_temp.afirmar('Derecho 2027-S1 de la misma persona = 10, a partir del 15/02/2027',
    (SELECT dias = 10 AND disponible_desde = DATE '2027-02-15' FROM vacaciones.derecho(pg_temp.col('90007'), 2027, 1)));
SELECT pg_temp.afirmar('Fin de 5 días hábiles desde el 29/01/2027 salta el feriado del 01/02 → 05/02',
    vacaciones.fecha_fin_por_dias(pg_temp.col('90004'), '2027-01-29', 5) = DATE '2027-02-05');

-- Periodos 1 y 2 de 2027 para el maquinista (10 días del semestre)
INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
VALUES (pg_temp.col('90004'), 2027, 1, 1, 5, '2027-01-11', '2027-01-15', 'CAPTURA'),
       (pg_temp.col('90004'), 2027, 2, 2, 5, '2027-03-22', '2027-03-26', 'CAPTURA');
-- Periodos 3+4 unidos (10 días) para la Coordinadora
INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
VALUES (pg_temp.col('90001'), 2027, 3, 4, 10, '2027-07-05', '2027-07-16', 'CAPTURA');
SELECT pg_temp.afirmar('Saldo 2027-S1 del maquinista = 0', vacaciones.saldo(pg_temp.col('90004'), 2027, 1) = 0);

SELECT pg_temp.debe_fallar('Unir Periodos 2 y 3 (cruzan semestre)',
  $q$INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
     VALUES (pg_temp.col('90002'), 2027, 2, 3, 10, '2027-06-21', '2027-07-02', 'CAPTURA')$q$);
SELECT pg_temp.debe_fallar('Periodo de 5 días que en realidad tiene 4 hábiles (incluye feriado)',
  $q$INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
     VALUES (pg_temp.col('90002'), 2027, 1, 1, 5, '2027-01-29', '2027-02-04', 'CAPTURA')$q$);
SELECT pg_temp.debe_fallar('Periodo que inicia en sábado',
  $q$INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
     VALUES (pg_temp.col('90002'), 2027, 1, 1, 5, '2027-01-09', '2027-01-15', 'CAPTURA')$q$);
-- Ajuste manual: el Director solo tiene 5 días en 2027-S1 (p. ej. por resolución de RH)
INSERT INTO vacaciones.derecho_semestral (colaborador_id, anio, semestre, dias_derecho, disponible_desde, regla, es_ajuste_manual)
VALUES (pg_temp.col('90002'), 2027, 1, 5, '2027-01-01', 'Ajuste de prueba: 5 días', true);
SELECT pg_temp.debe_fallar('Exceder el derecho del semestre (10 días con derecho a 5)',
  $q$INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
     VALUES (pg_temp.col('90002'), 2027, 1, 2, 10, '2027-01-18', '2027-01-29', 'CAPTURA')$q$);
SELECT pg_temp.debe_fallar('Repetir el Periodo 1 con otras fechas',
  $q$INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
     VALUES (pg_temp.col('90001'), 2027, 1, 1, 5, '2027-01-18', '2027-01-22', 'CAPTURA'),
            (pg_temp.col('90001'), 2027, 1, 2, 10, '2027-02-08', '2027-02-19', 'CAPTURA')$q$);
SELECT pg_temp.debe_fallar('Vacaciones antes de cumplir 6 meses',
  $q$INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
     VALUES (pg_temp.col('90007'), 2027, 1, 1, 5, '2027-02-08', '2027-02-12', 'CAPTURA')$q$);
SELECT pg_temp.debe_fallar('Periodo 3 con fechas del primer semestre',
  $q$INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles, fecha_inicio, fecha_fin, origen)
     VALUES (pg_temp.col('90002'), 2027, 3, 3, 5, '2027-05-03', '2027-05-07', 'CAPTURA')$q$);

-- Inhábil de empresa solo para la sede Mérida
INSERT INTO vacaciones.dia_inhabil (fecha, nombre, tipo, alcance, fundamento)
VALUES ('2027-03-25', 'Inhábil de prueba (Mérida)', 'INHABIL_EMPRESA', 'FILTRADO', 'Prueba');
INSERT INTO vacaciones.dia_inhabil_filtro (dia_inhabil_id, sede_id)
SELECT id, pg_temp.sede('Mérida') FROM vacaciones.dia_inhabil WHERE nombre = 'Inhábil de prueba (Mérida)';
SELECT pg_temp.afirmar('Inhábil filtrado aplica en Mérida y no en Cancún',
    vacaciones.es_dia_inhabil(pg_temp.col('90001'), '2027-03-25') AND NOT vacaciones.es_dia_inhabil(pg_temp.col('90004'), '2027-03-25'));

-- ---------------------------------------------------------------------------
-- INCIDENCIAS y CRUCE licencia médica × vacaciones
-- ---------------------------------------------------------------------------
SELECT pg_temp.debe_fallar('Incidencia con término anterior al inicio',
  $q$INSERT INTO incidencias.incidencia (tipo_id, colaborador_id, folio, fecha_registro, fecha_inicio, fecha_fin, observaciones, archivo_id)
     SELECT id, pg_temp.col('90004'), 'LO-PRB-001', current_date, '2027-01-10', '2027-01-05', 'Observación de prueba larga', 2
       FROM incidencias.tipo WHERE clave = 'LICENCIA_ORDINARIA'$q$);
SELECT pg_temp.debe_fallar('Incidencia respaldada con una imagen en lugar de PDF',
  $q$INSERT INTO incidencias.incidencia (tipo_id, colaborador_id, folio, fecha_registro, fecha_inicio, fecha_fin, observaciones, archivo_id)
     SELECT id, pg_temp.col('90004'), 'AV-PRB-001', current_date, '2026-12-01', '2026-12-01', 'Observación de prueba larga', 3
       FROM incidencias.tipo WHERE clave = 'AVISO'$q$);
SELECT pg_temp.debe_fallar('Observaciones de menos de 10 caracteres',
  $q$INSERT INTO incidencias.incidencia (tipo_id, colaborador_id, folio, fecha_registro, fecha_inicio, fecha_fin, observaciones, archivo_id)
     SELECT id, pg_temp.col('90004'), 'AV-PRB-002', current_date, '2026-12-01', '2026-12-01', 'corta', 1
       FROM incidencias.tipo WHERE clave = 'AVISO'$q$);
SELECT pg_temp.debe_fallar('Acta administrativa sin testigos',
  $q$INSERT INTO incidencias.incidencia (tipo_id, colaborador_id, folio, fecha_registro, fecha_inicio, fecha_fin, observaciones, archivo_id)
     SELECT id, pg_temp.col('90004'), 'ACTA-PRB-1', current_date, '2026-12-01', '2026-12-01', 'Relación de hechos de prueba', 1
       FROM incidencias.tipo WHERE clave = 'ACTA_ADMINISTRATIVA'$q$);
SELECT pg_temp.debe_fallar('Subtipo de otro tipo de incidencia',
  $q$INSERT INTO incidencias.incidencia (tipo_id, subtipo_id, colaborador_id, folio, fecha_registro, fecha_inicio, fecha_fin, observaciones, archivo_id)
     SELECT t.id, (SELECT id FROM incidencias.subtipo WHERE nombre = 'IMSS'), pg_temp.col('90004'), 'AV-PRB-003', current_date,
            '2026-12-01', '2026-12-01', 'Observación de prueba larga', 1
       FROM incidencias.tipo t WHERE clave = 'AVISO'$q$);

-- Aviso (fecha única): el término se iguala al inicio aunque se mande otro
INSERT INTO incidencias.incidencia (tipo_id, subtipo_id, colaborador_id, folio, fecha_registro, fecha_inicio, fecha_fin, observaciones, archivo_id)
SELECT t.id, s.id, pg_temp.col('90006'), 'av-prb-010', '2026-12-02', '2026-12-01', '2026-12-09', 'Retardo de prueba en el turno matutino', 1
  FROM incidencias.tipo t JOIN incidencias.subtipo s ON s.tipo_id = t.id AND s.nombre = 'Retardo' WHERE t.clave = 'AVISO';
SELECT pg_temp.afirmar('Aviso: fecha_fin = fecha_inicio y folio en mayúsculas',
    (SELECT fecha_fin = fecha_inicio AND folio = 'AV-PRB-010' FROM incidencias.incidencia WHERE folio = 'AV-PRB-010'));

-- Licencia médica que pisa el Periodo 1 del maquinista
INSERT INTO incidencias.incidencia (tipo_id, subtipo_id, colaborador_id, folio, fecha_registro, fecha_inicio, fecha_fin, observaciones, archivo_id)
SELECT t.id, s.id, pg_temp.col('90004'), 'LM-PRB-001', '2026-12-09', '2027-01-12', '2027-01-20', 'Incapacidad de prueba por enfermedad general', 2
  FROM incidencias.tipo t JOIN incidencias.subtipo s ON s.tipo_id = t.id AND s.nombre = 'ISSSTE' WHERE t.clave = 'LICENCIA_MEDICA';

SELECT pg_temp.afirmar('Cruce detectado: aviso ENVIADO con 4 días hábiles afectados',
    (SELECT estado = 'ENVIADO' AND dias_habiles_afectados = 4 FROM incidencias.aviso_cruce));
SELECT pg_temp.afirmar('El Periodo 1 pasa a REPROGRAMACION_LICENCIA y deja de descontar (saldo 5)',
    (SELECT estado = 'REPROGRAMACION_LICENCIA' FROM vacaciones.periodo WHERE colaborador_id = pg_temp.col('90004') AND numero_desde = 1)
    AND vacaciones.saldo(pg_temp.col('90004'), 2027, 1) = 5);

-- Cancelar y reactivar la licencia descarta y reabre el aviso
UPDATE incidencias.incidencia SET estatus = 'CANCELADA', motivo_cancelacion = 'Prueba de cancelación' WHERE folio = 'LM-PRB-001';
SELECT pg_temp.afirmar('Licencia cancelada → aviso DESCARTADO y periodo vuelve a PROGRAMADO',
    (SELECT estado = 'DESCARTADO' FROM incidencias.aviso_cruce)
    AND (SELECT estado = 'PROGRAMADO' FROM vacaciones.periodo WHERE colaborador_id = pg_temp.col('90004') AND numero_desde = 1));
UPDATE incidencias.incidencia SET estatus = 'VIGENTE', motivo_cancelacion = NULL WHERE folio = 'LM-PRB-001';
SELECT pg_temp.afirmar('Licencia reactivada → aviso ENVIADO otra vez',
    (SELECT estado = 'ENVIADO' FROM incidencias.aviso_cruce));

-- ---------------------------------------------------------------------------
-- PORTAL (Apps Script) y flujo de dos niveles
-- ---------------------------------------------------------------------------
SELECT portal.emitir_contrasena_temporal(pg_temp.col('90004')) AS temp_maq \gset
SELECT portal.emitir_contrasena_temporal(pg_temp.col('90002')) AS temp_dir \gset
SELECT portal.emitir_contrasena_temporal(pg_temp.col('90001')) AS temp_coord \gset
SELECT pg_temp.afirmar('La contraseña temporal no se guarda en claro',
    NOT EXISTS (SELECT 1 FROM portal.credencial WHERE hash_contrasena = :'temp_maq'));

SELECT pg_temp.afirmar('Login con contraseña equivocada → mensaje genérico',
    (SELECT NOT ok AND token IS NULL FROM portal.autenticar('90004', 'incorrecta')));
SELECT pg_temp.afirmar('Login con número inexistente → mismo mensaje genérico',
    (SELECT NOT a.ok AND a.mensaje = b.mensaje FROM portal.autenticar('99999', 'x') a, portal.autenticar('90004', 'y') b));

SELECT token AS tok_maq FROM portal.autenticar('90004', :'temp_maq') \gset
SELECT pg_temp.debe_fallar('Sesión con contraseña temporal no puede consultar vacaciones',
    format('SELECT * FROM portal.mis_vacaciones(%L)', :'tok_maq'));
SELECT pg_temp.debe_fallar('Contraseña nueva débil',
    format('SELECT portal.cambiar_contrasena(%L, %L, %L)', :'tok_maq', :'temp_maq', 'corta1'));
SELECT portal.cambiar_contrasena(:'tok_maq', :'temp_maq', 'MaquinistaPrueba2027');
SELECT pg_temp.afirmar('Tras el cambio, el colaborador ve sus periodos y su saldo',
    (SELECT count(*) = 2 AND min(saldo_semestre) = 5 FROM portal.mis_vacaciones(:'tok_maq', 2027)));
SELECT pg_temp.afirmar('Leer los avisos los marca LEIDO',
    (SELECT estado = 'LEIDO' FROM portal.mis_avisos(:'tok_maq')));

SELECT periodo_id AS per1 FROM portal.mis_vacaciones(:'tok_maq', 2027) WHERE periodo = 'Periodo 1' \gset
SELECT pg_temp.debe_fallar('Reprogramar a una fecha que se empalma con el Periodo 2',
    format('SELECT * FROM portal.solicitar_cambio(%L, %s, %L, %L, %L)', :'tok_maq', :per1, '2027-03-22',
           'Reprogramación por incapacidad médica', 'idem-prueba-0000000001'));
SELECT * FROM portal.solicitar_cambio(:'tok_maq', :per1, '2027-02-08', 'Reprogramación por incapacidad médica', 'idem-prueba-0000000002');
SELECT pg_temp.afirmar('Reintento con la misma llave de idempotencia no duplica',
    (SELECT count(*) = 1 FROM vacaciones.solicitud_cambio)
    AND (SELECT folio FROM portal.solicitar_cambio(:'tok_maq', :per1, '2027-02-08', 'Reprogramación por incapacidad médica', 'idem-prueba-0000000002'))
        = (SELECT folio FROM vacaciones.solicitud_cambio));
SELECT pg_temp.afirmar('Solicitud: término 12/02, saldo actual 5 → proyectado 0, asignada al Director, folio SV-',
    (SELECT fecha_fin_calculada = DATE '2027-02-12' AND saldo_actual = 5 AND saldo_proyectado = 0
            AND director_colaborador_id = pg_temp.col('90002') AND folio LIKE 'SV-____-0001'
       FROM vacaciones.solicitud_cambio));
SELECT pg_temp.afirmar('El aviso de cruce pasa a REPROGRAMACION_SOLICITADA',
    (SELECT estado = 'REPROGRAMACION_SOLICITADA' AND solicitud_cambio_id IS NOT NULL FROM incidencias.aviso_cruce));
SELECT pg_temp.debe_fallar('Segunda solicitud abierta sobre el mismo periodo',
    format('SELECT * FROM portal.solicitar_cambio(%L, %s, %L, %L, %L)', :'tok_maq', :per1, '2027-02-15',
           'Otra reprogramación de prueba', 'idem-prueba-0000000003'));

-- Director (nivel 1)
SELECT token AS tok_dir FROM portal.autenticar('90002', :'temp_dir') \gset
SELECT portal.cambiar_contrasena(:'tok_dir', :'temp_dir', 'DirectorPrueba2027');
SELECT solicitud AS sol FROM portal.solicitudes_por_resolver(:'tok_dir') \gset
SELECT pg_temp.debe_fallar('El maquinista no puede autorizar su propia solicitud',
    format('SELECT portal.resolver_solicitud(%L, %L, true)', :'tok_maq', :'sol'));
SELECT pg_temp.debe_fallar('Rechazo sin motivo',
    format('SELECT portal.resolver_solicitud(%L, %L, false, %L)', :'tok_dir', :'sol', 'no'));
SELECT pg_temp.afirmar('Director aprueba → PENDIENTE_FIRMA',
    portal.resolver_solicitud(:'tok_dir', :'sol', true, 'Procede la reprogramación') = 'PENDIENTE_FIRMA');
SELECT pg_temp.debe_fallar('El Director no puede firmar como Coordinación',
    format('SELECT portal.resolver_solicitud(%L, %L, true)', :'tok_dir', :'sol'));

-- Coordinación (nivel 2)
SELECT token AS tok_coord FROM portal.autenticar('90001', :'temp_coord') \gset
SELECT portal.cambiar_contrasena(:'tok_coord', :'temp_coord', 'CoordinacionPrueba2027');
SELECT pg_temp.afirmar('La Coordinación ve la solicitud en su bandeja de firma',
    (SELECT nivel = 'COORDINACION' FROM portal.solicitudes_por_resolver(:'tok_coord')));
SELECT pg_temp.afirmar('Coordinación firma → FIRMADA',
    portal.resolver_solicitud(:'tok_coord', :'sol', true, 'Autorizado') = 'FIRMADA');

SELECT pg_temp.afirmar('Periodo original SUSTITUIDO y nuevo PROGRAMADO del 08/02 al 12/02',
    (SELECT estado = 'SUSTITUIDO' FROM vacaciones.periodo WHERE id = :per1)
    AND (SELECT estado = 'PROGRAMADO' AND fecha_inicio = DATE '2027-02-08' AND fecha_fin = DATE '2027-02-12'
           FROM vacaciones.periodo WHERE sustituye_a_id = :per1));
SELECT pg_temp.afirmar('Aviso de cruce REPROGRAMADO y saldo del semestre vuelve a 0',
    (SELECT estado = 'REPROGRAMADO' FROM incidencias.aviso_cruce)
    AND vacaciones.saldo(pg_temp.col('90004'), 2027, 1) = 0);
SELECT pg_temp.afirmar('Historial del flujo: CREADA → APROBADA_DIRECTOR → FIRMADA, con origen PORTAL',
    (SELECT string_agg(evento, ' → ' ORDER BY id) = 'CREADA → APROBADA_DIRECTOR → FIRMADA' AND bool_and(origen = 'PORTAL')
       FROM vacaciones.solicitud_evento));

-- Bloqueo tras 5 intentos
SELECT count(*) FROM generate_series(1, 5) g, LATERAL portal.autenticar('90002', 'mala' || g);
SELECT pg_temp.afirmar('5 intentos fallidos bloquean, aun con la contraseña correcta',
    (SELECT NOT ok AND mensaje LIKE 'Acceso bloqueado%' FROM portal.autenticar('90002', 'DirectorPrueba2027')));

-- ---------------------------------------------------------------------------
-- BAJA y BITÁCORAS
-- ---------------------------------------------------------------------------
SELECT personal.dar_de_baja(pg_temp.col('90006'), '2026-12-15',
       (SELECT id FROM catalogo.motivo_baja WHERE clave = 'RENUNCIA'), 'Renuncia de prueba');
SELECT pg_temp.afirmar('Baja: estatus BAJA, comisión concluida, adscripción cerrada y movimiento registrado',
    (SELECT estatus = 'BAJA' FROM personal.colaborador WHERE numero_empleado = '90006')
    AND (SELECT estatus = 'CONCLUIDA' FROM personal.comision WHERE colaborador_id = pg_temp.col('90006'))
    AND (SELECT fecha_fin = DATE '2026-12-15' FROM personal.asignacion WHERE colaborador_id = pg_temp.col('90006'))
    AND (SELECT folio LIKE 'MOV-2026-%' AND datos_antes ->> 'estatus' = 'COMISIONADO' FROM personal.movimiento));
SELECT pg_temp.afirmar('La plaza queda libre para otra persona a partir del 16/12',
    (SELECT NOT EXISTS (SELECT 1 FROM personal.asignacion
                         WHERE plaza_id = pg_temp.plaza('p_ope', 'U') AND vigencia @> DATE '2026-12-16')));

SELECT pg_temp.debe_fallar('La bitácora no se puede modificar', 'UPDATE core.bitacora_cambio SET origen = ''X''');
SELECT pg_temp.debe_fallar('La bitácora no se puede borrar', 'DELETE FROM core.bitacora_cambio');
SELECT pg_temp.debe_fallar('Un movimiento no se puede borrar', 'DELETE FROM personal.movimiento');
SELECT pg_temp.afirmar('La bitácora registra quién creó y cambió, sin hashes de contraseña',
    (SELECT count(*) > 0 FROM core.bitacora_cambio WHERE usuario_id IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM core.bitacora_cambio WHERE despues ? 'hash_contrasena' OR antes ? 'hash_contrasena'));
SELECT pg_temp.afirmar('created_by / updated_by se llenan solos',
    (SELECT bool_and(created_by IS NOT NULL AND updated_by IS NOT NULL) FROM personal.colaborador));

\echo '=========== TODAS LAS PRUEBAS PASARON ==========='
