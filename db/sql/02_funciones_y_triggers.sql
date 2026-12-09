-- =============================================================================
-- Centro de Control de CGOFP · 02_funciones_y_triggers.sql
-- Auditoría, reglas de negocio que no caben en un CHECK, cálculo de días
-- hábiles y saldo, flujo de solicitudes, cruces licencia × vacaciones y portal.
--
-- Contexto de sesión que fija el backend al abrir cada transacción:
--   SET LOCAL app.usuario_id = '<id de core.usuario>';
--   SET LOCAL app.origen     = 'SISTEMA' | 'PORTAL' | 'IMPORTACION';
-- Las funciones del portal lo fijan solas (app.origen = 'PORTAL').
-- =============================================================================

-- -----------------------------------------------------------------------------
-- CORE: contexto, auditoría y folios
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.usuario_actual() RETURNS BIGINT
LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('app.usuario_id', true), '')::bigint
$$;

CREATE OR REPLACE FUNCTION core.origen_actual() RETURNS TEXT
LANGUAGE sql STABLE AS $$
    SELECT COALESCE(NULLIF(current_setting('app.origen', true), ''), 'SISTEMA')
$$;

CREATE OR REPLACE FUNCTION core.colaborador_portal_actual() RETURNS BIGINT
LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('app.colaborador_id', true), '')::bigint
$$;

-- created_at/created_by se congelan; updated_at/updated_by se renuevan.
CREATE OR REPLACE FUNCTION core.tg_auditoria() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.created_at := now();
        NEW.created_by := COALESCE(NEW.created_by, core.usuario_actual());
        NEW.updated_at := NEW.created_at;
        NEW.updated_by := NEW.created_by;
    ELSE
        NEW.created_at := OLD.created_at;
        NEW.created_by := OLD.created_by;
        NEW.updated_at := now();
        NEW.updated_by := COALESCE(core.usuario_actual(), NEW.updated_by);
    END IF;
    RETURN NEW;
END $$;

-- Tablas con updated_at pero sin *_by (core.usuario)
CREATE OR REPLACE FUNCTION core.tg_touch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END $$;

-- Bitácora técnica genérica. Nunca guarda hashes de contraseñas.
CREATE OR REPLACE FUNCTION core.tg_bitacora() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
    v_antes   jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) - 'hash_contrasena' END;
    v_despues jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) - 'hash_contrasena' END;
    v_fila    jsonb := COALESCE(v_despues, v_antes);
    v_cols    text[];
BEGIN
    IF TG_OP = 'UPDATE' THEN
        SELECT array_agg(k ORDER BY k) INTO v_cols
          FROM jsonb_object_keys(v_despues) k
         WHERE k NOT IN ('updated_at', 'updated_by', 'version')
           AND v_despues -> k IS DISTINCT FROM v_antes -> k;
        IF v_cols IS NULL THEN
            RETURN NULL;                      -- nada relevante cambió
        END IF;
    END IF;
    INSERT INTO core.bitacora_cambio (esquema, tabla, registro_id, operacion, antes, despues,
                                      columnas_cambiadas, usuario_id, colaborador_portal_id, origen)
    VALUES (TG_TABLE_SCHEMA, TG_TABLE_NAME,
            COALESCE(v_fila ->> 'id', v_fila ->> 'colaborador_id', v_fila ->> 'clave'),
            left(TG_OP, 1), v_antes, v_despues, v_cols,
            core.usuario_actual(), core.colaborador_portal_actual(), core.origen_actual());
    RETURN NULL;
END $$;

-- Folio consecutivo por serie y año, seguro ante concurrencia (fila bloqueada por el UPSERT).
CREATE OR REPLACE FUNCTION core.siguiente_folio(p_serie text, p_anio int) RETURNS text
LANGUAGE sql AS $$
    INSERT INTO core.folio_contador AS f (serie, anio, ultimo)
    VALUES (p_serie, p_anio, 1)
    ON CONFLICT (serie, anio) DO UPDATE SET ultimo = f.ultimo + 1
    RETURNING p_serie || '-' || p_anio || '-' || lpad(ultimo::text, 4, '0')
$$;

-- -----------------------------------------------------------------------------
-- ORG: estructura
-- -----------------------------------------------------------------------------

-- Cada nivel cuelga del inmediato superior y hereda la coordinación del padre.
CREATE OR REPLACE FUNCTION org.tg_area_valida() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_padre org.area;
    v_esperado text;
BEGIN
    IF NEW.padre_id IS NULL THEN
        RETURN NEW;
    END IF;
    SELECT * INTO v_padre FROM org.area WHERE id = NEW.padre_id;
    v_esperado := CASE NEW.tipo WHEN 'DIRECCION' THEN 'COORDINACION_GENERAL'
                                WHEN 'GERENCIA' THEN 'DIRECCION'
                                WHEN 'SUBGERENCIA' THEN 'GERENCIA' END;
    IF v_padre.tipo IS DISTINCT FROM v_esperado THEN
        RAISE EXCEPTION 'Una % debe depender de una %, no de una %', NEW.tipo, v_esperado, v_padre.tipo
            USING ERRCODE = '23514';
    END IF;
    IF NEW.coordinacion_id <> v_padre.coordinacion_id THEN
        RAISE EXCEPTION 'El área % debe pertenecer a la misma coordinación que su padre', NEW.clave
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

-- Dirección a la que pertenece un área (ella misma si es Dirección).
CREATE OR REPLACE FUNCTION org.direccion_de(p_area_id bigint) RETURNS bigint
LANGUAGE sql STABLE AS $$
    WITH RECURSIVE sube AS (
        SELECT id, padre_id, tipo FROM org.area WHERE id = p_area_id
        UNION ALL
        SELECT a.id, a.padre_id, a.tipo FROM org.area a JOIN sube s ON a.id = s.padre_id
    )
    SELECT id FROM sube WHERE tipo = 'DIRECCION'
$$;

-- Ocupante de la plaza titular de un área en una fecha (Director, Coordinador…).
CREATE OR REPLACE FUNCTION org.titular_de(p_area_id bigint, p_fecha date DEFAULT current_date)
RETURNS bigint LANGUAGE sql STABLE AS $$
    SELECT a.colaborador_id
      FROM org.puesto pu
      JOIN org.plaza pl       ON pl.puesto_id = pu.id
      JOIN personal.asignacion a ON a.plaza_id = pl.id AND a.vigencia @> p_fecha
     WHERE pu.area_id = p_area_id AND pu.es_titular AND pu.activo
     ORDER BY pl.codigo
     LIMIT 1
$$;

-- Un puesto no puede cambiar a UNICA si ya tiene plazas A#: lo impide la FK compuesta
-- (ON UPDATE CASCADE + CHECK de código). Este trigger da un mensaje claro.
CREATE OR REPLACE FUNCTION org.tg_puesto_tipo_plaza() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.tipo_plaza = 'UNICA' AND OLD.tipo_plaza = 'MULTIPLAZA'
       AND (SELECT count(*) FROM org.plaza WHERE puesto_id = NEW.id) > 0 THEN
        RAISE EXCEPTION 'El puesto % tiene plazas A#; elimínalas o reasígnalas antes de volverlo de titular único', NEW.clave
            USING ERRCODE = '23514';
    END IF;
    IF NEW.tipo_plaza = 'UNICA' AND EXISTS (SELECT 1 FROM org.puesto p WHERE p.jefe_puesto_id = NEW.id AND p.requiere_jefe_plaza) THEN
        RAISE EXCEPTION 'El puesto % reparte personal entre varios titulares (A1/A2); debe conservar múltiples plazas', NEW.clave
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- PERSONAL
-- -----------------------------------------------------------------------------

-- PROPIO pertenece a CGOFP; EXTERNO a otra coordinación.
CREATE OR REPLACE FUNCTION personal.tg_colaborador_valida() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_es_cgofp boolean;
BEGIN
    NEW.curp := upper(NEW.curp);
    NEW.rfc  := upper(NEW.rfc);
    SELECT es_cgofp INTO v_es_cgofp FROM catalogo.coordinacion WHERE id = NEW.coordinacion_origen_id;
    IF (NEW.vinculo = 'PROPIO') <> v_es_cgofp THEN
        RAISE EXCEPTION 'Vínculo %: la coordinación de pertenencia %', NEW.vinculo,
            CASE WHEN v_es_cgofp THEN 'no puede ser CGOFP' ELSE 'debe ser CGOFP' END
            USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        NEW.version := OLD.version + 1;
    END IF;
    RETURN NEW;
END $$;

-- Coherencia de la adscripción: área de la plaza, jefe A1/A2 y puesto libre solo para externos.
CREATE OR REPLACE FUNCTION personal.tg_asignacion_valida() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_puesto  org.puesto;
    v_vinculo text;
    v_jefe_puesto bigint;
BEGIN
    IF NEW.fecha_fin < NEW.fecha_inicio THEN
        RAISE EXCEPTION 'La fecha de término (%) es anterior a la de inicio (%)', NEW.fecha_fin, NEW.fecha_inicio USING ERRCODE = '23514';
    END IF;
    SELECT vinculo INTO v_vinculo FROM personal.colaborador WHERE id = NEW.colaborador_id;
    IF NEW.plaza_id IS NULL THEN
        IF v_vinculo <> 'EXTERNO' THEN
            RAISE EXCEPTION 'El personal propio debe ocupar una plaza de la estructura' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;

    SELECT pu.* INTO v_puesto FROM org.plaza pl JOIN org.puesto pu ON pu.id = pl.puesto_id WHERE pl.id = NEW.plaza_id;
    IF NEW.area_id <> v_puesto.area_id THEN
        RAISE EXCEPTION 'La plaza pertenece a otra área (área del puesto: %)', v_puesto.area_id USING ERRCODE = '23514';
    END IF;

    IF v_puesto.requiere_jefe_plaza THEN
        IF NEW.jefe_plaza_id IS NULL THEN
            RAISE EXCEPTION 'El puesto «%» requiere indicar a qué titular reporta (A1 o A2)', v_puesto.nombre USING ERRCODE = '23502';
        END IF;
        SELECT puesto_id INTO v_jefe_puesto FROM org.plaza WHERE id = NEW.jefe_plaza_id;
        IF v_jefe_puesto IS DISTINCT FROM v_puesto.jefe_puesto_id THEN
            RAISE EXCEPTION 'La plaza jefe no corresponde al puesto del que depende «%»', v_puesto.nombre USING ERRCODE = '23514';
        END IF;
    ELSIF NEW.jefe_plaza_id IS NOT NULL THEN
        RAISE EXCEPTION 'El puesto «%» no se liga a una plaza jefe', v_puesto.nombre USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

-- RECIBIDA solo para EXTERNO desde su coordinación; ENVIADA solo para PROPIO.
CREATE OR REPLACE FUNCTION personal.tg_comision_valida() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_col personal.colaborador;
BEGIN
    IF NEW.fecha_fin_prevista < NEW.fecha_inicio OR NEW.fecha_conclusion < NEW.fecha_inicio THEN
        RAISE EXCEPTION 'Las fechas de término no pueden ser anteriores al inicio de la comisión (%)', NEW.fecha_inicio USING ERRCODE = '23514';
    END IF;
    SELECT * INTO v_col FROM personal.colaborador WHERE id = NEW.colaborador_id;
    IF NEW.sentido = 'RECIBIDA' THEN
        IF v_col.vinculo <> 'EXTERNO' THEN
            RAISE EXCEPTION 'Una comisión RECIBIDA solo aplica a personal externo' USING ERRCODE = '23514';
        END IF;
        IF NEW.coordinacion_id <> v_col.coordinacion_origen_id THEN
            RAISE EXCEPTION 'La coordinación de origen de la comisión debe ser la de pertenencia del colaborador' USING ERRCODE = '23514';
        END IF;
    ELSIF v_col.vinculo <> 'PROPIO' THEN
        RAISE EXCEPTION 'Una comisión ENVIADA solo aplica a personal propio de CGOFP' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

-- El estatus COMISIONADO se deriva de las comisiones vigentes (salvo BAJA).
CREATE OR REPLACE FUNCTION personal.tg_comision_estatus() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE personal.colaborador c
       SET estatus = CASE WHEN EXISTS (SELECT 1 FROM personal.comision k
                                        WHERE k.colaborador_id = c.id AND k.estatus = 'VIGENTE')
                          THEN 'COMISIONADO' ELSE 'ACTIVO' END
     WHERE c.id = NEW.colaborador_id AND c.estatus <> 'BAJA';
    RETURN NULL;
END $$;

-- Baja en una sola operación: cierra adscripción y comisiones, cancela vacaciones futuras
-- y deja el movimiento con motivo y fecha efectiva.
CREATE OR REPLACE FUNCTION personal.dar_de_baja(p_colaborador_id bigint, p_fecha date,
                                                p_motivo_baja_id smallint, p_motivo text)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
    v_antes jsonb;
    v_asig  bigint;
    v_mov   bigint;
BEGIN
    SELECT to_jsonb(c) - 'version' INTO v_antes FROM personal.colaborador c WHERE id = p_colaborador_id FOR UPDATE;
    IF v_antes IS NULL THEN
        RAISE EXCEPTION 'No existe el colaborador %', p_colaborador_id USING ERRCODE = 'P0002';
    END IF;
    IF v_antes ->> 'estatus' = 'BAJA' THEN
        RAISE EXCEPTION 'El colaborador ya está dado de baja' USING ERRCODE = '23514';
    END IF;

    UPDATE personal.asignacion SET fecha_fin = p_fecha
     WHERE colaborador_id = p_colaborador_id AND fecha_fin IS NULL
    RETURNING id INTO v_asig;

    UPDATE personal.comision SET estatus = 'CONCLUIDA', fecha_conclusion = greatest(p_fecha, fecha_inicio)
     WHERE colaborador_id = p_colaborador_id AND estatus = 'VIGENTE';

    UPDATE vacaciones.periodo SET estado = 'CANCELADO', motivo_cancelacion = 'Baja del colaborador'
     WHERE colaborador_id = p_colaborador_id AND fecha_inicio > p_fecha
       AND estado IN ('PROGRAMADO', 'REPROGRAMACION_LICENCIA');

    UPDATE personal.colaborador
       SET estatus = 'BAJA', fecha_baja = p_fecha, motivo_baja_id = p_motivo_baja_id
     WHERE id = p_colaborador_id;

    UPDATE portal.sesion SET revocada_at = now() WHERE colaborador_id = p_colaborador_id AND revocada_at IS NULL;
    UPDATE portal.credencial SET revocada_at = now() WHERE colaborador_id = p_colaborador_id;

    INSERT INTO personal.movimiento (folio, colaborador_id, tipo_movimiento_id, fecha_efectiva,
                                     motivo_baja_id, motivo, datos_antes, datos_despues, asignacion_anterior_id)
    SELECT core.siguiente_folio('MOV', extract(year FROM p_fecha)::int), p_colaborador_id, tm.id, p_fecha,
           p_motivo_baja_id, p_motivo, v_antes,
           (SELECT to_jsonb(c) - 'version' FROM personal.colaborador c WHERE id = p_colaborador_id), v_asig
      FROM catalogo.tipo_movimiento tm WHERE tm.clave = 'BAJA'
    RETURNING id INTO v_mov;
    RETURN v_mov;
END $$;

-- -----------------------------------------------------------------------------
-- VACACIONES: calendario y días hábiles
-- -----------------------------------------------------------------------------

-- Feriados obligatorios del art. 74 LFT para un año (lunes móviles y 1 de octubre sexenal).
CREATE OR REPLACE FUNCTION vacaciones.feriados_lft(p_anio int)
RETURNS TABLE (fecha date, nombre text) LANGUAGE sql IMMUTABLE AS $$
    WITH lunes AS (
        SELECT m, make_date(p_anio, m, 1) + ((8 - extract(isodow FROM make_date(p_anio, m, 1))::int) % 7) AS primero
          FROM (VALUES (2), (3), (11)) v(m)
    )
    SELECT make_date(p_anio, 1, 1),  'Año Nuevo'
    UNION ALL SELECT primero,      'Día de la Constitución (primer lunes de febrero)' FROM lunes WHERE m = 2
    UNION ALL SELECT primero + 14, 'Natalicio de Benito Juárez (tercer lunes de marzo)' FROM lunes WHERE m = 3
    UNION ALL SELECT make_date(p_anio, 5, 1),  'Día del Trabajo'
    UNION ALL SELECT make_date(p_anio, 9, 16), 'Día de la Independencia'
    UNION ALL SELECT make_date(p_anio, 10, 1), 'Transmisión del Poder Ejecutivo Federal' WHERE (p_anio - 2024) % 6 = 0
    UNION ALL SELECT primero + 14, 'Día de la Revolución (tercer lunes de noviembre)' FROM lunes WHERE m = 11
    UNION ALL SELECT make_date(p_anio, 12, 25), 'Navidad'
$$;

-- ¿El día no cuenta para este colaborador? (fin de semana, feriado o inhábil que le aplica)
CREATE OR REPLACE FUNCTION vacaciones.es_dia_inhabil(p_colaborador_id bigint, p_fecha date)
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT extract(isodow FROM p_fecha) >= 6
        OR EXISTS (
            SELECT 1
              FROM vacaciones.dia_inhabil di
             WHERE di.activo AND di.fecha = p_fecha
               AND (di.alcance = 'TODOS' OR EXISTS (
                    SELECT 1
                      FROM vacaciones.dia_inhabil_filtro f,
                           personal.colaborador c
                      LEFT JOIN personal.asignacion a ON a.colaborador_id = c.id AND a.vigencia @> p_fecha
                     WHERE f.dia_inhabil_id = di.id AND c.id = p_colaborador_id
                       AND (f.sede_id IS NULL         OR f.sede_id = a.sede_id)
                       AND (f.direccion_id IS NULL    OR f.direccion_id = org.direccion_de(a.area_id))
                       AND (f.tipo_personal IS NULL   OR f.tipo_personal = c.tipo_personal)
                       AND (f.denominacion_id IS NULL OR f.denominacion_id = c.denominacion_id))))
$$;

CREATE OR REPLACE FUNCTION vacaciones.dias_habiles(p_colaborador_id bigint, p_inicio date, p_fin date)
RETURNS int LANGUAGE sql STABLE AS $$
    SELECT count(*)::int
      FROM generate_series(p_inicio, p_fin, interval '1 day') g(d)
     WHERE NOT vacaciones.es_dia_inhabil(p_colaborador_id, g.d::date)
$$;

-- Fecha de término al tomar N días hábiles desde p_inicio (fines e inhábiles alargan el periodo).
CREATE OR REPLACE FUNCTION vacaciones.fecha_fin_por_dias(p_colaborador_id bigint, p_inicio date, p_dias int)
RETURNS date LANGUAGE plpgsql STABLE AS $$
DECLARE
    d date := p_inicio;
    n int  := 0;
BEGIN
    IF p_dias < 1 THEN
        RAISE EXCEPTION 'Los días deben ser positivos';
    END IF;
    LOOP
        IF NOT vacaciones.es_dia_inhabil(p_colaborador_id, d) THEN
            n := n + 1;
            EXIT WHEN n = p_dias;
        END IF;
        d := d + 1;
        IF d > p_inicio + 60 THEN
            RAISE EXCEPTION 'No hay % días hábiles en los 60 días siguientes a %', p_dias, p_inicio;
        END IF;
    END LOOP;
    RETURN d;
END $$;

-- -----------------------------------------------------------------------------
-- VACACIONES: derecho y saldo
-- Regla: 10 días por semestre si los 6 meses de antigüedad se cumplen a más tardar
-- el último día del semestre (regla del último mes). Se pueden usar a partir del día
-- en que se cumplen. No se acumulan: vencen al cerrar el semestre. Con 1 año: 10 + 10.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION vacaciones.derecho(p_colaborador_id bigint, p_anio int, p_semestre int,
                                              OUT dias int, OUT disponible_desde date, OUT regla text)
LANGUAGE plpgsql STABLE AS $$
DECLARE
    v_ini date := make_date(p_anio, CASE p_semestre WHEN 1 THEN 1 ELSE 7 END, 1);
    v_fin date := (v_ini + interval '6 months' - interval '1 day')::date;
    v_col personal.colaborador;
    v_seis date;
BEGIN
    SELECT d.dias_derecho, d.disponible_desde, d.regla INTO dias, disponible_desde, regla
      FROM vacaciones.derecho_semestral d
     WHERE d.colaborador_id = p_colaborador_id AND d.anio = p_anio AND d.semestre = p_semestre;
    IF FOUND THEN
        RETURN;
    END IF;

    SELECT * INTO v_col FROM personal.colaborador WHERE id = p_colaborador_id;
    v_seis := (v_col.fecha_ingreso + interval '6 months')::date;

    IF v_col.fecha_baja IS NOT NULL AND v_col.fecha_baja < v_ini THEN
        dias := 0; regla := 'Baja anterior al semestre';
    ELSIF v_seis > v_fin THEN
        dias := 0; regla := format('Cumple 6 meses el %s, después del cierre del semestre', to_char(v_seis, 'DD/MM/YYYY'));
    ELSE
        dias := 10;
        disponible_desde := greatest(v_seis, v_ini);
        regla := CASE WHEN v_seis > v_ini
                      THEN format('Cumple 6 meses el %s, dentro del semestre', to_char(v_seis, 'DD/MM/YYYY'))
                      ELSE 'Antigüedad de 6 meses o más al iniciar el semestre' END;
    END IF;
END $$;

-- Días que ya cuentan contra el derecho: PROGRAMADO y DISFRUTADO.
-- REPROGRAMACION_LICENCIA no descuenta; SUSTITUIDO y CANCELADO tampoco.
CREATE OR REPLACE FUNCTION vacaciones.dias_comprometidos(p_colaborador_id bigint, p_anio int, p_semestre int,
                                                         p_excluir_periodo bigint DEFAULT NULL)
RETURNS int LANGUAGE sql STABLE AS $$
    SELECT COALESCE(sum(dias_habiles), 0)::int
      FROM vacaciones.periodo
     WHERE colaborador_id = p_colaborador_id AND anio = p_anio AND semestre = p_semestre
       AND estado IN ('PROGRAMADO', 'DISFRUTADO')
       AND id IS DISTINCT FROM p_excluir_periodo
$$;

CREATE OR REPLACE FUNCTION vacaciones.saldo(p_colaborador_id bigint, p_anio int, p_semestre int)
RETURNS int LANGUAGE sql STABLE AS $$
    SELECT (vacaciones.derecho(p_colaborador_id, p_anio, p_semestre)).dias
         - vacaciones.dias_comprometidos(p_colaborador_id, p_anio, p_semestre)
$$;

-- Validación de cada periodo: días hábiles exactos, inicia y termina en día hábil,
-- no antes de tener derecho y semestre abierto.
CREATE OR REPLACE FUNCTION vacaciones.tg_periodo_valida() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_der record;
    v_estado_sem text;
    -- En un trigger BEFORE las columnas generadas (semestre, rango) aún no tienen valor
    v_sem smallint := CASE WHEN NEW.numero_desde <= 2 THEN 1 ELSE 2 END;
BEGIN
    IF NEW.fecha_fin < NEW.fecha_inicio THEN
        RAISE EXCEPTION 'La fecha de término (%) es anterior a la de inicio (%)', NEW.fecha_fin, NEW.fecha_inicio USING ERRCODE = '23514';
    END IF;
    IF NEW.fecha_inicio < make_date(NEW.anio, CASE v_sem WHEN 1 THEN 1 ELSE 7 END, 1)
       OR NEW.fecha_fin > make_date(NEW.anio, CASE v_sem WHEN 1 THEN 6 ELSE 12 END, CASE v_sem WHEN 1 THEN 30 ELSE 31 END) THEN
        RAISE EXCEPTION 'El Periodo % pertenece al Semestre % de %: sus fechas (% a %) deben quedar dentro de él',
            NEW.numero_desde, v_sem, NEW.anio, NEW.fecha_inicio, NEW.fecha_fin USING ERRCODE = '23514';
    END IF;
    IF NEW.estado IN ('SUSTITUIDO', 'CANCELADO', 'DISFRUTADO') THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.fecha_inicio = OLD.fecha_inicio AND NEW.fecha_fin = OLD.fecha_fin
       AND NEW.colaborador_id = OLD.colaborador_id THEN
        RETURN NEW;                                   -- solo cambió el estado
    END IF;

    SELECT estado INTO v_estado_sem FROM vacaciones.semestre WHERE anio = NEW.anio AND numero = v_sem;
    IF v_estado_sem = 'CERRADO' THEN
        RAISE EXCEPTION 'El semestre %-% está cerrado', NEW.anio, v_sem USING ERRCODE = '23514';
    END IF;
    IF vacaciones.es_dia_inhabil(NEW.colaborador_id, NEW.fecha_inicio)
       OR vacaciones.es_dia_inhabil(NEW.colaborador_id, NEW.fecha_fin) THEN
        RAISE EXCEPTION 'El periodo debe iniciar y terminar en día hábil (% a %)', NEW.fecha_inicio, NEW.fecha_fin
            USING ERRCODE = '23514';
    END IF;
    IF vacaciones.dias_habiles(NEW.colaborador_id, NEW.fecha_inicio, NEW.fecha_fin) <> NEW.dias_habiles THEN
        RAISE EXCEPTION 'Del % al % hay % días hábiles; el periodo declara %', NEW.fecha_inicio, NEW.fecha_fin,
            vacaciones.dias_habiles(NEW.colaborador_id, NEW.fecha_inicio, NEW.fecha_fin), NEW.dias_habiles
            USING ERRCODE = '23514';
    END IF;

    v_der := vacaciones.derecho(NEW.colaborador_id, NEW.anio, v_sem);
    IF v_der.dias = 0 THEN
        RAISE EXCEPTION 'Sin derecho a vacaciones en el semestre %-%: %', NEW.anio, v_sem, v_der.regla
            USING ERRCODE = '23514';
    END IF;
    IF NEW.fecha_inicio < v_der.disponible_desde THEN
        RAISE EXCEPTION 'Las vacaciones pueden iniciar a partir del % (%)', v_der.disponible_desde, v_der.regla
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

-- El saldo del semestre nunca queda negativo. Diferido al COMMIT para permitir
-- sustituir un periodo por otro dentro de la misma transacción.
CREATE OR REPLACE FUNCTION vacaciones.tg_periodo_saldo() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_saldo int;
BEGIN
    IF NEW.estado NOT IN ('PROGRAMADO', 'DISFRUTADO') THEN
        RETURN NULL;
    END IF;
    v_saldo := vacaciones.saldo(NEW.colaborador_id, NEW.anio, NEW.semestre);
    IF v_saldo < 0 THEN
        RAISE EXCEPTION 'El colaborador % excede su derecho del semestre %-% por % días',
            NEW.colaborador_id, NEW.anio, NEW.semestre, -v_saldo USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END $$;

-- -----------------------------------------------------------------------------
-- VACACIONES: solicitudes de cambio (dos niveles)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION vacaciones.tg_solicitud_folio() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.folio IS NULL THEN
        NEW.folio := core.siguiente_folio('SV', extract(year FROM now())::int);
    END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION vacaciones.tg_solicitud_evento() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.estado = OLD.estado THEN
        RETURN NULL;
    END IF;
    INSERT INTO vacaciones.solicitud_evento (solicitud_id, evento, estado_anterior, estado_nuevo,
                                             actor_usuario_id, actor_colaborador_id, comentario, origen)
    VALUES (NEW.id,
            CASE WHEN TG_OP = 'INSERT' THEN 'CREADA'
                 WHEN NEW.estado = 'PENDIENTE_FIRMA' THEN 'APROBADA_DIRECTOR'
                 WHEN NEW.estado = 'FIRMADA' THEN 'FIRMADA'
                 WHEN NEW.estado = 'CANCELADA' THEN 'CANCELADA'
                 WHEN NEW.firma_decision = 'RECHAZADA' THEN 'RECHAZADA_COORDINACION'
                 ELSE 'RECHAZADA_DIRECTOR' END,
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.estado END, NEW.estado,
            core.usuario_actual(), core.colaborador_portal_actual(),
            CASE NEW.estado WHEN 'RECHAZADA' THEN NEW.motivo_rechazo
                            WHEN 'PENDIENTE_FIRMA' THEN NEW.director_comentario
                            WHEN 'FIRMADA' THEN NEW.firma_comentario END,
            CASE core.origen_actual() WHEN 'PORTAL' THEN 'PORTAL' ELSE 'SISTEMA' END);
    RETURN NULL;
END $$;

-- Crea una solicitud: calcula término, días, saldo actual y proyectado, y la asigna
-- al Director de la Dirección del colaborador.
CREATE OR REPLACE FUNCTION vacaciones.crear_solicitud(p_colaborador_id bigint, p_periodo_id bigint,
                                                     p_fecha_inicio date, p_motivo text, p_canal text,
                                                     p_idempotency_key text DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
    v_per   vacaciones.periodo;
    v_id    bigint;
    v_fin   date;
    v_saldo int;
    v_proy  int;
    v_area  bigint;
    v_dir   bigint;
BEGIN
    IF p_idempotency_key IS NOT NULL THEN
        SELECT id INTO v_id FROM vacaciones.solicitud_cambio WHERE idempotency_key = p_idempotency_key;
        IF FOUND THEN
            RETURN v_id;                       -- reintento de Apps Script: misma respuesta
        END IF;
    END IF;

    SELECT * INTO v_per FROM vacaciones.periodo WHERE id = p_periodo_id FOR UPDATE;
    IF NOT FOUND OR v_per.colaborador_id <> p_colaborador_id THEN
        RAISE EXCEPTION 'Periodo no encontrado' USING ERRCODE = 'P0002';
    END IF;
    IF v_per.estado NOT IN ('PROGRAMADO', 'REPROGRAMACION_LICENCIA') THEN
        RAISE EXCEPTION 'El periodo está % y no admite cambios', v_per.estado USING ERRCODE = '23514';
    END IF;
    IF p_fecha_inicio <= current_date THEN
        RAISE EXCEPTION 'La nueva fecha de inicio debe ser posterior a hoy' USING ERRCODE = '23514';
    END IF;
    IF vacaciones.es_dia_inhabil(p_colaborador_id, p_fecha_inicio) THEN
        RAISE EXCEPTION 'La nueva fecha de inicio (%) no es día hábil', p_fecha_inicio USING ERRCODE = '23514';
    END IF;

    v_fin := vacaciones.fecha_fin_por_dias(p_colaborador_id, p_fecha_inicio, v_per.dias_habiles);
    IF (extract(month FROM p_fecha_inicio) <= 6) <> (v_per.semestre = 1)
       OR (extract(month FROM v_fin) <= 6) <> (v_per.semestre = 1)
       OR extract(year FROM v_fin) <> v_per.anio THEN
        RAISE EXCEPTION 'Las nuevas fechas (% a %) deben quedar dentro del semestre %-%', p_fecha_inicio, v_fin,
            v_per.anio, v_per.semestre USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM vacaciones.periodo o
                WHERE o.colaborador_id = p_colaborador_id AND o.id <> v_per.id
                  AND o.estado NOT IN ('SUSTITUIDO', 'CANCELADO')
                  AND o.rango && daterange(p_fecha_inicio, v_fin, '[]')) THEN
        RAISE EXCEPTION 'Las nuevas fechas se empalman con otro periodo programado' USING ERRCODE = '23P01';
    END IF;

    v_saldo := vacaciones.saldo(p_colaborador_id, v_per.anio, v_per.semestre);
    v_proy  := (vacaciones.derecho(p_colaborador_id, v_per.anio, v_per.semestre)).dias
             - vacaciones.dias_comprometidos(p_colaborador_id, v_per.anio, v_per.semestre, v_per.id)
             - v_per.dias_habiles;
    IF v_proy < 0 THEN
        RAISE EXCEPTION 'Saldo insuficiente: quedarían % días', v_proy USING ERRCODE = '23514';
    END IF;

    SELECT area_id INTO v_area FROM personal.asignacion
     WHERE colaborador_id = p_colaborador_id AND vigencia @> current_date;
    v_dir := org.titular_de(org.direccion_de(v_area));

    INSERT INTO vacaciones.solicitud_cambio (colaborador_id, periodo_id, fecha_inicio_solicitada, fecha_fin_calculada,
                                             dias_habiles, saldo_actual, saldo_proyectado, motivo, canal,
                                             director_colaborador_id, idempotency_key, creado_por_colaborador_id)
    VALUES (p_colaborador_id, v_per.id, p_fecha_inicio, v_fin, v_per.dias_habiles, greatest(v_saldo, 0), v_proy,
            btrim(p_motivo), p_canal, v_dir, p_idempotency_key,
            CASE WHEN p_canal = 'PORTAL_GAS' THEN p_colaborador_id END)
    RETURNING id INTO v_id;

    -- Si responde a un aviso de cruce, el aviso avanza a REPROGRAMACION_SOLICITADA
    UPDATE incidencias.aviso_cruce SET estado = 'REPROGRAMACION_SOLICITADA', solicitud_cambio_id = v_id
     WHERE periodo_id = v_per.id AND estado IN ('ENVIADO', 'LEIDO');
    RETURN v_id;
END $$;

-- Nivel 1: el Director asignado aprueba o rechaza.
CREATE OR REPLACE FUNCTION vacaciones.resolver_director(p_solicitud_id bigint, p_director_id bigint,
                                                       p_aprobar boolean, p_comentario text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    v_sol vacaciones.solicitud_cambio;
BEGIN
    SELECT * INTO v_sol FROM vacaciones.solicitud_cambio WHERE id = p_solicitud_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Solicitud no encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_sol.estado <> 'PENDIENTE' THEN
        RAISE EXCEPTION 'La solicitud % ya no está pendiente (%)', v_sol.folio, v_sol.estado USING ERRCODE = '23514';
    END IF;
    IF v_sol.director_colaborador_id IS DISTINCT FROM p_director_id THEN
        RAISE EXCEPTION 'Solo el Director asignado puede resolver la solicitud %', v_sol.folio USING ERRCODE = '42501';
    END IF;
    IF NOT p_aprobar AND char_length(btrim(COALESCE(p_comentario, ''))) < 10 THEN
        RAISE EXCEPTION 'Indica el motivo del rechazo (mínimo 10 caracteres)' USING ERRCODE = '23514';
    END IF;

    UPDATE vacaciones.solicitud_cambio
       SET director_decision   = CASE WHEN p_aprobar THEN 'APROBADA' ELSE 'RECHAZADA' END,
           director_resuelto_at = now(),
           director_comentario = p_comentario,
           motivo_rechazo      = CASE WHEN p_aprobar THEN NULL ELSE p_comentario END,
           estado              = CASE WHEN p_aprobar THEN 'PENDIENTE_FIRMA' ELSE 'RECHAZADA' END
     WHERE id = p_solicitud_id;

    IF NOT p_aprobar THEN
        UPDATE incidencias.aviso_cruce SET estado = 'LEIDO', solicitud_cambio_id = NULL
         WHERE solicitud_cambio_id = p_solicitud_id AND estado = 'REPROGRAMACION_SOLICITADA';
    END IF;
    RETURN CASE WHEN p_aprobar THEN 'PENDIENTE_FIRMA' ELSE 'RECHAZADA' END;
END $$;

-- Nivel 2: la Coordinación de CGOFP firma. Al firmar, el periodo original queda
-- SUSTITUIDO y nace el nuevo (todo en la misma transacción).
CREATE OR REPLACE FUNCTION vacaciones.firmar_solicitud(p_solicitud_id bigint, p_firmante_id bigint,
                                                      p_firmar boolean, p_comentario text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    v_sol vacaciones.solicitud_cambio;
    v_per vacaciones.periodo;
    v_nuevo bigint;
    v_cg bigint;
BEGIN
    SELECT * INTO v_sol FROM vacaciones.solicitud_cambio WHERE id = p_solicitud_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Solicitud no encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_sol.estado <> 'PENDIENTE_FIRMA' THEN
        RAISE EXCEPTION 'La solicitud % no está pendiente de firma (%)', v_sol.folio, v_sol.estado USING ERRCODE = '23514';
    END IF;
    SELECT id INTO v_cg FROM org.area WHERE tipo = 'COORDINACION_GENERAL' AND activo;
    IF org.titular_de(v_cg) IS DISTINCT FROM p_firmante_id THEN
        RAISE EXCEPTION 'Solo el titular de la Coordinación General firma las solicitudes' USING ERRCODE = '42501';
    END IF;
    IF NOT p_firmar AND char_length(btrim(COALESCE(p_comentario, ''))) < 10 THEN
        RAISE EXCEPTION 'Indica el motivo del rechazo (mínimo 10 caracteres)' USING ERRCODE = '23514';
    END IF;

    IF p_firmar THEN
        SELECT * INTO v_per FROM vacaciones.periodo WHERE id = v_sol.periodo_id FOR UPDATE;
        UPDATE vacaciones.periodo SET estado = 'SUSTITUIDO' WHERE id = v_per.id;
        INSERT INTO vacaciones.periodo (colaborador_id, anio, numero_desde, numero_hasta, dias_habiles,
                                        fecha_inicio, fecha_fin, estado, origen, sustituye_a_id)
        VALUES (v_per.colaborador_id, v_per.anio, v_per.numero_desde, v_per.numero_hasta, v_per.dias_habiles,
                v_sol.fecha_inicio_solicitada, v_sol.fecha_fin_calculada, 'PROGRAMADO', 'SOLICITUD_CAMBIO', v_per.id)
        RETURNING id INTO v_nuevo;
    END IF;

    UPDATE vacaciones.solicitud_cambio
       SET firmante_colaborador_id = p_firmante_id,
           firma_decision        = CASE WHEN p_firmar THEN 'FIRMADA' ELSE 'RECHAZADA' END,
           firmada_at            = now(),
           firma_comentario      = p_comentario,
           motivo_rechazo        = CASE WHEN p_firmar THEN NULL ELSE p_comentario END,
           periodo_resultante_id = v_nuevo,
           estado                = CASE WHEN p_firmar THEN 'FIRMADA' ELSE 'RECHAZADA' END
     WHERE id = p_solicitud_id;

    UPDATE incidencias.aviso_cruce
       SET estado = CASE WHEN p_firmar THEN 'REPROGRAMADO' ELSE 'LEIDO' END,
           solicitud_cambio_id = CASE WHEN p_firmar THEN solicitud_cambio_id END
     WHERE solicitud_cambio_id = p_solicitud_id;
    RETURN CASE WHEN p_firmar THEN 'FIRMADA' ELSE 'RECHAZADA' END;
END $$;

-- -----------------------------------------------------------------------------
-- INCIDENCIAS
-- -----------------------------------------------------------------------------

-- Tipos sin rango: fin = inicio. El archivo debe ser PDF.
CREATE OR REPLACE FUNCTION incidencias.tg_incidencia_valida() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_tipo incidencias.tipo;
BEGIN
    SELECT * INTO v_tipo FROM incidencias.tipo WHERE id = NEW.tipo_id;
    IF NOT v_tipo.usa_rango THEN
        NEW.fecha_fin := NEW.fecha_inicio;
    ELSIF NEW.fecha_fin < NEW.fecha_inicio THEN
        RAISE EXCEPTION 'La fecha de término (%) es anterior a la de inicio (%)', NEW.fecha_fin, NEW.fecha_inicio USING ERRCODE = '23514';
    END IF;
    IF v_tipo.requiere_dato AND btrim(COALESCE(NEW.dato_especifico, '')) = '' THEN
        RAISE EXCEPTION '«%» es obligatorio para %', v_tipo.etiqueta_dato, v_tipo.nombre USING ERRCODE = '23502';
    END IF;
    IF (SELECT mime_type FROM core.archivo WHERE id = NEW.archivo_id) <> 'application/pdf' THEN
        RAISE EXCEPTION 'El respaldo de la incidencia debe ser un PDF' USING ERRCODE = '23514';
    END IF;
    NEW.folio := upper(btrim(NEW.folio));
    RETURN NEW;
END $$;

-- Recalcula los cruces de un colaborador (idempotente):
--  · licencia médica vigente × periodo PROGRAMADO/REPROGRAMACION_LICENCIA que se empalman → aviso + estado del periodo
--  · avisos abiertos que ya no se empalman (licencia cancelada o fechas movidas) → DESCARTADO
--  · periodos en REPROGRAMACION_LICENCIA sin avisos abiertos → vuelven a PROGRAMADO
CREATE OR REPLACE FUNCTION incidencias.sincronizar_cruces(p_colaborador_id bigint)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE
    v_n int;
BEGIN
    WITH cruces AS (
        SELECT i.id AS incidencia_id, p.id AS periodo_id, i.folio, p.numero_desde, p.numero_hasta,
               p.fecha_inicio AS p_ini, p.fecha_fin AS p_fin, i.rango * p.rango AS rango_cruce
          FROM incidencias.incidencia i
          JOIN incidencias.tipo t ON t.id = i.tipo_id AND t.genera_cruce_vacaciones
          JOIN vacaciones.periodo p ON p.colaborador_id = i.colaborador_id AND p.rango && i.rango
         WHERE i.colaborador_id = p_colaborador_id AND i.estatus = 'VIGENTE'
           AND p.estado IN ('PROGRAMADO', 'REPROGRAMACION_LICENCIA')
    ), alta AS (
        INSERT INTO incidencias.aviso_cruce (incidencia_id, periodo_id, colaborador_id, rango_cruce,
                                             dias_habiles_afectados, mensaje)
        SELECT c.incidencia_id, c.periodo_id, p_colaborador_id, c.rango_cruce,
               vacaciones.dias_habiles(p_colaborador_id, lower(c.rango_cruce), upper(c.rango_cruce) - 1),
               format('Tu Periodo %s (%s al %s) coincide con la licencia médica %s. Esos días no se descuentan: solicita la reprogramación.',
                      CASE WHEN c.numero_desde = c.numero_hasta THEN c.numero_desde::text
                           ELSE c.numero_desde || ' y ' || c.numero_hasta END,
                      to_char(c.p_ini, 'DD/MM/YYYY'), to_char(c.p_fin, 'DD/MM/YYYY'), c.folio)
          FROM cruces c
        ON CONFLICT (incidencia_id, periodo_id) DO UPDATE
           SET rango_cruce = EXCLUDED.rango_cruce,
               dias_habiles_afectados = EXCLUDED.dias_habiles_afectados,
               estado = CASE WHEN incidencias.aviso_cruce.estado = 'DESCARTADO' THEN 'ENVIADO'
                             ELSE incidencias.aviso_cruce.estado END
        RETURNING periodo_id
    )
    UPDATE vacaciones.periodo SET estado = 'REPROGRAMACION_LICENCIA'
     WHERE id IN (SELECT periodo_id FROM alta) AND estado = 'PROGRAMADO';
    GET DIAGNOSTICS v_n = ROW_COUNT;

    UPDATE incidencias.aviso_cruce a SET estado = 'DESCARTADO'
     WHERE a.colaborador_id = p_colaborador_id
       AND a.estado IN ('ENVIADO', 'LEIDO')
       AND NOT EXISTS (
            SELECT 1 FROM incidencias.incidencia i
              JOIN vacaciones.periodo p ON p.id = a.periodo_id
             WHERE i.id = a.incidencia_id AND i.estatus = 'VIGENTE'
               AND p.estado IN ('PROGRAMADO', 'REPROGRAMACION_LICENCIA') AND p.rango && i.rango);

    UPDATE vacaciones.periodo p SET estado = 'PROGRAMADO'
     WHERE p.colaborador_id = p_colaborador_id AND p.estado = 'REPROGRAMACION_LICENCIA'
       AND NOT EXISTS (SELECT 1 FROM incidencias.aviso_cruce a
                        WHERE a.periodo_id = p.id AND a.estado IN ('ENVIADO', 'LEIDO', 'REPROGRAMACION_SOLICITADA'));
    RETURN v_n;
END $$;

CREATE OR REPLACE FUNCTION incidencias.tg_sincronizar_cruces() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF pg_trigger_depth() > 1 THEN
        RETURN NULL;                     -- evita recursión: sincronizar_cruces también actualiza periodos
    END IF;
    PERFORM incidencias.sincronizar_cruces(NEW.colaborador_id);
    IF TG_OP = 'UPDATE' AND OLD.colaborador_id <> NEW.colaborador_id THEN
        PERFORM incidencias.sincronizar_cruces(OLD.colaborador_id);
    END IF;
    RETURN NULL;
END $$;

-- =============================================================================
-- PORTAL (Google Apps Script): API mínima en funciones SECURITY DEFINER.
-- El rol del portal solo puede ejecutar estas funciones; no ve tablas.
-- =============================================================================

CREATE OR REPLACE FUNCTION portal.hash_token(p_token text) RETURNS char(64)
LANGUAGE sql IMMUTABLE AS $$
    SELECT encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;

-- Devuelve el colaborador de una sesión vigente o lanza error. Renueva la expiración (ventana deslizante).
CREATE OR REPLACE FUNCTION portal.colaborador_de_sesion(p_token text, p_alcance text DEFAULT 'COMPLETO')
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_ses portal.sesion;
BEGIN
    SELECT * INTO v_ses FROM portal.sesion
     WHERE token_hash = portal.hash_token(p_token) AND revocada_at IS NULL AND expira_at > now();
    IF NOT FOUND OR (p_alcance = 'COMPLETO' AND v_ses.alcance <> 'COMPLETO') THEN
        RAISE EXCEPTION 'SESION_INVALIDA' USING ERRCODE = '28000';
    END IF;
    UPDATE portal.sesion SET expira_at = least(now() + interval '30 minutes', creada_at + interval '8 hours')
     WHERE id = v_ses.id;
    PERFORM set_config('app.origen', 'PORTAL', true);
    PERFORM set_config('app.colaborador_id', v_ses.colaborador_id::text, true);
    RETURN v_ses.colaborador_id;
END $$;

-- Emite (o reemplaza) una contraseña temporal. Solo la ejecuta el backend de escritorio;
-- el valor se entrega una vez y nunca se guarda en claro.
CREATE OR REPLACE FUNCTION portal.emitir_contrasena_temporal(p_colaborador_id bigint, p_horas int DEFAULT 72)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    c_alfabeto constant text := 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    v_bytes bytea := public.gen_random_bytes(12);
    v_temp  text := '';
BEGIN
    IF p_horas NOT BETWEEN 1 AND 168 THEN
        RAISE EXCEPTION 'La vigencia de la contraseña temporal debe ser de 1 a 168 horas';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM personal.colaborador WHERE id = p_colaborador_id AND estatus <> 'BAJA') THEN
        RAISE EXCEPTION 'Colaborador inexistente o dado de baja' USING ERRCODE = 'P0002';
    END IF;
    FOR i IN 0..11 LOOP
        v_temp := v_temp || substr(c_alfabeto, 1 + get_byte(v_bytes, i) % length(c_alfabeto), 1);
    END LOOP;
    INSERT INTO portal.credencial (colaborador_id, hash_contrasena, es_temporal, temporal_expira_at)
    VALUES (p_colaborador_id, public.crypt(v_temp, public.gen_salt('bf', 12)), true, now() + make_interval(hours => p_horas))
    ON CONFLICT (colaborador_id) DO UPDATE
       SET hash_contrasena = EXCLUDED.hash_contrasena, es_temporal = true,
           temporal_expira_at = EXCLUDED.temporal_expira_at, intentos_fallidos = 0,
           bloqueado_hasta = NULL, revocada_at = NULL;
    UPDATE portal.sesion SET revocada_at = now() WHERE colaborador_id = p_colaborador_id AND revocada_at IS NULL;
    RETURN v_temp;
END $$;

-- Login por número de empleado. Respuesta genérica ante cualquier fallo (no revela si el número existe).
-- 5 intentos fallidos → bloqueo de 15 minutos.
CREATE OR REPLACE FUNCTION portal.autenticar(p_numero_empleado text, p_contrasena text,
                                            OUT ok boolean, OUT token text, OUT debe_cambiar boolean,
                                            OUT expira_at timestamptz, OUT mensaje text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col  bigint;
    v_cred portal.credencial;
    v_res  text;
BEGIN
    ok := false;
    mensaje := 'Número de empleado o contraseña incorrectos.';
    SELECT c.id INTO v_col FROM personal.colaborador c
     WHERE c.numero_empleado = btrim(p_numero_empleado) AND c.estatus <> 'BAJA';
    SELECT * INTO v_cred FROM portal.credencial WHERE colaborador_id = v_col FOR UPDATE;

    IF v_cred.colaborador_id IS NULL THEN
        PERFORM public.crypt(p_contrasena, '$2a$12$abcdefghijklmnopqrstuu');   -- mismo costo: no filtra por tiempo
        v_res := 'DESCONOCIDO';
    ELSIF v_cred.revocada_at IS NOT NULL THEN
        v_res := 'REVOCADA';
    ELSIF v_cred.bloqueado_hasta > now() THEN
        v_res := 'BLOQUEADO';
        mensaje := 'Acceso bloqueado temporalmente. Intenta más tarde.';
    ELSIF public.crypt(p_contrasena, v_cred.hash_contrasena) <> v_cred.hash_contrasena THEN
        UPDATE portal.credencial
           SET intentos_fallidos = intentos_fallidos + 1,
               bloqueado_hasta = CASE WHEN intentos_fallidos + 1 >= 5 THEN now() + interval '15 minutes' END
         WHERE colaborador_id = v_col;
        v_res := 'FALLIDO';
    ELSIF v_cred.es_temporal AND v_cred.temporal_expira_at <= now() THEN
        v_res := 'EXPIRADA';
        mensaje := 'Tu contraseña temporal venció. Solicita una nueva a Recursos Humanos de CGOFP.';
    ELSE
        token := encode(public.gen_random_bytes(32), 'hex');
        debe_cambiar := v_cred.es_temporal;
        expira_at := now() + CASE WHEN debe_cambiar THEN interval '10 minutes' ELSE interval '30 minutes' END;
        INSERT INTO portal.sesion (token_hash, colaborador_id, expira_at, alcance)
        VALUES (portal.hash_token(token), v_col, expira_at,
                CASE WHEN debe_cambiar THEN 'CAMBIO_CONTRASENA' ELSE 'COMPLETO' END);
        UPDATE portal.credencial SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso_at = now()
         WHERE colaborador_id = v_col;
        ok := true;
        mensaje := CASE WHEN debe_cambiar THEN 'Debes cambiar tu contraseña temporal.' ELSE 'Bienvenido.' END;
        v_res := 'OK';
    END IF;

    INSERT INTO portal.evento_acceso (numero_empleado, colaborador_id, resultado)
    VALUES (left(btrim(p_numero_empleado), 20), v_col, v_res);
END $$;

-- Cambio de contraseña: mínimo 10 caracteres con letra y número; distinta del número de empleado.
CREATE OR REPLACE FUNCTION portal.cambiar_contrasena(p_token text, p_actual text, p_nueva text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col  bigint := portal.colaborador_de_sesion(p_token, 'CAMBIO_CONTRASENA');
    v_cred portal.credencial;
BEGIN
    SELECT * INTO v_cred FROM portal.credencial WHERE colaborador_id = v_col FOR UPDATE;
    IF public.crypt(p_actual, v_cred.hash_contrasena) <> v_cred.hash_contrasena THEN
        RAISE EXCEPTION 'La contraseña actual no es correcta' USING ERRCODE = '28P01';
    END IF;
    IF char_length(p_nueva) < 10 OR p_nueva !~ '[A-Za-z]' OR p_nueva !~ '[0-9]' THEN
        RAISE EXCEPTION 'La contraseña nueva debe tener al menos 10 caracteres, con letras y números' USING ERRCODE = '22023';
    END IF;
    IF p_nueva = p_actual OR position((SELECT numero_empleado FROM personal.colaborador WHERE id = v_col) IN p_nueva) > 0 THEN
        RAISE EXCEPTION 'La contraseña nueva no puede repetir la anterior ni contener tu número de empleado' USING ERRCODE = '22023';
    END IF;
    UPDATE portal.credencial
       SET hash_contrasena = public.crypt(p_nueva, public.gen_salt('bf', 12)), es_temporal = false,
           temporal_expira_at = NULL, cambiada_at = now()
     WHERE colaborador_id = v_col;
    -- Cierra las demás sesiones y habilita la actual
    UPDATE portal.sesion SET revocada_at = now()
     WHERE colaborador_id = v_col AND revocada_at IS NULL AND token_hash <> portal.hash_token(p_token);
    UPDATE portal.sesion SET alcance = 'COMPLETO', expira_at = now() + interval '30 minutes'
     WHERE token_hash = portal.hash_token(p_token);
    RETURN true;
END $$;

CREATE OR REPLACE FUNCTION portal.cerrar_sesion(p_token text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    UPDATE portal.sesion SET revocada_at = now() WHERE token_hash = portal.hash_token(p_token) AND revocada_at IS NULL
$$;

-- Lo que ve el colaborador: sus periodos del año y el saldo de cada semestre.
CREATE OR REPLACE FUNCTION portal.mis_vacaciones(p_token text, p_anio int DEFAULT extract(year FROM current_date)::int)
RETURNS TABLE (periodo_id bigint, periodo text, semestre smallint, dias smallint, fecha_inicio date,
               fecha_fin date, estado text, saldo_semestre int, derecho_semestre int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col bigint := portal.colaborador_de_sesion(p_token);
BEGIN
    RETURN QUERY
    SELECT p.id,
           CASE WHEN p.numero_desde = p.numero_hasta THEN 'Periodo ' || p.numero_desde
                ELSE 'Periodos ' || p.numero_desde || ' y ' || p.numero_hasta END,
           p.semestre, p.dias_habiles, p.fecha_inicio, p.fecha_fin, p.estado::text,
           vacaciones.saldo(v_col, p_anio, p.semestre),
           (vacaciones.derecho(v_col, p_anio, p.semestre)).dias
      FROM vacaciones.periodo p
     WHERE p.colaborador_id = v_col AND p.anio = p_anio AND p.estado NOT IN ('SUSTITUIDO', 'CANCELADO')
     ORDER BY p.numero_desde;
END $$;

CREATE OR REPLACE FUNCTION portal.solicitar_cambio(p_token text, p_periodo_id bigint, p_fecha_inicio date,
                                                  p_motivo text, p_idempotency_key text)
RETURNS TABLE (solicitud uuid, folio text, fecha_fin date, dias smallint, saldo_actual smallint, saldo_proyectado smallint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col bigint := portal.colaborador_de_sesion(p_token);
    v_id  bigint;
BEGIN
    IF p_idempotency_key IS NULL OR char_length(p_idempotency_key) < 16 THEN
        RAISE EXCEPTION 'Falta la llave de idempotencia' USING ERRCODE = '22023';
    END IF;
    v_id := vacaciones.crear_solicitud(v_col, p_periodo_id, p_fecha_inicio, p_motivo, 'PORTAL_GAS', p_idempotency_key);
    RETURN QUERY
    SELECT s.public_id, s.folio::text, s.fecha_fin_calculada, s.dias_habiles, s.saldo_actual, s.saldo_proyectado
      FROM vacaciones.solicitud_cambio s WHERE s.id = v_id AND s.colaborador_id = v_col;
END $$;

CREATE OR REPLACE FUNCTION portal.mis_solicitudes(p_token text)
RETURNS TABLE (solicitud uuid, folio text, estado text, fecha_inicio date, fecha_fin date,
               motivo_rechazo text, creada_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col bigint := portal.colaborador_de_sesion(p_token);
BEGIN
    RETURN QUERY
    SELECT s.public_id, s.folio::text, s.estado::text, s.fecha_inicio_solicitada, s.fecha_fin_calculada,
           s.motivo_rechazo, s.created_at
      FROM vacaciones.solicitud_cambio s
     WHERE s.colaborador_id = v_col
     ORDER BY s.created_at DESC
     LIMIT 50;
END $$;

CREATE OR REPLACE FUNCTION portal.mis_avisos(p_token text)
RETURNS TABLE (aviso_id bigint, periodo_id bigint, mensaje text, dias_afectados smallint, estado text, notificado_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col bigint := portal.colaborador_de_sesion(p_token);
BEGIN
    UPDATE incidencias.aviso_cruce a SET estado = 'LEIDO', leido_at = now()
     WHERE a.colaborador_id = v_col AND a.estado = 'ENVIADO';
    RETURN QUERY
    SELECT a.id, a.periodo_id, a.mensaje, a.dias_habiles_afectados, a.estado::text, a.notificado_at
      FROM incidencias.aviso_cruce a
     WHERE a.colaborador_id = v_col AND a.estado <> 'DESCARTADO'
     ORDER BY a.notificado_at DESC;
END $$;

-- Bandeja del Director (nivel 1) o del titular de la Coordinación (nivel 2).
CREATE OR REPLACE FUNCTION portal.solicitudes_por_resolver(p_token text)
RETURNS TABLE (solicitud uuid, folio text, nivel text, colaborador text, numero_empleado text, periodo text,
               fecha_inicio_original date, fecha_inicio date, fecha_fin date, dias smallint,
               saldo_actual smallint, saldo_proyectado smallint, motivo text, creada_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col bigint := portal.colaborador_de_sesion(p_token);
    v_es_coord boolean := org.titular_de((SELECT id FROM org.area WHERE tipo = 'COORDINACION_GENERAL' AND activo)) = v_col;
BEGIN
    RETURN QUERY
    SELECT s.public_id, s.folio::text,
           CASE s.estado WHEN 'PENDIENTE' THEN 'DIRECTOR' ELSE 'COORDINACION' END,
           concat_ws(' ', c.nombre, c.apellido_paterno, c.apellido_materno), c.numero_empleado::text,
           CASE WHEN p.numero_desde = p.numero_hasta THEN 'Periodo ' || p.numero_desde
                ELSE 'Periodos ' || p.numero_desde || ' y ' || p.numero_hasta END,
           p.fecha_inicio, s.fecha_inicio_solicitada, s.fecha_fin_calculada, s.dias_habiles,
           s.saldo_actual, s.saldo_proyectado, s.motivo, s.created_at
      FROM vacaciones.solicitud_cambio s
      JOIN personal.colaborador c ON c.id = s.colaborador_id
      JOIN vacaciones.periodo p   ON p.id = s.periodo_id
     WHERE (s.estado = 'PENDIENTE' AND s.director_colaborador_id = v_col)
        OR (s.estado = 'PENDIENTE_FIRMA' AND v_es_coord)
     ORDER BY s.created_at;
END $$;

CREATE OR REPLACE FUNCTION portal.resolver_solicitud(p_token text, p_solicitud uuid, p_aprobar boolean, p_comentario text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_col bigint := portal.colaborador_de_sesion(p_token);
    v_sol vacaciones.solicitud_cambio;
BEGIN
    SELECT * INTO v_sol FROM vacaciones.solicitud_cambio WHERE public_id = p_solicitud;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Solicitud no encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_sol.estado = 'PENDIENTE' THEN
        RETURN vacaciones.resolver_director(v_sol.id, v_col, p_aprobar, p_comentario);
    ELSIF v_sol.estado = 'PENDIENTE_FIRMA' THEN
        RETURN vacaciones.firmar_solicitud(v_sol.id, v_col, p_aprobar, p_comentario);
    END IF;
    RAISE EXCEPTION 'La solicitud % ya fue resuelta (%)', v_sol.folio, v_sol.estado USING ERRCODE = '23514';
END $$;

-- Limpieza periódica (pg_cron o tarea del backend): sesiones vencidas hace más de 30 días.
CREATE OR REPLACE FUNCTION portal.purgar_sesiones() RETURNS int
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    WITH borradas AS (
        DELETE FROM portal.sesion WHERE expira_at < now() - interval '30 days' RETURNING 1
    ) SELECT count(*)::int FROM borradas
$$;

-- =============================================================================
-- TRIGGERS
-- =============================================================================

-- Columnas de auditoría: a toda tabla con created_by/updated_by; touch a las que solo tienen updated_at.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT c.table_schema, c.table_name,
               bool_or(c.column_name = 'updated_by') AS con_by
          FROM information_schema.columns c
          JOIN information_schema.tables t USING (table_schema, table_name)
         WHERE t.table_type = 'BASE TABLE'
           AND c.table_schema IN ('core', 'catalogo', 'org', 'personal', 'vacaciones', 'incidencias', 'portal')
           AND c.column_name IN ('updated_at', 'updated_by')
         GROUP BY c.table_schema, c.table_name
    LOOP
        EXECUTE format('CREATE TRIGGER tg_00_auditoria BEFORE INSERT OR UPDATE ON %I.%I FOR EACH ROW EXECUTE FUNCTION %s',
                       r.table_schema, r.table_name,
                       CASE WHEN r.con_by THEN 'core.tg_auditoria()' ELSE 'core.tg_touch()' END);
    END LOOP;
END $$;

-- Bitácora técnica en las tablas de negocio
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'core.usuario', 'core.parametro',
        'org.area', 'org.puesto', 'org.plaza',
        'personal.colaborador', 'personal.asignacion', 'personal.documento_expediente',
        'personal.comision', 'personal.movimiento',
        'vacaciones.dia_inhabil', 'vacaciones.derecho_semestral', 'vacaciones.periodo',
        'vacaciones.solicitud_cambio', 'vacaciones.carga_masiva',
        'incidencias.incidencia', 'incidencias.aviso_cruce',
        'portal.credencial']
    LOOP
        EXECUTE format('CREATE TRIGGER tg_99_bitacora AFTER INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION core.tg_bitacora()', t);
    END LOOP;
END $$;

CREATE TRIGGER tg_10_area_valida BEFORE INSERT OR UPDATE OF padre_id, tipo, coordinacion_id ON org.area
    FOR EACH ROW EXECUTE FUNCTION org.tg_area_valida();
CREATE TRIGGER tg_10_puesto_tipo BEFORE UPDATE OF tipo_plaza ON org.puesto
    FOR EACH ROW EXECUTE FUNCTION org.tg_puesto_tipo_plaza();

CREATE TRIGGER tg_10_colaborador_valida BEFORE INSERT OR UPDATE ON personal.colaborador
    FOR EACH ROW EXECUTE FUNCTION personal.tg_colaborador_valida();
CREATE TRIGGER tg_10_asignacion_valida BEFORE INSERT OR UPDATE ON personal.asignacion
    FOR EACH ROW EXECUTE FUNCTION personal.tg_asignacion_valida();
CREATE TRIGGER tg_10_comision_valida BEFORE INSERT OR UPDATE OF colaborador_id, sentido, coordinacion_id, fecha_inicio, fecha_fin_prevista, fecha_conclusion ON personal.comision
    FOR EACH ROW EXECUTE FUNCTION personal.tg_comision_valida();
CREATE TRIGGER tg_20_comision_estatus AFTER INSERT OR UPDATE OF estatus ON personal.comision
    FOR EACH ROW EXECUTE FUNCTION personal.tg_comision_estatus();

CREATE TRIGGER tg_10_periodo_valida BEFORE INSERT OR UPDATE ON vacaciones.periodo
    FOR EACH ROW EXECUTE FUNCTION vacaciones.tg_periodo_valida();
CREATE CONSTRAINT TRIGGER tg_20_periodo_saldo AFTER INSERT OR UPDATE ON vacaciones.periodo
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION vacaciones.tg_periodo_saldo();
CREATE TRIGGER tg_30_periodo_cruces AFTER INSERT OR UPDATE OF fecha_inicio, fecha_fin, estado ON vacaciones.periodo
    FOR EACH ROW EXECUTE FUNCTION incidencias.tg_sincronizar_cruces();

CREATE TRIGGER tg_05_solicitud_folio BEFORE INSERT ON vacaciones.solicitud_cambio
    FOR EACH ROW EXECUTE FUNCTION vacaciones.tg_solicitud_folio();
CREATE TRIGGER tg_20_solicitud_evento AFTER INSERT OR UPDATE OF estado ON vacaciones.solicitud_cambio
    FOR EACH ROW EXECUTE FUNCTION vacaciones.tg_solicitud_evento();

CREATE TRIGGER tg_10_incidencia_valida BEFORE INSERT OR UPDATE ON incidencias.incidencia
    FOR EACH ROW EXECUTE FUNCTION incidencias.tg_incidencia_valida();
CREATE TRIGGER tg_30_incidencia_cruces AFTER INSERT OR UPDATE OF fecha_inicio, fecha_fin, estatus, colaborador_id, tipo_id ON incidencias.incidencia
    FOR EACH ROW EXECUTE FUNCTION incidencias.tg_sincronizar_cruces();

-- Tablas que solo crecen: se bloquea UPDATE/DELETE
CREATE OR REPLACE FUNCTION core.tg_solo_insertar() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '%.% solo admite inserciones', TG_TABLE_SCHEMA, TG_TABLE_NAME USING ERRCODE = '42501';
END $$;
CREATE TRIGGER tg_solo_insertar BEFORE UPDATE OR DELETE ON core.bitacora_cambio
    FOR EACH ROW EXECUTE FUNCTION core.tg_solo_insertar();
CREATE TRIGGER tg_solo_insertar BEFORE UPDATE OR DELETE ON vacaciones.solicitud_evento
    FOR EACH ROW EXECUTE FUNCTION core.tg_solo_insertar();
CREATE TRIGGER tg_solo_insertar BEFORE UPDATE OR DELETE ON personal.movimiento
    FOR EACH ROW WHEN (pg_trigger_depth() = 0 AND current_setting('app.permitir_reversion', true) IS DISTINCT FROM 'si')
    EXECUTE FUNCTION core.tg_solo_insertar();
