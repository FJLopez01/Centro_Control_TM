"""Esquema base: 7 esquemas, 44 tablas, restricciones e índices.

Revisión: 0001
Anterior: (ninguna)
"""
from scc_sql import ejecutar_sql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

ESQUEMAS = "portal, incidencias, vacaciones, personal, org, catalogo, core"


def upgrade() -> None:
    ejecutar_sql("01_esquema.sql")


def downgrade() -> None:
    # Las extensiones (btree_gist, pgcrypto) se conservan: pueden usarlas otros objetos.
    ejecutar_sql(f"DROP SCHEMA IF EXISTS {ESQUEMAS} CASCADE;")
