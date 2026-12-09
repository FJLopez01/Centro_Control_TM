-- =============================================================================
-- Centro de Control de CGOFP · 06_permisos.sql
-- Permisos mínimos por componente. Lo ejecuta el dueño de los objetos (scc_owner,
-- vía la migración 0005). Los roles se crean antes con 00_roles.sql.
-- =============================================================================

-- Cerrar todo por defecto: PUBLIC no ejecuta funciones ni ve esquemas
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA core, catalogo, org, personal, vacaciones, incidencias, portal FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE scc_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- scc_app: backend de escritorio
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA core, catalogo, org, personal, vacaciones, incidencias, portal TO scc_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA core, catalogo, org, personal, vacaciones, incidencias TO scc_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA core, org, personal, vacaciones, incidencias TO scc_app;
-- Borrado físico solo donde es parte del flujo (sesiones, renglones de una carga descartada)
GRANT DELETE ON core.sesion, vacaciones.carga_renglon, vacaciones.dia_inhabil_filtro TO scc_app;
-- Bitácoras: solo lectura e inserción (los triggers además bloquean UPDATE/DELETE)
REVOKE UPDATE ON core.bitacora_cambio, vacaciones.solicitud_evento FROM scc_app;
-- Portal: el backend no toca hashes ni sesiones del portal; usa funciones
GRANT SELECT (colaborador_id, es_temporal, temporal_expira_at, intentos_fallidos, bloqueado_hasta,
              cambiada_at, ultimo_acceso_at, revocada_at) ON portal.credencial TO scc_app;
GRANT SELECT ON portal.evento_acceso TO scc_app;
GRANT EXECUTE ON FUNCTION portal.emitir_contrasena_temporal(bigint, int), portal.purgar_sesiones() TO scc_app;
GRANT SELECT, INSERT, UPDATE ON portal.cliente_api TO scc_app;
ALTER DEFAULT PRIVILEGES FOR ROLE scc_owner IN SCHEMA core, catalogo, org, personal, vacaciones, incidencias
    GRANT SELECT, INSERT, UPDATE ON TABLES TO scc_app;

-- ---------------------------------------------------------------------------
-- scc_portal: solo la API del portal. No ve ninguna tabla.
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA portal TO scc_portal;
GRANT EXECUTE ON FUNCTION
    portal.autenticar(text, text),
    portal.cambiar_contrasena(text, text, text),
    portal.cerrar_sesion(text),
    portal.mis_vacaciones(text, int),
    portal.solicitar_cambio(text, bigint, date, text, text),
    portal.mis_solicitudes(text),
    portal.mis_avisos(text),
    portal.solicitudes_por_resolver(text),
    portal.resolver_solicitud(text, uuid, boolean, text)
TO scc_portal;

-- ---------------------------------------------------------------------------
-- scc_lectura: reportes
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA catalogo, org, personal, vacaciones, incidencias TO scc_lectura;
GRANT SELECT ON org.v_area_ruta, org.v_plaza_ocupacion, personal.v_plantilla_vigente,
                personal.v_comisionado_recibido, personal.v_comisionado_enviado,
                vacaciones.v_saldo_actual, incidencias.v_cruce_pendiente TO scc_lectura;
-- Las funciones que usan las vistas corren con los permisos de quien consulta,
-- por eso lectura necesita ver las tablas de negocio (nunca core ni portal).
GRANT SELECT ON ALL TABLES IN SCHEMA catalogo, org, personal, vacaciones, incidencias TO scc_lectura;
GRANT EXECUTE ON FUNCTION vacaciones.derecho(bigint, int, int), vacaciones.dias_comprometidos(bigint, int, int, bigint),
                          vacaciones.es_dia_inhabil(bigint, date), vacaciones.dias_habiles(bigint, date, date),
                          org.direccion_de(bigint) TO scc_lectura;
