import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import OperationalError

from . import __version__
from .config import BACKEND_DIR, get_settings
from .core import auth, sistema
from .modulos.colaboradores.router import router as colaboradores_router


def _ubicar_frontend() -> Path | None:
    candidatos = [get_settings().frontend_dist]
    if hasattr(sys, "_MEIPASS"):  # empaquetado con PyInstaller
        candidatos.append(Path(sys._MEIPASS) / "frontend")
    candidatos.append(BACKEND_DIR.parent / "frontend" / "dist")
    for ruta in candidatos:
        if ruta and (ruta / "index.html").is_file():
            return ruta.resolve()
    return None


def create_app() -> FastAPI:
    app = FastAPI(
        title="Sistema de Control de CGOFP",
        version=__version__,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )

    @app.exception_handler(OperationalError)
    async def _bd_no_disponible(_: Request, __: OperationalError) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={
                "detail": {
                    "codigo": "bd_no_disponible",
                    "mensaje": "No hay conexión con la base de datos. Verifica la red o avisa al administrador.",
                }
            },
        )

    app.include_router(sistema.router)
    app.include_router(auth.router)
    app.include_router(colaboradores_router)

    dist = _ubicar_frontend()
    if dist is not None:
        if (dist / "assets").is_dir():
            app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

        @app.get("/{ruta:path}", include_in_schema=False)
        def spa(ruta: str) -> FileResponse:
            if ruta.startswith("api/"):
                raise HTTPException(status_code=404)
            archivo = (dist / ruta).resolve()
            if ruta and archivo.is_file() and archivo.is_relative_to(dist):
                return FileResponse(archivo)
            return FileResponse(dist / "index.html")

    return app


app = create_app()
