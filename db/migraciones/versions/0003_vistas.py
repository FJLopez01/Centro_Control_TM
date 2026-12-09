"""Vistas de lectura: organigrama, plantilla vigente, comisionados, saldos y cruces.

Revisión: 0003
Anterior: 0002
"""
from scc_sql import ejecutar_sql

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    ejecutar_sql("03_vistas.sql")


def downgrade() -> None:
    ejecutar_sql("""
DROP VIEW IF EXISTS incidencias.v_cruce_pendiente, vacaciones.v_saldo_actual,
    personal.v_comisionado_enviado, personal.v_comisionado_recibido,
    personal.v_plantilla_vigente, org.v_plaza_ocupacion, org.v_area_ruta CASCADE;
""")
