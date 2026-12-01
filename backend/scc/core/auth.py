import math
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from . import seguridad
from .deps import sesion_actual, usuario_actual
from .models import Sesion, Usuario
from .schemas import Credenciales, SolicitudRecuperacion, UsuarioActual
from .servicios import construir_usuario_actual, equipo_actual, registrar_evento

router = APIRouter(prefix="/api/auth", tags=["autenticación"])


def _credenciales_incorrectas() -> HTTPException:
    # Mensaje genérico: no revela si el correo existe.
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"codigo": "credenciales", "mensaje": "El correo o la contraseña no coinciden."},
    )


def _bloqueado(hasta: datetime, ahora: datetime) -> HTTPException:
    minutos = max(1, math.ceil((hasta - ahora).total_seconds() / 60))
    return HTTPException(
        status_code=status.HTTP_423_LOCKED,
        detail={
            "codigo": "bloqueado",
            "mensaje": f"Acceso bloqueado temporalmente. Intenta de nuevo en {minutos} minutos o contacta al administrador.",
            "minutos": minutos,
        },
    )


@router.post("/iniciar", response_model=UsuarioActual)
def iniciar_sesion(datos: Credenciales, response: Response, db: Session = Depends(get_db)) -> UsuarioActual:
    cfg = get_settings()
    correo = datos.correo.strip().lower()
    ahora = datetime.now(UTC)
    usuario = db.scalar(select(Usuario).where(Usuario.correo == correo))

    if usuario is None or not usuario.activo:
        seguridad.verificar_ficticio(datos.contrasena)
        registrar_evento(db, "acceso_fallido", correo, usuario.id if usuario else None)
        db.commit()
        raise _credenciales_incorrectas()

    if usuario.bloqueado_hasta and usuario.bloqueado_hasta > ahora:
        registrar_evento(db, "acceso_bloqueado", correo, usuario.id)
        db.commit()
        raise _bloqueado(usuario.bloqueado_hasta, ahora)

    if not seguridad.verificar(usuario.hash_contrasena, datos.contrasena):
        usuario.intentos_fallidos += 1
        if usuario.intentos_fallidos >= cfg.max_intentos:
            usuario.intentos_fallidos = 0
            usuario.bloqueado_hasta = ahora + timedelta(minutes=cfg.bloqueo_minutos)
            registrar_evento(db, "bloqueo", correo, usuario.id)
            db.commit()
            raise _bloqueado(usuario.bloqueado_hasta, ahora)
        registrar_evento(db, "acceso_fallido", correo, usuario.id)
        db.commit()
        raise _credenciales_incorrectas()

    usuario.intentos_fallidos = 0
    usuario.bloqueado_hasta = None
    if seguridad.necesita_rehash(usuario.hash_contrasena):
        usuario.hash_contrasena = seguridad.hashear(datos.contrasena)

    token = seguridad.nuevo_token()
    duracion = timedelta(days=cfg.recordar_dias) if datos.recordar else timedelta(hours=cfg.sesion_horas)
    db.add(
        Sesion(
            token_hash=seguridad.hash_token(token),
            usuario_id=usuario.id,
            recordar=datos.recordar,
            ultima_actividad=ahora,
            expira_en=ahora + duracion,
            equipo=equipo_actual(),
        )
    )
    registrar_evento(db, "acceso", correo, usuario.id)
    db.commit()

    response.set_cookie(
        cfg.cookie_nombre,
        token,
        httponly=True,
        samesite="strict",
        secure=False,  # la app corre en 127.0.0.1; la cookie nunca sale del equipo
        path="/",
        max_age=int(duracion.total_seconds()) if datos.recordar else None,
    )
    return construir_usuario_actual(db, usuario)


@router.post("/cerrar", status_code=status.HTTP_204_NO_CONTENT)
def cerrar_sesion(response: Response, sesion: Sesion = Depends(sesion_actual), db: Session = Depends(get_db)) -> Response:
    sesion.revocada_en = datetime.now(UTC)
    registrar_evento(db, "cierre", sesion.usuario.correo, sesion.usuario_id)
    db.commit()
    response.status_code = status.HTTP_204_NO_CONTENT
    response.delete_cookie(get_settings().cookie_nombre, path="/")
    return response


@router.get("/yo", response_model=UsuarioActual)
def yo(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(get_db)) -> UsuarioActual:
    return construir_usuario_actual(db, usuario)


@router.post("/recuperar", status_code=status.HTTP_202_ACCEPTED)
def solicitar_recuperacion(datos: SolicitudRecuperacion, db: Session = Depends(get_db)) -> dict[str, bool]:
    """Registra la solicitud para el administrador. Siempre responde igual, exista o no la cuenta."""
    correo = datos.correo.strip().lower()
    usuario = db.scalar(select(Usuario).where(Usuario.correo == correo))
    if usuario is not None and usuario.activo:
        registrar_evento(db, "solicitud_restablecimiento", correo, usuario.id)
        db.commit()
    return {"recibida": True}
