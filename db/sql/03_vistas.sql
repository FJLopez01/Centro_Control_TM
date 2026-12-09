-- =============================================================================
-- Centro de Control de CGOFP · 03_vistas.sql
-- Vistas de lectura para el backend y los reportes.
-- =============================================================================

-- Ruta completa de cada área: Coordinación › Dirección › Gerencia › Subgerencia
CREATE OR REPLACE VIEW org.v_area_ruta AS
WITH RECURSIVE arbol AS (
    SELECT a.id, a.tipo, a.clave, a.nombre, a.padre_id, 0 AS nivel,
           a.nombre::text AS ruta,
           NULL::bigint AS direccion_id, NULL::bigint AS gerencia_id, NULL::bigint AS subgerencia_id
      FROM org.area a
     WHERE a.padre_id IS NULL
    UNION ALL
    SELECT h.id, h.tipo, h.clave, h.nombre, h.padre_id, p.nivel + 1,
           p.ruta || ' › ' || h.nombre,
           CASE WHEN h.tipo = 'DIRECCION'   THEN h.id ELSE p.direccion_id END,
           CASE WHEN h.tipo = 'GERENCIA'    THEN h.id ELSE p.gerencia_id END,
           CASE WHEN h.tipo = 'SUBGERENCIA' THEN h.id ELSE p.subgerencia_id END
      FROM org.area h
      JOIN arbol p ON h.padre_id = p.id
)
SELECT * FROM arbol;
COMMENT ON VIEW org.v_area_ruta IS 'Árbol de la estructura con la ruta legible y la Dirección/Gerencia/Subgerencia de cada nodo.';

-- Ocupación de cada plaza hoy
CREATE OR REPLACE VIEW org.v_plaza_ocupacion AS
SELECT pl.id AS plaza_id, pu.id AS puesto_id, pu.clave AS puesto_clave, pu.nombre AS puesto,
       pl.codigo, pu.tipo_plaza, r.direccion_id, pu.area_id, r.ruta,
       a.colaborador_id, (a.id IS NOT NULL) AS ocupada
  FROM org.plaza pl
  JOIN org.puesto pu       ON pu.id = pl.puesto_id
  JOIN org.v_area_ruta r   ON r.id = pu.area_id
  LEFT JOIN personal.asignacion a ON a.plaza_id = pl.id AND a.vigencia @> current_date
 WHERE pl.activa AND pu.activo;

-- Plantilla vigente: una fila por colaborador no dado de baja, con su adscripción de hoy.
CREATE OR REPLACE VIEW personal.v_plantilla_vigente AS
SELECT c.id AS colaborador_id, c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre_completo,
       CASE WHEN g.id IS NULL THEN NULL
            WHEN c.sexo = 'M' THEN g.abreviatura_f ELSE g.abreviatura_m END AS grado,
       c.tipo_personal, c.tipo_contrato, c.vinculo, c.estatus,
       co.siglas AS coordinacion_pertenencia,
       d.nombre AS denominacion,
       r.direccion_id, dir.numero AS direccion_numero, dir.nombre AS direccion,
       a.area_id, r.ruta AS area_ruta,
       pu.nombre AS puesto, pl.codigo AS plaza, a.puesto_libre_texto,
       jp.codigo AS reporta_a_plaza,
       s.nombre AS sede, n.clave AS nivel,
       c.fecha_ingreso, a.fecha_inicio AS adscrito_desde
  FROM personal.colaborador c
  JOIN catalogo.coordinacion co      ON co.id = c.coordinacion_origen_id
  LEFT JOIN catalogo.grado g         ON g.id = c.grado_id
  LEFT JOIN catalogo.denominacion d  ON d.id = c.denominacion_id
  LEFT JOIN personal.asignacion a    ON a.colaborador_id = c.id AND a.vigencia @> current_date
  LEFT JOIN org.v_area_ruta r        ON r.id = a.area_id
  LEFT JOIN org.area dir             ON dir.id = r.direccion_id
  LEFT JOIN org.plaza pl             ON pl.id = a.plaza_id
  LEFT JOIN org.puesto pu            ON pu.id = pl.puesto_id
  LEFT JOIN org.plaza jp             ON jp.id = a.jefe_plaza_id
  LEFT JOIN catalogo.sede s          ON s.id = a.sede_id
  LEFT JOIN catalogo.nivel_salarial n ON n.id = COALESCE(a.nivel_salarial_id, pl.nivel_salarial_id)
 WHERE c.estatus <> 'BAJA';
COMMENT ON VIEW personal.v_plantilla_vigente IS 'Directorio: colaboradores no dados de baja con su adscripción vigente al día de hoy.';

-- Comisionados RECIBIDOS: personal de otras coordinaciones trabajando en CGOFP.
CREATE OR REPLACE VIEW personal.v_comisionado_recibido AS
SELECT k.id AS comision_id, c.id AS colaborador_id, c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre_completo,
       co.siglas AS coordinacion_origen, u.nombre AS unidad_origen, c.puesto_origen_texto,
       k.fecha_inicio, k.fecha_fin_prevista, k.fecha_conclusion, k.estatus, k.oficio_folio,
       (k.fecha_fin_prevista - current_date) AS dias_para_vencer
  FROM personal.comision k
  JOIN personal.colaborador c    ON c.id = k.colaborador_id
  JOIN catalogo.coordinacion co  ON co.id = k.coordinacion_id
  JOIN catalogo.unidad u         ON u.id = co.unidad_id
 WHERE k.sentido = 'RECIBIDA';

-- Comisionados ENVIADOS: personal de CGOFP prestado a otra coordinación.
CREATE OR REPLACE VIEW personal.v_comisionado_enviado AS
SELECT k.id AS comision_id, c.id AS colaborador_id, c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre_completo,
       co.siglas AS coordinacion_destino, u.nombre AS unidad_destino,
       pt.direccion AS direccion_origen, pt.puesto AS puesto_en_cgofp, pt.plaza,
       k.fecha_inicio, k.fecha_fin_prevista, k.fecha_conclusion, k.estatus, k.oficio_folio,
       (k.fecha_fin_prevista - current_date) AS dias_para_vencer
  FROM personal.comision k
  JOIN personal.colaborador c    ON c.id = k.colaborador_id
  JOIN catalogo.coordinacion co  ON co.id = k.coordinacion_id
  JOIN catalogo.unidad u         ON u.id = co.unidad_id
  LEFT JOIN personal.v_plantilla_vigente pt ON pt.colaborador_id = c.id
 WHERE k.sentido = 'ENVIADA';

-- Saldo por colaborador y semestre del año en curso
CREATE OR REPLACE VIEW vacaciones.v_saldo_actual AS
SELECT c.id AS colaborador_id, c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre_completo,
       s.anio, s.numero AS semestre, s.estado AS estado_semestre,
       d.dias AS derecho, d.disponible_desde, d.regla,
       vacaciones.dias_comprometidos(c.id, s.anio, s.numero) AS comprometidos,
       d.dias - vacaciones.dias_comprometidos(c.id, s.anio, s.numero) AS saldo
  FROM personal.colaborador c
  JOIN vacaciones.semestre s ON s.anio = extract(year FROM current_date)
  CROSS JOIN LATERAL vacaciones.derecho(c.id, s.anio, s.numero) d
 WHERE c.estatus <> 'BAJA';

-- Cruces licencia médica × vacaciones aún sin resolver
CREATE OR REPLACE VIEW incidencias.v_cruce_pendiente AS
SELECT a.id AS aviso_id, a.estado, c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre_completo,
       i.folio AS folio_licencia, i.fecha_inicio AS licencia_inicio, i.fecha_fin AS licencia_fin,
       p.numero_desde, p.numero_hasta, p.fecha_inicio AS vacaciones_inicio, p.fecha_fin AS vacaciones_fin,
       a.dias_habiles_afectados, s.folio AS folio_solicitud, s.estado AS estado_solicitud, a.notificado_at
  FROM incidencias.aviso_cruce a
  JOIN incidencias.incidencia i ON i.id = a.incidencia_id
  JOIN vacaciones.periodo p     ON p.id = a.periodo_id
  JOIN personal.colaborador c   ON c.id = a.colaborador_id
  LEFT JOIN vacaciones.solicitud_cambio s ON s.id = a.solicitud_cambio_id
 WHERE a.estado IN ('ENVIADO', 'LEIDO', 'REPROGRAMACION_SOLICITADA');
