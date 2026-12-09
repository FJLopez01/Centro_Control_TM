"""Funciones y triggers: auditoría, reglas de negocio, días hábiles, saldo,
flujo de solicitudes, cruces licencia × vacaciones y API del portal.

Revisión: 0002
Anterior: 0001
"""
from scc_sql import ejecutar_sql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    ejecutar_sql("02_funciones_y_triggers.sql")


def downgrade() -> None:
    # Quitar las funciones con CASCADE elimina también los triggers que las usan.
    ejecutar_sql("""
DO $$
DECLARE f regprocedure;
BEGIN
    FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname IN ('core', 'catalogo', 'org', 'personal', 'vacaciones', 'incidencias', 'portal')
    LOOP
        EXECUTE format('DROP FUNCTION IF EXISTS %s CASCADE', f);
    END LOOP;
END $$;
""")
