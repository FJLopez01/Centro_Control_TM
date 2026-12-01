from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from . import seguridad
from .models import Sesion, Usuario

SIN_SESION = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail={"codigo": "sin_sesion", "mensaje": "Tu sesión terminó. Inicia sesión de nuevo."},
)


def sesion_actual(request: Request, db: Session = Depends(get_db)) -> Sesion:
    cfg = get_settings()
    token = request.cookies.get(cfg.cookie_nombre)
    if not token:
        raise SIN_SESION
    sesion = db.scalar(
        select(Sesion).where(Sesion.token_hash == seguridad.hash_token(token), Sesion.revocada_en.is_(None))
    )
    ahora = datetime.now(UTC)
    if sesion is None or sesion.expira_en <= ahora or not sesion.usuario.activo:
        raise SIN_SESION

    # Sin "Recordar mi sesión", la sesión vence tras SCC_SESION_HORAS de inactividad.
    if ahora - sesion.ultima_actividad > timedelta(minutes=1):
        sesion.ultima_actividad = ahora
        if not sesion.recordar:
            sesion.expira_en = ahora + timedelta(hours=cfg.sesion_horas)
        db.commit()
    return sesion


def usuario_actual(sesion: Sesion = Depends(sesion_actual)) -> Usuario:
    return sesion.usuario


def requiere_permiso(modulo: str, accion: str) -> Callable[[Usuario], Usuario]:
    def _verificar(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
        if not any(p.modulo == modulo and p.accion == accion for p in usuario.rol.permisos):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"codigo": "sin_permiso", "mensaje": "No tienes permiso para esta acción."},
            )
        return usuario

    return _verificar
