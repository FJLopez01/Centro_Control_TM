from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine

from scc.config import get_settings
from scc.core import models  # noqa: F401  (registra las tablas en el metadata)
from scc.modulos.colaboradores import models as _personal  # noqa: F401
from scc.db import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _url() -> str:
    return config.get_main_option("sqlalchemy.url") or get_settings().database_url


def run_migrations_offline() -> None:
    context.configure(url=_url(), target_metadata=target_metadata, include_schemas=True, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(_url())
    with engine.connect() as conexion:
        context.configure(connection=conexion, target_metadata=target_metadata, include_schemas=True)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
