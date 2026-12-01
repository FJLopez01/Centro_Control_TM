from collections.abc import Callable, Iterator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, select, text
from sqlalchemy.orm import Session, sessionmaker

from scc.config import BACKEND_DIR, get_settings
from scc.core import seguridad
from scc.core.models import Rol, Usuario
from scc.db import get_db
from scc.main import create_app

CONTRASENA = "ClaveDePrueba123"


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    url = get_settings().database_url_test
    if not url:
        pytest.skip("Falta SCC_DATABASE_URL_TEST en backend/.env")
    eng = create_engine(url)
    with eng.begin() as c:
        for esquema in ("incidencias", "vacaciones", "personal", "core"):
            c.execute(text(f"DROP SCHEMA IF EXISTS {esquema} CASCADE"))
        c.execute(text("DROP TABLE IF EXISTS alembic_version"))
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    yield eng
    eng.dispose()


@pytest.fixture
def fabrica(engine: Engine) -> sessionmaker[Session]:
    with engine.begin() as c:
        c.execute(
            text(
                "TRUNCATE core.sesion, core.evento_acceso, core.usuario, personal.comision, personal.colaborador, "
                "personal.importacion RESTART IDENTITY CASCADE"
            )
        )
    return sessionmaker(bind=engine, expire_on_commit=False)


@pytest.fixture
def client(fabrica: sessionmaker[Session]) -> Iterator[TestClient]:
    app = create_app()

    def _get_db() -> Iterator[Session]:
        with fabrica() as s:
            yield s

    app.dependency_overrides[get_db] = _get_db
    with TestClient(app) as c:
        yield c


@pytest.fixture
def crear_usuario(fabrica: sessionmaker[Session]) -> Callable[..., Usuario]:
    def _crear(correo: str = "ana@prueba.local", rol: str = "operadora", activo: bool = True) -> Usuario:
        with fabrica() as db:
            rol_id = db.scalar(select(Rol.id).where(Rol.clave == rol))
            u = Usuario(
                correo=correo, nombre="Ana Prueba", hash_contrasena=seguridad.hashear(CONTRASENA), rol_id=rol_id, activo=activo
            )
            db.add(u)
            db.commit()
            return u

    return _crear
