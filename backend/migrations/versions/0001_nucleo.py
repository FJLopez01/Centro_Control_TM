"""Núcleo: esquemas por módulo, usuarios, roles y permisos, sesiones, accesos y parámetros.

Revision ID: 0001
Revises:
Create Date: 2026-12-01
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ESQUEMAS = ("core", "personal", "vacaciones", "incidencias")
TZ = sa.DateTime(timezone=True)

ACCIONES = ("ver", "capturar", "autorizar", "exportar")
PERMISOS = {
    "administrador": {
        "colaboradores": ACCIONES,
        "vacaciones": ACCIONES,
        "incidencias": ACCIONES,
        "administracion": ACCIONES,
    },
    "operadora": {
        "colaboradores": ("ver", "capturar", "exportar"),
        "vacaciones": ("ver", "capturar", "exportar"),
        "incidencias": ("ver", "capturar", "exportar"),
    },
}


def upgrade() -> None:
    for esquema in ESQUEMAS:
        op.execute(f"CREATE SCHEMA IF NOT EXISTS {esquema}")

    rol = op.create_table(
        "rol",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("clave", sa.String(40), nullable=False),
        sa.Column("nombre", sa.String(80), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_rol"),
        sa.UniqueConstraint("clave", name="uq_rol_clave"),
        schema="core",
    )

    permiso = op.create_table(
        "permiso",
        sa.Column("rol_id", sa.Integer, nullable=False),
        sa.Column("modulo", sa.String(40), nullable=False),
        sa.Column("accion", sa.String(40), nullable=False),
        sa.PrimaryKeyConstraint("rol_id", "modulo", "accion", name="pk_permiso"),
        sa.ForeignKeyConstraint(["rol_id"], ["core.rol.id"], name="fk_permiso_rol_id_rol", ondelete="CASCADE"),
        schema="core",
    )

    op.create_table(
        "usuario",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("correo", sa.String(254), nullable=False),
        sa.Column("nombre", sa.String(160), nullable=False),
        sa.Column("hash_contrasena", sa.String(255), nullable=False),
        sa.Column("rol_id", sa.Integer, nullable=False),
        sa.Column("activo", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("intentos_fallidos", sa.Integer, nullable=False, server_default="0"),
        sa.Column("bloqueado_hasta", TZ),
        sa.Column("creado_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.Column("actualizado_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.PrimaryKeyConstraint("id", name="pk_usuario"),
        sa.UniqueConstraint("correo", name="uq_usuario_correo"),
        sa.ForeignKeyConstraint(["rol_id"], ["core.rol.id"], name="fk_usuario_rol_id_rol"),
        sa.CheckConstraint("correo = lower(correo)", name="ck_usuario_correo_minusculas"),
        schema="core",
    )

    op.create_table(
        "sesion",
        sa.Column("id", sa.BigInteger, nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("usuario_id", sa.Integer, nullable=False),
        sa.Column("recordar", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("creada_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.Column("ultima_actividad", TZ, nullable=False),
        sa.Column("expira_en", TZ, nullable=False),
        sa.Column("revocada_en", TZ),
        sa.Column("equipo", sa.String(120)),
        sa.PrimaryKeyConstraint("id", name="pk_sesion"),
        sa.UniqueConstraint("token_hash", name="uq_sesion_token_hash"),
        sa.ForeignKeyConstraint(["usuario_id"], ["core.usuario.id"], name="fk_sesion_usuario_id_usuario", ondelete="CASCADE"),
        schema="core",
    )
    op.create_index("ix_core_sesion_usuario_id", "sesion", ["usuario_id"], schema="core")

    op.create_table(
        "evento_acceso",
        sa.Column("id", sa.BigInteger, nullable=False),
        sa.Column("tipo", sa.String(40), nullable=False),
        sa.Column("correo", sa.String(254), nullable=False),
        sa.Column("usuario_id", sa.Integer),
        sa.Column("equipo", sa.String(120)),
        sa.Column("ocurrido_en", TZ, nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id", name="pk_evento_acceso"),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["core.usuario.id"], name="fk_evento_acceso_usuario_id_usuario", ondelete="SET NULL"
        ),
        schema="core",
    )
    op.create_index("ix_core_evento_acceso_tipo", "evento_acceso", ["tipo"], schema="core")
    op.create_index("ix_core_evento_acceso_ocurrido_en", "evento_acceso", ["ocurrido_en"], schema="core")

    parametro = op.create_table(
        "parametro",
        sa.Column("clave", sa.String(60), nullable=False),
        sa.Column("valor", sa.Text, nullable=False),
        sa.PrimaryKeyConstraint("clave", name="pk_parametro"),
        schema="core",
    )

    op.bulk_insert(rol, [
        {"id": 1, "clave": "administrador", "nombre": "Administrador"},
        {"id": 2, "clave": "operadora", "nombre": "Operadora"},
    ])
    ids = {"administrador": 1, "operadora": 2}
    op.bulk_insert(permiso, [
        {"rol_id": ids[r], "modulo": m, "accion": a}
        for r, modulos in PERMISOS.items()
        for m, acciones in modulos.items()
        for a in acciones
    ])
    op.execute("SELECT setval(pg_get_serial_sequence('core.rol', 'id'), 2)")
    op.bulk_insert(parametro, [
        {"clave": "version_minima", "valor": "0.1.0"},
        {"clave": "modulos_activos", "valor": "colaboradores,vacaciones"},
    ])


def downgrade() -> None:
    for tabla in ("parametro", "evento_acceso", "sesion", "usuario", "permiso", "rol"):
        op.drop_table(tabla, schema="core")
    for esquema in reversed(ESQUEMAS):
        op.execute(f"DROP SCHEMA IF EXISTS {esquema} CASCADE")
