"""Módulo Colaboradores: catálogos, colaboradores, comisiones e importaciones del padrón.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-01
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

S = "personal"
TZ = sa.DateTime(timezone=True)

SEDES = [
    ("CAE", "Cancún (CAE)", 1),
    ("MET", "Mérida (MET)", 2),
    ("SFC", "San Francisco de Campeche (SFC)", 3),
    ("PAL", "Palenque (PAL)", 4),
    ("CHE", "Chetumal (CHE)", 5),
]
DIRECCIONES = [
    ("coord", "Coordinación General de Operación Ferroviaria de Pasajeros (El Coordinador)", "Coordinación General (El Coordinador)", 1),
    ("dgo", "Dirección de Gestión de Operaciones Ferroviarias de Pasajeros (CGO)", "D. de Gestión de Operaciones (CGO)", 2),
    ("dgrt", "Dirección de Gestión de Recursos Técnicos Ferroviarios de Transporte de Pasajeros", "D. de Gestión de Recursos Técnicos", 3),
    ("dppo", "Dirección de Planeación y Programación de Operaciones Ferroviarias de Pasajeros", "D. de Planeación y Programación", 4),
]
COORDINACIONES = [
    ("CGOFP", "Coordinación General de Operación Ferroviaria de Pasajeros"),
    ("CGMIF", "Coordinación General de Mantenimiento de Infraestructura Ferroviaria"),
    ("CGMSF", "Coordinación General de Mantenimiento de Sistemas Ferroviarios"),
    ("CGSyCF", "Coordinación General de Seguridad y Circulación Ferroviaria"),
    ("CGGIF", "Coordinación General Gestión de Infraestructura Ferroviaria"),
    ("CGF", "Coordinación General de Finanzas"),
    ("CGRH", "Coordinación General de Recursos Humanos"),
    ("CGRMySG", "Coordinación General de Recursos Materiales y Servicios Generales"),
    ("CGTIC", "Coordinación General de Tecnologías de la Información y Comunicaciones"),
    ("CGOFC", "Coordinación General de Operación Ferroviaria de Carga"),
    ("CGMEF", "Coordinación General de Mantenimiento de Equipo Ferroviario"),
    ("CGEC", "Coordinación General de Estrategia Corporativa"),
    ("CGCSF", "Coordinación General de Comercialización de Servicios Ferroviarios"),
    ("CGJC-CONS", "Coordinación General Jurídica Consultiva"),
    ("CGJC-CONT", "Coordinación General Jurídica Contenciosa"),
    ("UAF", None),
]
DENOMINACIONES = [
    ("MAQUINISTA", "Maquinista", "#DBF2D0", 1),
    ("INSPECTOR", "Inspector", "#FBE2D5", 2),
    ("ADMIN", "Admin", "#BFE6F5", 3),
    ("SAB", "SAB", "#F2CEEF", 4),
    ("CGO", "CGO", "#D9D9D9", 5),
]


def upgrade() -> None:
    sede = op.create_table(
        "sede",
        sa.Column("clave", sa.String(10), nullable=False),
        sa.Column("nombre", sa.String(80), nullable=False),
        sa.Column("orden", sa.Integer, nullable=False),
        sa.PrimaryKeyConstraint("clave", name="pk_sede"),
        schema=S,
    )
    direccion = op.create_table(
        "direccion",
        sa.Column("clave", sa.String(10), nullable=False),
        sa.Column("nombre", sa.String(200), nullable=False),
        sa.Column("nombre_corto", sa.String(80), nullable=False),
        sa.Column("orden", sa.Integer, nullable=False),
        sa.PrimaryKeyConstraint("clave", name="pk_direccion"),
        schema=S,
    )
    coordinacion = op.create_table(
        "coordinacion",
        sa.Column("clave", sa.String(20), nullable=False),
        sa.Column("nombre", sa.String(200)),
        sa.PrimaryKeyConstraint("clave", name="pk_coordinacion"),
        schema=S,
    )
    denominacion = op.create_table(
        "denominacion",
        sa.Column("clave", sa.String(30), nullable=False),
        sa.Column("nombre", sa.String(60), nullable=False),
        sa.Column("color", sa.String(7), nullable=False),
        sa.Column("orden", sa.Integer, nullable=False),
        sa.PrimaryKeyConstraint("clave", name="pk_denominacion"),
        schema=S,
    )

    op.create_table(
        "colaborador",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("num_empleado", sa.String(10), nullable=False),
        sa.Column("nombres", sa.String(120), nullable=False),
        sa.Column("apellido_paterno", sa.String(80), nullable=False),
        sa.Column("apellido_materno", sa.String(80)),
        sa.Column("denominacion", sa.String(30)),
        sa.Column("sede", sa.String(10)),
        sa.Column("genero", sa.String(1)),
        sa.Column("tipo_personal", sa.String(10)),
        sa.Column("fecha_nacimiento", sa.Date),
        sa.Column("curp", sa.String(18)),
        sa.Column("rfc", sa.String(13)),
        sa.Column("telefono", sa.String(20)),
        sa.Column("correo", sa.String(254)),
        sa.Column("matricula_militar", sa.String(40)),
        sa.Column("fecha_ingreso", sa.Date),
        sa.Column("escalon", sa.String(40)),
        sa.Column("coordinacion_origen", sa.String(20), nullable=False, server_default="CGOFP"),
        sa.Column("tipo_contrato", sa.String(20)),
        sa.Column("puesto", sa.Text),
        sa.Column("nivel_puesto", sa.String(10)),
        sa.Column("id_rusp", sa.String(30)),
        sa.Column("grado", sa.String(40)),
        sa.Column("direccion", sa.String(10)),
        sa.Column("expediente_completo", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("estatus", sa.String(12), nullable=False, server_default="Activo"),
        sa.Column("fecha_baja", sa.Date),
        sa.Column("pendiente_validacion", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("avisos", postgresql.ARRAY(sa.Text), nullable=False, server_default="{}"),
        sa.Column("creado_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.Column("actualizado_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.PrimaryKeyConstraint("id", name="pk_colaborador"),
        sa.UniqueConstraint("num_empleado", name="uq_colaborador_num_empleado"),
        sa.ForeignKeyConstraint(["denominacion"], ["personal.denominacion.clave"], name="fk_colaborador_denominacion_denominacion"),
        sa.ForeignKeyConstraint(["sede"], ["personal.sede.clave"], name="fk_colaborador_sede_sede"),
        sa.ForeignKeyConstraint(["coordinacion_origen"], ["personal.coordinacion.clave"], name="fk_colaborador_coordinacion_origen_coordinacion"),
        sa.ForeignKeyConstraint(["direccion"], ["personal.direccion.clave"], name="fk_colaborador_direccion_direccion"),
        sa.CheckConstraint("num_empleado ~ '^[0-9]{4,10}$'", name="ck_colaborador_num_empleado_digitos"),
        sa.CheckConstraint("genero IN ('M', 'F')", name="ck_colaborador_genero"),
        sa.CheckConstraint("tipo_personal IN ('Militar', 'Civil')", name="ck_colaborador_tipo_personal"),
        sa.CheckConstraint("estatus IN ('Activo', 'Baja')", name="ck_colaborador_estatus"),
        schema=S,
    )

    op.create_table(
        "comision",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("colaborador_id", sa.Integer, nullable=False),
        sa.Column("tipo", sa.String(10), nullable=False),
        sa.Column("coordinacion_origen", sa.String(20), nullable=False),
        sa.Column("coordinacion_destino", sa.String(20), nullable=False),
        sa.Column("fecha_inicio", sa.Date),
        sa.Column("fecha_fin", sa.Date),
        sa.Column("estado", sa.String(12), nullable=False, server_default="vigente"),
        sa.Column("motivo", sa.Text),
        sa.Column("oficio", sa.String(80)),
        sa.Column("creado_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id", name="pk_comision"),
        sa.ForeignKeyConstraint(["colaborador_id"], ["personal.colaborador.id"], name="fk_comision_colaborador_id_colaborador", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["coordinacion_origen"], ["personal.coordinacion.clave"], name="fk_comision_coordinacion_origen_coordinacion"),
        sa.ForeignKeyConstraint(["coordinacion_destino"], ["personal.coordinacion.clave"], name="fk_comision_coordinacion_destino_coordinacion"),
        sa.CheckConstraint("tipo IN ('recibida', 'enviada')", name="ck_comision_tipo"),
        sa.CheckConstraint("estado IN ('vigente', 'concluida', 'cancelada')", name="ck_comision_estado"),
        sa.CheckConstraint("fecha_fin IS NULL OR fecha_inicio IS NULL OR fecha_fin >= fecha_inicio", name="ck_comision_fechas"),
        schema=S,
    )
    op.create_index("ix_personal_comision_colaborador_id", "comision", ["colaborador_id"], schema=S)

    op.create_table(
        "importacion",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("archivo", sa.String(260), nullable=False),
        sa.Column("realizada_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.Column("realizada_por", sa.String(120), nullable=False),
        sa.Column("resumen", postgresql.JSONB, nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_importacion"),
        schema=S,
    )

    op.bulk_insert(sede, [{"clave": c, "nombre": n, "orden": o} for c, n, o in SEDES])
    op.bulk_insert(direccion, [{"clave": c, "nombre": n, "nombre_corto": nc, "orden": o} for c, n, nc, o in DIRECCIONES])
    op.bulk_insert(coordinacion, [{"clave": c, "nombre": n} for c, n in COORDINACIONES])
    op.bulk_insert(denominacion, [{"clave": c, "nombre": n, "color": col, "orden": o} for c, n, col, o in DENOMINACIONES])


def downgrade() -> None:
    for tabla in ("importacion", "comision", "colaborador", "denominacion", "coordinacion", "direccion", "sede"):
        op.drop_table(tabla, schema=S)
