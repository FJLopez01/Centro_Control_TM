from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .. import __version__
from ..db import get_db
from .schemas import EstadoSistema
from .servicios import leer_parametro

router = APIRouter(prefix="/api/sistema", tags=["sistema"])


def _como_tupla(version: str) -> tuple[int, ...]:
    try:
        return tuple(int(p) for p in version.strip().split("."))
    except ValueError:
        return (0,)


@router.get("/estado", response_model=EstadoSistema)
def estado(db: Session = Depends(get_db)) -> EstadoSistema:
    minima = leer_parametro(db, "version_minima", "0.0.0")
    try:
        cifrada = bool(db.scalar(text("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()")))
    except SQLAlchemyError:
        db.rollback()
        cifrada = False
    return EstadoSistema(
        version=__version__,
        version_minima=minima,
        actualizada=_como_tupla(__version__) >= _como_tupla(minima),
        conexion_cifrada=cifrada,
    )
