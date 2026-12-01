from datetime import date, datetime
from typing import Any

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ...db import Base

PERSONAL = {"schema": "personal"}

ESTATUS = ("Activo", "Baja")
TIPOS_COMISION = ("recibida", "enviada")
ESTADOS_COMISION = ("vigente", "concluida", "cancelada")


class Sede(Base):
    __tablename__ = "sede"
    __table_args__ = PERSONAL

    clave: Mapped[str] = mapped_column(String(10), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80))
    orden: Mapped[int] = mapped_column(Integer)


class Direccion(Base):
    __tablename__ = "direccion"
    __table_args__ = PERSONAL

    clave: Mapped[str] = mapped_column(String(10), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(200))
    nombre_corto: Mapped[str] = mapped_column(String(80))
    orden: Mapped[int] = mapped_column(Integer)


class Coordinacion(Base):
    __tablename__ = "coordinacion"
    __table_args__ = PERSONAL

    clave: Mapped[str] = mapped_column(String(20), primary_key=True)
    nombre: Mapped[str | None] = mapped_column(String(200))


class Denominacion(Base):
    __tablename__ = "denominacion"
    __table_args__ = PERSONAL

    clave: Mapped[str] = mapped_column(String(30), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(60))
    color: Mapped[str] = mapped_column(String(7))
    orden: Mapped[int] = mapped_column(Integer)


class Colaborador(Base):
    __tablename__ = "colaborador"
    __table_args__ = PERSONAL

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    num_empleado: Mapped[str] = mapped_column(String(10), unique=True)
    nombres: Mapped[str] = mapped_column(String(120))
    apellido_paterno: Mapped[str] = mapped_column(String(80))
    apellido_materno: Mapped[str | None] = mapped_column(String(80))

    denominacion: Mapped[str | None] = mapped_column(ForeignKey("personal.denominacion.clave"))
    sede: Mapped[str | None] = mapped_column(ForeignKey("personal.sede.clave"))
    genero: Mapped[str | None] = mapped_column(String(1))
    tipo_personal: Mapped[str | None] = mapped_column(String(10))

    # Datos personales sensibles: el API solo los entrega enmascarados o a quien tenga permiso.
    fecha_nacimiento: Mapped[date | None] = mapped_column(Date)
    curp: Mapped[str | None] = mapped_column(String(18))
    rfc: Mapped[str | None] = mapped_column(String(13))
    telefono: Mapped[str | None] = mapped_column(String(20))
    correo: Mapped[str | None] = mapped_column(String(254))
    matricula_militar: Mapped[str | None] = mapped_column(String(40))

    fecha_ingreso: Mapped[date | None] = mapped_column(Date)
    escalon: Mapped[str | None] = mapped_column(String(40))
    coordinacion_origen: Mapped[str] = mapped_column(ForeignKey("personal.coordinacion.clave"))
    tipo_contrato: Mapped[str | None] = mapped_column(String(20))
    puesto: Mapped[str | None] = mapped_column(Text)
    nivel_puesto: Mapped[str | None] = mapped_column(String(10))
    id_rusp: Mapped[str | None] = mapped_column(String(30))
    grado: Mapped[str | None] = mapped_column(String(40))
    direccion: Mapped[str | None] = mapped_column(ForeignKey("personal.direccion.clave"))
    expediente_completo: Mapped[bool] = mapped_column(Boolean, default=False)

    estatus: Mapped[str] = mapped_column(String(12), default="Activo")
    fecha_baja: Mapped[date | None] = mapped_column(Date)

    pendiente_validacion: Mapped[bool] = mapped_column(Boolean, default=False)
    avisos: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)

    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    actualizado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    version: Mapped[int] = mapped_column(Integer, nullable=False)

    comisiones: Mapped[list["Comision"]] = relationship(back_populates="colaborador", lazy="selectin", cascade="all, delete-orphan")

    __mapper_args__ = {"version_id_col": version}


class Comision(Base):
    __tablename__ = "comision"
    __table_args__ = PERSONAL

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    colaborador_id: Mapped[int] = mapped_column(ForeignKey("personal.colaborador.id", ondelete="CASCADE"), index=True)
    tipo: Mapped[str] = mapped_column(String(10))
    coordinacion_origen: Mapped[str] = mapped_column(ForeignKey("personal.coordinacion.clave"))
    coordinacion_destino: Mapped[str] = mapped_column(ForeignKey("personal.coordinacion.clave"))
    fecha_inicio: Mapped[date | None] = mapped_column(Date)
    fecha_fin: Mapped[date | None] = mapped_column(Date)
    estado: Mapped[str] = mapped_column(String(12), default="vigente")
    motivo: Mapped[str | None] = mapped_column(Text)
    oficio: Mapped[str | None] = mapped_column(String(80))
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    colaborador: Mapped[Colaborador] = relationship(back_populates="comisiones")


class Importacion(Base):
    __tablename__ = "importacion"
    __table_args__ = PERSONAL

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    archivo: Mapped[str] = mapped_column(String(260))
    realizada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    realizada_por: Mapped[str] = mapped_column(String(120))
    resumen: Mapped[dict[str, Any]] = mapped_column(JSONB)
