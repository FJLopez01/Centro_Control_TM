from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..db import Base

CORE = {"schema": "core"}


class Rol(Base):
    __tablename__ = "rol"
    __table_args__ = CORE

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    clave: Mapped[str] = mapped_column(String(40), unique=True)
    nombre: Mapped[str] = mapped_column(String(80))

    permisos: Mapped[list["Permiso"]] = relationship(back_populates="rol", lazy="selectin")


class Permiso(Base):
    """Matriz rol × módulo × acción (ver, capturar, autorizar, exportar)."""

    __tablename__ = "permiso"
    __table_args__ = CORE

    rol_id: Mapped[int] = mapped_column(ForeignKey("core.rol.id", ondelete="CASCADE"), primary_key=True)
    modulo: Mapped[str] = mapped_column(String(40), primary_key=True)
    accion: Mapped[str] = mapped_column(String(40), primary_key=True)

    rol: Mapped[Rol] = relationship(back_populates="permisos")


class Usuario(Base):
    __tablename__ = "usuario"
    __table_args__ = CORE

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    correo: Mapped[str] = mapped_column(String(254), unique=True)
    nombre: Mapped[str] = mapped_column(String(160))
    hash_contrasena: Mapped[str] = mapped_column(String(255))
    rol_id: Mapped[int] = mapped_column(ForeignKey("core.rol.id"))
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    intentos_fallidos: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    bloqueado_hasta: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    # Control de concurrencia optimista: si dos personas editan a la vez, la segunda recibe un aviso.
    version: Mapped[int] = mapped_column(Integer, nullable=False)

    rol: Mapped[Rol] = relationship(lazy="joined")

    __mapper_args__ = {"version_id_col": version}


class Sesion(Base):
    __tablename__ = "sesion"
    __table_args__ = CORE

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("core.usuario.id", ondelete="CASCADE"), index=True)
    recordar: Mapped[bool] = mapped_column(Boolean, default=False)
    creada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    ultima_actividad: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expira_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revocada_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    equipo: Mapped[str | None] = mapped_column(String(120))

    usuario: Mapped[Usuario] = relationship(lazy="joined")


class EventoAcceso(Base):
    """Bitácora de accesos (base del módulo de Auditoría)."""

    __tablename__ = "evento_acceso"
    __table_args__ = CORE

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tipo: Mapped[str] = mapped_column(String(40), index=True)
    correo: Mapped[str] = mapped_column(String(254))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("core.usuario.id", ondelete="SET NULL"))
    equipo: Mapped[str | None] = mapped_column(String(120))
    ocurrido_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)


class Parametro(Base):
    __tablename__ = "parametro"
    __table_args__ = CORE

    clave: Mapped[str] = mapped_column(String(60), primary_key=True)
    valor: Mapped[str] = mapped_column(Text)
