from collections.abc import Iterator

from sqlalchemy import Engine, MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

CONVENCION_NOMBRES = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=CONVENCION_NOMBRES)


_engine: Engine | None = None
_fabrica: sessionmaker[Session] | None = None


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        _engine = create_engine(
            get_settings().database_url,
            pool_pre_ping=True,
            pool_size=5,
            # Sin red o con el servidor apagado, falla en segundos en lugar de congelar la app.
            connect_args={"connect_timeout": 5},
        )
    return _engine


def fabrica_sesiones() -> sessionmaker[Session]:
    global _fabrica
    if _fabrica is None:
        _fabrica = sessionmaker(bind=get_engine(), expire_on_commit=False)
    return _fabrica


def get_db() -> Iterator[Session]:
    with fabrica_sesiones()() as sesion:
        yield sesion
