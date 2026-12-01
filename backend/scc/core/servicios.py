import platform

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import EventoAcceso, Parametro, Usuario
from .schemas import UsuarioActual

MODULOS_POR_DEFECTO = "colaboradores,vacaciones"


def equipo_actual() -> str:
    return platform.node()[:120]


def registrar_evento(db: Session, tipo: str, correo: str, usuario_id: int | None) -> None:
    db.add(EventoAcceso(tipo=tipo, correo=correo[:254], usuario_id=usuario_id, equipo=equipo_actual()))


def leer_parametro(db: Session, clave: str, defecto: str) -> str:
    valor = db.scalar(select(Parametro.valor).where(Parametro.clave == clave))
    return valor if valor is not None else defecto


def modulos_activos(db: Session) -> list[str]:
    valor = leer_parametro(db, "modulos_activos", MODULOS_POR_DEFECTO)
    return [m.strip() for m in valor.split(",") if m.strip()]


def construir_usuario_actual(db: Session, usuario: Usuario) -> UsuarioActual:
    permisos: dict[str, list[str]] = {}
    for p in usuario.rol.permisos:
        permisos.setdefault(p.modulo, []).append(p.accion)
    for acciones in permisos.values():
        acciones.sort()
    activos = modulos_activos(db)
    modulos = [m for m in activos if "ver" in permisos.get(m, [])]
    return UsuarioActual(
        id=usuario.id,
        correo=usuario.correo,
        nombre=usuario.nombre,
        rol=usuario.rol.clave,
        rol_nombre=usuario.rol.nombre,
        permisos=permisos,
        modulos=modulos,
    )
