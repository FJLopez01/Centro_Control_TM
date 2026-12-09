"""Catálogos, feriados LFT 2026–2027 y organigrama de la CGOFP (sin datos de personas).

Revisión: 0004
Anterior: 0003
"""
from scc_sql import ejecutar_sql

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    ejecutar_sql("04_seed_catalogos.sql")


def downgrade() -> None:
    # Solo se permite en una base sin personal: vaciar catálogos borraría datos reales.
    # La bitácora técnica conserva el registro de la siembra (solo crece).
    ejecutar_sql("""
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM personal.colaborador) OR EXISTS (SELECT 1 FROM core.usuario) THEN
        RAISE EXCEPTION 'La base ya tiene usuarios o colaboradores: no se revierte la siembra de catálogos';
    END IF;
END $$;
TRUNCATE org.plaza, org.puesto, org.area,
         incidencias.subtipo, incidencias.tipo,
         vacaciones.dia_inhabil_filtro, vacaciones.dia_inhabil, vacaciones.semestre,
         catalogo.coordinacion, catalogo.unidad, catalogo.sede, catalogo.denominacion,
         catalogo.nivel_salarial, catalogo.grado, catalogo.escalon, catalogo.tipo_documento,
         catalogo.motivo_baja, catalogo.tipo_movimiento,
         core.permiso, core.rol, core.parametro, core.folio_contador
    RESTART IDENTITY CASCADE;   -- seguro: arriba se verificó que no hay personal ni usuarios
""")
