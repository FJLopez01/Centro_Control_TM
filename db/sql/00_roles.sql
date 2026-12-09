-- =============================================================================
-- Centro de Control de CGOFP · 00_roles.sql
-- Aprovisionamiento ÚNICO por servidor. Lo ejecuta quien administra PostgreSQL
-- (superusuario), ANTES de la primera migración. No forma parte de Alembic porque
-- crear roles y bases requiere privilegios que la aplicación no debe tener.
--
-- Roles por COMPONENTE (no por persona). Las contraseñas no van aquí: se asignan
-- después con \password <rol> o desde el gestor de secretos.
--   scc_owner     NOLOGIN  dueño de esquemas, tablas y funciones
--   scc_migrador  LOGIN    Alembic; hereda scc_owner y corre con SET ROLE scc_owner
--   scc_app       LOGIN    backend de escritorio
--   scc_portal    LOGIN    pasarela del portal (Apps Script): solo funciones portal.*
--   scc_lectura   NOLOGIN  reportes
--
-- Uso:
--   psql -U postgres -v base=scc -f db/sql/00_roles.sql
-- =============================================================================
\if :{?base}
\else
  \set base scc
\endif

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scc_owner')    THEN CREATE ROLE scc_owner NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scc_migrador') THEN CREATE ROLE scc_migrador LOGIN IN ROLE scc_owner; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scc_app')      THEN CREATE ROLE scc_app LOGIN CONNECTION LIMIT 30; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scc_portal')   THEN CREATE ROLE scc_portal LOGIN CONNECTION LIMIT 10; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scc_lectura')  THEN CREATE ROLE scc_lectura NOLOGIN; END IF;
END $$;

-- Tiempo máximo por sentencia y por transacción ociosa (defensa ante clientes colgados)
ALTER ROLE scc_app    SET statement_timeout = '30s';
ALTER ROLE scc_app    SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE scc_portal SET statement_timeout = '10s';
ALTER ROLE scc_portal SET idle_in_transaction_session_timeout = '15s';

-- La base pertenece a scc_owner; nadie más crea objetos en ella
SELECT format('CREATE DATABASE %I OWNER scc_owner ENCODING ''UTF8'' TEMPLATE template0', :'base')
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'base') \gexec
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', :'base') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO scc_migrador, scc_app, scc_portal, scc_lectura', :'base') \gexec

\connect :base
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO scc_owner;
GRANT USAGE ON SCHEMA public TO scc_app, scc_portal, scc_lectura;   -- funciones de las extensiones
