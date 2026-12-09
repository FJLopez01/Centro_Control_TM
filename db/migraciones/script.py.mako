"""${message}

Revisión: ${up_revision}
Anterior: ${down_revision | comma,n}
Creada: ${create_date}
"""
from alembic import op

from scc_sql import ejecutar_sql

revision = ${repr(up_revision)}
down_revision = ${repr(down_revision)}
branch_labels = ${repr(branch_labels)}
depends_on = ${repr(depends_on)}


def upgrade() -> None:
    ${upgrades if upgrades else "pass"}


def downgrade() -> None:
    ${downgrades if downgrades else "pass"}
