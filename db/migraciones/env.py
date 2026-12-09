"""Entorno de Alembic para la base del Centro de Control de CGOFP.

Las migraciones son SQL explícito (triggers, EXCLUDE, columnas generadas y
funciones no se autogeneran bien), así que no hay target_metadata.

Variables de entorno:
  SCC_DATABASE_URL      postgresql+psycopg://scc_migrador@servidor:5432/scc?sslmode=verify-full
                        (la contraseña va en PGPASSWORD o en el archivo pgpass, no en la URL)
  SCC_ROL_PROPIETARIO   rol con el que se crean los objetos (por omisión scc_owner;
                        vacío para no cambiar de rol, p. ej. en una base local de desarrollo)
"""
from __future__ import annotations

import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool, text

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)


def _url() -> str:
    url = os.environ.get("SCC_DATABASE_URL")
    if not url:
        raise SystemExit(
            "Falta SCC_DATABASE_URL, p. ej. postgresql+psycopg://scc_migrador@localhost:5432/scc"
        )
    return url


def run_migrations_offline() -> None:
    raise SystemExit(
        "El modo --sql no está soportado: las migraciones ejecutan los archivos de db/sql. "
        "Para revisar el SQL, léelos directamente."
    )


def run_migrations_online() -> None:
    engine = create_engine(_url(), poolclass=pool.NullPool)
    rol = os.environ.get("SCC_ROL_PROPIETARIO", "scc_owner").strip()
    with engine.connect() as connection:
        if rol:
            # Todo lo que creen las migraciones pertenece al rol dueño, no al usuario que migra
            connection.execute(text(f'SET ROLE "{rol}"'))
            connection.commit()
        context.configure(
            connection=connection,
            transaction_per_migration=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
