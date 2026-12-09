"""Permisos mínimos por componente (scc_app, scc_portal, scc_lectura).

Requiere que los roles existan: los crea db/sql/00_roles.sql (superusuario).

Revisión: 0005
Anterior: 0004
"""
from scc_sql import ejecutar_sql

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

ESQUEMAS = "core, catalogo, org, personal, vacaciones, incidencias, portal"


def upgrade() -> None:
    ejecutar_sql("""
DO $$
DECLARE r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['scc_owner', 'scc_app', 'scc_portal', 'scc_lectura'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            RAISE EXCEPTION 'Falta el rol %: ejecuta primero db/sql/00_roles.sql como superusuario', r;
        END IF;
    END LOOP;
END $$;
""")
    ejecutar_sql("06_permisos.sql")


def downgrade() -> None:
    ejecutar_sql(f"""
REVOKE ALL ON ALL TABLES IN SCHEMA {ESQUEMAS} FROM scc_app, scc_portal, scc_lectura;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA {ESQUEMAS} FROM scc_app, scc_portal, scc_lectura;
REVOKE ALL ON SCHEMA {ESQUEMAS} FROM scc_app, scc_portal, scc_lectura;
ALTER DEFAULT PRIVILEGES FOR ROLE scc_owner IN SCHEMA core, catalogo, org, personal, vacaciones, incidencias
    REVOKE SELECT, INSERT, UPDATE ON TABLES FROM scc_app;
ALTER DEFAULT PRIVILEGES FOR ROLE scc_owner GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA {ESQUEMAS} TO PUBLIC;
""")
