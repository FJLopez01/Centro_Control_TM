-- =============================================================================
-- Centro de Control de CGOFP · 05_consultas.sql
-- Consultas clave. Los parámetros van como variables de psql (:'fecha', :anio…);
-- en el backend se pasan como parámetros enlazados de SQLAlchemy (:fecha, :anio…).
-- =============================================================================
-- Valores por omisión (se pueden pasar con psql -v fecha=2027-01-15 -v anio=2027 -v semestre=1)
\if :{?fecha}
\else
  \set fecha '2026-12-09'
\endif
\if :{?anio}
\else
  \set anio 2026
\endif
\if :{?semestre}
\else
  \set semestre 2
\endif

-- -----------------------------------------------------------------------------
-- 1. PLANTILLA VIGENTE a una fecha (Directorio)
--    Se basa en el historial de asignaciones, así que sirve para cualquier fecha pasada.
-- -----------------------------------------------------------------------------
SELECT c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre,
       c.tipo_personal, c.vinculo, c.estatus,
       r.ruta                         AS adscripcion,
       COALESCE(pu.nombre, a.puesto_libre_texto) AS puesto,
       pl.codigo                      AS plaza,
       jp.codigo                      AS reporta_a,
       s.nombre                       AS sede,
       d.nombre                       AS denominacion
  FROM personal.asignacion a
  JOIN personal.colaborador c     ON c.id = a.colaborador_id
  JOIN org.v_area_ruta r          ON r.id = a.area_id
  JOIN catalogo.sede s            ON s.id = a.sede_id
  LEFT JOIN org.plaza pl          ON pl.id = a.plaza_id
  LEFT JOIN org.puesto pu         ON pu.id = pl.puesto_id
  LEFT JOIN org.plaza jp          ON jp.id = a.jefe_plaza_id
  LEFT JOIN catalogo.denominacion d ON d.id = c.denominacion_id
 WHERE a.vigencia @> :'fecha'::date
   AND (c.fecha_baja IS NULL OR c.fecha_baja > :'fecha'::date)
 ORDER BY r.ruta, pu.orden NULLS LAST, pl.codigo, c.apellido_paterno;

-- 1b. Resumen de plantilla por Dirección y sede (tarjetas del tablero)
SELECT CASE WHEN GROUPING(COALESCE(dir.nombre_corto, 'Coordinación General')) = 1 THEN 'TOTAL CGOFP'
            ELSE COALESCE(dir.nombre_corto, 'Coordinación General') END AS direccion,
       CASE WHEN GROUPING(s.nombre) = 1 AND GROUPING(COALESCE(dir.nombre_corto, 'Coordinación General')) = 0
            THEN 'Subtotal' ELSE s.nombre END AS sede,
       count(*)                                          AS total,
       count(*) FILTER (WHERE c.vinculo = 'EXTERNO')     AS externos,
       count(*) FILTER (WHERE c.tipo_personal = 'MILITAR') AS militares
  FROM personal.asignacion a
  JOIN personal.colaborador c ON c.id = a.colaborador_id
  JOIN org.v_area_ruta r      ON r.id = a.area_id
  LEFT JOIN org.area dir      ON dir.id = r.direccion_id
  JOIN catalogo.sede s        ON s.id = a.sede_id
 WHERE a.vigencia @> :'fecha'::date
 GROUP BY ROLLUP (COALESCE(dir.nombre_corto, 'Coordinación General'), s.nombre)
 ORDER BY GROUPING(COALESCE(dir.nombre_corto, 'Coordinación General')), 1, GROUPING(s.nombre), 2;

-- 1c. Plazas vacantes hoy
SELECT COALESCE(d.nombre_corto, 'Coordinación General') AS direccion, a.nombre AS area, o.puesto, o.codigo AS plaza
  FROM org.v_plaza_ocupacion o
  JOIN org.area a      ON a.id = o.area_id
  LEFT JOIN org.area d ON d.id = o.direccion_id
 WHERE NOT o.ocupada
 ORDER BY o.ruta, o.puesto, o.codigo;

-- -----------------------------------------------------------------------------
-- 2. COMISIONADOS RECIBIDOS vs ENVIADOS (vigentes a la fecha), por coordinación
--    contraparte. Las dos direcciones nunca se suman entre sí: van en columnas separadas.
-- -----------------------------------------------------------------------------
SELECT COALESCE(co.siglas, 'TOTAL')                               AS coordinacion,
       count(*) FILTER (WHERE k.sentido = 'RECIBIDA')             AS recibidos,
       count(*) FILTER (WHERE k.sentido = 'ENVIADA')              AS enviados,
       count(*) FILTER (WHERE k.sentido = 'RECIBIDA') - count(*) FILTER (WHERE k.sentido = 'ENVIADA') AS balance,
       min(k.fecha_fin_prevista) FILTER (WHERE k.fecha_fin_prevista >= :'fecha'::date) AS proximo_vencimiento
  FROM personal.comision k
  JOIN catalogo.coordinacion co ON co.id = k.coordinacion_id
 WHERE k.estatus <> 'CANCELADA'
   AND k.periodo @> :'fecha'::date
 GROUP BY ROLLUP (co.siglas)
 ORDER BY GROUPING(co.siglas), co.siglas;

-- 2b. Comisiones que vencen en los próximos 30 días (alerta)
SELECT 'RECIBIDO' AS sentido, numero_empleado, nombre_completo, coordinacion_origen AS contraparte,
       fecha_fin_prevista, dias_para_vencer
  FROM personal.v_comisionado_recibido WHERE estatus = 'VIGENTE' AND dias_para_vencer BETWEEN 0 AND 30
UNION ALL
SELECT 'ENVIADO', numero_empleado, nombre_completo, coordinacion_destino,
       fecha_fin_prevista, dias_para_vencer
  FROM personal.v_comisionado_enviado WHERE estatus = 'VIGENTE' AND dias_para_vencer BETWEEN 0 AND 30
 ORDER BY dias_para_vencer;

-- -----------------------------------------------------------------------------
-- 3. SALDO VACACIONAL por colaborador en un semestre
--    derecho (regla de 6 meses / ajuste manual) − días PROGRAMADO o DISFRUTADO.
--    Los periodos en REPROGRAMACION_LICENCIA no descuentan.
-- -----------------------------------------------------------------------------
SELECT c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre,
       d.dias                                                        AS derecho,
       d.disponible_desde,
       COALESCE(sum(p.dias_habiles) FILTER (WHERE p.estado IN ('PROGRAMADO', 'DISFRUTADO')), 0) AS comprometidos,
       d.dias - COALESCE(sum(p.dias_habiles) FILTER (WHERE p.estado IN ('PROGRAMADO', 'DISFRUTADO')), 0) AS saldo,
       COALESCE(sum(p.dias_habiles) FILTER (WHERE p.estado = 'REPROGRAMACION_LICENCIA'), 0) AS por_reprogramar,
       string_agg(format('P%s%s %s→%s [%s]', p.numero_desde,
                         CASE WHEN p.numero_hasta > p.numero_desde THEN '+' || p.numero_hasta ELSE '' END,
                         to_char(p.fecha_inicio, 'DD/MM'), to_char(p.fecha_fin, 'DD/MM'), p.estado),
                  ' · ' ORDER BY p.numero_desde) FILTER (WHERE p.id IS NOT NULL) AS periodos
  FROM personal.colaborador c
  CROSS JOIN LATERAL vacaciones.derecho(c.id, :anio, :semestre) d
  LEFT JOIN vacaciones.periodo p
         ON p.colaborador_id = c.id AND p.anio = :anio AND p.semestre = :semestre
        AND p.estado NOT IN ('SUSTITUIDO', 'CANCELADO')
 WHERE c.estatus <> 'BAJA'
 GROUP BY c.id, d.dias, d.disponible_desde
 ORDER BY saldo DESC, c.apellido_paterno;

-- -----------------------------------------------------------------------------
-- 4. CRUCE LICENCIA MÉDICA × VACACIONES
--    Detección directa (sin depender de los avisos ya generados) y estado del aviso.
-- -----------------------------------------------------------------------------
SELECT c.numero_empleado,
       concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno) AS nombre,
       i.folio                                    AS licencia,
       i.fecha_inicio AS licencia_inicio, i.fecha_fin AS licencia_fin,
       format('Periodo %s%s', p.numero_desde, CASE WHEN p.numero_hasta > p.numero_desde THEN ' y ' || p.numero_hasta ELSE '' END) AS periodo,
       p.fecha_inicio AS vacaciones_inicio, p.fecha_fin AS vacaciones_fin,
       lower(i.rango * p.rango)                   AS cruce_desde,
       upper(i.rango * p.rango) - 1               AS cruce_hasta,
       vacaciones.dias_habiles(c.id, lower(i.rango * p.rango), upper(i.rango * p.rango) - 1) AS dias_habiles_afectados,
       COALESCE(a.estado, 'SIN AVISO')            AS aviso,
       s.folio AS solicitud, s.estado AS estado_solicitud
  FROM incidencias.incidencia i
  JOIN incidencias.tipo t       ON t.id = i.tipo_id AND t.clave = 'LICENCIA_MEDICA'
  JOIN vacaciones.periodo p     ON p.colaborador_id = i.colaborador_id
                               AND p.rango && i.rango
                               AND p.estado IN ('PROGRAMADO', 'REPROGRAMACION_LICENCIA')
  JOIN personal.colaborador c   ON c.id = i.colaborador_id
  LEFT JOIN incidencias.aviso_cruce a ON a.incidencia_id = i.id AND a.periodo_id = p.id
  LEFT JOIN vacaciones.solicitud_cambio s ON s.id = a.solicitud_cambio_id
 WHERE i.estatus = 'VIGENTE'
 ORDER BY p.fecha_inicio, c.apellido_paterno;
